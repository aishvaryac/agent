import math
import sqlite3
from datetime import date
from typing import Any
from backend.db import log_agent


def evaluate_risk_level(total_amount: float, at_risk: bool = False) -> str:
    """
    Deterministic Risk Tier Rules:
    - Low: <= ₹50,000
    - Medium: ₹50,001 to ₹1,50,000
    - High: > ₹1,50,000
    Deadline risk escalates 1 tier (low -> medium, medium -> high).
    """
    if total_amount <= 50000:
        tier = "low"
    elif total_amount <= 150000:
        tier = "medium"
    else:
        tier = "high"

    if at_risk:
        if tier == "low":
            tier = "medium"
        elif tier == "medium":
            tier = "high"
    return tier


def audit_invoices(conn: sqlite3.Connection, log_events: bool = False) -> dict[str, Any]:
    """
    Finance Agent:
    - Detects duplicate invoices (matching invoice_no)
    - Detects invoices priced >15% above contract quotation (amount > expected_amount * 1.15)
    - Detects invoices unpaid for >30 days (due_date >30 days past or flagged overdue)
    - Calculates total pending payables, approved payments, and anomaly alerts
    """
    rows = conn.execute(
        """
        SELECT i.*, v.name AS vendor_name
        FROM invoices i
        LEFT JOIN vendors v ON v.id = i.vendor_id
        ORDER BY i.created_at DESC
        """
    ).fetchall()

    today = date.today()
    seen_inv_nos: dict[str, int] = {}
    ratios: list[float] = []
    for r in rows:
        seen_inv_nos[r["invoice_no"]] = seen_inv_nos.get(r["invoice_no"], 0) + 1
        exp_val = float(r["expected_amount"])
        if exp_val > 0:
            ratios.append(float(r["amount"]) / exp_val)

    mean_ratio = sum(ratios) / len(ratios) if ratios else 1.0
    std_ratio = (
        math.sqrt(sum((x - mean_ratio) ** 2 for x in ratios) / len(ratios))
        if len(ratios) > 1
        else 0.0
    )

    total_pending_payables = 0.0
    approved_payments = 0.0
    overdue_payments = 0.0
    duplicate_count = 0
    overpriced_count = 0
    overdue_count = 0
    statistical_outliers = 0

    for r in rows:
        amt = float(r["amount"])
        exp = float(r["expected_amount"])
        status = r["status"]
        anomaly_type = r["anomaly_type"]

        try:
            due_dt = date.fromisoformat(r["due_date"])
            days_past_due = (today - due_dt).days
        except ValueError:
            days_past_due = 0

        ratio = (amt / exp) if exp > 0 else 1.0
        z_score = round((ratio - mean_ratio) / std_ratio, 2) if std_ratio > 0.02 else 0.0
        if abs(z_score) >= 1.5:
            statistical_outliers += 1

        is_dup = seen_inv_nos.get(r["invoice_no"], 0) > 1 or anomaly_type == "duplicate"
        # Strict 15% contract quotation variance rule
        is_overpriced = (exp > 0 and amt > exp * 1.15) or anomaly_type == "overpriced"
        # Strict >30 days unpaid rule
        is_overdue = (
            status not in ("approved", "paid", "rejected") and days_past_due > 30
        ) or anomaly_type == "overdue"

        if is_dup:
            duplicate_count += 1
        if is_overpriced:
            overpriced_count += 1
        if is_overdue:
            overdue_count += 1
            overdue_payments += amt

        if status in ("pending", "on_hold"):
            total_pending_payables += amt
        elif status in ("approved", "paid"):
            approved_payments += amt

    total_anomalies = duplicate_count + overpriced_count + overdue_count
    summary = {
        "total_pending_payables": round(total_pending_payables, 2),
        "approved_payments": round(approved_payments, 2),
        "overdue_payments": round(overdue_payments, 2),
        "duplicate_count": duplicate_count,
        "overpriced_count": overpriced_count,
        "overdue_count": overdue_count,
        "statistical_outliers": statistical_outliers,
        "total_anomalies": total_anomalies,
    }

    if log_events:
        log_agent(
            conn,
            "Finance Agent",
            "INVOICE_AUDIT_SWEEP",
            f"Audited {len(rows)} invoices: pending payables ₹{total_pending_payables:,.0f}, "
            f"{duplicate_count} duplicate, {overpriced_count} overpriced (>15%), {overdue_count} unpaid >30d.",
            level="warning" if total_anomalies > 0 else "success",
            status="warning" if total_anomalies > 0 else "success",
            input_data={"invoice_count": len(rows)},
            output_data=summary,
        )

    return summary
