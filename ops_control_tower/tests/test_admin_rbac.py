import json
import os
import sys
import tempfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOWER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

from backend.mongo_db import reset_mongo_client_for_tests, seed_default_mongo_data
from backend.seed import seed_database


def _setup_isolated_env():
    fd, tmp_sqlite = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    os.environ["OPS_DB_PATH"] = tmp_sqlite
    seed_database(tmp_sqlite)

    test_mongo_db = "nexus_ops_enterprise_test"
    db = reset_mongo_client_for_tests("mongodb://127.0.0.1:27017/", test_mongo_db)
    for col in db.list_collection_names():
        db.drop_collection(col)
    seed_default_mongo_data(db)

    from app import app

    return app.test_client(), db, tmp_sqlite


def _login(client, username: str, password: str):
    res = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )
    data = json.loads(res.data.decode("utf-8"))
    return res.status_code, data


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_complete_admin_rbac_monitoring_and_workflows():
    client, db, tmp_sqlite = _setup_isolated_env()
    try:
        # 1. Admin login + verify no password_hash exposed + last login tracked
        code, admin_login = _login(client, "admin", "Admin@123")
        assert code == 200 and admin_login["ok"] is True
        admin_token = admin_login["token"]
        assert "password_hash" not in admin_login["user"]
        assert admin_login["user"]["role"] == "admin"
        assert admin_login["user"]["is_online"] is True
        assert admin_login["user"]["login_count"] == 1
        assert admin_login["user"]["last_login_date"] != ""
        assert admin_login["user"]["last_login_time"] != ""

        # Verify password stored as bcrypt hash in MongoDB
        raw_admin = db.users.find_one({"username": "admin"})
        assert raw_admin["password_hash"].startswith("$2b$")

        # 2. Employee login + login history tracking + logout tracking
        code, inv_login = _login(client, "inv_mgr", "Nexus@123")
        assert code == 200 and inv_login["user"]["department"] == "Inventory"
        inv_token = inv_login["token"]
        inv_id = inv_login["user"]["id"]

        # Logout tracking
        res_out = client.post("/api/auth/logout", headers=_auth_headers(inv_token))
        assert res_out.status_code == 200
        # Old token must be rejected after logout
        res_me_after = client.get("/api/auth/me", headers=_auth_headers(inv_token))
        assert res_me_after.status_code == 401

        # Re-login inventory manager for department tests
        code, inv_login2 = _login(client, "inv_mgr", "Nexus@123")
        assert code == 200 and inv_login2["user"]["login_count"] == 2
        inv_token = inv_login2["token"]

        # 3. Admin creates multiple employee accounts, edits, resets password, toggles status
        r_new1 = client.post(
            "/api/admin/users",
            headers=_auth_headers(admin_token),
            json={
                "username": "priya_proc",
                "name": "Priya Nair",
                "email": "priya@nexusops.ai",
                "password": "User@1234",
                "department": "Procurement",
                "role": "employee",
            },
        )
        assert r_new1.status_code == 201
        priya_id = json.loads(r_new1.data.decode("utf-8"))["user"]["id"]

        r_new2 = client.post(
            "/api/admin/users",
            headers=_auth_headers(admin_token),
            json={
                "username": "suresh_fin",
                "name": "Suresh Kumar",
                "email": "suresh@nexusops.ai",
                "password": "User@1234",
                "department": "Finance",
                "role": "employee",
            },
        )
        assert r_new2.status_code == 201
        suresh_id = json.loads(r_new2.data.decode("utf-8"))["user"]["id"]

        # Edit employee & reset password
        r_edit = client.put(
            f"/api/admin/users/{priya_id}",
            headers=_auth_headers(admin_token),
            json={"name": "Priya Nair-Updated", "department": "Procurement", "role": "manager"},
        )
        assert r_edit.status_code == 200
        assert json.loads(r_edit.data.decode("utf-8"))["user"]["role"] == "manager"

        r_pw = client.post(
            f"/api/admin/users/{suresh_id}/reset-password",
            headers=_auth_headers(admin_token),
            json={"password": "NewPass@99"},
        )
        assert r_pw.status_code == 200
        c_new, d_suresh = _login(client, "suresh_fin", "NewPass@99")
        assert c_new == 200
        suresh_token = d_suresh["token"]

        # Deactivate & block login
        r_deact = client.patch(
            f"/api/admin/users/{suresh_id}/status",
            headers=_auth_headers(admin_token),
            json={"status": "inactive"},
        )
        assert r_deact.status_code == 200
        c_blocked, _ = _login(client, "suresh_fin", "NewPass@99")
        assert c_blocked == 403

        # Re-activate for testing & verify delete safeguard on self
        client.patch(
            f"/api/admin/users/{suresh_id}/status",
            headers=_auth_headers(admin_token),
            json={"status": "active"},
        )
        r_self_del = client.delete(
            f"/api/admin/users/{admin_login['user']['id']}",
            headers=_auth_headers(admin_token),
        )
        assert r_self_del.status_code == 400

        # 4. Employees CANNOT access Admin routes or other departments' restricted features
        assert client.get("/api/admin/users", headers=_auth_headers(inv_token)).status_code == 403
        assert client.get("/api/admin/stats", headers=_auth_headers(inv_token)).status_code == 403
        assert client.get("/api/admin/login-history", headers=_auth_headers(inv_token)).status_code == 403
        assert client.post("/api/reset", headers=_auth_headers(inv_token)).status_code == 403
        assert (
            client.post(
                "/api/auth/register",
                headers=_auth_headers(inv_token),
                json={
                    "username": "hack_admin",
                    "name": "Hacker",
                    "email": "h@x.com",
                    "password": "Password123",
                    "department": "Executive",
                    "role": "admin",
                },
            ).status_code
            == 403
        )

        # Individual employee CAN access ALL 6 agents & full Control Tower state
        r_inv_state = client.get("/api/state", headers=_auth_headers(inv_token))
        inv_state = json.loads(r_inv_state.data.decode("utf-8"))
        assert len(inv_state["inventory"]) > 0
        assert len(inv_state["invoices"]) > 0
        assert len(inv_state["purchase_orders"]) > 0
        assert len(inv_state["shipments"]) > 0
        assert len(inv_state["orders"]) > 0

        # Employee can also access Operations tasks and create orders across the 6 agents
        assert (
            client.get("/api/departments/operations/tasks", headers=_auth_headers(inv_token)).status_code
            == 200
        )
        r_emp_order = client.post(
            "/api/orders",
            headers=_auth_headers(inv_token),
            json={
                "product_id": "VALVE-50",
                "qty": 5,
                "due_date": "2027-02-01",
                "delivery_place": "Madurai",
            },
        )
        assert r_emp_order.status_code == 201

        # Employee cannot read another employee's activity or tamper with audit logs
        assert (
            client.get(
                f"/api/activities/employee/{suresh_id}",
                headers=_auth_headers(inv_token),
            ).status_code
            == 403
        )
        assert (
            client.delete("/api/activities/123", headers=_auth_headers(inv_token)).status_code
            == 403
        )
        assert (
            client.get(
                f"/api/activities/employee/{inv_id}",
                headers=_auth_headers(inv_token),
            ).status_code
            == 200
        )

        # 5. Perform activities from different departments
        r_adj = client.post(
            "/api/departments/inventory/adjust",
            headers=_auth_headers(inv_token),
            json={"material_code": "MAT-STEEL", "delta_qty": 15, "reason": "Audit test"},
        )
        assert r_adj.status_code == 200

        _, proc_login = _login(client, "proc_mgr", "Nexus@123")
        proc_token = proc_login["token"]
        r_pr = client.post(
            "/api/departments/procurement/request",
            headers=_auth_headers(proc_token),
            json={
                "material_code": "MAT-STEEL",
                "vendor_id": "VND-C",
                "qty": 25,
                "amount": 11125,
                "note": "Urgent batch",
            },
        )
        assert r_pr.status_code == 201
        pr_approval_id = json.loads(r_pr.data.decode("utf-8"))["approval"]["id"]

        _, fin_login = _login(client, "fin_mgr", "Nexus@123")
        fin_token = fin_login["token"]
        r_pay = client.post(
            "/api/departments/finance/payment-request",
            headers=_auth_headers(fin_token),
            json={
                "vendor_name": "Bharat Forge Metals",
                "invoice_no": "INV-9988",
                "amount": 42000,
            },
        )
        assert r_pay.status_code == 201
        pay_approval_id = json.loads(r_pay.data.decode("utf-8"))["approval"]["id"]

        _, ops_login = _login(client, "ops_mgr", "Nexus@123")
        ops_token = ops_login["token"]
        r_task = client.post(
            "/api/departments/operations/tasks",
            headers=_auth_headers(ops_token),
            json={"title": "Calibrate test rig", "priority": "high"},
        )
        assert r_task.status_code == 201
        task_id = json.loads(r_task.data.decode("utf-8"))["task"]["id"]
        r_task_done = client.patch(
            f"/api/departments/operations/tasks/{task_id}",
            headers=_auth_headers(ops_token),
            json={"status": "completed"},
        )
        assert r_task_done.status_code == 200

        # Trigger AI agent sweep
        r_sweep = client.post("/api/agents/run", headers=_auth_headers(admin_token))
        assert r_sweep.status_code == 200

        # 6. Approval & rejection workflows across all 6 agents
        # Finance manager approves Finance payment request; Admin rejects Procurement request
        r_app = client.post(
            f"/api/approvals/{pay_approval_id}/approve",
            headers=_auth_headers(fin_token),
            json={"note": "Verified against GRN"},
        )
        assert r_app.status_code == 200
        app_data = json.loads(r_app.data.decode("utf-8"))["approval"]
        assert app_data["status"] == "approved"
        assert app_data["decided_at"] != ""

        r_rej = client.post(
            f"/api/approvals/{pr_approval_id}/reject",
            headers=_auth_headers(admin_token),
            json={"note": "Use existing stock"},
        )
        assert r_rej.status_code == 200
        assert json.loads(r_rej.data.decode("utf-8"))["approval"]["status"] == "rejected"

        # 7. Admin Monitoring Verification (Stats, Activities with filters, Login History, Agents)
        r_stats = client.get("/api/admin/stats", headers=_auth_headers(admin_token))
        stats = json.loads(r_stats.data.decode("utf-8"))["stats"]
        assert stats["total_employees"] >= 9
        assert stats["online_employees"] >= 4
        assert stats["total_activities"] >= 10

        r_acts_inv = client.get(
            "/api/admin/activities?department=Inventory&activity_type=inventory",
            headers=_auth_headers(admin_token),
        )
        inv_acts = json.loads(r_acts_inv.data.decode("utf-8"))["activities"]
        assert any(a["action_performed"] == "INVENTORY_STOCK_ADJUSTED" for a in inv_acts)

        r_hist = client.get("/api/admin/login-history", headers=_auth_headers(admin_token))
        hist = json.loads(r_hist.data.decode("utf-8"))["login_history"]
        assert any(h["username"] == "inv_mgr" and h["login_status"] == "Offline" for h in hist)

        r_ag = client.get("/api/admin/agent-activities", headers=_auth_headers(admin_token))
        ag_rows = json.loads(r_ag.data.decode("utf-8"))["agent_activities"]
        assert len(ag_rows) >= 5
    finally:
        for col in db.list_collection_names():
            db.drop_collection(col)
        if os.path.exists(tmp_sqlite):
            os.unlink(tmp_sqlite)
