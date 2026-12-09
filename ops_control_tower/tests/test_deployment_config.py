import os
import sqlite3
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOWER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

from backend.app import _ensure_db, app


def test_cors_allows_only_configured_origins(monkeypatch):
    monkeypatch.setenv("FRONTEND_ORIGINS", "https://app.example, https://preview.example/")
    client = app.test_client()

    allowed = client.get("/api/not-found", headers={"Origin": "https://app.example"})
    blocked = client.get("/api/not-found", headers={"Origin": "https://other.example"})

    assert allowed.headers["Access-Control-Allow-Origin"] == "https://app.example"
    assert "Origin" in allowed.headers["Vary"]
    assert "Access-Control-Allow-Origin" not in blocked.headers


def test_ensure_db_uses_configured_persistent_path(monkeypatch, tmp_path):
    db_path = tmp_path / "operations.db"
    monkeypatch.setenv("OPS_DB_PATH", str(db_path))
    monkeypatch.setattr("backend.app.get_mongo_db", lambda: None)
    monkeypatch.setattr("backend.app.seed_default_mongo_data", lambda _db: None)

    _ensure_db()

    assert db_path.is_file()
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM products").fetchone()[0] > 0
