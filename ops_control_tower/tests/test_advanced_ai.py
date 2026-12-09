import json
import os
import sys
import tempfile
from datetime import date, timedelta

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOWER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

from backend.agents.finance import audit_invoices
from backend.agents.inventory import forecast_material_burn_rate
from backend.agents.ops import compute_capacity_schedule
from backend.agents.procurement import _adaptive_weights, evaluate_split_sourcing, score_quote
from backend.agents.transport import plan_corridor_consolidation
from backend.db import get_conn
from backend.llm import answer_ops_query, generate_approval_decision_brief
from backend.mongo_db import reset_mongo_client_for_tests, seed_default_mongo_data
from backend.monitor_worker import run_proactive_scan
from backend.orchestrator import compute_roi_metrics, create_order, get_state
from backend.seed import seed_database


def _make_temp_db() -> str:
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    seed_database(path)
    return path


def test_neuro_symbolic_agents_and_debate_correlation():
    db_path = _make_temp_db()
    conn = get_conn(db_path)
    try:
        # 1. Inventory burn-rate forecasting
        forecasts = forecast_material_burn_rate(conn, horizon_days=14)
        assert len(forecasts) >= 6
        assert all("burn_rate_per_day" in f and "days_of_supply" in f for f in forecasts)

        # 2. Procurement urgency-adaptive weights + split sourcing
        w_urgent = _adaptive_weights(3)
        w_relaxed = _adaptive_weights(18)
        assert w_urgent[1] > w_relaxed[1], "Lead time weight should rise when deadline slack is tight"
        assert score_quote(500.0, 400.0, 2, 4, 0.95) < score_quote(450.0, 400.0, 11, 4, 0.90)

        split = evaluate_split_sourcing(
            [
                {"vendor_id": "VND-C", "vendor_name": "FastVendor", "unit_price": 600.0, "lead_days": 2, "moq": 5, "meets_deadline": True},
                {"vendor_id": "VND-D", "vendor_name": "CheapVendor", "unit_price": 320.0, "lead_days": 11, "moq": 10, "meets_deadline": False},
            ],
            shortage_qty=60,
            days_left=5,
        )
        assert split is not None and split["savings_vs_single_fast"] > 0

        # 3. Transport regional corridor milk-run consolidation
        consol = plan_corridor_consolidation(
            [
                {"id": "SHP-1", "vendor_id": "VND-A", "status": "In Transit", "total_weight_kg": 850, "distance_km": 410, "freight_cost": 12405},
                {"id": "SHP-2", "vendor_id": "VND-C", "status": "Planned", "total_weight_kg": 650, "distance_km": 180, "freight_cost": 7365},
            ]
        )
        assert len(consol["consolidated_groups"]) >= 1
        assert consol["total_freight_saved_rs"] > 0
        assert consol["total_co2_saved_kg"] > 0

        # 4. Finance Z-score outlier audit + Operations finite capacity queue
        fin = audit_invoices(conn, log_events=False)
        assert "statistical_outliers" in fin

        due = (date.today() + timedelta(days=20)).isoformat()
        res = create_order(conn, "PUMP-100", 50, due, delivery_place="Chennai", idempotency_key="adv-debate-1")
        oid = res["order"]["id"]

        # Verify ALL 6 agents logged correlated activity for this order
        agents_for_order = {
            r["agent_name"]
            for r in conn.execute("SELECT DISTINCT agent_name FROM agent_log WHERE order_id = ?", (oid,)).fetchall()
        }
        assert agents_for_order == {
            "Orchestrator Agent",
            "Inventory Agent",
            "Procurement Agent",
            "Transport Agent",
            "Finance Agent",
            "Operations Agent",
        }
        debate_row = conn.execute(
            "SELECT * FROM agent_log WHERE order_id = ? AND action = 'AGENT_DEBATE_RESOLVED'",
            (oid,),
        ).fetchone()
        assert debate_row is not None

        cap = compute_capacity_schedule(conn, max_lines=2)
        assert cap["max_concurrent_lines"] == 2
        assert cap["queued_orders"] >= 1

        # 5. Proactive background scan + ROI metrics + offline LLM fallback
        scan = run_proactive_scan(conn)
        assert "stockout_risk_count" in scan and "finance_anomalies" in scan

        roi = compute_roi_metrics(conn)
        assert roi["estimated_cost_saved_rs"] >= 0
        assert "projected_on_time_sla_pct" in roi

        state_snap = get_state(conn)
        assert "inventory_forecast" in state_snap
        assert "corridor_consolidation" in state_snap
        assert "capacity_schedule" in state_snap
        assert "roi_metrics" in state_snap

        old_key = os.environ.pop("GEMINI_API_KEY", None)
        try:
            brief = generate_approval_decision_brief(
                {
                    "order_id": "ORD-TEST",
                    "recommended_vendor": "Lakshmi Precision Alloys",
                    "total_exposure": 94500,
                    "slack_days": 4,
                    "confidence_score": 85,
                    "escalation_reason": "Policy Escalation Matrix",
                }
            )
            assert brief["mode"] == "deterministic"
            assert "Lakshmi Precision Alloys" in brief["headline"]
            assert "Lakshmi Precision Alloys" in brief["rationale"]
            qa = answer_ops_query("What is our shortage and anomaly status?", state_snap, {})
            assert qa["mode"] == "deterministic"
            assert "Inventory Alert Summary" in qa["answer"]
        finally:
            if old_key is not None:
                os.environ["GEMINI_API_KEY"] = old_key
    finally:
        conn.close()
        if os.path.exists(db_path):
            os.remove(db_path)


