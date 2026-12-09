import os
from datetime import datetime, timezone
from typing import Any

import bcrypt
from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

DEFAULT_MONGO_URI = "mongodb://127.0.0.1:27017/"
DEFAULT_MONGO_DB_NAME = "nexus_ops_enterprise"

DEPARTMENTS = (
    "Executive",
    "Inventory",
    "Procurement",
    "Transport",
    "Finance",
    "Operations",
)

DEPARTMENT_ROLES = (
    "System Administrator",
    "Inventory Manager",
    "Procurement Manager",
    "Transport Manager",
    "Finance Manager",
    "Operations Manager",
    "Inventory",
    "Procurement",
    "Transport",
    "Finance",
    "Operations",
)

ROLE_LEVELS = ("admin", "manager", "employee")

_client: MongoClient | None = None


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def format_date_time(dt: datetime | None = None) -> tuple[str, str, str]:
    """Returns (iso_str, YYYY-MM-DD, HH:MM:SS) in server local/UTC-consistent ISO."""
    target = dt or datetime.now()
    return (
        target.strftime("%Y-%m-%d %H:%M:%S"),
        target.strftime("%Y-%m-%d"),
        target.strftime("%H:%M:%S"),
    )


<<<<<<< HEAD
def _build_mongo_client(uri: str) -> MongoClient:
    kwargs: dict[str, Any] = {"serverSelectionTimeoutMS": 5000}
    lower_uri = uri.lower()
    if lower_uri.startswith("mongodb+srv://") or "tls=true" in lower_uri or "ssl=true" in lower_uri:
        try:
            import certifi

            kwargs["tlsCAFile"] = certifi.where()
        except ImportError:
            pass
    return MongoClient(uri, **kwargs)


def get_mongo_client() -> MongoClient:
    global _client
    uri = (os.environ.get("MONGO_URI") or os.environ.get("MONGO_URL") or DEFAULT_MONGO_URI).strip()
    if _client is None:
        _client = _build_mongo_client(uri)
=======
def get_mongo_client() -> MongoClient:
    global _client
    uri = os.environ.get("MONGO_URI", DEFAULT_MONGO_URI)
    if _client is None:
        _client = MongoClient(uri, serverSelectionTimeoutMS=5000)
>>>>>>> 5d881e4 (Initial commit)
    return _client


def get_mongo_db() -> Database:
<<<<<<< HEAD
    db_name = (
        os.environ.get("MONGO_DB_NAME") or os.environ.get("MONGO_DB") or DEFAULT_MONGO_DB_NAME
    ).strip()
=======
    db_name = os.environ.get("MONGO_DB_NAME", DEFAULT_MONGO_DB_NAME)
>>>>>>> 5d881e4 (Initial commit)
    return get_mongo_client()[db_name]


def reset_mongo_client_for_tests(uri: str | None = None, db_name: str | None = None) -> Database:
    global _client
    if uri:
        os.environ["MONGO_URI"] = uri
    if db_name:
        os.environ["MONGO_DB_NAME"] = db_name
<<<<<<< HEAD
    target_uri = (os.environ.get("MONGO_URI") or os.environ.get("MONGO_URL") or DEFAULT_MONGO_URI).strip()
    _client = _build_mongo_client(target_uri)
=======
    _client = MongoClient(os.environ.get("MONGO_URI", DEFAULT_MONGO_URI), serverSelectionTimeoutMS=5000)
>>>>>>> 5d881e4 (Initial commit)
    return get_mongo_db()


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=10)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def to_object_id(val: str | ObjectId | None) -> ObjectId | None:
    if val is None:
        return None
    if isinstance(val, ObjectId):
        return val
    try:
        return ObjectId(str(val))
    except Exception:
        return None


def serialize_doc(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    if doc is None:
        return None
    out: dict[str, Any] = {}
    for k, v in doc.items():
        if k == "password_hash":
            continue
        if k == "_id":
            out["id"] = str(v)
        elif isinstance(v, ObjectId):
            out[k] = str(v)
        elif isinstance(v, datetime):
            out[k] = v.strftime("%Y-%m-%d %H:%M:%S")
        else:
            out[k] = v
    return out


def ensure_mongo_indexes(db: Database) -> None:
    db.users.create_index([("username", ASCENDING)], unique=True)
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("department", ASCENDING), ("role", ASCENDING)])

    db.login_history.create_index([("user_id", ASCENDING), ("login_at", DESCENDING)])
    db.login_history.create_index([("login_status", ASCENDING)])
    db.login_history.create_index([("token_jti", ASCENDING)], unique=True, sparse=True)

    db.activity_logs.create_index([("user_id", ASCENDING), ("timestamp", DESCENDING)])
    db.activity_logs.create_index([("department", ASCENDING), ("timestamp", DESCENDING)])
    db.activity_logs.create_index([("activity_type", ASCENDING), ("action_status", ASCENDING)])
    db.activity_logs.create_index([("date", DESCENDING)])

    db.approvals.create_index([("status", ASCENDING), ("created_at", DESCENDING)])
    try:
        idx_info = db.approvals.index_information()
        if "sqlite_approval_id_1" in idx_info and "partialFilterExpression" not in idx_info["sqlite_approval_id_1"]:
            db.approvals.drop_index("sqlite_approval_id_1")
    except Exception:
        pass
    db.approvals.create_index(
        [("sqlite_approval_id", ASCENDING)],
        unique=True,
        partialFilterExpression={"sqlite_approval_id": {"$type": "string"}},
    )
    db.approvals.create_index([("department", ASCENDING)])

    db.agent_activities.create_index([("timestamp", DESCENDING)])
    db.agent_activities.create_index([("department", ASCENDING), ("execution_status", ASCENDING)])

    db.department_tasks.create_index([("department", ASCENDING), ("created_at", DESCENDING)])


