import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWER_DIR = os.path.join(ROOT_DIR, "ops_control_tower")

if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

os.environ.setdefault("OPS_DB_PATH", "/tmp/nexus_ops_data.db")
os.environ.setdefault("NEXUS_ENV", "production")

from backend.app import _ensure_db, app  # noqa: E402

_ensure_db()