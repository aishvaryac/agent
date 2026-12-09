import sqlite3
import threading
import time
from typing import Any

from backend.agents.finance import audit_invoices
from backend.agents.inventory import forecast_material_burn_rate
from backend.db import get_conn, log_agent
from backend.monitoring import sync_sqlite_to_mongo

_monitor_lock = threading.Lock()
_monitor_started = False


def run_proactive_scan(conn: sqlite3.Connection) -> dict[str, Any]:
    """
    Autonomous proactive monitoring scan:
    - Detects aging (>30d) / anomalous invoices
    - Detects active orders approaching deadlines (slack_days <= 2)
    - Detects predictive inventory burn-rate stockout risks
    Deduplicates alerts within the current scan window so logs stay clean.
    """
    forecasts = forecast_material_burn_rate(conn)
    stockout_risks = [f for f in forecasts if f["stockout_risk"]]

    tight_orders = conn.execute(
        """
        SELECT id, product_id, due_date, slack_days, status
        FROM orders
        WHERE status NOT IN ('completed', 'rejected', 'dispatched')
          AND slack_days <= 2
        ORDER BY slack_days ASC
        """
    ).fetchall()

    fin = audit_invoices(conn, log_events=False)

    alerts_logged = 0
    with conn:
        if stockout_risks:
            top_codes = ", ".join(
                f"{r['material_code']} ({r['days_of_supply']}d DoS)" for r in stockout_risks[:4]
            )
            recent = conn.execute(
                """
                SELECT id FROM agent_log
                WHERE agent_name = 'Inventory Agent' AND action = 'PROACTIVE_BURN_ALERT'
                  AND message LIKE ?
                ORDER BY id DESC LIMIT 1
                """,
                (f"%{stockout_risks[0]['material_code']}%",),
            ).fetchone()
            if not recent:
                log_agent(
                    conn,
                    "Inventory Agent",
                    "PROACTIVE_BURN_ALERT",
                    f"Predictive burn-rate forecast flagged {len(stockout_risks)} material(s): {top_codes}.",
                    level="warning",
                    status="warning",
                    output_data={"risks": stockout_risks[:4]},
                )
                alerts_logged += 1

        if tight_orders:
            order_list = ", ".join(f"{o['id']} ({o['slack_days']}d slack)" for o in tight_orders[:4])
            recent_ops = conn.execute(
                """
                SELECT id FROM agent_log
                WHERE agent_name = 'Operations Agent' AND action = 'PROACTIVE_SLA_WATCH'
                  AND message LIKE ?
                ORDER BY id DESC LIMIT 1
                """,
                (f"%{tight_orders[0]['id']}%",),
            ).fetchone()
            if not recent_ops:
                log_agent(
                    conn,
                    "Operations Agent",
                    "PROACTIVE_SLA_WATCH",
                    f"Proactive SLA monitor: {len(tight_orders)} order(s) have <=2d slack ({order_list}).",
                    order_id=tight_orders[0]["id"],
                    level="warning",
                    status="warning",
                    output_data={"orders": [o["id"] for o in tight_orders]},
                )
                alerts_logged += 1

    try:
        sync_sqlite_to_mongo(conn)
    except Exception:
        pass

    return {
        "stockout_risk_count": len(stockout_risks),
        "tight_deadline_orders": [o["id"] for o in tight_orders],
        "finance_anomalies": fin["total_anomalies"],
        "alerts_logged": alerts_logged,
    }


def start_background_monitor(interval_sec: int = 45) -> None:
    global _monitor_started
    with _monitor_lock:
        if _monitor_started:
            return
        _monitor_started = True

    def _loop() -> None:
        while True:
            time.sleep(max(15, interval_sec))
            conn = None
            try:
                conn = get_conn()
                run_proactive_scan(conn)
            except Exception:
                pass
            finally:
                if conn is not None:
                    conn.close()

    t = threading.Thread(target=_loop, name="nexus-proactive-monitor", daemon=True)
    t.start()
