import sqlite3
from datetime import date, timedelta
from typing import Any
from backend.db import log_agent, utc_now_iso


MAX_CONCURRENT_LINES = 2


def compute_capacity_schedule(
    conn: sqlite3.Connection, max_lines: int = MAX_CONCURRENT_LINES
) -> dict[str, Any]:
    """
    Models finite factory floor capacity (max N concurrent production lines),
    prioritized by Earliest Due Date (EDD). Detects line contention & queue wait days.
    """
    active = conn.execute(
        """
        SELECT o.id, o.due_date, o.status, p.production_days
        FROM orders o
        JOIN products p ON p.id = o.product_id
        WHERE o.status IN ('in_production', 'procurement_approved', 'in_transit', 'pending_approval', 'at_risk')
        ORDER BY o.due_date ASC
        """
    ).fetchall()

    today = date.today()
    line_free_dates = [today for _ in range(max(1, max_lines))]
    queue_map: dict[str, dict[str, Any]] = {}
    contention_orders: list[str] = []

    for r in active:
        # Assign to earliest available production line
        earliest_idx = min(range(len(line_free_dates)), key=lambda idx: line_free_dates[idx])
        assigned_start = line_free_dates[earliest_idx]
        pdays = int(r["production_days"] or 4)
        finish_dt = assigned_start + timedelta(days=pdays)
        line_free_dates[earliest_idx] = finish_dt
        wait_days = max(0, (assigned_start - today).days)
        due_dt = date.fromisoformat(r["due_date"])
        projected_slack = (due_dt - finish_dt).days
        if wait_days > 0:
            contention_orders.append(r["id"])
        queue_map[r["id"]] = {
            "line_no": earliest_idx + 1,
            "queue_wait_days": wait_days,
            "capacity_finish_date": finish_dt.isoformat(),
            "projected_slack": projected_slack,
        }

    return {
        "max_concurrent_lines": max_lines,
        "queued_orders": len(active),
        "contention_orders": contention_orders,
        "schedule_by_order": queue_map,
    }


def compute_stage_index(order_status: str, has_po: bool, shipment_status: str | None) -> int:
    """
    Returns 1-based active stage index (1..7) for the 7-stage manufacturing workflow.
    """
    if order_status in ("dispatched", "completed"):
        return 7
    if order_status in ("in_production", "production_completed", "quality_checked"):
        return 6
    if order_status in ("in_transit", "procurement_approved", "at_risk"):
        if shipment_status == "Arrived":
            return 6
        return 5
    if order_status in ("pending_approval", "rejected", "needs_attention"):
        return 4
    if has_po:
        return 3
    return 2


def schedule_production(
    conn: sqlite3.Connection,
    order_id: str,
    start_date: date | None = None,
) -> dict[str, Any]:
    """
    Operations Agent:
    Calculates production start, expected completion date based on product's configured
    production_days, slack against customer deadline, and detects production delays.
    """
    order = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    prod = conn.execute(
        "SELECT name, production_days FROM products WHERE id = ?", (order["product_id"],)
    ).fetchone()

    pdays = int(prod["production_days"]) if prod else 4
    start_dt = start_date or date.today()
    expected_completion = start_dt + timedelta(days=pdays)
    due_dt = date.fromisoformat(order["due_date"])
    slack_days = (due_dt - expected_completion).days
    delayed = slack_days < 0

    conn.execute(
        """
        UPDATE orders
        SET status = 'in_production',
            production_start_date = ?,
            expected_completion_date = ?,
            production_progress = 35,
            slack_days = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (
            start_dt.isoformat(),
            expected_completion.isoformat(),
            slack_days,
            utc_now_iso(),
            order_id,
        ),
    )

    log_agent(
        conn,
        "Operations Agent",
        "PRODUCTION_SCHEDULED",
        f"Started production for {order_id} ({prod['name']}, {pdays}d duration): "
        f"expected completion {expected_completion.isoformat()}, slack {slack_days:+d}d vs due {order['due_date']}.",
        order_id=order_id,
        level="warning" if delayed else "success",
        status="warning" if delayed else "success",
        input_data={"order_id": order_id, "production_days": pdays, "due_date": order["due_date"]},
        output_data={
            "production_start_date": start_dt.isoformat(),
            "expected_completion_date": expected_completion.isoformat(),
            "slack_days": slack_days,
            "delayed": delayed,
        },
    )

    return {
        "production_start_date": start_dt.isoformat(),
        "expected_completion_date": expected_completion.isoformat(),
        "production_days": pdays,
        "slack_days": slack_days,
        "delayed": delayed,
    }


def run_ops_health_check(conn: sqlite3.Connection) -> dict[str, Any]:
    active_orders = conn.execute(
        "SELECT id, status, due_date, slack_days FROM orders WHERE status NOT IN ('completed', 'rejected')"
    ).fetchall()
    at_risk = [o["id"] for o in active_orders if o["status"] in ("at_risk", "needs_attention")]
    in_prod = [
        o["id"]
        for o in active_orders
        if o["status"] in ("in_production", "production_completed", "quality_checked")
    ]
    cap = compute_capacity_schedule(conn)

    log_agent(
        conn,
        "Operations Agent",
        "WORKFLOW_HEALTH_SCAN",
        f"Tracked {len(active_orders)} active manufacturing orders across {cap['max_concurrent_lines']} floor lines: "
        f"{len(in_prod)} in production/QA, {len(at_risk)} at risk, {len(cap['contention_orders'])} queued for line capacity.",
        level="warning" if (at_risk or cap["contention_orders"]) else "success",
        status="warning" if at_risk else "success",
        output_data={
            "active_count": len(active_orders),
            "in_production": len(in_prod),
            "at_risk_orders": at_risk,
            "capacity_contention": cap["contention_orders"],
        },
    )
    return {
        "active_count": len(active_orders),
        "in_production": len(in_prod),
        "at_risk_orders": at_risk,
        "capacity_contention": cap["contention_orders"],
    }
