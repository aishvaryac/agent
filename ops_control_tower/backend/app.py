import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOWER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if TOWER_DIR not in sys.path:
    sys.path.insert(0, TOWER_DIR)

try:
    from dotenv import load_dotenv

    load_dotenv(os.path.join(ROOT_DIR, ".env"))
except ImportError:
    pass

from flask import Flask, g, jsonify, request, send_from_directory

from backend.auth import require_admin, require_auth
from backend.butterfly import run_butterfly_effect
from backend.db import DEFAULT_DB_PATH, get_conn
from backend.geo import geocode_place, reverse_geocode
from backend.llm import answer_ops_query
from backend.nexos import (
    generate,
    ollama_status,
    route_question,
    save_training_dataset,
    select_model,
    start_training,
    training_status,
    verified_agent_context,
)
from backend.monitor_worker import run_proactive_scan, start_background_monitor
from backend.monitoring import (
    ENTITY_DEPARTMENT_MAP,
    filter_state_by_role,
    get_admin_overview_stats,
    log_employee_activity,
    sync_sqlite_to_mongo,
)
from backend.mongo_db import get_mongo_db, reset_synced_mongo_collections, seed_default_mongo_data
from backend.negotiation import apply_negotiation_to_approval, list_negotiations, run_agent_negotiation
from backend.orchestrator import (
    ValidationError,
    advance_order_stage,
    compute_roi_metrics,
    create_order,
    decide_approval,
    get_state,
    reschedule_shipment,
    run_all_agents,
    run_whatif_simulation,
    simulate_delay,
    update_shipment_status,
)
from backend.routes_admin import admin_bp
from backend.routes_auth import auth_bp
from backend.seed import seed_database

DIST_DIR = os.path.join(ROOT_DIR, "dist")
LEGACY_FRONTEND_DIR = os.path.join(TOWER_DIR, "frontend")

app = Flask(__name__, static_folder=None)
app.register_blueprint(auth_bp)
app.register_blueprint(admin_bp)


def _ensure_db() -> None:
    if not os.path.exists(DEFAULT_DB_PATH):
        seed_database(DEFAULT_DB_PATH)
    try:
        seed_default_mongo_data(get_mongo_db())
    except Exception:
        # Allows offline SQLite unit tests that don't touch MongoDB to keep working
        pass


def _ui_dir() -> str:
    if os.path.isfile(os.path.join(DIST_DIR, "index.html")):
        return DIST_DIR
    return LEGACY_FRONTEND_DIR


@app.route("/api/health", methods=["GET"])
def api_health():
    mongo_ok = False
    try:
        get_mongo_db().command("ping")
        mongo_ok = True
    except Exception:
        mongo_ok = False
    return jsonify({"ok": True, "sqlite": True, "mongodb": mongo_ok})


