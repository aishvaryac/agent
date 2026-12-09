import math
import sqlite3
from datetime import date, timedelta
from typing import Any
from backend.db import log_agent
from backend.geo import FACTORY_HUB, estimate_transit_days, haversine_road_km, resolve_local_place


def select_vehicle_and_trips(total_weight_kg: float) -> tuple[str, int, str]:
    """
    Selects optimal vehicle class and computes required trips for heavy cargo.
    Returns (vehicle_type, trips_count, carrier).
    """
    if total_weight_kg <= 300:
        return ("Light Cargo Van (500 kg)", 1, "SafeXpress Regional Fleet")
    if total_weight_kg <= 1500:
        return ("Medium 14ft Truck (1.5T)", 1, "TCI Express Industrial")
    if total_weight_kg <= 5000:
        return ("Heavy 32ft Multi-Axle (5T)", 1, "BlueDart Heavy Freight")
    trips = max(1, math.ceil(total_weight_kg / 5000.0))
    return (f"Heavy 32ft Multi-Axle (5T × {trips} trips)", trips, "BlueDart Heavy Freight")


def plan_vendor_shipments(
    conn: sqlite3.Connection,
    order_id: str,
    due_date_str: str,
    production_days: int,
    po_lines: list[dict[str, Any]],
    log_event: bool = True,
) -> dict[str, Any]:
    """
    Transport Agent:
    - Groups PO materials by vendor
    - Calculates total cargo weight per vendor group
    - Selects suitable vehicle & arranges multiple trips if cargo > vehicle capacity
    - Calculates route distance, freight cost, dispatch date & ETA
    - Checks deadline breach risk across all vendor shipments
    """
    if not po_lines:
        return {
            "needed": False,
            "at_risk": False,
            "total_freight_cost": 0.0,
            "max_eta_date": date.today().isoformat(),
            "shipments": [],
        }

    grouped: dict[str, list[dict[str, Any]]] = {}
    for line in po_lines:
        grouped.setdefault(line["vendor_id"], []).append(line)

    today = date.today()
    due_dt = date.fromisoformat(due_date_str)
    latest_arrival = due_dt - timedelta(days=production_days)

    planned_shipments: list[dict[str, Any]] = []
    any_at_risk = False
    total_freight = 0.0
    max_eta_dt = today

    for vendor_id, v_lines in grouped.items():
        vendor_row = conn.execute(
            "SELECT id, name, city, distance_km FROM vendors WHERE id = ?",
            (vendor_id,),
        ).fetchone()
        distance_km = float(vendor_row["distance_km"]) if vendor_row else 180.0
        vendor_name = vendor_row["name"] if vendor_row else vendor_id

        max_lead = max(int(l["lead_days"]) for l in v_lines)
        total_weight_kg = round(
            sum(int(l["qty"]) * float(l.get("unit_weight_kg", 1.5)) for l in v_lines), 2
        )
        materials_summary = ", ".join(
            f"{l.get('material_name', l['material_code'])} × {l['qty']}" for l in v_lines
        )

        vehicle_type, trips_count, carrier = select_vehicle_and_trips(total_weight_kg)
        # Freight formula: per-trip base ₹1,200 + distance ₹18/km * trips + weight ₹4.5/kg
        freight_cost = round(
            (1200.0 + distance_km * 18.0) * trips_count + total_weight_kg * 4.5, 2
        )

        dispatch_dt = today + timedelta(days=1)
        eta_dt = dispatch_dt + timedelta(days=max_lead)
        at_risk = eta_dt > latest_arrival
        if at_risk:
            any_at_risk = True
        if eta_dt > max_eta_dt:
            max_eta_dt = eta_dt
        total_freight += freight_cost

        planned_shipments.append(
            {
                "vendor_id": vendor_id,
                "vendor_name": vendor_name,
                "po_id": v_lines[0].get("po_id") or v_lines[0].get("id"),
                "carrier": carrier,
                "vehicle_type": vehicle_type,
                "trips_count": trips_count,
                "total_weight_kg": total_weight_kg,
                "distance_km": distance_km,
                "materials_summary": materials_summary,
                "freight_cost": freight_cost,
                "dispatch_date": dispatch_dt.isoformat(),
                "eta_date": eta_dt.isoformat(),
                "at_risk": at_risk,
            }
        )

    if log_event:
        log_agent(
            conn,
            "Transport Agent",
            "SHIPMENTS_PLANNED",
            f"Grouped {len(po_lines)} PO line(s) for {order_id} into {len(planned_shipments)} vendor shipment(s): "
            f"total freight ₹{total_freight:,.0f}, latest ETA {max_eta_dt.isoformat()}"
            + (" [DEADLINE RISK]" if any_at_risk else " [ON SCHEDULE]"),
            order_id=order_id,
            level="warning" if any_at_risk else "info",
            status="warning" if any_at_risk else "success",
            input_data={"po_lines": len(po_lines), "vendors": list(grouped.keys())},
            output_data={
                "shipment_count": len(planned_shipments),
                "total_freight_cost": round(total_freight, 2),
                "max_eta_date": max_eta_dt.isoformat(),
                "at_risk": any_at_risk,
            },
        )

    return {
        "needed": True,
        "at_risk": any_at_risk,
        "total_freight_cost": round(total_freight, 2),
        "max_eta_date": max_eta_dt.isoformat(),
        "shipments": planned_shipments,
    }


