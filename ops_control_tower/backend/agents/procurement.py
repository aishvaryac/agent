import sqlite3
from typing import Any
from backend.db import log_agent


def _adaptive_weights(days_left: int) -> tuple[float, float, float]:
    """Urgency-adaptive vendor scoring weights: shifts weight toward speed when deadline slack is tight."""
    if days_left <= 5:
        return (0.35, 0.45, 0.20)
    if days_left <= 10:
        return (0.50, 0.35, 0.15)
    return (0.60, 0.25, 0.15)


def score_quote(
    unit_price: float, min_price: float, lead_days: int, days_left: int, reliability: float
) -> float:
    """
    Urgency-adaptive weighted vendor score (lower is better).
    """
    safe_min = max(min_price, 0.01)
    safe_days = max(days_left, 1)
    w_price, w_lead, w_rel = _adaptive_weights(days_left)
    score = (
        w_price * (unit_price / safe_min)
        + w_lead * (lead_days / safe_days)
        + w_rel * (1.0 - reliability) * 3.0
    )
    return round(score, 4)


def evaluate_split_sourcing(
    scored_quotes: list[dict[str, Any]], shortage_qty: int, days_left: int
) -> dict[str, Any] | None:
    """
    Evaluates whether splitting an order between a fast deadline-feasible supplier (35% urgent batch)
    and a lower-cost slower supplier (65% remainder) lowers cost compared to single-sourcing from
    the fast supplier alone.
    """
    if len(scored_quotes) < 2 or shortage_qty < 20:
        return None
    feasible = [q for q in scored_quotes if q["meets_deadline"]]
    cheapest = min(scored_quotes, key=lambda x: x["unit_price"])
    if not feasible:
        return None
    fast = feasible[0]
    if fast["vendor_id"] == cheapest["vendor_id"]:
        return None
    urgent_qty = max(fast["moq"], int(round(shortage_qty * 0.35)))
    rem_qty = max(0, shortage_qty - urgent_qty)
    if rem_qty < cheapest["moq"]:
        return None
    split_cost = round(urgent_qty * fast["unit_price"] + rem_qty * cheapest["unit_price"], 2)
    single_fast_cost = round(max(shortage_qty, fast["moq"]) * fast["unit_price"], 2)
    savings = round(single_fast_cost - split_cost, 2)
    if savings <= 0:
        return None
    return {
        "fast_vendor_id": fast["vendor_id"],
        "fast_vendor_name": fast["vendor_name"],
        "fast_qty": urgent_qty,
        "cheap_vendor_id": cheapest["vendor_id"],
        "cheap_vendor_name": cheapest["vendor_name"],
        "cheap_qty": rem_qty,
        "split_total_cost": split_cost,
        "savings_vs_single_fast": savings,
        "days_left": days_left,
    }