@app.route("/api/state", methods=["GET"])
@require_auth
def api_state():
    _ensure_db()
    conn = get_conn()
    try:
        sync_sqlite_to_mongo(conn)
        full_state = get_state(conn)
        return jsonify(filter_state_by_role(full_state, g.current_user))
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/orders", methods=["POST"])
@require_auth
def api_create_order():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    conn = get_conn()
    try:
        res = create_order(
            conn,
            product_id=body.get("product_id", ""),
            qty=body.get("qty"),
            due_date_str=body.get("due_date", ""),
            delivery_place=body.get("delivery_place"),
            customer_name=body.get("customer_name", "Apex Industrial Corp"),
            idempotency_key=body.get("idempotency_key"),
            delivery_lat=body.get("delivery_lat"),
            delivery_lng=body.get("delivery_lng"),
        )
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        order_obj = res.get("order") or {}
        if not res.get("duplicate_prevented"):
            log_employee_activity(
                g.current_user,
                action_performed="ORDER_CREATED",
                description=(
                    f"Placed order {order_obj.get('id', '')} for {order_obj.get('qty', '')} × "
                    f"{order_obj.get('product_id', '')} -> {order_obj.get('delivery_place', '')}."
                ),
                activity_type="order",
                related_record_id=order_obj.get("id", ""),
                action_status="completed",
            )
        state = filter_state_by_role(get_state(conn), g.current_user)
        return jsonify({"ok": True, "result": res, "state": state}), 201
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/orders/<order_id>/advance", methods=["POST"])
@require_auth
def api_advance_order(order_id: str):
    _ensure_db()
    body = request.get_json(silent=True) or {}
    stage_action = str(body.get("action", "")).strip()
    conn = get_conn()
    try:
        res = advance_order_stage(conn, order_id, stage_action)
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        action_label = "TASK_COMPLETED" if stage_action == "confirm_delivery" else "TASK_UPDATED"
        log_employee_activity(
            g.current_user,
            action_performed=action_label,
            description=f"Order {order_id} stage action '{stage_action}' -> status '{res.get('status', '')}'.",
            activity_type="operations",
            related_record_id=order_id,
            action_status="completed",
        )
        return jsonify(
            {
                "ok": True,
                "order": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/approvals/<approval_id>/decide", methods=["POST"])
@require_auth
def api_decide_approval(approval_id: str):
    _ensure_db()
    body = request.get_json(silent=True) or {}
    decision = str(body.get("decision", "")).strip().lower()
    note = str(body.get("note", "")).strip()[:240]
    conn = get_conn()
    try:
        ap_row = conn.execute("SELECT * FROM approvals WHERE id = ?", (approval_id,)).fetchone()
        if not ap_row:
            # Fallback: resolve MongoDB approval ObjectId, sqlite_approval_id, or entity_id
            from backend.routes_admin import _find_mongo_approval, _resolve_approval_action

            mongo_ap = _find_mongo_approval(get_mongo_db(), approval_id)
            if not mongo_ap:
                return jsonify({"ok": False, "error": f"Approval {approval_id} not found."}), 404
            if mongo_ap.get("sqlite_approval_id"):
                approval_id = mongo_ap["sqlite_approval_id"]
                ap_row = conn.execute("SELECT * FROM approvals WHERE id = ?", (approval_id,)).fetchone()
                if not ap_row:
                    return jsonify({"ok": False, "error": f"Approval {approval_id} not found."}), 404
            else:
                payload, code = _resolve_approval_action(approval_id, decision)
                if code == 200:
                    payload["state"] = filter_state_by_role(get_state(conn), g.current_user)
                return jsonify(payload), code

        ap_dept = ENTITY_DEPARTMENT_MAP.get(ap_row["entity_type"], "Operations")
        caller = g.current_user

        actor_label = f"{caller['name']} ({caller.get('department_role', caller['role'])})"
        res = decide_approval(
            conn,
            approval_id=approval_id,
            decision=decision,
            decided_by=actor_label,
            note=note,
            alt_vendor_id=body.get("alt_vendor_id"),
        )
        sync_sqlite_to_mongo(conn, actor_user=caller)

        action_name = (
            "SUPPLIER_COMPARISON_CHANGED"
            if decision == "change_vendor"
            else f"APPROVAL_{'APPROVED' if decision == 'approve' else 'REJECTED'}"
        )
        log_employee_activity(
            caller,
            action_performed=action_name,
            description=f"{decision.replace('_', ' ').title()} approval {approval_id} ({ap_row['title']}). Note: {note or 'None'}",
            activity_type="approval",
            related_record_id=approval_id,
            action_status="completed",
            department_override=ap_dept,
        )
        return jsonify(
            {
                "ok": True,
                "approval": res,
                "state": filter_state_by_role(get_state(conn), caller),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/shipments/<shipment_id>/status", methods=["POST"])
@require_auth
def api_shipment_status(shipment_id: str):
    _ensure_db()
    body = request.get_json(silent=True) or {}
    new_status = str(body.get("status", "")).strip()
    conn = get_conn()
    try:
        res = update_shipment_status(conn, shipment_id, new_status)
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="TRANSPORT_SCHEDULE_UPDATED",
            description=f"Updated shipment {shipment_id} status to '{new_status}'.",
            activity_type="transport",
            related_record_id=shipment_id,
            action_status="completed",
            department_override="Transport",
        )
        return jsonify(
            {
                "ok": True,
                "shipment": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/shipments/<shipment_id>/reschedule", methods=["POST"])
@require_auth
def api_shipment_reschedule(shipment_id: str):
    _ensure_db()
    body = request.get_json(silent=True) or {}
    conn = get_conn()
    try:
        res = reschedule_shipment(
            conn,
            shipment_id=shipment_id,
            eta_date=body.get("eta_date"),
            vehicle_type=body.get("vehicle_type"),
            carrier=body.get("carrier"),
        )
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="TRANSPORT_RESCHEDULED",
            description=f"Rescheduled shipment {shipment_id} to ETA {res.get('eta_date')} ({res.get('vehicle_type')}).",
            activity_type="transport",
            related_record_id=shipment_id,
            action_status="completed",
            department_override="Transport",
        )
        return jsonify(
            {
                "ok": True,
                "shipment": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/ai/butterfly-effect", methods=["POST"])
@require_auth
def api_butterfly_effect():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    conn = get_conn()
    try:
        res = run_butterfly_effect(
            conn,
            scenario_type=body.get("scenario_type", "supplier_delay"),
            magnitude=body.get("magnitude", 7),
            target_id=body.get("target_id"),
            secondary_shock_pct=body.get("secondary_shock_pct", 15),
        )
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="BUTTERFLY_EFFECT_SIMULATED",
            description=(
                f"Butterfly Effect ({res['scenario_label']}, mag {res['magnitude']}): "
                f"{res['impact_summary']['risk_tier']} risk, "
                f"{res['impact_summary']['affected_orders_count']} orders impacted."
            ),
            activity_type="simulation",
            related_record_id=res["scenario_id"],
            action_status="completed",
            department_override="Operations",
        )
        return jsonify(
            {
                "ok": True,
                "butterfly": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/agents/negotiations", methods=["GET"])
@require_auth
def api_list_negotiations():
    _ensure_db()
    conn = get_conn()
    try:
        return jsonify({"ok": True, "negotiations": list_negotiations(conn)})
    finally:
        conn.close()


@app.route("/api/agents/negotiate", methods=["POST"])
@require_auth
def api_run_negotiation():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    conn = get_conn()
    try:
        res = run_agent_negotiation(
            conn,
            order_id=body.get("order_id"),
            material_code=body.get("material_code"),
            policy_preset=body.get("policy_preset", "balanced"),
            weights=body.get("weights"),
            budget_cap=body.get("budget_cap"),
        )
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="AGENT_NEGOTIATION_RUN",
            description=(
                f"Negotiation {res['id']} ({res['policy_preset']}): "
                f"{res['consensus_package']['strategy']} (Score {res['consensus_package']['utility_score']}/100)."
            ),
            activity_type="ai_agent",
            related_record_id=res["id"],
            action_status="completed",
            department_override="Procurement",
        )
        return jsonify(
            {
                "ok": True,
                "negotiation": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValueError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/agents/negotiations/<neg_id>/apply", methods=["POST"])
@require_auth
def api_apply_negotiation(neg_id: str):
    _ensure_db()
    conn = get_conn()
    try:
        actor = f"{g.current_user['name']} ({g.current_user.get('department_role', g.current_user['role'])})"
        res = apply_negotiation_to_approval(conn, neg_id, actor_label=actor)
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="NEGOTIATION_ROUTED_TO_APPROVAL",
            description=f"Routed negotiated consensus {neg_id} to Human Approval {res['approval_id']}.",
            activity_type="approval",
            related_record_id=res["approval_id"],
            action_status="pending",
            department_override="Procurement",
        )
        return jsonify(
            {
                "ok": True,
                "result": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValueError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/simulate/delay", methods=["POST"])
@require_auth
def api_simulate_delay():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    shipment_id = str(body.get("shipment_id", "")).strip()
    delay_days = body.get("delay_days", 10)
    conn = get_conn()
    try:
        res = simulate_delay(conn, shipment_id=shipment_id, delay_days=delay_days)
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="TRANSPORT_DELAY_SIMULATED",
            description=f"Simulated +{delay_days}d delay on shipment {shipment_id}.",
            activity_type="transport",
            related_record_id=shipment_id,
            action_status="completed",
            department_override="Transport",
        )
        return jsonify(
            {
                "ok": True,
                "simulation": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/simulate/whatif", methods=["POST"])
@require_auth
def api_simulate_whatif():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    conn = get_conn()
    try:
        res = run_whatif_simulation(
            conn,
            delay_days=body.get("delay_days", 5),
            shortage_pct=body.get("shortage_pct", 20),
        )
        log_employee_activity(
            g.current_user,
            action_performed="WHATIF_SIMULATION_RUN",
            description=f"Ran What-If simulation ({body.get('delay_days', 5)}d delay, {body.get('shortage_pct', 20)}% shortage) -> {res.get('risk_tier')} risk.",
            activity_type="simulation",
            related_record_id="WHATIF",
            action_status="completed",
        )
        return jsonify(
            {
                "ok": True,
                "simulation": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except ValidationError as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/agents/run", methods=["POST"])
@require_auth
def api_run_agents():
    _ensure_db()
    conn = get_conn()
    try:
        res = run_all_agents(conn)
        sync_sqlite_to_mongo(conn, actor_user=g.current_user)
        log_employee_activity(
            g.current_user,
            action_performed="AI_AGENT_SWEEP_EXECUTED",
            description=(
                f"Triggered 6-agent sweep: {res.get('active_orders', 0)} active orders, "
                f"{res.get('inventory_alerts', 0)} stock alerts, {res.get('finance_anomalies', 0)} finance anomalies."
            ),
            activity_type="ai_agent",
            related_record_id="SWEEP",
            action_status="completed",
        )
        return jsonify(
            {
                "ok": True,
                "sweep": res,
                "state": filter_state_by_role(get_state(conn), g.current_user),
            }
        )
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500
    finally:
        conn.close()


@app.route("/api/reset", methods=["POST"])
@require_admin
def api_reset():
    try:
        seed_database(DEFAULT_DB_PATH)
        try:
            reset_synced_mongo_collections(get_mongo_db())
        except Exception:
            pass
        conn = get_conn()
        try:
            sync_sqlite_to_mongo(conn, actor_user=g.current_user)
            log_employee_activity(
                g.current_user,
                action_performed="DEMO_DATA_RESET",
                description="Admin reset operational SQLite demo dataset and synced MongoDB collections.",
                activity_type="admin",
                related_record_id="RESET",
                action_status="completed",
                department_override="Executive",
            )
            return jsonify({"ok": True, "state": filter_state_by_role(get_state(conn), g.current_user)})
        finally:
            conn.close()
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 500


@app.route("/api/agents/proactive-scan", methods=["POST"])
@require_auth
def api_proactive_scan():
    _ensure_db()
    conn = get_conn()
    try:
        scan = run_proactive_scan(conn)
        log_employee_activity(
            g.current_user,
            action_performed="PROACTIVE_MONITOR_SCAN",
            description=(
                f"Proactive autonomous scan: {scan['stockout_risk_count']} burn-rate risks, "
                f"{len(scan['tight_deadline_orders'])} tight-SLA orders, {scan['finance_anomalies']} finance anomalies."
            ),
            activity_type="ai_agent",
            related_record_id="MONITOR",
            action_status="completed",
        )
        return jsonify({"ok": True, "scan": scan, "state": get_state(conn)})
    finally:
        conn.close()


@app.route("/api/metrics/roi", methods=["GET"])
@require_auth
def api_roi_metrics():
    _ensure_db()
    conn = get_conn()
    try:
        return jsonify({"ok": True, "roi_metrics": compute_roi_metrics(conn)})
    finally:
        conn.close()


@app.route("/api/nexos/status", methods=["GET"])
@require_auth
def api_nexos_status():
    status = ollama_status()
    status["training"] = training_status()
    return jsonify({"ok": True, "status": status})


@app.route("/api/nexos/models", methods=["GET"])
@require_auth
def api_nexos_models():
    status = ollama_status()
    code = 200 if status["ok"] else 503
    return jsonify({"ok": status["ok"], "models": status["models"], "selected": status["model"], "error": status["error"]}), code


@app.route("/api/nexos/model/select", methods=["POST"])
@require_auth
def api_nexos_model_select():
    body = request.get_json(silent=True) or {}
    try:
        status = select_model(str(body.get("model", "")))
        return jsonify({"ok": True, "status": status})
    except (ValueError, RuntimeError) as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@app.route("/api/nexos/chat", methods=["POST"])
@require_auth
def api_nexos_chat():
    body = request.get_json(silent=True) or {}
    question = str(body.get("question", "")).strip()
    if not question:
        return jsonify({"ok": False, "error": "Question text is required."}), 400
    if len(question) > 4000:
        return jsonify({"ok": False, "error": "Question is limited to 4000 characters."}), 400

    _ensure_db()
    conn = get_conn()
    try:
        state = get_state(conn)
        agent, evidence = verified_agent_context(question, state)
        system = (
            "You are NEXOS, an enterprise operations assistant. "
            "Use only the verified JSON evidence supplied below. "
            "Never invent stock, prices, dates, supplier facts, or executed actions. "
            "Clearly label recommendations as recommendations and consequential actions as requiring human approval."
        )
        prompt = (
            f"Responsible agent: {agent}\n"
            f"Verified evidence JSON:\n{__import__('json').dumps(evidence, ensure_ascii=False)}\n"
            f"User question: {question}"
        )
        try:
            result = generate(prompt, system=system, temperature=float(body.get("temperature", 0.2)))
            answer = result["answer"]
            mode = "ollama"
        except (RuntimeError, ValueError) as exc:
            answer = answer_ops_query(question, state, {})["answer"]
            mode = "deterministic"
            result = {"error": str(exc)}

        log_employee_activity(
            g.current_user,
            action_performed="NEXOS_AI_CHAT",
            description=f"NEXOS routed '{question[:80]}' to {agent} ({mode}).",
            activity_type="ai_agent",
            related_record_id="NEXOS",
            action_status="completed",
        )
        return jsonify({
            "ok": True,
            "answer": answer,
            "mode": mode,
            "responsible_agent": agent,
            "data_source": "Verified Nexus Ops SQLite/MongoDB snapshot",
            "executed_actions": [],
            "recommendation_only": True,
            "evidence": evidence,
            "model_error": result.get("error") if mode == "deterministic" else None,
        })
    finally:
        conn.close()


@app.route("/api/nexos/training/dataset", methods=["POST"])
@require_auth
@require_admin
def api_nexos_training_dataset():
    upload = request.files.get("file")
    if not upload:
        body = request.get_json(silent=True) or {}
        content = body.get("content")
        filename = str(body.get("filename", "nexos_dataset.jsonl"))
        if not isinstance(content, str):
            return jsonify({"ok": False, "error": "Upload a .jsonl file or provide JSONL content."}), 400
        payload = content.encode("utf-8")
    else:
        filename = upload.filename
        payload = upload.read()
    if len(payload) > 100_000_000:
        return jsonify({"ok": False, "error": "Dataset exceeds the 100 MB limit."}), 400
    try:
        validation = save_training_dataset(filename, payload)
        return jsonify({"ok": True, "dataset": validation})
    except (ValueError, OSError) as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@app.route("/api/nexos/training/start", methods=["POST"])
@require_auth
@require_admin
def api_nexos_training_start():
    body = request.get_json(silent=True) or {}
    dataset = str(body.get("dataset", "")).strip()
    if not dataset:
        return jsonify({"ok": False, "error": "Dataset filename is required."}), 400
    try:
        result = start_training(dataset, body)
        log_employee_activity(
            g.current_user,
            action_performed="NEXOS_TRAINING_STARTED",
            description=f"Started local LoRA/QLoRA training with dataset '{dataset}'.",
            activity_type="ai_agent",
            related_record_id=result["job"]["id"],
            action_status="started",
        )
        return jsonify(result)
    except (ValueError, RuntimeError) as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@app.route("/api/nexos/training/status", methods=["GET"])
@require_auth
@require_admin
def api_nexos_training_status():
    return jsonify({"ok": True, "job": training_status()})


@app.route("/api/ai/ask", methods=["POST"])
@require_auth
def api_ai_ask():
    _ensure_db()
    body = request.get_json(silent=True) or {}
    question = str(body.get("question", "")).strip()
    if not question:
        return jsonify({"ok": False, "error": "Question text is required."}), 400
    conn = get_conn()
    try:
        state_snap = get_state(conn)
        try:
            mongo_sum = get_admin_overview_stats()
        except Exception:
            mongo_sum = {}
        reply = answer_ops_query(question, state_snap, mongo_sum)
        log_employee_activity(
            g.current_user,
            action_performed="AI_COPILOT_QUERY",
            description=f"Queried NEXUS AI Copilot: '{question[:80]}' ({reply['mode']}).",
            activity_type="ai_agent",
            related_record_id="COPILOT",
            action_status="completed",
        )
        return jsonify({"ok": True, **reply})
    finally:
        conn.close()


@app.route("/api/geo/search", methods=["GET"])
@require_auth
def api_geo_search():
    query = request.args.get("q", "").strip()
    if not query:
        return jsonify({"ok": False, "error": "Query parameter 'q' is required."}), 400
    result = geocode_place(query)
    if not result:
        return jsonify({"ok": False, "error": f"Location '{query}' not found."}), 404
    return jsonify({"ok": True, "location": result})


@app.route("/api/geo/reverse", methods=["GET"])
@require_auth
def api_geo_reverse():
    try:
        lat = float(request.args.get("lat", ""))
        lng = float(request.args.get("lng", ""))
    except ValueError:
        return jsonify({"ok": False, "error": "Valid 'lat' and 'lng' are required."}), 400
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
        return jsonify({"ok": False, "error": "Coordinates out of bounds."}), 400
    return jsonify({"ok": True, "location": reverse_geocode(lat, lng)})


@app.route("/api/<path:_unknown>", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
def api_not_found(_unknown: str):
    return jsonify({"ok": False, "error": "API endpoint not found"}), 404


@app.route("/")
def index():
    return send_from_directory(_ui_dir(), "index.html")


@app.route("/<path:subpath>")
def serve_static_or_spa(subpath: str):
    ui_dir = _ui_dir()
    candidate = os.path.join(ui_dir, subpath)
    if os.path.isfile(candidate):
        return send_from_directory(ui_dir, subpath)
    return send_from_directory(ui_dir, "index.html")


if __name__ == "__main__":
    _ensure_db()
    start_background_monitor(interval_sec=45)
    port = int(os.environ.get("PORT", "5000"))
    try:
        from waitress import serve

        serve(app, host="0.0.0.0", port=port, threads=8)
    except ImportError:
        app.run(host="0.0.0.0", port=port, debug=False)
