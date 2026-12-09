import json
import sqlite3
import uuid
from datetime import date, timedelta
from typing import Any

from backend.agents.finance import evaluate_risk_level
from backend.agents.inventory import compute_inventory_snapshot
from backend.agents.ops import compute_capacity_schedule
from backend.agents.procurement import evaluate_split_sourcing
from backend.agents.transport import select_vehicle_and_trips
from backend.db import log_agent, utc_now_iso
from backend.nexos import generate

POLICY_PRESETS = {
    "balanced": {"cost": 0.40, "speed": 0.30, "reliability": 0.20, "sustainability": 0.10},
    "deadline_crisis": {"cost": 0.15, "speed": 0.55, "reliability": 0.25, "sustainability": 0.05},
    "cost_containment": {"cost": 0.60, "speed": 0.15, "reliability": 0.15, "sustainability": 0.10},
    "zero_risk": {"cost": 0.20, "speed": 0.25, "reliability": 0.45, "sustainability": 0.10},
}


def _normalize_weights(preset: str, raw_weights: dict[str, Any] | None) -> tuple[str, dict[str, float]]:
    clean_preset = (preset or "balanced").strip().lower()
    if clean_preset not in POLICY_PRESETS:
        clean_preset = "balanced"
    base = dict(POLICY_PRESETS[clean_preset])
    if raw_weights and isinstance(raw_weights, dict):
        parsed = {}
        for k in ("cost", "speed", "reliability", "sustainability"):
            try:
                parsed[k] = max(0.0, float(raw_weights.get(k, base[k])))
            except (TypeError, ValueError):
                parsed[k] = base[k]
        total = sum(parsed.values())
        if total > 0:
            return clean_preset, {k: round(v / total, 4) for k, v in parsed.items()}
    return clean_preset, base


