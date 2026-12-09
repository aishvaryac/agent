import sqlite3
from datetime import datetime
from typing import Any

from pymongo import DESCENDING

from backend.mongo_db import (
    format_date_time,
    get_mongo_db,
    serialize_doc,
    to_object_id,
)

AGENT_DEPARTMENT_MAP = {
    "Inventory Agent": "Inventory",
    "Procurement Agent": "Procurement",
    "Transport Agent": "Transport",
    "Finance Agent": "Finance",
    "Operations Agent": "Operations",
    "Orchestrator Agent": "Operations",
}

ENTITY_DEPARTMENT_MAP = {
    "purchase_order": "Procurement",
    "resource_order": "Procurement",
    "invoice": "Finance",
    "customer_notification": "Operations",
    "inventory_adjustment": "Inventory",
    "payment_request": "Finance",
}


def log_employee_activity(
    user_doc: dict[str, Any] | None,
    action_performed: str,
    description: str,
    activity_type: str = "general",
    related_record_id: str = "",
    action_status: str = "completed",
    department_override: str | None = None,
    source: str = "human",
    dedupe_key: str | None = None,
) -> dict[str, Any] | None:
    """
    Records an immutable server-timestamped ActivityLog entry in MongoDB.
    Uses dedupe_key when provided to avoid duplicate activity inserts on retries.
    """
    db = get_mongo_db()
    ts_str, date_str, time_str = format_date_time()

    if dedupe_key:
        existing = db.activity_logs.find_one({"dedupe_key": dedupe_key})
        if existing:
            return serialize_doc(existing)

    user_id = user_doc["_id"] if user_doc and "_id" in user_doc else None
    username = user_doc.get("username", "system") if user_doc else "system"
    employee_code = user_doc.get("employee_code", "SYS") if user_doc else "SYS"
    employee_name = user_doc.get("name", "System") if user_doc else "System"
    department = (
        department_override
        or (user_doc.get("department") if user_doc else None)
        or "Operations"
    )

    doc: dict[str, Any] = {
        "user_id": user_id,
        "username": username,
        "employee_id": employee_code,
        "employee_name": employee_name,
        "department": department,
        "action_performed": action_performed,
        "activity_type": activity_type,
        "description": description,
        "date": date_str,
        "time": time_str,
        "timestamp": ts_str,
        "related_record_id": str(related_record_id or ""),
        "action_status": action_status,
        "source": source,
    }
    if dedupe_key:
        doc["dedupe_key"] = dedupe_key

    res = db.activity_logs.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


