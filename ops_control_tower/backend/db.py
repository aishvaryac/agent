import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "data.db")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _ensure_orders_geo_columns(conn: sqlite3.Connection) -> None:
    tbl = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='orders'"
    ).fetchone()
    if not tbl:
        return
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
    for col_name, col_type in (
        ("delivery_lat", "REAL"),
        ("delivery_lng", "REAL"),
        ("delivery_distance_km", "REAL"),
    ):
        if col_name not in cols:
            conn.execute(f"ALTER TABLE orders ADD COLUMN {col_name} {col_type};")


def _ensure_extended_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS agent_negotiations (
            id TEXT PRIMARY KEY,
            order_id TEXT,
            material_code TEXT,
            policy_preset TEXT NOT NULL DEFAULT 'balanced',
            weights_json TEXT NOT NULL DEFAULT '{}',
            consensus_vendor_id TEXT,
            consensus_vendor_name TEXT,
            consensus_strategy TEXT NOT NULL DEFAULT '',
            estimated_cost REAL NOT NULL DEFAULT 0,
            baseline_cost REAL NOT NULL DEFAULT 0,
            savings_rs REAL NOT NULL DEFAULT 0,
            projected_slack_days INTEGER NOT NULL DEFAULT 0,
            consensus_score REAL NOT NULL DEFAULT 0,
            requires_human_approval INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'proposed',
            payload_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS stock_movements (
            id TEXT PRIMARY KEY,
            material_code TEXT NOT NULL,
            movement_type TEXT NOT NULL,
            delta_qty INTEGER NOT NULL,
            balance_after INTEGER NOT NULL,
            reference_id TEXT NOT NULL DEFAULT '',
            reason TEXT NOT NULL DEFAULT '',
            actor TEXT NOT NULL DEFAULT 'system',
            created_at TEXT NOT NULL,
            FOREIGN KEY (material_code) REFERENCES materials(code)
        );
        """
    )


def get_conn(db_path: str | None = None) -> sqlite3.Connection:
    path = db_path or os.environ.get("OPS_DB_PATH") or DEFAULT_DB_PATH
    conn = sqlite3.connect(path, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    _ensure_orders_geo_columns(conn)
    _ensure_extended_tables(conn)
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    unit_price REAL NOT NULL,
    production_days INTEGER NOT NULL DEFAULT 4
);

CREATE TABLE IF NOT EXISTS materials (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    unit_weight_kg REAL NOT NULL DEFAULT 1.0,
    on_hand INTEGER NOT NULL DEFAULT 0,
    reserved INTEGER NOT NULL DEFAULT 0,
    safety_stock INTEGER NOT NULL DEFAULT 20,
    unit_cost REAL NOT NULL DEFAULT 100.0
);

CREATE TABLE IF NOT EXISTS bom (
    product_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    qty_per_unit INTEGER NOT NULL,
    PRIMARY KEY (product_id, material_code),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (material_code) REFERENCES materials(code)
);

CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    distance_km REAL NOT NULL DEFAULT 120.0,
    reliability REAL NOT NULL DEFAULT 0.90,
    active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vendor_quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    unit_price REAL NOT NULL,
    lead_days INTEGER NOT NULL,
    moq INTEGER NOT NULL DEFAULT 10,
    FOREIGN KEY (vendor_id) REFERENCES vendors(id),
    FOREIGN KEY (material_code) REFERENCES materials(code)
);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    customer_name TEXT NOT NULL DEFAULT 'Apex Industrial Corp',
    product_id TEXT NOT NULL,
    qty INTEGER NOT NULL,
    due_date TEXT NOT NULL,
    delivery_place TEXT NOT NULL DEFAULT 'Chennai',
    delivery_lat REAL,
    delivery_lng REAL,
    delivery_distance_km REAL,
    status TEXT NOT NULL DEFAULT 'new',
    risk_level TEXT NOT NULL DEFAULT 'low',
    total_value REAL NOT NULL DEFAULT 0,
    production_start_date TEXT NOT NULL DEFAULT '',
    expected_completion_date TEXT NOT NULL DEFAULT '',
    production_progress INTEGER NOT NULL DEFAULT 0,
    slack_days INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS order_reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    qty_reserved INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(order_id, material_code),
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (material_code) REFERENCES materials(code)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    vendor_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    qty INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_cost REAL NOT NULL,
    lead_days INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_approval',
    selection_reason TEXT NOT NULL DEFAULT '',
    is_replacement INTEGER NOT NULL DEFAULT 0,
    replaced_po_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (vendor_id) REFERENCES vendors(id),
    FOREIGN KEY (material_code) REFERENCES materials(code)
);

CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    po_id TEXT,
    vendor_id TEXT NOT NULL,
    carrier TEXT NOT NULL,
    vehicle_type TEXT NOT NULL DEFAULT 'Medium 14ft Truck',
    trips_count INTEGER NOT NULL DEFAULT 1,
    total_weight_kg REAL NOT NULL DEFAULT 0,
    distance_km REAL NOT NULL DEFAULT 0,
    materials_summary TEXT NOT NULL DEFAULT '',
    freight_cost REAL NOT NULL DEFAULT 0,
    dispatch_date TEXT NOT NULL,
    eta_date TEXT NOT NULL,
    original_eta_date TEXT NOT NULL,
    delay_days INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Planned',
    is_replacement INTEGER NOT NULL DEFAULT 0,
    replaced_shipment_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (vendor_id) REFERENCES vendors(id)
);

CREATE TABLE IF NOT EXISTS material_receipts (
    id TEXT PRIMARY KEY,
    shipment_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    po_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    qty_received INTEGER NOT NULL,
    received_at TEXT NOT NULL,
    UNIQUE(shipment_id, po_id),
    FOREIGN KEY (shipment_id) REFERENCES shipments(id),
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (material_code) REFERENCES materials(code)
);

CREATE TABLE IF NOT EXISTS finished_dispatches (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL UNIQUE,
    vehicle_type TEXT NOT NULL,
    carrier TEXT NOT NULL,
    delivery_place TEXT NOT NULL,
    dispatch_date TEXT NOT NULL,
    customer_eta TEXT NOT NULL,
    quality_checked INTEGER NOT NULL DEFAULT 1,
    delivery_confirmed INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Dispatched',
    created_at TEXT NOT NULL,
    delivered_at TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_no TEXT NOT NULL,
    po_id TEXT,
    vendor_id TEXT NOT NULL,
    amount REAL NOT NULL,
    expected_amount REAL NOT NULL,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    anomaly_type TEXT NOT NULL DEFAULT 'none',
    anomaly_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (vendor_id) REFERENCES vendors(id)
);

CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    order_id TEXT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    risk_level TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'pending',
    recommended_vendor_id TEXT,
    alt_vendors_json TEXT NOT NULL DEFAULT '[]',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    decided_by TEXT NOT NULL DEFAULT '',
    decision_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    decided_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS agent_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_name TEXT NOT NULL,
    order_id TEXT,
    level TEXT NOT NULL DEFAULT 'info',
    status TEXT NOT NULL DEFAULT 'success',
    action TEXT NOT NULL,
    input_json TEXT NOT NULL DEFAULT '{}',
    output_json TEXT NOT NULL DEFAULT '{}',
    error_details TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_negotiations (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    material_code TEXT,
    policy_preset TEXT NOT NULL DEFAULT 'balanced',
    weights_json TEXT NOT NULL DEFAULT '{}',
    consensus_vendor_id TEXT,
    consensus_vendor_name TEXT,
    consensus_strategy TEXT NOT NULL DEFAULT '',
    estimated_cost REAL NOT NULL DEFAULT 0,
    baseline_cost REAL NOT NULL DEFAULT 0,
    savings_rs REAL NOT NULL DEFAULT 0,
    projected_slack_days INTEGER NOT NULL DEFAULT 0,
    consensus_score REAL NOT NULL DEFAULT 0,
    requires_human_approval INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'proposed',
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    material_code TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    delta_qty INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reference_id TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    actor TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL,
    FOREIGN KEY (material_code) REFERENCES materials(code)
);
"""


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_SQL)
    conn.commit()


