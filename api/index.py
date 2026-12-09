import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWER_DIR = os.path.join(ROOT_DIR, "ops_control_tower")

if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

os.environ.setdefault("OPS_DB_PATH", "/tmp/nexus_ops_data.db")
os.environ.setdefault("NEXUS_ENV", "production")

from backend.app import app  # noqa: E402
from backend.db import get_conn  # noqa: E402
from backend.seed import seed_database  # noqa: E402
from backend.mongo_db import seed_default_mongo_data, get_mongo_db  # noqa: E402

db_path = os.environ["OPS_DB_PATH"]
if not os.path.exists(db_path):
    seed_database(db_path)

conn = get_conn(db_path)
conn.close()

try:
    seed_default_mongo_data(get_mongo_db())
except Exception:
    pass