def select_vendors_for_shortages(
    conn: sqlite3.Connection,
    order_id: str,
    shortages: list[dict[str, Any]],
    days_left: int,
    exclude_vendor_id: str | None = None,
    require_feasible: bool = False,
) -> list[dict[str, Any]]:
    """
    Procurement Agent:
    - Evaluates active supplier quotes for each shortage (optionally excluding a delayed vendor)
    - Enforces MOQ, checks deadline feasibility (lead_days <= days_left)
    - Prioritizes deadline-feasible suppliers, then lowest weighted score
    - Logs supplier selection trade-offs and provides backup suppliers
    """
    recommendations: list[dict[str, Any]] = []

    for item in shortages:
        shortage_qty = int(item["shortage_qty"])
        if shortage_qty <= 0:
            continue

        code = item["material_code"]
        sql = """
            SELECT vq.id, vq.vendor_id, vq.material_code, vq.unit_price, vq.lead_days, vq.moq,
                   v.name AS vendor_name, v.city, v.distance_km, v.reliability
            FROM vendor_quotes vq
            JOIN vendors v ON v.id = vq.vendor_id
            WHERE vq.material_code = ? AND v.active = 1
        """
        params: list[Any] = [code]
        if exclude_vendor_id:
            sql += " AND vq.vendor_id != ?"
            params.append(exclude_vendor_id)

        quotes = conn.execute(sql, params).fetchall()
        if not quotes:
            continue

        min_price = min(float(q["unit_price"]) for q in quotes)
        scored: list[dict[str, Any]] = []
        for q in quotes:
            lead = int(q["lead_days"])
            feasible = lead <= max(days_left, 0)
            w_score = score_quote(
                float(q["unit_price"]),
                min_price,
                lead,
                max(days_left, 1),
                float(q["reliability"]),
            )
            order_qty = max(shortage_qty, int(q["moq"]))
            total_cost = round(order_qty * float(q["unit_price"]), 2)
            scored.append(
                {
                    "vendor_id": q["vendor_id"],
                    "vendor_name": q["vendor_name"],
                    "city": q["city"],
                    "distance_km": float(q["distance_km"]),
                    "reliability": round(float(q["reliability"]) * 100, 1),
                    "unit_price": float(q["unit_price"]),
                    "lead_days": lead,
                    "moq": int(q["moq"]),
                    "order_qty": order_qty,
                    "total_cost": total_cost,
                    "weighted_score": w_score,
                    "meets_deadline": feasible,
                }
            )

        if require_feasible:
            scored = [s for s in scored if s["meets_deadline"]]
            if not scored:
                continue

        # Prefer deadline-feasible suppliers first, then lowest weighted score
        scored.sort(key=lambda x: (0 if x["meets_deadline"] else 1, x["weighted_score"]))
        best = scored[0]
        alts = scored[1:]

        cheapest = min(scored, key=lambda x: x["unit_price"])
        fastest = min(scored, key=lambda x: x["lead_days"])
        split_opt = evaluate_split_sourcing(scored, shortage_qty, days_left)
        w_price, w_lead, w_rel = _adaptive_weights(days_left)
        reason_parts = [
            f"Selected {best['vendor_name']} (score {best['weighted_score']} with urgency weights {int(w_price*100)}/{int(w_lead*100)}/{int(w_rel*100)}, "
            f"₹{best['unit_price']:,.0f}/unit, {best['lead_days']}d lead, {best['reliability']}% rel, MOQ {best['moq']})."
        ]
        if best["vendor_id"] != cheapest["vendor_id"]:
            reason_parts.append(
                f"Trade-off vs cheapest ({cheapest['vendor_name']} at ₹{cheapest['unit_price']:,.0f}, "
                f"{cheapest['lead_days']}d): better lead/reliability balance."
            )
        if split_opt:
            reason_parts.append(
                f"Split-order option available: {split_opt['fast_qty']} via {split_opt['fast_vendor_name']} + "
                f"{split_opt['cheap_qty']} via {split_opt['cheap_vendor_name']} saves ₹{split_opt['savings_vs_single_fast']:,.0f}."
            )
        if not best["meets_deadline"]:
            reason_parts.append(
                f"Warning: fastest available lead ({fastest['lead_days']}d) exceeds remaining {days_left}d window."
            )

        best["selection_reason"] = " ".join(reason_parts)
        best["split_option"] = split_opt

        recommendations.append(
            {
                "material_code": code,
                "material_name": item["material_name"],
                "unit_weight_kg": float(item["unit_weight_kg"]),
                "shortage_qty": shortage_qty,
                "recommended": best,
                "alternatives": alts,
            }
        )

    if recommendations:
        total_est = sum(r["recommended"]["total_cost"] for r in recommendations)
        vendors_used = sorted({r["recommended"]["vendor_name"] for r in recommendations})
        log_agent(
            conn,
            "Procurement Agent",
            "BACKUP_SUPPLIERS_SCORED" if exclude_vendor_id else "SUPPLIERS_SCORED",
            f"Scored suppliers for {order_id}"
            + (f" (excluding {exclude_vendor_id})" if exclude_vendor_id else "")
            + f": chose {', '.join(vendors_used)} across {len(recommendations)} line(s), est. ₹{total_est:,.0f}.",
            order_id=order_id,
            level="info",
            status="success",
            input_data={
                "shortage_lines": len(shortages),
                "days_left": days_left,
                "exclude_vendor_id": exclude_vendor_id,
            },
            output_data={
                "selected_vendors": vendors_used,
                "estimated_cost": round(total_est, 2),
                "reasons": [r["recommended"]["selection_reason"] for r in recommendations],
            },
        )

    return recommendations


def compute_quotes_matrix(conn: sqlite3.Connection, default_days_left: int = 14) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT vq.id, vq.vendor_id, vq.material_code, vq.unit_price, vq.lead_days, vq.moq,
               v.name AS vendor_name, v.city, v.distance_km, v.reliability,
               m.name AS material_name
        FROM vendor_quotes vq
        JOIN vendors v ON v.id = vq.vendor_id
        JOIN materials m ON m.code = vq.material_code
        WHERE v.active = 1
        ORDER BY vq.material_code, vq.unit_price
        """
    ).fetchall()

    min_by_mat: dict[str, float] = {}
    for r in rows:
        code = r["material_code"]
        price = float(r["unit_price"])
        if code not in min_by_mat or price < min_by_mat[code]:
            min_by_mat[code] = price

    best_score_by_mat: dict[str, float] = {}
    enriched: list[dict[str, Any]] = []
    for r in rows:
        code = r["material_code"]
        ws = score_quote(
            float(r["unit_price"]),
            min_by_mat[code],
            int(r["lead_days"]),
            default_days_left,
            float(r["reliability"]),
        )
        if code not in best_score_by_mat or ws < best_score_by_mat[code]:
            best_score_by_mat[code] = ws
        enriched.append(
            {
                "id": int(r["id"]),
                "vendor_id": r["vendor_id"],
                "vendor_name": r["vendor_name"],
                "city": r["city"],
                "distance_km": float(r["distance_km"]),
                "reliability": round(float(r["reliability"]) * 100, 1),
                "material_code": code,
                "material_name": r["material_name"],
                "unit_price": float(r["unit_price"]),
                "lead_days": int(r["lead_days"]),
                "moq": int(r["moq"]),
                "weighted_score": ws,
                "is_recommended": False,
            }
        )

    for item in enriched:
        if item["weighted_score"] == best_score_by_mat[item["material_code"]]:
            item["is_recommended"] = True

    enriched.sort(key=lambda x: (x["material_code"], x["weighted_score"]))
    return enriched
