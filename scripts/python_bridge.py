import json
import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWER_DIR = os.path.join(ROOT_DIR, "ops_control_tower")
sys.path.insert(0, TOWER_DIR)

from backend.db import DEFAULT_DB_PATH, get_conn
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


def ensure_db() -> None:
    if not os.path.exists(DEFAULT_DB_PATH):
        seed_database(DEFAULT_DB_PATH)


def main() -> None:
    raw = sys.stdin.read().strip()
    req = json.loads(raw) if raw else {}
    action = req.get("action", "state")
    payload = req.get("payload") or {}

    if action == "reset":
        seed_database(DEFAULT_DB_PATH)
        conn = get_conn()
        try:
            print(json.dumps({"ok": True, "state": get_state(conn)}))
        finally:
            conn.close()
        return

    ensure_db()
    conn = get_conn()
    try:
        if action == "state":
            print(json.dumps({"ok": True, "state": get_state(conn)}))
        elif action == "create_order":
            res = create_order(
                conn,
                product_id=payload.get("product_id", ""),
                qty=payload.get("qty"),
                due_date_str=payload.get("due_date", ""),
                delivery_place=payload.get("delivery_place"),
                customer_name=payload.get("customer_name", "Apex Industrial Corp"),
                idempotency_key=payload.get("idempotency_key"),
            )
            print(json.dumps({"ok": True, "result": res, "state": get_state(conn)}))
        elif action == "advance_order":
            res = advance_order_stage(
                conn,
                order_id=payload.get("order_id", ""),
                action=payload.get("stage_action", ""),
            )
            print(json.dumps({"ok": True, "order": res, "state": get_state(conn)}))
        elif action == "decide_approval":
            res = decide_approval(
                conn,
                approval_id=payload.get("approval_id", ""),
                decision=payload.get("decision", ""),
                decided_by=payload.get("decided_by", "Operations Manager"),
                note=payload.get("note", ""),
                alt_vendor_id=payload.get("alt_vendor_id"),
            )
            print(json.dumps({"ok": True, "approval": res, "state": get_state(conn)}))
        elif action == "shipment_status":
            res = update_shipment_status(
                conn,
                shipment_id=payload.get("shipment_id", ""),
                new_status=payload.get("status", ""),
            )
            print(json.dumps({"ok": True, "shipment": res, "state": get_state(conn)}))
        elif action == "simulate_delay":
            res = simulate_delay(
                conn,
                shipment_id=payload.get("shipment_id", ""),
                delay_days=payload.get("delay_days", 10),
            )
            print(json.dumps({"ok": True, "simulation": res, "state": get_state(conn)}))
        elif action == "simulate_whatif":
            res = run_whatif_simulation(
                conn,
                delay_days=payload.get("delay_days", 5),
                shortage_pct=payload.get("shortage_pct", 20),
            )
            print(json.dumps({"ok": True, "simulation": res, "state": get_state(conn)}))
        elif action == "run_agents":
            res = run_all_agents(conn)
            print(json.dumps({"ok": True, "sweep": res, "state": get_state(conn)}))
        else:
            print(json.dumps({"ok": False, "status": 400, "error": f"Unknown bridge action: {action}"}))
    except ValidationError as exc:
        print(json.dumps({"ok": False, "status": 400, "error": str(exc)}))
    except Exception as exc:
        print(json.dumps({"ok": False, "status": 500, "error": str(exc)}))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