def sync_sqlite_to_mongo(
    conn: sqlite3.Connection,
    actor_user: dict[str, Any] | None = None,
) -> None:
    """
    Mirrors SQLite approvals and AI agent logs into MongoDB `approvals` and `agent_activities`
    without duplicating existing records.
    """
    db = get_mongo_db()
    ts_str, _, _ = format_date_time()

    # 1. Sync approvals & prune stale SQLite-mirrored records after re-seed
    sqlite_approvals = conn.execute("SELECT * FROM approvals ORDER BY created_at DESC").fetchall()
    sqlite_approval_ids = [row["id"] for row in sqlite_approvals]
    db.approvals.delete_many(
        {"sqlite_approval_id": {"$type": "string", "$nin": sqlite_approval_ids}}
    )
    approval_status_by_order: dict[str, dict[str, Any]] = {}
    for row in sqlite_approvals:
        ap = dict(row)
        dept = ENTITY_DEPARTMENT_MAP.get(ap.get("entity_type", ""), "Operations")
        if ap.get("order_id"):
            approval_status_by_order[ap["order_id"]] = ap

        existing = db.approvals.find_one({"sqlite_approval_id": ap["id"]})
        if not existing:
            doc = {
                "sqlite_approval_id": ap["id"],
                "entity_type": ap["entity_type"],
                "entity_id": ap["entity_id"],
                "order_id": ap.get("order_id") or "",
                "title": ap["title"],
                "summary": ap["summary"],
                "amount": float(ap.get("amount") or 0),
                "risk_level": ap.get("risk_level") or "medium",
                "department": dept,
                "status": ap.get("status") or "pending",
                "requested_by_id": actor_user["_id"] if actor_user and "_id" in actor_user else None,
                "requested_by_username": actor_user.get("username", "system") if actor_user else "system",
                "decided_by_id": None,
                "decided_by": ap.get("decided_by") or "",
                "decision_note": ap.get("decision_note") or "",
                "created_at": ap.get("created_at") or ts_str,
                "decided_at": ap.get("decided_at") or "",
            }
            db.approvals.insert_one(doc)
        else:
            # Keep status & decision synced if decided via SQLite flow
            updates: dict[str, Any] = {
                "status": ap.get("status") or existing.get("status", "pending"),
                "decided_by": ap.get("decided_by") or existing.get("decided_by", ""),
                "decision_note": ap.get("decision_note") or existing.get("decision_note", ""),
                "decided_at": ap.get("decided_at") or existing.get("decided_at", ""),
            }
            if actor_user and ap.get("status") in ("approved", "rejected") and not existing.get("decided_by_id"):
                updates["decided_by_id"] = actor_user["_id"]
            db.approvals.update_one({"_id": existing["_id"]}, {"$set": updates})

    # 2. Sync agent_log -> agent_activities & prune stale mirrored logs
    valid_log_ids = [int(r["id"]) for r in conn.execute("SELECT id FROM agent_log").fetchall()]
    db.agent_activities.delete_many(
        {"sqlite_log_id": {"$exists": True, "$nin": valid_log_ids}}
    )
    agent_rows = conn.execute("SELECT * FROM agent_log ORDER BY id DESC LIMIT 100").fetchall()
    for row in agent_rows:
        log = dict(row)
        sqlite_log_id = int(log["id"])
        agent_name = log.get("agent_name", "Orchestrator Agent")
        dept = AGENT_DEPARTMENT_MAP.get(agent_name, "Operations")
        order_id = log.get("order_id") or ""
        linked_ap = approval_status_by_order.get(order_id)

        human_decision = "auto"
        decided_by = ""
        decided_at = ""
        if linked_ap:
            ap_status = linked_ap.get("status", "pending")
            if ap_status in ("pending", "approved", "rejected"):
                human_decision = ap_status
                decided_by = linked_ap.get("decided_by") or ""
                decided_at = linked_ap.get("decided_at") or ""

        exec_status = log.get("status") or "success"
        existing_act = db.agent_activities.find_one({"sqlite_log_id": sqlite_log_id})
        if not existing_act:
            db.agent_activities.insert_one(
                {
                    "sqlite_log_id": sqlite_log_id,
                    "agent_name": agent_name,
                    "department": dept,
                    "order_id": order_id,
                    "action": log.get("action", ""),
                    "recommendation": log.get("message", ""),
                    "execution_status": exec_status,
                    "human_decision": human_decision,
                    "decided_by": decided_by,
                    "decided_at": decided_at,
                    "related_record_id": order_id,
                    "timestamp": log.get("created_at") or ts_str,
                }
            )
        else:
            db.agent_activities.update_one(
                {"_id": existing_act["_id"]},
                {
                    "$set": {
                        "human_decision": human_decision,
                        "decided_by": decided_by,
                        "decided_at": decided_at,
                        "execution_status": exec_status,
                    }
                },
            )


