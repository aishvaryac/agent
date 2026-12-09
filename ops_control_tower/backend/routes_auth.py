import re
import uuid
from datetime import datetime, timedelta
from typing import Any

from flask import Blueprint, g, jsonify, request
from pymongo.errors import DuplicateKeyError

from backend.auth import (
    extract_client_ip,
    issue_access_token,
    record_login_session,
    record_logout_session,
    require_admin,
    require_auth,
)
from backend.monitoring import log_employee_activity
from backend.mongo_db import (
    DEPARTMENTS,
    ROLE_LEVELS,
    format_date_time,
    get_mongo_db,
    hash_password,
    seed_default_mongo_data,
    serialize_doc,
    verify_password,
)

auth_bp = Blueprint("auth_bp", __name__)

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _infer_department_role(role: str, department: str, explicit: str = "") -> str:
    clean = explicit.strip()
    if clean:
        return clean
    if role == "admin":
        return "System Administrator"
    if role == "manager":
        return f"{department} Manager"
    return department


def create_user_account(data: dict[str, Any], created_by: dict[str, Any] | None = None) -> tuple[dict[str, Any], int]:
    db = get_mongo_db()
    seed_default_mongo_data(db)

    username = str(data.get("username", "")).strip().lower()
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    department = str(data.get("department", "")).strip()
    role = str(data.get("role", "employee")).strip().lower()
    dept_role = str(data.get("department_role", "")).strip()

    if not username or len(username) < 3 or not re.match(r"^[a-z0-9_.-]+$", username):
        return (
            {
                "ok": False,
                "error": "Username must be at least 3 characters (letters, numbers, _, ., -).",
            },
            400,
        )
    if not name:
        return ({"ok": False, "error": "Employee full name is required."}, 400)
    if not email or not EMAIL_RE.match(email):
        return ({"ok": False, "error": "A valid email address is required."}, 400)
    if len(password) < 6:
        return ({"ok": False, "error": "Password must be at least 6 characters long."}, 400)
    if department not in DEPARTMENTS:
        return (
            {"ok": False, "error": f"Department must be one of: {', '.join(DEPARTMENTS)}."},
            400,
        )
    if role not in ROLE_LEVELS:
        return (
            {"ok": False, "error": f"Role must be one of: {', '.join(ROLE_LEVELS)}."},
            400,
        )

    ts_str, _, _ = format_date_time()
    emp_code = f"EMP-{uuid.uuid4().hex[:5].upper()}"
    doc = {
        "employee_code": emp_code,
        "username": username,
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "department": department,
        "role": role,
        "department_role": _infer_department_role(role, department, dept_role),
        "status": "active",
        "is_online": False,
        "last_login_at": "",
        "last_login_date": "",
        "last_login_time": "",
        "last_logout_at": "",
        "login_count": 0,
        "created_at": ts_str,
        "updated_at": ts_str,
    }

    try:
        res = db.users.insert_one(doc)
        doc["_id"] = res.inserted_id
    except DuplicateKeyError:
        return ({"ok": False, "error": "Username or email is already registered."}, 409)

    safe_user = serialize_doc(doc) or {}
    log_employee_activity(
        created_by,
        action_performed="USER_CREATED",
        description=f"Created {role} account '{username}' ({name}) in {department} department.",
        activity_type="user_management",
        related_record_id=safe_user.get("id", ""),
        action_status="completed",
        department_override="Executive",
    )
    return ({"ok": True, "user": safe_user}, 201)


@auth_bp.route("/api/auth/register", methods=["POST"])
@require_admin
def api_register():
    body = request.get_json(silent=True) or {}
    payload, code = create_user_account(body, created_by=g.current_user)
    return jsonify(payload), code


MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 5


@auth_bp.route("/api/auth/login", methods=["POST"])
def api_login():
    db = get_mongo_db()
    seed_default_mongo_data(db)

    body = request.get_json(silent=True) or {}
    identifier = str(body.get("username") or body.get("email") or "").strip().lower()
    password = str(body.get("password") or "")

    if not identifier or not password:
        return (
            jsonify({"ok": False, "error": "Username/email and password are required."}),
            400,
        )

    now_dt = datetime.now()
    ip_addr = extract_client_ip()
    rate_key = f"{identifier}|{ip_addr}"
    attempt_rec = db.login_attempts.find_one({"key": rate_key})
    if attempt_rec and attempt_rec.get("locked_until"):
        try:
            locked_until = datetime.strptime(attempt_rec["locked_until"], "%Y-%m-%d %H:%M:%S")
            if now_dt < locked_until:
                wait_sec = max(1, int((locked_until - now_dt).total_seconds()))
                return (
                    jsonify(
                        {
                            "ok": False,
                            "error": f"Too many failed login attempts. Try again in {wait_sec}s.",
                        }
                    ),
                    429,
                )
        except Exception:
            pass

    user = db.users.find_one({"$or": [{"username": identifier}, {"email": identifier}]})
    if not user or not verify_password(password, user.get("password_hash", "")):
        fails = int(attempt_rec.get("count", 0)) + 1 if attempt_rec else 1
        lock_str = ""
        if fails >= MAX_FAILED_ATTEMPTS:
            lock_str = (now_dt + timedelta(minutes=LOCKOUT_MINUTES)).strftime("%Y-%m-%d %H:%M:%S")
        db.login_attempts.update_one(
            {"key": rate_key},
            {"$set": {"key": rate_key, "count": fails, "locked_until": lock_str}},
            upsert=True,
        )
        if lock_str:
            return (
                jsonify(
                    {
                        "ok": False,
                        "error": f"Account temporarily locked after {MAX_FAILED_ATTEMPTS} failed attempts. Try again in {LOCKOUT_MINUTES} minutes.",
                    }
                ),
                429,
            )
        return jsonify({"ok": False, "error": "Invalid username/email or password."}), 401

    if user.get("status") != "active":
        return (
            jsonify(
                {
                    "ok": False,
                    "error": "Your account is deactivated. Please contact the Administrator.",
                }
            ),
            403,
        )

    db.login_attempts.delete_one({"key": rate_key})

    token, jti = issue_access_token(user)
    session_info = record_login_session(user, jti, ip_addr)
    fresh_user = db.users.find_one({"_id": user["_id"]})

    log_employee_activity(
        fresh_user,
        action_performed="EMPLOYEE_LOGIN",
        description=f"{user['username']} ({user.get('department_role', user['department'])}) signed in from {ip_addr}.",
        activity_type="auth",
        related_record_id=session_info.get("id", ""),
        action_status="completed",
        dedupe_key=f"login:{jti}",
    )

    return jsonify(
        {
            "ok": True,
            "token": token,
            "user": serialize_doc(fresh_user),
            "session": session_info,
        }
    )


@auth_bp.route("/api/auth/logout", methods=["POST"])
@require_auth
def api_logout():
    user = g.current_user
    jti = getattr(g, "token_jti", "")
    session = record_logout_session(user, jti)
    if session is not None:
        log_employee_activity(
            user,
            action_performed="EMPLOYEE_LOGOUT",
            description=f"{user['username']} signed out (session duration: {session.get('session_duration_sec', 0)}s).",
            activity_type="auth",
            related_record_id=session.get("id", ""),
            action_status="completed",
            dedupe_key=f"logout:{jti or session.get('id', '')}",
        )
    return jsonify({"ok": True, "message": "Signed out cleanly.", "session": session})


@auth_bp.route("/api/auth/me", methods=["GET"])
@require_auth
def api_me():
    return jsonify({"ok": True, "user": g.current_user_safe})
