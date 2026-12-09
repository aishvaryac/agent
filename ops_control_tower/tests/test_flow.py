import os
import sys
import tempfile
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.db import get_conn
from backend.orchestrator import (
    ValidationError,
    advance_order_stage,
    create_order,
    decide_approval,
    get_state,
    run_all_agents,
    run_whatif_simulation,
    simulate_delay,
    update_shipment_status,
)
from backend.seed import seed_database


def _make_temp_db() -> str:
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    seed_database(path)
    return path


def test_complete_14_step_pump100_chennai_workflow():
    """
    Tests Section 15 exact scenario:
    Product: Industrial Water Pump PUMP-100, Qty: 50, Deadline: 21 days, Delivery Place: Chennai.
    Verifies all 14 stages end-to-end plus strict guards.
    """
    db_path = _make_temp_db()
    conn = get_conn(db_path)
    try:
        due = (date.today() + timedelta(days=21)).isoformat()
        # 1. Order creation + idempotency duplicate prevention
        res = create_order(
            conn, "PUMP-100", 50, due, delivery_place="Chennai", idempotency_key="idem-pump-50"
        )
        dup = create_order(
            conn, "PUMP-100", 50, due, delivery_place="Chennai", idempotency_key="idem-pump-50"
        )
        assert dup.get("duplicate_prevented") is True
        assert dup["order"]["id"] == res["order"]["id"]

        order_id = res["order"]["id"]
        assert res["order"]["delivery_place"] == "Chennai"
        # 2-6. BOM calculation, shortage detection, vendor comparison, PO creation, risk calculation
        assert len(res["bom"]) == 4
        assert len(res["purchase_orders"]) >= 2
        assert res["approval"] is not None
        assert res["approval"]["risk_level"] in ("medium", "high")
        ap_id = res["approval"]["id"]

        # 7. Human approval + double approval prevention
        decide_approval(conn, ap_id, "approve", decided_by="Aishvarya C", note="Verified for Chennai")
        try:
            decide_approval(conn, ap_id, "approve", decided_by="Aishvarya C")
            assert False, "Duplicate approval should have raised ValidationError"
        except ValidationError:
            pass

        # 8. Vendor-grouped shipment creation
        ships = conn.execute(
            "SELECT * FROM shipments WHERE order_id = ? AND status != 'Cancelled'", (order_id,)
        ).fetchall()
        assert len(ships) >= 1

        # Guard: cannot complete production or dispatch before materials arrive
        for illegal in ("complete_production", "dispatch_order", "confirm_delivery"):
            try:
                advance_order_stage(conn, order_id, illegal)
                assert False, f"Illegal transition {illegal} should have been blocked"
            except ValidationError:
                pass

        # 9-10. Material arrival (one by one -> production only starts after ALL arrive!)
        for idx, sh in enumerate(ships):
            update_shipment_status(conn, sh["id"], "Arrived")
            o_row = conn.execute("SELECT status FROM orders WHERE id = ?", (order_id,)).fetchone()
            if idx < len(ships) - 1:
                assert o_row["status"] != "in_production", "Production started before ALL materials arrived!"
            else:
                assert o_row["status"] == "in_production"

        # Verify material receipts recorded
        receipts = conn.execute(
            "SELECT COUNT(*) AS cnt FROM material_receipts WHERE order_id = ?", (order_id,)
        ).fetchone()["cnt"]
        assert receipts >= 2

        # Guard: cannot dispatch while still in_production (must complete production first!)
        try:
            advance_order_stage(conn, order_id, "dispatch_order")
            assert False, "Dispatch before production completion must fail"
        except ValidationError:
            pass

        # 11. Production completion + Quality check
        o_done = advance_order_stage(conn, order_id, "complete_production")
        assert o_done["status"] == "production_completed"
        assert o_done["production_progress"] == 100

        o_qa = advance_order_stage(conn, order_id, "quality_check")
        assert o_qa["status"] == "quality_checked"

        # 12. Final dispatch
        o_disp = advance_order_stage(conn, order_id, "dispatch_order")
        assert o_disp["status"] == "dispatched"
        fg = conn.execute(
            "SELECT * FROM finished_dispatches WHERE order_id = ?", (order_id,)
        ).fetchone()
        assert fg is not None and fg["delivery_place"] == "Chennai" and fg["delivery_confirmed"] == 0

        # 13-14. Delivery confirmation -> Order completed
        o_comp = advance_order_stage(conn, order_id, "confirm_delivery")
        assert o_comp["status"] == "completed"
        fg2 = conn.execute(
            "SELECT * FROM finished_dispatches WHERE order_id = ?", (order_id,)
        ).fetchone()
        assert fg2["delivery_confirmed"] == 1 and fg2["status"] == "Delivered"
    finally:
        conn.close()
        os.unlink(db_path)