def test_http_ai_copilot_roi_proactive_scan_and_login_lockout():
    fd, tmp_sqlite = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.environ["OPS_DB_PATH"] = tmp_sqlite
    seed_database(tmp_sqlite)

    db = reset_mongo_client_for_tests("mongodb://127.0.0.1:27017/", "nexus_ops_enterprise_test")
    for col in db.list_collection_names():
        db.drop_collection(col)
    seed_default_mongo_data(db)

    from app import app

    client = app.test_client()
    try:
        # 1. Login as admin
        r_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
        assert r_login.status_code == 200
        token = json.loads(r_login.data.decode("utf-8"))["token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 2. Check /api/metrics/roi, /api/agents/proactive-scan, /api/ai/ask, and /api/reset sync
        r_roi = client.get("/api/metrics/roi", headers=headers)
        assert r_roi.status_code == 200 and json.loads(r_roi.data.decode("utf-8"))["ok"] is True

        r_scan = client.post("/api/agents/proactive-scan", headers=headers)
        assert r_scan.status_code == 200 and "scan" in json.loads(r_scan.data.decode("utf-8"))

        r_ask = client.post("/api/ai/ask", headers=headers, json={"question": "Summarize pending approvals and shortages"})
        assert r_ask.status_code == 200
        ask_data = json.loads(r_ask.data.decode("utf-8"))
        assert ask_data["ok"] is True and len(ask_data["answer"]) > 10

        r_reset = client.post("/api/reset", headers=headers)
        assert r_reset.status_code == 200 and json.loads(r_reset.data.decode("utf-8"))["ok"] is True

        # 3. Verify 5 failed logins trigger HTTP 429 lockout
        for _ in range(4):
            r_fail = client.post("/api/auth/login", json={"username": "inv_mgr", "password": "WrongPassword"})
            assert r_fail.status_code == 401
        r_lock = client.post("/api/auth/login", json={"username": "inv_mgr", "password": "WrongPassword"})
        assert r_lock.status_code == 429
    finally:
        for col in db.list_collection_names():
            db.drop_collection(col)
        if os.path.exists(tmp_sqlite):
            os.remove(tmp_sqlite)


def test_conveyor_module_end_to_end_and_approval_cross_sync():
    fd, tmp_sqlite = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.environ["OPS_DB_PATH"] = tmp_sqlite
    seed_database(tmp_sqlite)

    db = reset_mongo_client_for_tests("mongodb://127.0.0.1:27017/", "nexus_ops_enterprise_test")
    for col in db.list_collection_names():
        db.drop_collection(col)
    seed_default_mongo_data(db)

    from app import app

    client = app.test_client()
    try:
        r_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
        token = json.loads(r_login.data.decode("utf-8"))["token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Place Automated Conveyor Module (CONV-400) order via HTTP
        due = (date.today() + timedelta(days=20)).isoformat()
        r_ord = client.post(
            "/api/orders",
            headers=headers,
            json={
                "product_id": "CONV-400",
                "qty": 25,
                "due_date": due,
                "delivery_place": "Chennai",
                "customer_name": "Conveyor Dynamics Ltd",
            },
        )
        assert r_ord.status_code == 201
        ord_data = json.loads(r_ord.data.decode("utf-8"))
        order_id = ord_data["result"]["order"]["id"]
        ap_id = ord_data["result"]["approval"]["id"]

        # Verify Mongo mirror exists and approve via Mongo ObjectId using /decide endpoint
        mongo_ap = db.approvals.find_one({"sqlite_approval_id": ap_id})
        assert mongo_ap is not None
        mongo_id_str = str(mongo_ap["_id"])

        r_decide = client.post(
            f"/api/approvals/{mongo_id_str}/decide",
            headers=headers,
            json={"decision": "approve", "note": "Approved CONV-400 via Mongo mirror ID"},
        )
        assert r_decide.status_code == 200
        dec_state = json.loads(r_decide.data.decode("utf-8"))["state"]

        # Arrive shipments -> Complete Production -> QA -> Dispatch -> Confirm Delivery
        ships = [s for s in dec_state["shipments"] if s["order_id"] == order_id and s["status"] != "Cancelled"]
        assert len(ships) >= 1
        for s in ships:
            r_sh = client.post(
                f"/api/shipments/{s['id']}/status",
                headers=headers,
                json={"status": "Arrived"},
            )
            assert r_sh.status_code == 200

        for step_action in ("complete_production", "quality_check", "dispatch_order", "confirm_delivery"):
            r_adv = client.post(
                f"/api/orders/{order_id}/advance",
                headers=headers,
                json={"action": step_action},
            )
            assert r_adv.status_code == 200
        final_order = next(o for o in json.loads(r_adv.data.decode("utf-8"))["state"]["orders"] if o["id"] == order_id)
        assert final_order["status"] == "completed"

        # 2. Re-seed SQLite directly and verify sync_sqlite_to_mongo prunes stale mirrored approvals
        seed_database(tmp_sqlite)
        r_state = client.get("/api/state", headers=headers)
        assert r_state.status_code == 200
        assert db.approvals.find_one({"sqlite_approval_id": ap_id}) is None
    finally:
        for col in db.list_collection_names():
            db.drop_collection(col)
        if os.path.exists(tmp_sqlite):
            os.remove(tmp_sqlite)