def plan_finished_goods_dispatch(
    product_name: str,
    qty: int,
    delivery_place: str,
    delivery_lat: float | None = None,
    delivery_lng: float | None = None,
) -> dict[str, Any]:
    """
    Computes vehicle class, carrier, distance, and customer delivery ETA for Final Dispatch (Stage 9).
    """
    est_weight = qty * 18.0
    vehicle_type, trips_count, carrier = select_vehicle_and_trips(est_weight)
    today = date.today()

    distance_km: float | None = None
    if delivery_lat is not None and delivery_lng is not None:
        distance_km = haversine_road_km(
            FACTORY_HUB["lat"], FACTORY_HUB["lng"], float(delivery_lat), float(delivery_lng)
        )
        transit_days = estimate_transit_days(distance_km)
    else:
        local = resolve_local_place(delivery_place)
        if local:
            distance_km = local["distance_km"]
            transit_days = local["estimated_transit_days"]
        else:
            place_low = delivery_place.lower()
            transit_days = (
                2
                if any(
                    k in place_low
                    for k in ("coimbatore", "chennai", "hosur", "salem", "bengaluru")
                )
                else 3
            )

    customer_eta = (today + timedelta(days=transit_days)).isoformat()
    return {
        "vehicle_type": vehicle_type,
        "trips_count": trips_count,
        "carrier": carrier,
        "distance_km": distance_km,
        "dispatch_date": today.isoformat(),
        "customer_eta": customer_eta,
        "summary": f"{qty} × {product_name} via {vehicle_type} to {delivery_place}",
    }


def plan_corridor_consolidation(shipments: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Identifies multi-vendor / multi-order milk-run truck consolidation opportunities
    along regional corridors (e.g. Coimbatore-Hosur-Bengaluru, Coimbatore-Salem-Chennai)
    to reduce freight cost and CO2 emissions (0.85 kg CO2/km heavy freight baseline).
    """
    active = [s for s in shipments if s.get("status") not in ("Cancelled", "Arrived")]
    corridors: dict[str, list[dict[str, Any]]] = {"Southern Corridor": [], "Western Corridor": []}
    for s in active:
        vid = s.get("vendor_id", "")
        if vid in ("VND-A", "VND-B", "VND-C"):
            corridors["Southern Corridor"].append(s)
        else:
            corridors["Western Corridor"].append(s)

    clusters: list[dict[str, Any]] = []
    total_freight_saved = 0.0
    total_co2_saved_kg = 0.0
    for cname, items in corridors.items():
        if len(items) < 2:
            continue
        combined_weight = sum(float(i.get("total_weight_kg") or 0) for i in items)
        if combined_weight <= 5000.0:
            isolated_freight = sum(float(i.get("freight_cost") or 0) for i in items)
            max_dist = max(float(i.get("distance_km") or 0) for i in items)
            consolidated_freight = round(1200.0 + max_dist * 18.0 + combined_weight * 4.5, 2)
            saved = round(max(0.0, isolated_freight - consolidated_freight), 2)
            isolated_km = sum(float(i.get("distance_km") or 0) for i in items)
            co2_saved = round(max(0.0, (isolated_km - max_dist) * 0.85), 1)
            total_freight_saved += saved
            total_co2_saved_kg += co2_saved
            clusters.append(
                {
                    "corridor": cname,
                    "shipment_ids": [i.get("id") for i in items],
                    "combined_weight_kg": round(combined_weight, 1),
                    "freight_saved_rs": saved,
                    "co2_saved_kg": co2_saved,
                }
            )
    return {
        "consolidated_groups": clusters,
        "total_freight_saved_rs": round(total_freight_saved, 2),
        "total_co2_saved_kg": round(total_co2_saved_kg, 1),
    }