def reset_synced_mongo_collections(db: Database) -> None:
    """Clears SQLite-mirrored approvals and agent telemetry on demo reset without removing users/logins."""
    db.approvals.delete_many({"sqlite_approval_id": {"$type": "string"}})
    db.agent_activities.delete_many({})


def seed_default_mongo_data(db: Database) -> None:
    """Seeds default enterprise Admin, 5 Department Managers, and initial employee if empty."""
    ensure_mongo_indexes(db)
    if db.users.count_documents({}) > 0:
        return

    ts_str, date_str, time_str = format_date_time()
    seed_accounts = [
        {
            "employee_code": "EMP-0001",
            "username": "admin",
            "name": "Aishvarya C",
            "email": "admin@nexusops.ai",
            "password_hash": hash_password("Admin@123"),
            "department": "Executive",
            "role": "admin",
            "department_role": "System Administrator",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-1001",
            "username": "inv_mgr",
            "name": "Karthik Nair",
            "email": "inventory@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Inventory",
            "role": "manager",
            "department_role": "Inventory Manager",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-1002",
            "username": "proc_mgr",
            "name": "Meera Krishnan",
            "email": "procurement@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Procurement",
            "role": "manager",
            "department_role": "Procurement Manager",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-1003",
            "username": "trans_mgr",
            "name": "Vikramaditya Rao",
            "email": "transport@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Transport",
            "role": "manager",
            "department_role": "Transport Manager",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-1004",
            "username": "fin_mgr",
            "name": "Divya Subramanian",
            "email": "finance@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Finance",
            "role": "manager",
            "department_role": "Finance Manager",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-1005",
            "username": "ops_mgr",
            "name": "Arjun Menon",
            "email": "operations@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Operations",
            "role": "manager",
            "department_role": "Operations Manager",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
        {
            "employee_code": "EMP-2001",
            "username": "rahul_inv",
            "name": "Rahul Sharma",
            "email": "rahul.inv@nexusops.ai",
            "password_hash": hash_password("Nexus@123"),
            "department": "Inventory",
            "role": "employee",
            "department_role": "Inventory",
            "status": "active",
            "is_online": False,
            "last_login_at": "",
            "last_login_date": "",
            "last_login_time": "",
            "last_logout_at": "",
            "login_count": 0,
            "created_at": ts_str,
            "updated_at": ts_str,
        },
    ]
    db.users.insert_many(seed_accounts)

    # Seed initial Operations task samples so Operations Manager sees live department tasks immediately
    ops_mgr = db.users.find_one({"username": "ops_mgr"})
    if ops_mgr and db.department_tasks.count_documents({}) == 0:
        db.department_tasks.insert_many(
            [
                {
                    "task_code": "TSK-101",
                    "title": "Verify CNC Assembly Line Readiness for ORD-1002",
                    "description": "Confirm tooling calibration before alloy steel arrival.",
                    "department": "Operations",
                    "priority": "high",
                    "status": "in_progress",
                    "assigned_to": ops_mgr["username"],
                    "created_by_id": ops_mgr["_id"],
                    "created_by_username": ops_mgr["username"],
                    "related_record_id": "ORD-1002",
                    "date": date_str,
                    "time": time_str,
                    "created_at": ts_str,
                    "updated_at": ts_str,
                },
                {
                    "task_code": "TSK-102",
                    "title": "Pre-Dispatch Quality Gate Checklist for ORD-1003",
                    "description": "Hydrostatic pressure test sign-off for hydraulic valves.",
                    "department": "Operations",
                    "priority": "medium",
                    "status": "pending",
                    "assigned_to": ops_mgr["username"],
                    "created_by_id": ops_mgr["_id"],
                    "created_by_username": ops_mgr["username"],
                    "related_record_id": "ORD-1003",
                    "date": date_str,
                    "time": time_str,
                    "created_at": ts_str,
                    "updated_at": ts_str,
                },
            ]
        )
