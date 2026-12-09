import json
import sqlite3
import uuid
from datetime import date, timedelta
from typing import Any

from backend.agents.finance import audit_invoices, evaluate_risk_level
from backend.agents.inventory import compute_inventory_snapshot, forecast_material_burn_rate
from backend.agents.ops import compute_capacity_schedule
from backend.agents.procurement import compute_quotes_matrix
from backend.agents.transport import plan_corridor_consolidation
from backend.db import log_agent, utc_now_iso
from backend.nexos import generate

SCENARIO_LABELS = {
    "supplier_delay": "Supplier Lead-Time Delay Shock",
    "material_shortage": "Raw Material Stock Disruption",
    "demand_surge": "Customer Demand Volume Surge",
    "corridor_disruption": "Transport Corridor & Fuel Shock",
    "price_spike": "Supplier Material Price Inflation",
    "line_outage": "Factory Production Line Outage",
}


def run_butterfly_effect(
    conn: sqlite3.Connection,
    scenario_type: str = "supplier_delay",
    magnitude: float = 7,
    target_id: str | None = None,
    secondary_shock_pct: float = 15,
) -> dict[str, Any]:
    """
    Enterprise Butterfly Effect AI Engine:
    Traces multi-order cascading ripple effects (Tier 1 -> Tier 2 -> Tier 3 -> Tier 4)
    across Inventory, Procurement, Transport, Operations, Finance, and Customer SLAs
    using live SQLite operational telemetry.
    """
    clean_type = (scenario_type or "supplier_delay").strip().lower()
    if clean_type not in SCENARIO_LABELS:
        clean_type = "supplier_delay"

    try:
        mag = max(1.0, min(200.0, float(magnitude)))
    except (TypeError, ValueError):
        mag = 7.0
    try:
        sec_pct = max(0.0, min(100.0, float(secondary_shock_pct)))
    except (TypeError, ValueError):
        sec_pct = 15.0

    clean_target = (target_id or "").strip() or None
    today = date.today()

    inventory = compute_inventory_snapshot(conn)
    forecasts = forecast_material_burn_rate(conn)
    forecast_by_code = {f["material_code"]: f for f in forecasts}
    quotes = compute_quotes_matrix(conn)
    fin_summary = audit_invoices(conn, log_events=False)
    cap_schedule = compute_capacity_schedule(conn)

    active_orders = [
        dict(r)
        for r in conn.execute(
            """
            SELECT o.*, p.name AS product_name, p.unit_price, p.production_days
            FROM orders o
            JOIN products p ON p.id = o.product_id
            WHERE o.status NOT IN ('completed', 'rejected')
            ORDER BY o.due_date ASC
            """
        ).fetchall()
    ]
    bom_rows = [
        dict(r)
        for r in conn.execute(
            "SELECT product_id, material_code, qty_per_unit FROM bom"
        ).fetchall()
    ]
    bom_by_prod: dict[str, list[dict[str, Any]]] = {}
    for b in bom_rows:
        bom_by_prod.setdefault(b["product_id"], []).append(b)

    active_ships = [
        dict(r)
        for r in conn.execute(
            """
            SELECT s.*, v.name AS vendor_name
            FROM shipments s
            JOIN vendors v ON v.id = s.vendor_id
            WHERE s.status != 'Cancelled'
            """
        ).fetchall()
    ]
    consol = plan_corridor_consolidation(active_ships)

    # Best backup quote per material
    best_quote_by_mat: dict[str, dict[str, Any]] = {}
    for q in quotes:
        code = q["material_code"]
        if code not in best_quote_by_mat:
            best_quote_by_mat[code] = q

    # ------------------------------------------------------------------
    # TIER 1 & TIER 2: Compute Material & Shipment Direct Shocks
    # ------------------------------------------------------------------
    stock_reduction_ratio = 0.0
    demand_mult = 1.0
    delay_days_shock = 0
    price_inflation_pct = 0.0
    line_downtime_days = 0
    freight_surcharge_pct = 0.0

    if clean_type == "supplier_delay":
        delay_days_shock = int(round(min(45.0, mag)))
        stock_reduction_ratio = round(sec_pct / 100.0, 3)
    elif clean_type == "material_shortage":
        stock_reduction_ratio = round(min(0.95, mag / 100.0), 3)
        delay_days_shock = max(2, int(round(mag / 10.0)))
    elif clean_type == "demand_surge":
        demand_mult = round(1.0 + mag / 100.0, 2)
        stock_reduction_ratio = round(min(0.6, (mag / 100.0) * 0.45), 3)
    elif clean_type == "corridor_disruption":
        delay_days_shock = int(round(min(30.0, mag)))
        freight_surcharge_pct = round(max(12.0, sec_pct), 1)
    elif clean_type == "price_spike":
        price_inflation_pct = round(mag, 1)
        freight_surcharge_pct = round(sec_pct * 0.5, 1)
    elif clean_type == "line_outage":
        line_downtime_days = int(round(min(30.0, mag)))
        delay_days_shock = line_downtime_days

    affected_materials: list[dict[str, Any]] = []
    extra_procurement_cost = 0.0
    mat_shortage_map: dict[str, int] = {}

    for m in inventory:
        code = m["code"]
        is_target_mat = clean_target is None or clean_target == code
        eff_ratio = stock_reduction_ratio if is_target_mat else stock_reduction_ratio * 0.25
        post_avail = max(0, int(round(m["available"] * (1.0 - eff_ratio))))
        inflated_req = int(round(m["required_qty"] * (demand_mult if is_target_mat else 1.0)))
        shortage_gap = max(0, max(m["safety_stock"], inflated_req) - post_avail)

        quote = best_quote_by_mat.get(code)
        unit_price = float(quote["unit_price"]) if quote else float(m["unit_cost"])
        inflated_price = unit_price * (1.0 + (price_inflation_pct / 100.0 if is_target_mat else 0.0))
        reorder_qty = max(shortage_gap, int(quote["moq"]) if quote and shortage_gap > 0 else 0)
        reorder_cost = round(reorder_qty * inflated_price, 2)

        if shortage_gap > 0 or (clean_type == "price_spike" and is_target_mat):
            if clean_type == "price_spike":
                delta_cost = round(max(m["required_qty"], m["safety_stock"]) * (inflated_price - unit_price), 2)
                extra_procurement_cost += delta_cost
            else:
                extra_procurement_cost += reorder_cost

            mat_shortage_map[code] = shortage_gap
            f_info = forecast_by_code.get(code, {})
            affected_materials.append(
                {
                    "code": code,
                    "name": m["name"],
                    "available": m["available"],
                    "post_shock_available": post_avail,
                    "safety_stock": m["safety_stock"],
                    "shortage_gap": shortage_gap,
                    "days_of_supply": f_info.get("days_of_supply", m.get("days_of_supply", 0)),
                    "recommended_backup_vendor": quote["vendor_name"] if quote else "Spot Market",
                    "backup_lead_days": quote["lead_days"] if quote else 7,
                    "est_reorder_cost_rs": reorder_cost,
                }
            )

    # ------------------------------------------------------------------
    # TIER 3: Order, Transport & Factory Capacity Ripple
    # ------------------------------------------------------------------
    affected_shipments = [
        s
        for s in active_ships
        if s["status"] != "Arrived"
        and (
            clean_target is None
            or clean_target in (s["id"], s["vendor_id"], s["order_id"])
        )
    ]
    base_freight = sum(float(s.get("freight_cost") or 0) for s in affected_shipments)
    extra_freight_cost = round(
        base_freight * (freight_surcharge_pct / 100.0)
        + len(affected_shipments) * delay_days_shock * 650.0,
        2,
    )

    affected_orders: list[dict[str, Any]] = []
    revenue_at_risk = 0.0
    sla_breaches = 0

    sched_map = cap_schedule.get("schedule_by_order", {})
    for o in active_orders:
        oid = o["id"]
        o_bom = bom_by_prod.get(o["product_id"], [])
        hit_mats = [b["material_code"] for b in o_bom if mat_shortage_map.get(b["material_code"], 0) > 0]
        o_ships = [s for s in affected_shipments if s["order_id"] == oid]

        # Compute post-shock slack
        orig_slack = int(o.get("slack_days") or 0)
        queue_wait = int(sched_map.get(oid, {}).get("queue_wait_days", 0))
        shock_slip = delay_days_shock + line_downtime_days + (2 if hit_mats else 0) + (1 if queue_wait > 0 else 0)
        if clean_type == "demand_surge":
            shock_slip += max(1, int(round(mag / 25.0)))
        post_slack = orig_slack - shock_slip

        order_val = float(o.get("total_value") or 0) * (demand_mult if clean_type == "demand_surge" else 1.0)
        sla_breached = post_slack < 0
        if sla_breached:
            sla_breaches += 1
            revenue_at_risk += order_val

        reasons = []
        if hit_mats:
            reasons.append(f"BOM shortages: {', '.join(hit_mats)}")
        if o_ships and delay_days_shock > 0:
            reasons.append(f"{len(o_ships)} inbound shipment(s) delayed +{delay_days_shock}d")
        if line_downtime_days > 0:
            reasons.append(f"Production line outage +{line_downtime_days}d")
        if clean_type == "demand_surge":
            reasons.append(f"Demand surge ×{demand_mult} strains 2-line floor capacity")
        if clean_type == "price_spike":
            reasons.append(f"Margin compression (+{price_inflation_pct}% material cost)")

        if reasons or sla_breached:
            affected_orders.append(
                {
                    "order_id": oid,
                    "product_id": o["product_id"],
                    "product_name": o["product_name"],
                    "customer_name": o["customer_name"],
                    "status": o["status"],
                    "current_slack_days": orig_slack,
                    "post_shock_slack_days": post_slack,
                    "sla_breached": sla_breached,
                    "revenue_exposure_rs": round(order_val, 2),
                    "bottleneck_reason": "; ".join(reasons) or "Cascading schedule compression",
                }
            )

    # ------------------------------------------------------------------
    # TIER 4: Financial Exposure, Risk Tier & Mitigation Actions
    # ------------------------------------------------------------------
    extra_cost_rs = round(extra_procurement_cost + extra_freight_cost, 2)
    revenue_at_risk_rs = round(revenue_at_risk, 2)
    total_active_rev = sum(float(o.get("total_value") or 0) for o in active_orders) or 1.0
    delay_impact_pct = round(
        min(99.0, (sla_breaches / max(1, len(active_orders))) * 65.0 + delay_days_shock * 2.1 + stock_reduction_ratio * 22.0),
        1,
    )
    pending_payables = float(fin_summary.get("total_pending_payables") or 0) or 100000.0
    budget_pressure_pct = round(min(100.0, (extra_cost_rs / max(1.0, pending_payables)) * 100.0), 1)
    risk_tier = evaluate_risk_level(extra_cost_rs, at_risk=sla_breaches > 0).upper()
    if sla_breaches >= 3 or extra_cost_rs >= 250000:
        risk_tier = "CRITICAL"

    cascade_tiers = [
        {
            "tier": 1,
            "domain": "Trigger Origin",
            "agent": "Orchestrator Agent",
            "title": SCENARIO_LABELS[clean_type],
            "severity": "high" if mag >= 10 or clean_type in ("line_outage", "material_shortage") else "medium",
            "metrics": f"Magnitude: {mag:g} | Secondary Shock: {sec_pct:g}% | Target: {clean_target or 'Enterprise-Wide'}",
            "explanation": (
                f"Initial shock injected into {clean_target or 'all active supply chains'} "
                f"propagates through BOM dependencies and active schedules."
            ),
        },
        {
            "tier": 2,
            "domain": "Inventory & Procurement Ripple",
            "agent": "Inventory & Procurement Agents",
            "title": f"{len(affected_materials)} Material(s) Breached Safety Buffers",
            "severity": "high" if len(affected_materials) >= 3 else "medium" if affected_materials else "low",
            "metrics": f"Est. Reorder / Cost Delta: ₹{extra_procurement_cost:,.0f}",
            "explanation": (
                f"Safety stock breaches trigger urgent backup vendor quotes across "
                f"{len(affected_materials)} material line(s), elevating spot purchasing exposure."
            ),
        },
        {
            "tier": 3,
            "domain": "Transport & Factory Capacity Ripple",
            "agent": "Transport & Operations Agents",
            "title": f"{len(affected_shipments)} Shipment(s) & {sla_breaches} Order SLA(s) Impacted",
            "severity": "high" if sla_breaches > 0 else "medium",
            "metrics": f"Extra Freight: ₹{extra_freight_cost:,.0f} | Capacity Lines: {cap_schedule['max_concurrent_lines']}",
            "explanation": (
                f"Delayed inbound cargo collides with the 2-line EDD factory queue "
                f"({len(cap_schedule['contention_orders'])} queued), compressing delivery slack by up to {delay_days_shock + line_downtime_days}d."
            ),
        },
        {
            "tier": 4,
            "domain": "Finance & Customer SLA Exposure",
            "agent": "Finance & Human Governance",
            "title": f"₹{revenue_at_risk_rs:,.0f} Revenue Exposed ({risk_tier} Risk)",
            "severity": "high" if risk_tier in ("HIGH", "CRITICAL") else "medium",
            "metrics": f"Budget Pressure: +{budget_pressure_pct}% | Open Anomalies: {fin_summary['total_anomalies']}",
            "explanation": (
                f"Combined procurement + express freight shock adds ₹{extra_cost_rs:,.0f} working-capital pressure. "
                f"Human approval gate required before committing mitigation spend >₹50,000."
            ),
        },
    ]

    graph = {
        "nodes": [
            {"id": "trigger", "label": "Shock Trigger", "sub": SCENARIO_LABELS[clean_type], "tier": 1, "severity": cascade_tiers[0]["severity"]},
            {"id": "inventory", "label": "Inventory Agent", "sub": f"{len(affected_materials)} at-risk materials", "tier": 2, "severity": "high" if affected_materials else "low"},
            {"id": "procurement", "label": "Procurement Agent", "sub": f"₹{extra_procurement_cost:,.0f} reorder delta", "tier": 2, "severity": "high" if extra_procurement_cost > 50000 else "medium"},
            {"id": "transport", "label": "Transport Agent", "sub": f"{len(affected_shipments)} routes / ₹{extra_freight_cost:,.0f}", "tier": 3, "severity": "high" if delay_days_shock >= 5 else "medium"},
            {"id": "operations", "label": "Operations Agent", "sub": f"{len(affected_orders)} orders / {sla_breaches} SLA risks", "tier": 3, "severity": "high" if sla_breaches > 0 else "low"},
            {"id": "finance", "label": "Finance Agent", "sub": f"+{budget_pressure_pct}% budget pressure", "tier": 4, "severity": "high" if risk_tier in ("HIGH", "CRITICAL") else "medium"},
            {"id": "customer", "label": "Customer SLAs", "sub": f"₹{revenue_at_risk_rs:,.0f} at risk", "tier": 4, "severity": "high" if sla_breaches > 0 else "low"},
        ],
        "edges": [
            {"from": "trigger", "to": "inventory", "label": "BOM & Safety Shock"},
            {"from": "trigger", "to": "transport", "label": "Transit / Corridor Slip"},
            {"from": "inventory", "to": "procurement", "label": "Urgent Replenishment"},
            {"from": "procurement", "to": "finance", "label": "PO & Variance Check"},
            {"from": "transport", "to": "operations", "label": "Arrival Delay"},
            {"from": "inventory", "to": "operations", "label": "Production Hold"},
            {"from": "operations", "to": "customer", "label": "SLA Compression"},
            {"from": "finance", "to": "customer", "label": "Approval Gate"},
        ],
    }

    mitigation_actions = [
        {
            "id": "MIT-1",
            "action": "Invoke Multi-Agent Negotiation Engine with 'Deadline Crisis' weights to evaluate split-sourcing",
            "owner_agent": "Procurement & Orchestrator",
            "est_cost_rs": round(extra_procurement_cost * 0.78, 2),
            "est_recovery_days": max(1, int(round(delay_days_shock * 0.6))),
            "requires_human_approval": extra_procurement_cost > 50000,
        },
        {
            "id": "MIT-2",
            "action": f"Activate regional corridor milk-run consolidation (saves ₹{consol['total_freight_saved_rs']:,.0f} & {consol['total_co2_saved_kg']} kg CO₂)",
            "owner_agent": "Transport Agent",
            "est_cost_rs": round(max(0.0, extra_freight_cost - consol["total_freight_saved_rs"]), 2),
            "est_recovery_days": 2,
            "requires_human_approval": False,
        },
        {
            "id": "MIT-3",
            "action": "Re-sequence 2-line EDD factory schedule to prioritize negative-slack customer orders",
            "owner_agent": "Operations Agent",
            "est_cost_rs": 0.0,
            "est_recovery_days": 2,
            "requires_human_approval": False,
        },
    ]

    fallback_narrative = (
        f"Butterfly Effect analysis ({SCENARIO_LABELS[clean_type]}, magnitude {mag:g}) cascades across "
        f"{len(affected_materials)} material(s) and {len(affected_orders)} active order(s), putting "
        f"₹{revenue_at_risk_rs:,.0f} revenue at SLA risk ({sla_breaches} breach(es)) with ₹{extra_cost_rs:,.0f} "
        f"estimated extra cost ({risk_tier} risk)."
    )
    ai_mode = "deterministic"
    ai_text = fallback_narrative
    prompt = (
        "In 2 concise sentences, summarize this verified enterprise butterfly-effect cascade without inventing numbers: "
        + json.dumps(
            {
                "scenario": SCENARIO_LABELS[clean_type],
                "affected_materials": len(affected_materials),
                "affected_orders": len(affected_orders),
                "sla_breaches": sla_breaches,
                "extra_cost_rs": extra_cost_rs,
                "revenue_at_risk_rs": revenue_at_risk_rs,
                "risk_tier": risk_tier,
            }
        )
    )
    try:
        ai_text = str(generate(prompt, temperature=0.2).get("answer") or "").strip()
        if ai_text:
            ai_mode = "ollama"
    except RuntimeError:
        pass

    scenario_id = f"BFY-{uuid.uuid4().hex[:6].upper()}"
    with conn:
        log_agent(
            conn,
            "Orchestrator Agent",
            "BUTTERFLY_EFFECT_SIMULATED",
            f"Butterfly Effect ({SCENARIO_LABELS[clean_type]}, mag {mag:g}): {risk_tier} risk, "
            f"{len(affected_orders)} impacted orders, ₹{extra_cost_rs:,.0f} extra cost, ₹{revenue_at_risk_rs:,.0f} revenue at risk.",
            level="warning" if risk_tier != "LOW" else "info",
            status="success",
            input_data={"scenario_type": clean_type, "magnitude": mag, "target_id": clean_target},
            output_data={
                "scenario_id": scenario_id,
                "risk_tier": risk_tier,
                "extra_cost_rs": extra_cost_rs,
                "revenue_at_risk_rs": revenue_at_risk_rs,
                "sla_breaches": sla_breaches,
            },
        )

    return {
        "scenario_id": scenario_id,
        "scenario_type": clean_type,
        "scenario_label": SCENARIO_LABELS[clean_type],
        "magnitude": mag,
        "secondary_shock_pct": sec_pct,
        "target_id": clean_target,
        "generated_at": utc_now_iso(),
        "analysis_methodology": "Deterministic BOM/Capacity/Cost Ripple Propagation + Rule-Based Risk Tiering",
        "impact_summary": {
            "risk_tier": risk_tier,
            "delay_impact_pct": delay_impact_pct,
            "revenue_at_risk_rs": revenue_at_risk_rs,
            "total_active_revenue_rs": round(total_active_rev, 2),
            "extra_cost_rs": extra_cost_rs,
            "extra_procurement_cost_rs": round(extra_procurement_cost, 2),
            "extra_freight_cost_rs": round(extra_freight_cost, 2),
            "sla_breach_count": sla_breaches,
            "affected_orders_count": len(affected_orders),
            "affected_materials_count": len(affected_materials),
            "affected_shipments_count": len(affected_shipments),
            "budget_pressure_pct": budget_pressure_pct,
        },
        "cascade_tiers": cascade_tiers,
        "graph": graph,
        "affected_orders": affected_orders,
        "affected_materials": affected_materials,
        "mitigation_actions": mitigation_actions,
        "ai_narrative": {"mode": ai_mode, "text": ai_text},
    }