def test_delay_cascade_backup_resourcing_and_approval():
    db_path = _make_temp_db()
    conn = get_conn(db_path)
    try:
        # SHP-3001 belongs to ORD-1002 (VND-A, MAT-STEEL, due in 14d, prod 5d)
        # Delaying by 10d breaches deadline; VND-C has 3d lead for MAT-STEEL -> backup approval!
        sim = simulate_delay(conn, "SHP-3001", 10)
        assert sim["deadline_breached"] is True
        assert sim["cascade_approval"] is not None
        ap_id = sim["cascade_approval"]["id"]
        assert sim["cascade_approval"]["entity_type"] == "resource_order"

        # Before approval, old shipment MUST NOT be cancelled yet!
        old_sh = conn.execute("SELECT status FROM shipments WHERE id = 'SHP-3001'").fetchone()
        assert old_sh["status"] == "Delayed"

        # Approve re-sourcing -> old shipment & PO cancelled, replacement shipment & PO created
        decide_approval(conn, ap_id, "approve", decided_by="Ops Manager", note="Switch to Kovai Rapid")
        old_sh2 = conn.execute("SELECT status FROM shipments WHERE id = 'SHP-3001'").fetchone()
        assert old_sh2["status"] == "Cancelled"
        rep_ships = conn.execute(
            "SELECT * FROM shipments WHERE order_id = 'ORD-1002' AND is_replacement = 1"
        ).fetchall()
        assert len(rep_ships) == 1
        assert rep_ships[0]["vendor_id"] != "VND-A"
    finally:
        conn.close()
        os.unlink(db_path)


def test_vendor_change_recalculation_and_rejection():
    db_path = _make_temp_db()
    conn = get_conn(db_path)
    try:
        # Test Change Vendor on seeded APR-7001 (switch to VND-C)
        res = decide_approval(
            conn, "APR-7001", "change_vendor", decided_by="Admin", note="Faster delivery", alt_vendor_id="VND-C"
        )
        assert res["status"] == "approved"
        assert "Kovai Rapid" in res["decision_note"]

        # Test Rejection releases reserved stock
        due = (date.today() + timedelta(days=20)).isoformat()
        created = create_order(conn, "GEN-350", 12, due, delivery_place="Madurai")
        ap_id = created["approval"]["id"]
        oid = created["order"]["id"]
        decide_approval(conn, ap_id, "reject", decided_by="Admin", note="Budget hold")
        o = conn.execute("SELECT status FROM orders WHERE id = ?", (oid,)).fetchone()
        assert o["status"] == "rejected"
        res_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM order_reservations WHERE order_id = ?", (oid,)
        ).fetchone()["cnt"]
        assert res_cnt == 0
    finally:
        conn.close()
        os.unlink(db_path)


def test_finance_rules_agents_and_whatif():
    db_path = _make_temp_db()
    conn = get_conn(db_path)
    try:
        sweep = run_all_agents(conn)
        assert sweep["quotes_evaluated"] >= 20
        whatif = run_whatif_simulation(conn, delay_days=7, shortage_pct=30)
        assert whatif["extra_cost_rs"] > 0

        st = get_state(conn)
        assert st["finance_summary"]["duplicate_count"] >= 1
        assert st["finance_summary"]["overpriced_count"] >= 1
        assert st["finance_summary"]["overdue_count"] >= 1
        assert all("input_json" in l and "output_json" in l and "status" in l for l in st["agent_log"])
    finally:
        conn.close()
        os.unlink(db_path)


if __name__ == "__main__":
    test_complete_14_step_pump100_chennai_workflow()
    test_delay_cascade_backup_resourcing_and_approval()
    test_vendor_change_recalculation_and_rejection()
    test_finance_rules_agents_and_whatif()
    print("ALL COMPLETE WORKFLOW & DELAY CASCADE TESTS PASSED.")
