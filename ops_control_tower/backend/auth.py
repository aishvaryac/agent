import os
import uuid
from datetime import datetime, timedelta, timezone
from functools import wraps
from typing import Any, Callable

import jwt
from flask import g, jsonify, request

from backend.mongo_db import (
    format_date_time,
    get_mongo_db,
    serialize_doc,
    to_object_id,
)

DEFAULT_JWT_SECRET = "nexus-ops-enterprise-jwt-secret-2026-change-in-prod"
JWT_ALGO = "HS256"
JWT_EXPIRY_HOURS = 12


def _jwt_secret() -> str:
    secret = os.environ.get("JWT_SECRET", "").strip()
    env_mode = (os.environ.get("NEXUS_ENV") or os.environ.get("FLASK_ENV") or "").strip().lower()
    if env_mode == "production" and (not secret or secret == DEFAULT_JWT_SECRET or len(secret) < 24):
        raise RuntimeError(
            "Production startup blocked: JWT_SECRET must be set to a strong 24+ character secret."
        )
    return secret or DEFAULT_JWT_SECRET


def issue_access_token(user_doc: dict[str, Any]) -> tuple[str, str]:
    """Issues a signed JWT containing user_id + jti (backend still reloads role from MongoDB)."""
    jti = uuid.uuid4().hex
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_doc["_id"]),
        "username": user_doc["username"],
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRY_HOURS)).timestamp()),
    }
    token = jwt.encode(payload, _jwt_secret(), algorithm=JWT_ALGO)
    return token, jti


def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, _jwt_secret(), algorithms=[JWT_ALGO])


