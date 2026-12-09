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

from backend.mongo_db import reset_mongo_client_for_tests, seed_default_mongo_data
from backend.seed import seed_database


def _setup_test_app():
    fd, tmp_sqlite = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.environ["OPS_DB_PATH"] = tmp_sqlite
    seed_database(tmp_sqlite)

    db = reset_mongo_client_for_tests("mongodb://127.0.0.1:27017/", "nexus_ops_enterprise_test")
    for col in db.list_collection_names():
        db.drop_collection(col)
    seed_default_mongo_data(db)

    from app import app

    return app.test_client(), db, tmp_sqlite


def test_butterfly_effect_and_negotiation_engine_end_to_end():
    client, db, tmp_sqlite = _setup_test_app()
    try:
        r_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
        assert r_login.status_code == 200
        token = json.loads(r_login.data.decode("utf-8"))["token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Butterfly Effect AI across multiple shock types
        for sc_type, mag in (
            ("supplier_delay", 10),
            ("material_shortage", 40),
            ("demand_surge", 50),
            ("corridor_disruption", 7),
            ("price_spike", 25),
            ("line_outage", 5),
        ):
            r_bf = client.post(
                "/api/ai/butterfly-effect",
                headers=headers,
                json={"scenario_type": sc_type, "magnitude": mag, "secondary_shock_pct": 15},
            )
            assert r_bf.status_code == 200
            bf = json.loads(r_bf.data.decode("utf-8"))["butterfly"]
            assert len(bf["cascade_tiers"]) == 4
            assert len(bf["graph"]["nodes"]) == 7
            assert len(bf["graph"]["edges"]) >= 6
            assert bf["impact_summary"]["risk_tier"] in ("LOW", "MEDIUM", "HIGH", "CRITICAL")

        # 2. Multi-Agent Negotiation Engine
        r_neg = client.post(
            "/api/agents/negotiate",
            headers=headers,
            json={"material_code": "MAT-STEEL", "policy_preset": "deadline_crisis"},
        )
        assert r_neg.status_code == 200
        neg = json.loads(r_neg.data.decode("utf-8"))["negotiation"]
        assert len(neg["rounds"]) == 4
        assert len(neg["agent_stances"]) == 5
        assert neg["consensus_package"]["utility_score"] > 0

        r_list = client.get("/api/agents/negotiations", headers=headers)
        assert r_list.status_code == 200
        assert any(n["id"] == neg["id"] for n in json.loads(r_list.data.decode("utf-8"))["negotiations"])

        # Route negotiated plan to Human Approval Center (never auto-committed)
        r_apply = client.post(f"/api/agents/negotiations/{neg['id']}/apply", headers=headers)
        assert r_apply.status_code == 200
        ap_id = json.loads(r_apply.data.decode("utf-8"))["result"]["approval_id"]

        # Test request_changes then approve
        r_chg = client.post(
            f"/api/approvals/{ap_id}/decide",
            headers=headers,
            json={"decision": "request_changes", "note": "Verify lead time SLA"},
        )
        assert r_chg.status_code == 200
        assert json.loads(r_chg.data.decode("utf-8"))["approval"]["status"] == "changes_requested"

        r_ok = client.post(
            f"/api/approvals/{ap_id}/decide",
            headers=headers,
            json={"decision": "approve", "note": "SLA verified"},
        )
        assert r_ok.status_code == 200
        assert json.loads(r_ok.data.decode("utf-8"))["approval"]["status"] == "approved"

        # 3. Extended Department Workflows
        # Inventory Add
        r_add_mat = client.post(
            "/api/departments/inventory/add",
            headers=headers,
            json={"code": "MAT-SEAL", "name": "Ceramic Seal", "unit": "pcs", "on_hand": 60, "safety_stock": 20, "unit_cost": 400},
        )
        assert r_add_mat.status_code == 201

        # Procurement Add Quote
        r_quote = client.post(
            "/api/departments/procurement/quotes",
            headers=headers,
            json={"vendor_id": "VND-C", "material_code": "MAT-SEAL", "unit_price": 395, "lead_days": 3, "moq": 10},
        )
        assert r_quote.status_code == 201

        # Finance Invoice Audit Guardrail (>15% overpriced goes on_hold & blocks payment)
        due_str = (date.today() + timedelta(days=10)).isoformat()
        r_inv = client.post(
            "/api/departments/finance/invoices",
            headers=headers,
            json={
                "invoice_no": "INV-TEST-OVER-1",
                "vendor_id": "VND-A",
                "amount": 42000,
                "expected_amount": 30000,
                "due_date": due_str,
            },
        )
        assert r_inv.status_code == 201
        inv_data = json.loads(r_inv.data.decode("utf-8"))
        assert inv_data["anomaly_type"] == "overpriced"
        assert inv_data["status"] == "on_hold"

        r_pay_blocked = client.post(
            f"/api/departments/finance/invoices/{inv_data['invoice_id']}/pay",
            headers=headers,
        )
        assert r_pay_blocked.status_code == 400

        # Transport Shipment Creation & Reschedule
        r_ship = client.post(
            "/api/departments/transport/shipments",
            headers=headers,
            json={"order_id": "ORD-1002", "vendor_id": "VND-C", "weight_kg": 400, "lead_days": 3},
        )
        assert r_ship.status_code == 201
        shp_id = json.loads(r_ship.data.decode("utf-8"))["shipment_id"]

        new_eta = (date.today() + timedelta(days=6)).isoformat()
        r_resch = client.post(
            f"/api/shipments/{shp_id}/reschedule",
            headers=headers,
            json={"eta_date": new_eta},
        )
        assert r_resch.status_code == 200
        assert json.loads(r_resch.data.decode("utf-8"))["shipment"]["eta_date"] == new_eta

        # Admin Enterprise Stats
        r_stats = client.get("/api/admin/stats", headers=headers)
        assert r_stats.status_code == 200
        ent = json.loads(r_stats.data.decode("utf-8"))["stats"]["enterprise"]
        assert ent["total_orders"] >= 1
        assert ent["total_inventory_items"] >= 9
    finally:
        for col in db.list_collection_names():
            db.drop_collection(col)
        if os.path.exists(tmp_sqlite):
            os.unlink(tmp_sqlite)
