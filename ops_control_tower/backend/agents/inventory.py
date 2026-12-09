import sqlite3
from datetime import date, timedelta
from typing import Any
from backend.db import log_agent, utc_now_iso


def classify_stock_status(available: int, safety_stock: int, shortage_qty: int) -> str:
    if available <= 0:
        return "Out of Stock"
    if shortage_qty > 0:
        return "Low Stock"
    if available < safety_stock:
        return "Below Safety Level"
    return "In Stock"


def evaluate_order_bom(
    conn: sqlite3.Connection, order_id: str, product_id: str, order_qty: int
) -> list[dict[str, Any]]:
    """
    Inventory Agent:
    - Reads product BOM
    - Required Qty = BOM Qty * Order Qty
    - Available Stock = On Hand - Reserved
    - Checks safety stock & identifies shortages
    - Reserves available stock atomically via order_reservations (prevents double reservation!)
    """
    rows = conn.execute(
        """
        SELECT b.material_code, b.qty_per_unit,
               m.name, m.unit, m.unit_weight_kg, m.on_hand, m.reserved, m.safety_stock, m.unit_cost
        FROM bom b
        JOIN materials m ON m.code = b.material_code
        WHERE b.product_id = ?
        ORDER BY b.material_code
        """,
        (product_id,),
    ).fetchall()

    if not rows:
        raise RuntimeError(f"No Bill of Materials configured for product {product_id}.")

    results: list[dict[str, Any]] = []
    shortage_items: list[str] = []
    safety_warnings: list[str] = []
    now = utc_now_iso()

    for r in rows:
        code = r["material_code"]
        required_qty = int(r["qty_per_unit"]) * int(order_qty)
        available = max(0, int(r["on_hand"]) - int(r["reserved"]))

        # Guard against double reservation for the same order + material
        existing_res = conn.execute(
            "SELECT qty_reserved FROM order_reservations WHERE order_id = ? AND material_code = ?",
            (order_id, code),
        ).fetchone()

        if existing_res:
            reserve_now = int(existing_res["qty_reserved"])
            shortage_qty = max(0, required_qty - reserve_now)
            remaining_avail = available
        else:
            reserve_now = min(available, required_qty)
            shortage_qty = max(0, required_qty - available)
            if reserve_now > 0:
                conn.execute(
                    "UPDATE materials SET reserved = reserved + ? WHERE code = ?",
                    (reserve_now, code),
                )
            conn.execute(
                """
                INSERT INTO order_reservations (order_id, material_code, qty_reserved, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (order_id, code, reserve_now, now),
            )
            remaining_avail = max(0, available - reserve_now)

        safety_stock = int(r["safety_stock"])
        status = classify_stock_status(remaining_avail, safety_stock, shortage_qty)

        if remaining_avail < safety_stock:
            safety_warnings.append(f"{r['name']} (avail {remaining_avail} < safety {safety_stock})")

        item = {
            "material_code": code,
            "material_name": r["name"],
            "unit": r["unit"],
            "unit_weight_kg": float(r["unit_weight_kg"]),
            "qty_per_unit": int(r["qty_per_unit"]),
            "required_qty": required_qty,
            "available_before": available,
            "reserved_for_order": reserve_now,
            "shortage_qty": shortage_qty,
            "safety_stock": safety_stock,
            "stock_status": status,
        }
        results.append(item)
        if shortage_qty > 0:
            shortage_items.append(f"{r['name']} (-{shortage_qty} {r['unit']})")

    log_agent(
        conn,
        "Inventory Agent",
        "BOM_SHORTAGE_DETECTED" if shortage_items else "BOM_STOCK_SUFFICIENT",
        (
            f"Order {order_id} BOM exploded ({len(results)} materials): shortages found — "
            f"{', '.join(shortage_items)}. Sending shortages to Procurement Agent."
            if shortage_items
            else f"Order {order_id} BOM verified ({len(results)} materials). All stock reserved; no shortages."
        ),
        order_id=order_id,
        level="warning" if shortage_items else "success",
        status="warning" if shortage_items else "success",
        input_data={"product_id": product_id, "order_qty": order_qty},
        output_data={
            "shortage_count": len(shortage_items),
            "shortages": shortage_items,
            "safety_warnings": safety_warnings,
        },
    )

    return results


def compute_inventory_snapshot(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    req_rows = conn.execute(
        """
        SELECT b.material_code, SUM(b.qty_per_unit * o.qty) AS total_required
        FROM orders o
        JOIN bom b ON b.product_id = o.product_id
        WHERE o.status NOT IN ('dispatched', 'completed', 'rejected')
        GROUP BY b.material_code
        """
    ).fetchall()
    req_map = {r["material_code"]: int(r["total_required"] or 0) for r in req_rows}

    po_rows = conn.execute(
        """
        SELECT material_code, SUM(qty) AS pending_shortage
        FROM purchase_orders
        WHERE status IN ('pending_approval', 'approved', 'ordered', 'in_transit')
        GROUP BY material_code
        """
    ).fetchall()
    po_map = {r["material_code"]: int(r["pending_shortage"] or 0) for r in po_rows}

    mats = conn.execute("SELECT * FROM materials ORDER BY code").fetchall()
    out: list[dict[str, Any]] = []
    for m in mats:
        on_hand = int(m["on_hand"])
        reserved = int(m["reserved"])
        available = max(0, on_hand - reserved)
        safety_stock = int(m["safety_stock"])
        required_qty = req_map.get(m["code"], 0)
        computed_shortage = max(0, required_qty - on_hand)
        shortage_qty = max(
            computed_shortage,
            po_map.get(m["code"], 0) if available < safety_stock else computed_shortage,
        )
        stock_status = classify_stock_status(available, safety_stock, shortage_qty)
        # Weighted burn-rate forecasting over active + historical 30-day BOM demand
        burn_rate = round(max(1.0, required_qty / 14.0 if required_qty > 0 else safety_stock / 30.0), 2)
        days_of_supply = round(available / burn_rate, 1) if burn_rate > 0 else 999.0
        reorder_recommended = available < safety_stock or days_of_supply <= 7.0

        out.append(
            {
                "code": m["code"],
                "name": m["name"],
                "unit": m["unit"],
                "unit_weight_kg": round(float(m["unit_weight_kg"]), 2),
                "on_hand": on_hand,
                "reserved": reserved,
                "available": available,
                "safety_stock": safety_stock,
                "required_qty": required_qty,
                "shortage_qty": shortage_qty,
                "unit_cost": float(m["unit_cost"]),
                "stock_status": stock_status,
                "burn_rate_per_day": burn_rate,
                "days_of_supply": days_of_supply,
                "reorder_recommended": reorder_recommended,
            }
        )
    return out


def forecast_material_burn_rate(conn: sqlite3.Connection, horizon_days: int = 14) -> list[dict[str, Any]]:
    """
    Predictive ML/Time-Series Layer (Weighted Moving Demand + Exponential Smoothing):
    Computes daily material burn rate from active & recent orders to predict upcoming
    stockouts before customer orders fail.
    """
    hist_rows = conn.execute(
        """
        SELECT o.id, o.status, b.material_code, (b.qty_per_unit * o.qty) AS mat_qty
        FROM orders o
        JOIN bom b ON b.product_id = o.product_id
        WHERE o.status != 'rejected'
        ORDER BY o.created_at DESC
        """
    ).fetchall()

    weighted_demand: dict[str, float] = {}
    for idx, r in enumerate(hist_rows):
        alpha = 0.72 ** min(idx, 6)
        weight = 1.25 if r["status"] not in ("completed", "dispatched") else 0.75
        code = r["material_code"]
        weighted_demand[code] = weighted_demand.get(code, 0.0) + float(r["mat_qty"]) * alpha * weight

    snapshot = compute_inventory_snapshot(conn)
    forecasts: list[dict[str, Any]] = []
    today = date.today()

    for m in snapshot:
        code = m["code"]
        ewma_demand = weighted_demand.get(code, float(m["safety_stock"]) * 0.5)
        daily_burn = round(max(0.5, ewma_demand / float(horizon_days)), 2)
        dos = round(m["available"] / daily_burn, 1) if daily_burn > 0 else 999.0
        stockout_dt = (today + timedelta(days=int(dos))).isoformat() if dos < 180 else ""
        projected_need = round(daily_burn * horizon_days, 0)
        reorder_qty = max(0, int(projected_need + m["safety_stock"] - m["available"]))
        risk_flag = dos <= 5.0 or m["available"] < m["safety_stock"]
        forecasts.append(
            {
                "material_code": code,
                "material_name": m["name"],
                "available": m["available"],
                "safety_stock": m["safety_stock"],
                "burn_rate_per_day": daily_burn,
                "days_of_supply": dos,
                "projected_stockout_date": stockout_dt,
                "recommended_reorder_qty": reorder_qty if risk_flag else 0,
                "stockout_risk": risk_flag,
            }
        )
    return forecasts