def extract_client_ip() -> str:
    forwarded = request.headers.get("X-Forwarded-For", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr or "127.0.0.1"


def _load_authenticated_user() -> tuple[dict[str, Any] | None, str | None, tuple[dict[str, Any], int] | None]:
    auth_header = request.headers.get("Authorization", "").strip()
    if not auth_header.lower().startswith("bearer "):
        return None, None, ({"ok": False, "error": "Authentication required (missing Bearer token)."}, 401)
    token = auth_header[7:].strip()
    if not token:
        return None, None, ({"ok": False, "error": "Authentication token is empty."}, 401)

    try:
        claims = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        return None, None, ({"ok": False, "error": "Session expired. Please sign in again."}, 401)
    except jwt.InvalidTokenError:
        return None, None, ({"ok": False, "error": "Invalid authentication token."}, 401)

    oid = to_object_id(claims.get("sub"))
    if not oid:
        return None, None, ({"ok": False, "error": "Invalid user identity in token."}, 401)

    db = get_mongo_db()
    user = db.users.find_one({"_id": oid})
    if not user:
        return None, None, ({"ok": False, "error": "Account no longer exists."}, 401)
    if user.get("status") != "active":
        return None, None, ({"ok": False, "error": "Account is deactivated. Contact your Administrator."}, 403)

    jti = str(claims.get("jti") or "")
    # Reject revoked tokens if explicitly logged out
    if jti:
        session = db.login_history.find_one({"token_jti": jti})
        if session and session.get("login_status") == "Offline" and session.get("logout_at"):
            return None, None, ({"ok": False, "error": "Session has been logged out. Please sign in again."}, 401)

    return user, jti, None


def require_auth(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        user, jti, err = _load_authenticated_user()
        if err:
            body, code = err
            return jsonify(body), code
        g.current_user = user
        g.current_user_safe = serialize_doc(user)
        g.token_jti = jti
        return fn(*args, **kwargs)

    return wrapper


def require_admin(fn: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        user, jti, err = _load_authenticated_user()
        if err:
            body, code = err
            return jsonify(body), code
        if user.get("role") != "admin":
            return (
                jsonify(
                    {
                        "ok": False,
                        "error": "Forbidden: Administrator privileges required.",
                    }
                ),
                403,
            )
        g.current_user = user
        g.current_user_safe = serialize_doc(user)
        g.token_jti = jti
        return fn(*args, **kwargs)

    return wrapper


def require_departments(*allowed_departments: str) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    allowed = {d.lower() for d in allowed_departments}

    def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            user, jti, err = _load_authenticated_user()
            if err:
                body, code = err
                return jsonify(body), code
            user_dept = str(user.get("department", "")).lower()
            if user.get("role") != "admin" and user_dept not in allowed:
                return (
                    jsonify(
                        {
                            "ok": False,
                            "error": f"Forbidden: Access restricted to {', '.join(allowed_departments)} department(s).",
                        }
                    ),
                    403,
                )
            g.current_user = user
            g.current_user_safe = serialize_doc(user)
            g.token_jti = jti
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def record_login_session(user_doc: dict[str, Any], token_jti: str, ip_address: str) -> dict[str, Any]:
    """Updates user login stats & creates a LoginHistory document without duplicates."""
    db = get_mongo_db()
    now_dt = datetime.now()
    ts_str, date_str, time_str = format_date_time(now_dt)

    # Close any stale open session if token_jti somehow existed, else insert new session
    existing = db.login_history.find_one({"token_jti": token_jti})
    if existing:
        return serialize_doc(existing) or {}

    # Mark any prior dangling online sessions for same user as closed cleanly
    db.login_history.update_many(
        {"user_id": user_doc["_id"], "login_status": "Online"},
        {"$set": {"login_status": "Offline", "logout_at": ts_str}},
    )

    session_doc = {
        "user_id": user_doc["_id"],
        "username": user_doc["username"],
        "employee_name": user_doc["name"],
        "email": user_doc["email"],
        "department": user_doc["department"],
        "role": user_doc["role"],
        "department_role": user_doc.get("department_role", ""),
        "login_at": ts_str,
        "login_date": date_str,
        "login_time": time_str,
        "logout_at": "",
        "session_duration_sec": None,
        "ip_address": ip_address,
        "login_status": "Online",
        "token_jti": token_jti,
    }
    res = db.login_history.insert_one(session_doc)
    session_doc["_id"] = res.inserted_id

    db.users.update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "is_online": True,
                "last_login_at": ts_str,
                "last_login_date": date_str,
                "last_login_time": time_str,
                "updated_at": ts_str,
            },
            "$inc": {"login_count": 1},
        },
    )
    return serialize_doc(session_doc) or {}


def record_logout_session(user_doc: dict[str, Any], token_jti: str) -> dict[str, Any] | None:
    """Marks the current session Offline with server-side logout timestamp and duration."""
    db = get_mongo_db()
    now_dt = datetime.now()
    ts_str, _, _ = format_date_time(now_dt)

    query: dict[str, Any] = {"user_id": user_doc["_id"], "login_status": "Online"}
    if token_jti:
        match = db.login_history.find_one({"token_jti": token_jti})
        if match:
            query = {"_id": match["_id"]}

    session = db.login_history.find_one(query, sort=[("login_at", -1)])
    already_closed = False
    duration_sec = 0

    if session:
        if session.get("login_status") == "Offline" and session.get("logout_at"):
            already_closed = True
        else:
            try:
                login_dt = datetime.strptime(session["login_at"], "%Y-%m-%d %H:%M:%S")
                duration_sec = max(0, int((now_dt - login_dt).total_seconds()))
            except Exception:
                duration_sec = 0
            db.login_history.update_one(
                {"_id": session["_id"]},
                {
                    "$set": {
                        "login_status": "Offline",
                        "logout_at": ts_str,
                        "session_duration_sec": duration_sec,
                    }
                },
            )

    db.users.update_one(
        {"_id": user_doc["_id"]},
        {"$set": {"is_online": False, "last_logout_at": ts_str, "updated_at": ts_str}},
    )

    if already_closed:
        return None
    updated = db.login_history.find_one({"_id": session["_id"]}) if session else None
    return serialize_doc(updated)
