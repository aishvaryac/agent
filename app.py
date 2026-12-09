import os
import sys

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
TOWER_DIR = os.path.join(ROOT_DIR, "ops_control_tower")
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

from backend.app import _ensure_db, app  # noqa: E402
from backend.monitor_worker import start_background_monitor  # noqa: E402


if __name__ == "__main__":
    _ensure_db()
    start_background_monitor(interval_sec=45)
    port = int(os.environ.get("PORT", "5000"))
    print(f"NEXUS OPS Waitress Python server running at http://127.0.0.1:{port} (and http://localhost:{port})")
    from waitress import serve

    serve(app, host="0.0.0.0", port=port, threads=8)