def reset_schema(conn: sqlite3.Connection) -> None:
    conn.execute("PRAGMA foreign_keys = OFF;")
    tables = [
        "stock_movements",
        "agent_negotiations",
        "agent_log",
        "approvals",
        "invoices",
        "finished_dispatches",
        "material_receipts",
        "shipments",
        "purchase_orders",
        "order_reservations",
        "orders",
        "vendor_quotes",
        "vendors",
        "bom",
        "materials",
        "products",
    ]
    for t in tables:
        conn.execute(f"DROP TABLE IF EXISTS {t};")
    conn.execute("PRAGMA foreign_keys = ON;")
    init_db(conn)


def log_agent(
    conn: sqlite3.Connection,
    agent_name: str,
    action: str,
    message: str,
    order_id: str | None = None,
    level: str = "info",
    status: str = "success",
    input_data: dict[str, Any] | None = None,
    output_data: dict[str, Any] | None = None,
    error_details: str = "",
) -> None:
    conn.execute(
        """
        INSERT INTO agent_log (
            agent_name, order_id, level, status, action,
            input_json, output_json, error_details, message, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            agent_name,
            order_id,
            level,
            status,
            action,
            json.dumps(input_data or {}),
            json.dumps(output_data or {}),
            str(error_details or ""),
            message,
            utc_now_iso(),
        ),
    )