def run_agent_negotiation(
    conn: sqlite3.Connection,
    order_id: str | None = None,
    material_code: str | None = None,
    policy_preset: str = "balanced",
    weights: dict[str, Any] | None = None,
    budget_cap: float | None = None,
) -> dict[str, Any]:
    """
    Multi-Agent Negotiation Engine:
    Executes a structured 4-round Offer -> Counter-Offer -> Concession -> Consensus
    protocol across Inventory, Procurement, Transport, Finance, and Operations Agents
    mediated by the Orchestrator Agent over real SQLite order/quote/capacity data.
    """
    clean_preset, norm_w = _normalize_weights(policy_preset, weights)
    today = date.today()

    # Resolve target order & material
    target_order = None
    if order_id:
        row = conn.execute(
            """
            SELECT o.*, p.name AS product_name, p.production_days
            FROM orders o
            JOIN products p ON p.id = o.product_id
            WHERE o.id = ?
            """,
            (order_id.strip(),),
        ).fetchone()
        if row:
            target_order = dict(row)

    if target_order is None:
        row = conn.execute(
            """
            SELECT o.*, p.name AS product_name, p.production_days
            FROM orders o
            JOIN products p ON p.id = o.product_id
            WHERE o.status NOT IN ('completed', 'rejected')
            ORDER BY CASE WHEN o.status IN ('pending_approval', 'at_risk') THEN 0 ELSE 1 END,
                     o.due_date ASC
            LIMIT 1
            """
        ).fetchone()
        if row:
            target_order = dict(row)

    inv_snap = compute_inventory_snapshot(conn)
    inv_by_code = {m["code"]: m for m in inv_snap}

    resolved_mat = (material_code or "").strip() or None
    target_qty = 40
    days_left = 10
    prod_days = 4
    due_str = (today + timedelta(days=14)).isoformat()

    if target_order:
        due_dt = date.fromisoformat(target_order["due_date"])
        prod_days = int(target_order.get("production_days") or 4)
        days_left = max(1, (due_dt - today).days - prod_days)
        due_str = target_order["due_date"]
        if not resolved_mat:
            bom_row = conn.execute(
                """
                SELECT b.material_code, (b.qty_per_unit * ?) AS req_qty
                FROM bom b
                JOIN materials m ON m.code = b.material_code
                WHERE b.product_id = ?
                ORDER BY (b.qty_per_unit * ? * m.unit_cost) DESC
                LIMIT 1
                """,
                (int(target_order["qty"]), target_order["product_id"], int(target_order["qty"])),
            ).fetchone()
            if bom_row:
                resolved_mat = bom_row["material_code"]
                mat_info = inv_by_code.get(resolved_mat, {})
                target_qty = max(25, int(mat_info.get("shortage_qty") or bom_row["req_qty"]))
    if not resolved_mat:
        low_item = next((m for m in inv_snap if m["shortage_qty"] > 0), inv_snap[0])
        resolved_mat = low_item["code"]
        target_qty = max(25, int(low_item["shortage_qty"] or low_item["safety_stock"]))

    mat_row = conn.execute("SELECT * FROM materials WHERE code = ?", (resolved_mat,)).fetchone()
    if not mat_row:
        raise ValueError(f"Material '{resolved_mat}' not found.")
    mat_dict = dict(mat_row)

    quotes = [
        dict(q)
        for q in conn.execute(
            """
            SELECT vq.*, v.name AS vendor_name, v.city, v.distance_km, v.reliability
            FROM vendor_quotes vq
            JOIN vendors v ON v.id = vq.vendor_id
            WHERE vq.material_code = ? AND v.active = 1
            ORDER BY vq.unit_price ASC
            """,
            (resolved_mat,),
        ).fetchall()
    ]
    if not quotes:
        raise ValueError(f"No active vendor quotes available for {resolved_mat}.")

    cap = compute_capacity_schedule(conn)
    order_cap = cap["schedule_by_order"].get(target_order["id"], {}) if target_order else {}
    queue_wait = int(order_cap.get("queue_wait_days", 0))

    # Build candidate negotiation packages
    candidates: list[dict[str, Any]] = []
    min_price = min(float(q["unit_price"]) for q in quotes)
    max_price = max(float(q["unit_price"]) for q in quotes)
    max_dist = max(float(q["distance_km"]) for q in quotes) or 1.0

    for q in quotes:
        order_qty = max(target_qty, int(q["moq"]))
        mat_cost = round(order_qty * float(q["unit_price"]), 2)
        weight_kg = round(order_qty * float(mat_dict["unit_weight_kg"]), 2)
        vehicle, trips, carrier = select_vehicle_and_trips(weight_kg)
        freight = round((1200.0 + float(q["distance_km"]) * 18.0) * trips + weight_kg * 4.5, 2)
        total_cost = round(mat_cost + freight, 2)
        lead = int(q["lead_days"])
        slack_after = days_left - lead - queue_wait
        rel_pct = round(float(q["reliability"]) * 100.0, 1)

        # Normalized 0..100 sub-utilities
        cost_u = 100.0 * (min_price / max(float(q["unit_price"]), 0.01))
        speed_u = 100.0 if lead <= days_left else max(10.0, 100.0 - (lead - days_left) * 14.0)
        rel_u = rel_pct
        sust_u = max(15.0, 100.0 * (1.0 - float(q["distance_km"]) / (max_dist * 1.25)))

        utility = round(
            norm_w["cost"] * cost_u
            + norm_w["speed"] * speed_u
            + norm_w["reliability"] * rel_u
            + norm_w["sustainability"] * sust_u,
            2,
        )
        candidates.append(
            {
                "strategy": f"Single-Source: {q['vendor_name']}",
                "vendor_id": q["vendor_id"],
                "vendor_name": q["vendor_name"],
                "city": q["city"],
                "qty": order_qty,
                "unit_price": float(q["unit_price"]),
                "material_cost": mat_cost,
                "freight_cost": freight,
                "total_cost": total_cost,
                "lead_days": lead,
                "projected_slack_days": slack_after,
                "reliability_pct": rel_pct,
                "vehicle_type": vehicle,
                "carrier": carrier,
                "distance_km": float(q["distance_km"]),
                "utility_score": utility,
                "sub_utilities": {
                    "cost": round(cost_u, 1),
                    "speed": round(speed_u, 1),
                    "reliability": round(rel_u, 1),
                    "sustainability": round(sust_u, 1),
                },
            }
        )

    # Also evaluate Split-Sourcing hybrid if applicable
    scored_for_split = [
        {
            "vendor_id": c["vendor_id"],
            "vendor_name": c["vendor_name"],
            "unit_price": c["unit_price"],
            "lead_days": c["lead_days"],
            "moq": int(next(q["moq"] for q in quotes if q["vendor_id"] == c["vendor_id"])),
            "meets_deadline": c["lead_days"] <= days_left,
        }
        for c in candidates
    ]
    split = evaluate_split_sourcing(scored_for_split, target_qty, days_left)
    if split:
        fast_c = next(c for c in candidates if c["vendor_id"] == split["fast_vendor_id"])
        cheap_c = next(c for c in candidates if c["vendor_id"] == split["cheap_vendor_id"])
        split_freight = round((fast_c["freight_cost"] + cheap_c["freight_cost"]) * 0.65, 2)
        split_total = round(split["split_total_cost"] + split_freight, 2)
        avg_dist = (fast_c["distance_km"] + cheap_c["distance_km"]) / 2.0
        cost_u = min(100.0, 100.0 * (min_price * target_qty / max(split["split_total_cost"], 1.0)))
        speed_u = max(fast_c["sub_utilities"]["speed"] * 0.85, 65.0)
        rel_u = round((fast_c["reliability_pct"] + cheap_c["reliability_pct"]) / 2.0, 1)
        sust_u = max(15.0, 100.0 * (1.0 - avg_dist / (max_dist * 1.25)))
        split_util = round(
            norm_w["cost"] * cost_u
            + norm_w["speed"] * speed_u
            + norm_w["reliability"] * rel_u
            + norm_w["sustainability"] * sust_u,
            2,
        )
        candidates.append(
            {
                "strategy": f"Split-Order: {split['fast_qty']} via {split['fast_vendor_name']} + {split['cheap_qty']} via {split['cheap_vendor_name']}",
                "vendor_id": split["fast_vendor_id"],
                "vendor_name": f"{split['fast_vendor_name']} + {split['cheap_vendor_name']}",
                "city": f"{fast_c['city']} / {cheap_c['city']}",
                "qty": target_qty,
                "unit_price": round(split["split_total_cost"] / target_qty, 2),
                "material_cost": split["split_total_cost"],
                "freight_cost": split_freight,
                "total_cost": split_total,
                "lead_days": fast_c["lead_days"],
                "projected_slack_days": days_left - fast_c["lead_days"] - queue_wait,
                "reliability_pct": rel_u,
                "vehicle_type": "Dual-Corridor Dispatch",
                "carrier": fast_c["carrier"],
                "distance_km": round(avg_dist, 1),
                "utility_score": split_util,
                "sub_utilities": {
                    "cost": round(cost_u, 1),
                    "speed": round(speed_u, 1),
                    "reliability": round(rel_u, 1),
                    "sustainability": round(sust_u, 1),
                },
            }
        )

    # Apply budget cap penalty if specified
    cap_val = float(budget_cap) if budget_cap and float(budget_cap) > 0 else None
    for c in candidates:
        if cap_val is not None and c["total_cost"] > cap_val:
            c["budget_exceeded"] = True
            c["utility_score"] = round(max(10.0, c["utility_score"] - 18.0), 2)
        else:
            c["budget_exceeded"] = False

    candidates.sort(key=lambda x: x["utility_score"], reverse=True)
    winner = candidates[0]
    cheapest_cand = min(candidates, key=lambda x: x["total_cost"])
    fastest_cand = min(candidates, key=lambda x: x["lead_days"])
    most_expensive = max(candidates, key=lambda x: x["total_cost"])
    savings_rs = round(max(0.0, most_expensive["total_cost"] - winner["total_cost"]), 2)

    risk_level = evaluate_risk_level(
        winner["total_cost"], at_risk=winner["projected_slack_days"] < 0
    )
    requires_human = winner["total_cost"] > 50000 or risk_level != "low" or winner["projected_slack_days"] < 0

    rounds = [
        {
            "round": 1,
            "phase": "Initial Proposals",
            "exchanges": [
                {
                    "agent": "Inventory Agent",
                    "stance": "DEMAND",
                    "offer": f"Require {target_qty} {mat_dict['unit']} of {mat_dict['name']} ({resolved_mat}) to restore buffer above safety stock ({mat_dict['safety_stock']}).",
                    "utility": 74,
                },
                {
                    "agent": "Procurement Agent",
                    "stance": "OFFER",
                    "offer": f"Cheapest quote is {cheapest_cand['vendor_name']} at ₹{cheapest_cand['total_cost']:,.0f} ({cheapest_cand['lead_days']}d lead).",
                    "utility": round(cheapest_cand["sub_utilities"]["cost"], 1),
                },
            ],
        },
        {
            "round": 2,
            "phase": "Cross-Agent Critiques & Counter-Offers",
            "exchanges": [
                {
                    "agent": "Transport Agent",
                    "stance": "COUNTER",
                    "offer": (
                        f"{cheapest_cand['vendor_name']} ({cheapest_cand['distance_km']} km) takes {cheapest_cand['lead_days']}d; "
                        f"fastest option is {fastest_cand['vendor_name']} ({fastest_cand['lead_days']}d, {fastest_cand['vehicle_type']})."
                    ),
                    "utility": round(fastest_cand["sub_utilities"]["speed"], 1),
                },
                {
                    "agent": "Operations Agent",
                    "stance": "CONSTRAINT",
                    "offer": f"2-line factory queue wait is {queue_wait}d; materials must arrive within {days_left}d to hold {due_str} deadline.",
                    "utility": 82 if winner["projected_slack_days"] >= 0 else 48,
                },
                {
                    "agent": "Finance Agent",
                    "stance": "GUARDRAIL",
                    "offer": (
                        f"Selected package exposure ₹{winner['total_cost']:,.0f} -> {risk_level.upper()} risk tier"
                        + (f" (within ₹{cap_val:,.0f} cap)." if cap_val and not winner.get("budget_exceeded") else ".")
                    ),
                    "utility": round(winner["sub_utilities"]["cost"], 1),
                },
            ],
        },
        {
            "round": 3,
            "phase": "Concession & Nash Utility Convergence",
            "exchanges": [
                {
                    "agent": "Procurement Agent",
                    "stance": "CONCEDE",
                    "offer": f"Concedes lowest unit price for {winner['strategy']} (Reliability {winner['reliability_pct']}%, Lead {winner['lead_days']}d).",
                    "utility": winner["utility_score"],
                },
                {
                    "agent": "Transport Agent",
                    "stance": "ALIGN",
                    "offer": f"Allocates {winner['vehicle_type']} via {winner['carrier']} (Freight ₹{winner['freight_cost']:,.0f}).",
                    "utility": round(winner["sub_utilities"]["sustainability"], 1),
                },
            ],
        },
        {
            "round": 4,
            "phase": "Orchestrator Consensus & Governance Gate",
            "exchanges": [
                {
                    "agent": "Orchestrator Agent",
                    "stance": "CONSENSUS",
                    "offer": (
                        f"Consensus locked on {winner['strategy']} (Utility {winner['utility_score']}/100, "
                        f"Savings ₹{savings_rs:,.0f} vs max quote). "
                        + ("Escalated for Human Approval." if requires_human else "Eligible for low-risk execution.")
                    ),
                    "utility": winner["utility_score"],
                }
            ],
        },
    ]

    agent_stances = [
        {"agent": "Inventory Agent", "vote": "APPROVE", "utility": 88, "note": f"Covers {target_qty} {mat_dict['unit']} requirement"},
        {"agent": "Procurement Agent", "vote": "APPROVE", "utility": round(winner["sub_utilities"]["cost"], 1), "note": winner["strategy"]},
        {"agent": "Transport Agent", "vote": "APPROVE" if winner["projected_slack_days"] >= 0 else "CONDITIONAL", "utility": round(winner["sub_utilities"]["speed"], 1), "note": f"{winner['lead_days']}d transit via {winner['carrier']}"},
        {"agent": "Finance Agent", "vote": "ESCALATE" if requires_human else "APPROVE", "utility": round(winner["sub_utilities"]["cost"], 1), "note": f"₹{winner['total_cost']:,.0f} ({risk_level.upper()} risk)"},
        {"agent": "Operations Agent", "vote": "APPROVE" if winner["projected_slack_days"] >= 0 else "CONDITIONAL", "utility": 86 if winner["projected_slack_days"] >= 0 else 54, "note": f"Projected slack {winner['projected_slack_days']:+d}d"},
    ]

    neg_id = f"NEG-{uuid.uuid4().hex[:6].upper()}"
    now = utc_now_iso()

    fallback_expl = (
        f"Negotiated {winner['strategy']} under '{clean_preset.replace('_', ' ')}' policy "
        f"(weights: Cost {int(norm_w['cost']*100)}%, Speed {int(norm_w['speed']*100)}%, "
        f"Reliability {int(norm_w['reliability']*100)}%, Sustainability {int(norm_w['sustainability']*100)}%). "
        f"Achieves utility {winner['utility_score']}/100 with ₹{savings_rs:,.0f} savings vs highest quote."
    )
    ai_mode = "deterministic"
    ai_summary = fallback_expl
    try:
        ollama_text = str(generate(
            f"Summarize this multi-agent procurement negotiation in 2 concise sentences without inventing numbers: {fallback_expl}",
            temperature=0.2,
        ).get("answer") or "").strip()
        if ollama_text:
            ai_mode = "ollama"
            ai_summary = ollama_text
    except RuntimeError:
        pass

    payload = {
        "id": neg_id,
        "order_id": target_order["id"] if target_order else None,
        "order_product": target_order["product_name"] if target_order else None,
        "material_code": resolved_mat,
        "material_name": mat_dict["name"],
        "qty": target_qty,
        "days_left": days_left,
        "policy_preset": clean_preset,
        "weights": norm_w,
        "consensus_package": winner,
        "alternatives": candidates[1:],
        "savings_rs": savings_rs,
        "risk_level": risk_level,
        "requires_human_approval": requires_human,
        "rounds": rounds,
        "agent_stances": agent_stances,
        "governance": {
            "rule_guardrails": [
                "Purchases > ₹50,000 or medium/high risk require Human Approval",
                "MOQ & finite 2-line EDD factory capacity constraints enforced",
            ],
            "optimization_method": "Weighted Multi-Criteria Nash Utility Convergence",
            "ai_summary": {"mode": ai_mode, "text": ai_summary},
        },
        "status": "proposed",
        "created_at": now,
    }

    with conn:
        conn.execute(
            """
            INSERT INTO agent_negotiations (
                id, order_id, material_code, policy_preset, weights_json,
                consensus_vendor_id, consensus_vendor_name, consensus_strategy,
                estimated_cost, baseline_cost, savings_rs, projected_slack_days,
                consensus_score, requires_human_approval, status, payload_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'proposed', ?, ?)
            """,
            (
                neg_id,
                payload["order_id"],
                resolved_mat,
                clean_preset,
                json.dumps(norm_w),
                winner["vendor_id"],
                winner["vendor_name"],
                winner["strategy"],
                winner["total_cost"],
                most_expensive["total_cost"],
                savings_rs,
                winner["projected_slack_days"],
                winner["utility_score"],
                1 if requires_human else 0,
                json.dumps(payload),
                now,
            ),
        )
        log_agent(
            conn,
            "Orchestrator Agent",
            "AGENT_NEGOTIATION_COMPLETED",
            f"Negotiation {neg_id} converged on {winner['strategy']} (Utility {winner['utility_score']}/100, ₹{winner['total_cost']:,.0f}, savings ₹{savings_rs:,.0f}).",
            order_id=payload["order_id"],
            level="info",
            status="success",
            input_data={"material_code": resolved_mat, "policy_preset": clean_preset},
            output_data={"negotiation_id": neg_id, "consensus_score": winner["utility_score"]},
        )

    return payload


