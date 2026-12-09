import json
import os
import sys
from datetime import date, timedelta

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWER_DIR = os.path.join(ROOT_DIR, "ops_control_tower")
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

from backend.db import DEFAULT_DB_PATH, get_conn
from backend.monitor_worker import run_proactive_scan
from backend.orchestrator import (
    advance_order_stage,
    compute_roi_metrics,
    create_order,
    decide_approval,
    get_state,
    run_all_agents,
    simulate_delay,
    update_shipment_status,
)
from backend.seed import seed_database


def main() -> None:
    print("=== NEXUS OPS Reproducible End-to-End Multi-Agent Demonstration ===")
    seed_database(DEFAULT_DB_PATH)
    conn = get_conn(DEFAULT_DB_PATH)
    try:
        due = (date.today() + timedelta(days=21)).isoformat()
        print("\n[1] Creating Customer Order: 50 x PUMP-100 -> Chennai (due", due, ")")
        created = create_order(
            conn,
            product_id="PUMP-100",
            qty=50,
            due_date_str=due,
            delivery_place="Chennai",
            customer_name="Southern Agro Systems",
            idempotency_key="demo-pump-50",
        )
        order_id = created["order"]["id"]
        print(f"    Order ID: {order_id} | Status: {created['order']['status']} | Risk: {created['order']['risk_level']}")
        print(f"    BOM lines evaluated: {len(created['bom'])} | POs drafted: {len(created['purchase_orders'])}")

        ap = created["approval"]
        print(f"\n[2] Human Approval Gate: {ap['id']} (Amount: INR {ap['amount']:,.2f})")
        decide_approval(conn, ap["id"], "approve", decided_by="Operations Manager", note="Approved in reproducible demo")

        ships = conn.execute(
            "SELECT id, vendor_id, eta_date FROM shipments WHERE order_id = ? AND status != 'Cancelled'",
            (order_id,),
        ).fetchall()
        print(f"    Vendor-grouped shipments created: {[s['id'] for s in ships]}")

        print("\n[3] Receiving all materials -> Production -> QA -> Dispatch -> Delivery")
        for sh in ships:
            update_shipment_status(conn, sh["id"], "Arrived")
        advance_order_stage(conn, order_id, "complete_production")
        advance_order_stage(conn, order_id, "quality_check")
        advance_order_stage(conn, order_id, "dispatch_order")
        done_order = advance_order_stage(conn, order_id, "confirm_delivery")
        print(f"    Final Order Status: {done_order['status']} (Progress: {done_order['production_progress']}%)")

        print("\n[4] Simulating +10d supplier delay cascade on SHP-3001 (ORD-1002)")
        sim = simulate_delay(conn, "SHP-3001", 10)
        print(f"    Deadline breached: {sim['deadline_breached']} | Cascade Approval: {sim['cascade_approval']['id']}")
        decide_approval(conn, sim["cascade_approval"]["id"], "approve", decided_by="Admin", note="Backup vendor switch")

        print("\n[5] Running 6-Agent Sweep + Proactive Monitor Scan")
        sweep = run_all_agents(conn)
        scan = run_proactive_scan(conn)
        roi = compute_roi_metrics(conn)
        st = get_state(conn)

        print("    Sweep Summary:", json.dumps(sweep))
        print("    Proactive Scan:", json.dumps(scan))
        print("    Quantitative ROI:", json.dumps(roi, indent=2))
        print(f"    Executive Narrative ({st['ai_summary']['mode']}): {st['ai_summary']['text']}")

        # Reconcile MongoDB mirror collections if MongoDB is available
        try:
            from backend.mongo_db import get_mongo_db, reset_synced_mongo_collections
            from backend.monitoring import sync_sqlite_to_mongo

            reset_synced_mongo_collections(get_mongo_db())
            sync_sqlite_to_mongo(conn)
            print("\n[6] Synchronized MongoDB mirror collections cleanly.")
        except Exception:
            pass
    finally:
        conn.close()


if __name__ == "__main__":
    main()