def get_admin_overview_stats() -> dict[str, Any]:
    db = get_mongo_db()
    total_employees = db.users.count_documents({})
    active_employees = db.users.count_documents({"status": "active"})
    online_employees = db.users.count_documents({"is_online": True, "status": "active"})
    total_login_sessions = db.login_history.count_documents({})
    total_activities = db.activity_logs.count_documents({})
    completed_activities = db.activity_logs.count_documents({"action_status": "completed"})
    pending_approvals = db.approvals.count_documents({"status": "pending"})
    approved_count = db.approvals.count_documents({"status": "approved"})
    rejected_count = db.approvals.count_documents({"status": "rejected"})
    total_agent_runs = db.agent_activities.count_documents({})

    # Enrich with live SQLite enterprise operational telemetry
    enterprise_metrics: dict[str, Any] = {
        "total_orders": 0,
        "active_orders": 0,
        "total_inventory_items": 0,
        "stock_shortage_alerts": 0,
        "pending_procurement_requests": 0,
        "active_transport_deliveries": 0,
        "total_financial_expenses": 0.0,
        "pending_financial_approvals": 0,
        "delayed_workflows": 0,
        "total_ai_recommendations": total_agent_runs,
        "completed_automated_actions": 0,
        "agent_health_pct": 100.0,
        "department_health": {
            "Operations": 100,
            "Finance": 100,
            "Inventory": 100,
            "Procurement": 100,
            "Transport": 100,
        },
    }
    try:
        from backend.db import get_conn
        from backend.agents.inventory import compute_inventory_snapshot
        from backend.agents.finance import audit_invoices
        from backend.agents.ops import compute_capacity_schedule

        conn = get_conn()
        try:
            inv = compute_inventory_snapshot(conn)
            fin = audit_invoices(conn, log_events=False)
            cap = compute_capacity_schedule(conn)
            total_orders = conn.execute("SELECT COUNT(*) AS c FROM orders").fetchone()["c"]
            active_orders = conn.execute(
                "SELECT COUNT(*) AS c FROM orders WHERE status NOT IN ('completed', 'rejected')"
            ).fetchone()["c"]
            delayed_orders = conn.execute(
                "SELECT COUNT(*) AS c FROM orders WHERE status IN ('at_risk', 'needs_attention') OR slack_days < 0"
            ).fetchone()["c"]
            pending_pos = conn.execute(
                "SELECT COUNT(*) AS c FROM purchase_orders WHERE status = 'pending_approval'"
            ).fetchone()["c"]
            active_ships = conn.execute(
                "SELECT COUNT(*) AS c FROM shipments WHERE status IN ('Planned', 'Dispatched', 'In Transit', 'Delayed')"
            ).fetchone()["c"]
            delayed_ships = conn.execute(
                "SELECT COUNT(*) AS c FROM shipments WHERE status = 'Delayed' OR delay_days > 0"
            ).fetchone()["c"]
            total_exp = conn.execute(
                "SELECT COALESCE(SUM(amount), 0) AS s FROM invoices WHERE status != 'rejected'"
            ).fetchone()["s"]
            po_exp = conn.execute(
                "SELECT COALESCE(SUM(total_cost), 0) AS s FROM purchase_orders WHERE status IN ('approved', 'ordered', 'in_transit', 'received')"
            ).fetchone()["s"]
            auto_logs = conn.execute(
                "SELECT COUNT(*) AS c FROM agent_log WHERE status = 'success'"
            ).fetchone()["c"]
            err_logs = conn.execute(
                "SELECT COUNT(*) AS c FROM agent_log WHERE status = 'error'"
            ).fetchone()["c"]
            total_logs = conn.execute("SELECT COUNT(*) AS c FROM agent_log").fetchone()["c"]
            low_stock = sum(1 for m in inv if m["stock_status"] != "In Stock")
            fin_pending_aps = db.approvals.count_documents(
                {"status": "pending", "department": "Finance"}
            )
            proc_pending_aps = db.approvals.count_documents(
                {"status": "pending", "department": "Procurement"}
            )
            enterprise_metrics = {
                "total_orders": int(total_orders),
                "active_orders": int(active_orders),
                "total_inventory_items": len(inv),
                "stock_shortage_alerts": int(low_stock),
                "pending_procurement_requests": int(pending_pos + proc_pending_aps),
                "active_transport_deliveries": int(active_ships),
                "total_financial_expenses": round(float(total_exp or 0) + float(po_exp or 0), 2),
                "pending_financial_approvals": int(fin_pending_aps + fin.get("total_anomalies", 0)),
                "delayed_workflows": int(delayed_orders + delayed_ships),
                "total_ai_recommendations": int(total_logs),
                "completed_automated_actions": int(auto_logs),
                "agent_health_pct": round(max(85.0, 100.0 - (err_logs / max(1, total_logs)) * 100.0), 1),
                "department_health": {
                    "Operations": max(45, 100 - delayed_orders * 12 - len(cap.get("contention_orders", [])) * 8),
                    "Finance": max(40, 100 - fin.get("total_anomalies", 0) * 10 - fin.get("overdue_count", 0) * 6),
                    "Inventory": max(40, 100 - low_stock * 11),
                    "Procurement": max(50, 100 - (pending_pos + proc_pending_aps) * 9),
                    "Transport": max(45, 100 - delayed_ships * 14),
                },
            }
        finally:
            conn.close()
    except Exception:
        pass

    # Department breakdown for charts
    dept_pipeline = [
        {"$group": {"_id": "$department", "count": {"$sum": 1}}},
        {"$sort": {"count": DESCENDING}},
    ]
    dept_activities = [
        {"department": r["_id"] or "General", "count": r["count"]}
        for r in db.activity_logs.aggregate(dept_pipeline)
    ]

    emp_dept_pipeline = [
        {
            "$group": {
                "_id": "$department",
                "total": {"$sum": 1},
                "online": {"$sum": {"$cond": ["$is_online", 1, 0]}},
            }
        },
        {"$sort": {"_id": 1}},
    ]
    dept_headcount = [
        {"department": r["_id"] or "General", "total": r["total"], "online": r["online"]}
        for r in db.users.aggregate(emp_dept_pipeline)
    ]

    return {
        "total_employees": total_employees,
        "active_employees": active_employees,
        "online_employees": online_employees,
        "total_login_sessions": total_login_sessions,
        "total_activities": total_activities,
        "completed_activities": completed_activities,
        "pending_approvals": pending_approvals,
        "approved_count": approved_count,
        "rejected_count": rejected_count,
        "total_agent_runs": total_agent_runs,
        "dept_activities": dept_activities,
        "dept_headcount": dept_headcount,
        "enterprise": enterprise_metrics,
    }