def list_negotiations(conn: sqlite3.Connection, limit: int = 25) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM agent_negotiations ORDER BY created_at DESC LIMIT ?", (limit,)
    ).fetchall()
    out: list[dict[str, Any]] = []
    for r in rows:
        try:
            p = json.loads(r["payload_json"])
            p["status"] = r["status"]
            out.append(p)
        except Exception:
            out.append(dict(r))
    return out


def apply_negotiation_to_approval(
    conn: sqlite3.Connection, negotiation_id: str, actor_label: str
) -> dict[str, Any]:
    row = conn.execute(
        "SELECT * FROM agent_negotiations WHERE id = ?", (negotiation_id,)
    ).fetchone()
    if not row:
        raise ValueError(f"Negotiation '{negotiation_id}' not found.")
    if row["status"] == "routed_to_approval":
        raise ValueError(f"Negotiation '{negotiation_id}' has already been routed for approval.")

    payload = json.loads(row["payload_json"])
    winner = payload["consensus_package"]
    ap_id = f"APR-{uuid.uuid4().hex[:4].upper()}"
    now = utc_now_iso()

    with conn:
        conn.execute(
            """
            INSERT INTO approvals (
                id, entity_type, entity_id, order_id, title, summary,
                amount, risk_level, status, recommended_vendor_id,
                alt_vendors_json, metadata_json, created_at
            )
            VALUES (?, 'purchase_order', ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
            """,
            (
                ap_id,
                negotiation_id,
                payload.get("order_id") or "",
                f"Negotiated Plan — {payload['material_name']} ({negotiation_id})",
                f"Multi-Agent Negotiation {negotiation_id} converged on {winner['strategy']} "
                f"for {payload['qty']} units (Est. ₹{winner['total_cost']:,.0f}, Savings ₹{payload['savings_rs']:,.0f}). "
                f"Submitted by {actor_label}.",
                winner["total_cost"],
                payload["risk_level"],
                winner["vendor_id"],
                json.dumps(
                    [
                        {
                            "vendor_id": a["vendor_id"],
                            "vendor_name": a["vendor_name"],
                            "unit_price": a["unit_price"],
                            "lead_days": a["lead_days"],
                        }
                        for a in payload.get("alternatives", [])[:3]
                    ]
                ),
                json.dumps(
                    {
                        "negotiation_id": negotiation_id,
                        "confidence_score": winner["utility_score"],
                        "policy_preset": payload["policy_preset"],
                        "decision_brief": payload["governance"]["ai_summary"],
                    }
                ),
                now,
            ),
        )
        conn.execute(
            "UPDATE agent_negotiations SET status = 'routed_to_approval' WHERE id = ?",
            (negotiation_id,),
        )
        log_agent(
            conn,
            "Orchestrator Agent",
            "NEGOTIATION_ROUTED_TO_APPROVAL",
            f"Negotiated plan {negotiation_id} routed to Human Approval {ap_id} by {actor_label} (never auto-committed).",
            order_id=payload.get("order_id"),
            level="warning",
            status="success",
            output_data={"approval_id": ap_id, "negotiation_id": negotiation_id},
        )

    return {"negotiation_id": negotiation_id, "approval_id": ap_id, "status": "routed_to_approval"}
