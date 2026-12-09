import json
import os
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.db import get_conn, log_agent, reset_schema, utc_now_iso


def seed_database(db_path: str | None = None) -> None:
    conn = get_conn(db_path)
    reset_schema(conn)
    now = utc_now_iso()
    today = date.today()

    # 1. Exact 5 Products from specification
    products = [
        ("COMP-200", "Rotary Air Compressor", "Pneumatics", 28500.0, 5),
        ("CONV-400", "Automated Conveyor Module", "Material Handling", 34000.0, 6),
        ("GEN-350", "Industrial Power Generator", "Power Systems", 68000.0, 7),
        ("PUMP-100", "Industrial Water Pump", "Fluid Machinery", 14500.0, 4),
        ("VALVE-50", "Hydraulic Control Valve", "Flow Control", 6200.0, 3),
    ]
    conn.executemany(
        "INSERT INTO products (id, name, category, unit_price, production_days) VALUES (?, ?, ?, ?, ?)",
        products,
    )

    # 2. 8 Raw Materials
    materials = [
        ("MAT-STEEL", "Alloy Steel Casing", "kg", 2.5, 160, 40, 120, 420.0),
        ("MAT-MOTOR", "3-Phase Induction Motor", "pcs", 14.0, 32, 10, 25, 4800.0),
        ("MAT-BEARING", "Precision Ball Bearing", "pcs", 0.4, 240, 90, 150, 220.0),
        ("MAT-GASKET", "High-Temp EPDM Gasket", "pcs", 0.15, 140, 30, 80, 110.0),
        ("MAT-COPPER", "Copper Stator Winding", "kg", 3.2, 65, 25, 60, 960.0),
        ("MAT-CTRL", "PLC Telemetry Controller", "pcs", 1.8, 18, 8, 20, 6500.0),
        ("MAT-VALVE", "Forged Brass Valve Core", "pcs", 1.2, 95, 20, 50, 850.0),
        ("MAT-BELT", "Reinforced Drive Belt", "pcs", 2.0, 42, 12, 35, 1350.0),
    ]
    conn.executemany(
        """
        INSERT INTO materials (code, name, unit, unit_weight_kg, on_hand, reserved, safety_stock, unit_cost)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        materials,
    )

    # 3. Bill of Materials
    boms = [
        ("PUMP-100", "MAT-STEEL", 4),
        ("PUMP-100", "MAT-MOTOR", 1),
        ("PUMP-100", "MAT-BEARING", 6),
        ("PUMP-100", "MAT-GASKET", 2),
        ("COMP-200", "MAT-STEEL", 6),
        ("COMP-200", "MAT-MOTOR", 1),
        ("COMP-200", "MAT-BEARING", 4),
        ("COMP-200", "MAT-VALVE", 2),
        ("GEN-350", "MAT-STEEL", 10),
        ("GEN-350", "MAT-COPPER", 5),
        ("GEN-350", "MAT-CTRL", 1),
        ("GEN-350", "MAT-GASKET", 4),
        ("VALVE-50", "MAT-VALVE", 2),
        ("VALVE-50", "MAT-GASKET", 3),
        ("VALVE-50", "MAT-STEEL", 1),
        ("CONV-400", "MAT-STEEL", 8),
        ("CONV-400", "MAT-MOTOR", 1),
        ("CONV-400", "MAT-BELT", 2),
        ("CONV-400", "MAT-BEARING", 8),
    ]
    conn.executemany(
        "INSERT INTO bom (product_id, material_code, qty_per_unit) VALUES (?, ?, ?)", boms
    )

    # 4. 5 Suppliers
    vendors = [
        ("VND-A", "Bharat Forge Metals", "Chennai", 495.0, 0.94, 1),
        ("VND-B", "Deccan Precision Drives", "Bengaluru", 360.0, 0.97, 1),
        ("VND-C", "Kovai Rapid Components", "Coimbatore", 48.0, 0.91, 1),
        ("VND-D", "Western Industrial Supply", "Pune", 1120.0, 0.86, 1),
        ("VND-E", "Apex ElectroTech Ltd", "Hyderabad", 840.0, 0.93, 1),
    ]
    conn.executemany(
        "INSERT INTO vendors (id, name, city, distance_km, reliability, active) VALUES (?, ?, ?, ?, ?, ?)",
        vendors,
    )

    # 5. Vendor Quotes Matrix
    quotes = [
        ("VND-A", "MAT-STEEL", 415.0, 6, 50),
        ("VND-C", "MAT-STEEL", 445.0, 3, 25),
        ("VND-D", "MAT-STEEL", 390.0, 11, 100),

        ("VND-B", "MAT-MOTOR", 4750.0, 5, 10),
        ("VND-E", "MAT-MOTOR", 4580.0, 8, 15),
        ("VND-C", "MAT-MOTOR", 5050.0, 3, 5),

        ("VND-C", "MAT-BEARING", 215.0, 2, 50),
        ("VND-B", "MAT-BEARING", 205.0, 5, 100),
        ("VND-D", "MAT-BEARING", 190.0, 9, 150),

        ("VND-C", "MAT-GASKET", 105.0, 2, 30),
        ("VND-A", "MAT-GASKET", 98.0, 5, 50),
        ("VND-D", "MAT-GASKET", 92.0, 10, 100),

        ("VND-E", "MAT-COPPER", 940.0, 6, 25),
        ("VND-A", "MAT-COPPER", 985.0, 4, 20),
        ("VND-D", "MAT-COPPER", 900.0, 12, 50),

        ("VND-B", "MAT-CTRL", 6400.0, 5, 5),
        ("VND-E", "MAT-CTRL", 6150.0, 8, 10),
        ("VND-C", "MAT-CTRL", 6850.0, 3, 5),

        ("VND-C", "MAT-VALVE", 840.0, 3, 20),
        ("VND-A", "MAT-VALVE", 810.0, 6, 30),
        ("VND-D", "MAT-VALVE", 780.0, 10, 50),

        ("VND-B", "MAT-BELT", 1320.0, 4, 15),
        ("VND-C", "MAT-BELT", 1390.0, 2, 10),
        ("VND-D", "MAT-BELT", 1240.0, 9, 30),
    ]
    conn.executemany(
        "INSERT INTO vendor_quotes (vendor_id, material_code, unit_price, lead_days, moq) VALUES (?, ?, ?, ?, ?)",
        quotes,
    )

    # 6. Seeded Customer Orders spanning lifecycle stages
    orders = [
        (
            "ORD-1001",
            "Southern Agro Systems",
            "PUMP-100",
            50,
            (today + timedelta(days=21)).isoformat(),
            "Chennai",
            "pending_approval",
            "high",
            725000.0,
            "",
            (today + timedelta(days=10)).isoformat(),
            0,
            11,
            now,
            now,
        ),
        (
            "ORD-1002",
            "Titan Heavy Infra",
            "COMP-200",
            18,
            (today + timedelta(days=14)).isoformat(),
            "Chennai Port Hub",
            "in_transit",
            "medium",
            513000.0,
            "",
            (today + timedelta(days=10)).isoformat(),
            0,
            4,
            now,
            now,
        ),
        (
            "ORD-1003",
            "Meridian Power Grid",
            "GEN-350",
            6,
            (today + timedelta(days=12)).isoformat(),
            "Bengaluru Tech Park",
            "in_production",
            "low",
            408000.0,
            today.isoformat(),
            (today + timedelta(days=7)).isoformat(),
            45,
            5,
            now,
            now,
        ),
        (
            "ORD-1004",
            "Precision Fluidics Ltd",
            "VALVE-50",
            30,
            (today + timedelta(days=7)).isoformat(),
            "Hosur Industrial Estate",
            "dispatched",
            "low",
            186000.0,
            (today - timedelta(days=4)).isoformat(),
            (today - timedelta(days=1)).isoformat(),
            100,
            8,
            now,
            now,
        ),
    ]
    conn.executemany(
        """
        INSERT INTO orders (
            id, customer_name, product_id, qty, due_date, delivery_place, status, risk_level,
            total_value, production_start_date, expected_completion_date, production_progress,
            slack_days, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        orders,
    )

    # 7. Seeded Purchase Orders
    pos = [
        (
            "PO-5001", "ORD-1001", "VND-B", "MAT-MOTOR", 28, 4750.0, 133000.0, 5,
            "pending_approval", "Best weighted score (97% reliability, 5d lead).", 0, None, now
        ),
        (
            "PO-5002", "ORD-1001", "VND-C", "MAT-STEEL", 80, 445.0, 35600.0, 3,
            "pending_approval", "Fastest regional 3d lead time.", 0, None, now
        ),
        (
            "PO-5003", "ORD-1002", "VND-A", "MAT-STEEL", 70, 415.0, 29050.0, 6,
            "approved", "Optimal cost/lead balance from Chennai.", 0, None, now
        ),
        (
            "PO-5004", "ORD-1003", "VND-E", "MAT-COPPER", 30, 940.0, 28200.0, 6,
            "received", "Competitive copper winding quote.", 0, None, now
        ),
    ]
    conn.executemany(
        """
        INSERT INTO purchase_orders (
            id, order_id, vendor_id, material_code, qty, unit_price, total_cost, lead_days,
            status, selection_reason, is_replacement, replaced_po_id, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        pos,
    )

    # 8. Seeded Shipments
    shipments = [
        (
            "SHP-3001", "ORD-1002", "PO-5003", "VND-A", "TCI Express Industrial",
            "Light Cargo Van (500 kg)", 1, 175.0, 495.0, "Alloy Steel Casing × 70",
            10897.5, (today - timedelta(days=1)).isoformat(), (today + timedelta(days=5)).isoformat(),
            (today + timedelta(days=5)).isoformat(), 0, "In Transit", 0, None, now
        ),
        (
            "SHP-3002", "ORD-1003", "PO-5004", "VND-E", "SafeXpress Regional Fleet",
            "Light Cargo Van (500 kg)", 1, 96.0, 840.0, "Copper Stator Winding × 30",
            16752.0, (today - timedelta(days=7)).isoformat(), (today - timedelta(days=1)).isoformat(),
            (today - timedelta(days=1)).isoformat(), 0, "Arrived", 0, None, now
        ),
    ]
    conn.executemany(
        """
        INSERT INTO shipments (
            id, order_id, po_id, vendor_id, carrier, vehicle_type, trips_count,
            total_weight_kg, distance_km, materials_summary, freight_cost, dispatch_date,
            eta_date, original_eta_date, delay_days, status, is_replacement, replaced_shipment_id, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        shipments,
    )

    # 9. Seeded Material Receipt & Finished Dispatch
    conn.execute(
        """
        INSERT INTO material_receipts (id, shipment_id, order_id, po_id, material_code, qty_received, received_at)
        VALUES ('RCP-4001', 'SHP-3002', 'ORD-1003', 'PO-5004', 'MAT-COPPER', 30, ?)
        """,
        (now,),
    )
    conn.execute(
        """
        INSERT INTO finished_dispatches (
            id, order_id, vehicle_type, carrier, delivery_place,
            dispatch_date, customer_eta, quality_checked, delivery_confirmed, status, created_at
        )
        VALUES ('DSP-8001', 'ORD-1004', 'Medium 14ft Truck (1.5T)', 'TCI Express Industrial',
                'Hosur Industrial Estate', ?, ?, 1, 0, 'Dispatched', ?)
        """,
        (today.isoformat(), (today + timedelta(days=2)).isoformat(), now),
    )

    # 10. Seeded Invoices (>15% overpriced, >30 days unpaid, duplicate)
    invoices = [
        (
            "INV-9001", "BFM-2026-441", "PO-5003", "VND-A", 29050.0, 29050.0,
            (today + timedelta(days=12)).isoformat(), "approved", "none", "", now
        ),
        (
            "INV-9002", "AET-2026-889", "PO-5004", "VND-E", 34600.0, 28200.0,
            (today + timedelta(days=9)).isoformat(), "on_hold", "overpriced",
            "Billed ₹34,600 exceeds contract PO ₹28,200 by +22.7% (>15% limit).", now
        ),
        (
            "INV-9003", "KRC-2026-102", "PO-5002", "VND-C", 35600.0, 35600.0,
            (today - timedelta(days=34)).isoformat(), "pending", "overdue",
            "Unpaid for 34 days past due date (>30-day threshold).", now
        ),
        (
            "INV-9004", "BFM-2026-441", "PO-5003", "VND-A", 29050.0, 29050.0,
            (today + timedelta(days=12)).isoformat(), "on_hold", "duplicate",
            "Duplicate invoice number BFM-2026-441 matches INV-9001.", now
        ),
    ]
    conn.executemany(
        """
        INSERT INTO invoices (
            id, invoice_no, po_id, vendor_id, amount, expected_amount,
            due_date, status, anomaly_type, anomaly_reason, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        invoices,
    )

    # 11. Seeded Human Approvals Queue
    alt_vendors_ord1 = [
        {
            "vendor_id": "VND-E",
            "vendor_name": "Apex ElectroTech Ltd",
            "unit_price": 4580.0,
            "lead_days": 8,
            "reliability": 93.0,
        },
        {
            "vendor_id": "VND-C",
            "vendor_name": "Kovai Rapid Components",
            "unit_price": 5050.0,
            "lead_days": 3,
            "reliability": 91.0,
        },
    ]
    approvals = [
        (
            "APR-7001", "purchase_order", "PO-5001", "ORD-1001",
            "PO Authorization — ORD-1001 (Industrial Water Pump × 50)",
            "Approve 2 PO lines (28 Motors from Deccan Precision + 80 kg Steel from Kovai Rapid). Total spend ₹1,76,800 incl. freight.",
            176800.0, "high", "pending", "VND-B", json.dumps(alt_vendors_ord1), "{}", "", "", now, ""
        ),
        (
            "APR-7002", "invoice", "INV-9002", "ORD-1003",
            "Payment Hold — Overpriced Invoice AET-2026-889 (+22.7%)",
            "Vendor Apex ElectroTech billed ₹34,600 vs contract PO ₹28,200 (>15% variance). Finance Agent placed payment hold.",
            34600.0, "medium", "pending", "VND-E", "[]", "{}", "", "", now, ""
        ),
    ]
    conn.executemany(
        """
        INSERT INTO approvals (
            id, entity_type, entity_id, order_id, title, summary, amount, risk_level,
            status, recommended_vendor_id, alt_vendors_json, metadata_json,
            decided_by, decision_note, created_at, decided_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        approvals,
    )

    # 12. Seeded Structured Agent Activity Log
    log_agent(
        conn, "Inventory Agent", "BOM_SHORTAGE_DETECTED",
        "Order ORD-1001 (50 × Industrial Water Pump) needs 200 kg Steel & 50 Motors; detected shortages: 80 kg Steel, 28 Motors.",
        order_id="ORD-1001", level="warning", status="warning",
        input_data={"product_id": "PUMP-100", "qty": 50},
        output_data={"shortages": ["MAT-STEEL: 80", "MAT-MOTOR: 28"]},
    )
    log_agent(
        conn, "Procurement Agent", "SUPPLIERS_SCORED",
        "Compared 3 vendors per shortage for ORD-1001. Selected Deccan Precision Drives (97% rel, 5d) & Kovai Rapid Components (3d).",
        order_id="ORD-1001", level="info", status="success",
        output_data={"selected": ["VND-B", "VND-C"], "estimated_po_spend": 168600},
    )
    log_agent(
        conn, "Finance Agent", "ANOMALY_HOLD",
        "Flagged AET-2026-889 (+22.7% >15% rule), KRC-2026-102 (unpaid 34d >30d rule), and duplicate BFM-2026-441.",
        order_id="ORD-1001", level="warning", status="warning",
        output_data={"duplicate": 1, "overpriced": 1, "overdue": 1},
    )
    log_agent(
        conn, "Transport Agent", "FLEET_TRACKING",
        "SHP-3001 (Light Cargo Van, 175 kg, 495 km) in transit for ORD-1002; SHP-3002 arrived at plant for ORD-1003.",
        order_id="ORD-1002", level="info", status="success",
    )
    log_agent(
        conn, "Operations Agent", "PRODUCTION_SCHEDULED",
        "ORD-1003 running Stage 6 Production (45% progress, 7d cycle); ORD-1004 dispatched via DSP-8001 awaiting delivery confirmation.",
        order_id="ORD-1003", level="success", status="success",
    )
    log_agent(
        conn, "Orchestrator Agent", "CONTROL_TOWER_ONLINE",
        "NEXUS OPS Multi-Agent Control Tower synchronized with SQLite transactions and 6 active departmental agents.",
        level="success", status="success",
    )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    seed_database()
    print("Seeded ops_control_tower/data.db successfully.")