def build_activity_query(params: dict[str, Any]) -> dict[str, Any]:
    query: dict[str, Any] = {}
    emp = str(params.get("employee", "")).strip()
    if emp:
        oid = to_object_id(emp)
        if oid:
            query["user_id"] = oid
        else:
            query["$or"] = [
                {"username": {"$regex": emp, "$options": "i"}},
                {"employee_name": {"$regex": emp, "$options": "i"}},
                {"employee_id": {"$regex": emp, "$options": "i"}},
            ]

    dept = str(params.get("department", "")).strip()
    if dept and dept.upper() != "ALL":
        query["department"] = dept

    act_type = str(params.get("activity_type", "")).strip()
    if act_type and act_type.upper() != "ALL":
        query["activity_type"] = act_type

    status = str(params.get("status", "")).strip()
    if status and status.upper() != "ALL":
        query["action_status"] = status

    start_date = str(params.get("start_date", "")).strip()
    end_date = str(params.get("end_date", "")).strip()
    if start_date or end_date:
        date_filter: dict[str, Any] = {}
        if start_date:
            date_filter["$gte"] = start_date
        if end_date:
            date_filter["$lte"] = end_date
        query["date"] = date_filter

    search = str(params.get("search", "")).strip()
    if search:
        regex_clause = [
            {"action_performed": {"$regex": search, "$options": "i"}},
            {"description": {"$regex": search, "$options": "i"}},
            {"related_record_id": {"$regex": search, "$options": "i"}},
            {"username": {"$regex": search, "$options": "i"}},
        ]
        if "$or" in query:
            query = {"$and": [query, {"$or": regex_clause}]}
        else:
            query["$or"] = regex_clause

    return query


def format_duration(seconds: Any) -> str:
    if seconds is None:
        return "Active"
    try:
        secs = max(0, int(seconds))
    except Exception:
        return "-"
    hrs, rem = divmod(secs, 3600)
    mins, s = divmod(rem, 60)
    if hrs > 0:
        return f"{hrs}h {mins}m {s}s"
    if mins > 0:
        return f"{mins}m {s}s"
    return f"{s}s"


def filter_state_by_role(state: dict[str, Any], user_doc: dict[str, Any]) -> dict[str, Any]:
    """
    Returns full 6-agent operational state to all authenticated active users
    so every individual employee can collaborate across all 6 agents while
    Admin-only monitoring/user-management endpoints remain strictly Admin-only.
    """
    return state
