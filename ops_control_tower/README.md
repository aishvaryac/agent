# Ops Control Tower — Backend & Multi-Agent Core

Core Python backend for **NEXUS OPS**, paired with the root pure JavaScript React Control Tower (`../src/`). For full setup, polyglot architecture, and reproducibility steps, see the [root README](../README.md).

---

## Architecture Summary

- **API & Production Server:** `backend/app.py`, `backend/routes_auth.py`, `backend/routes_admin.py` (served via Waitress WSGI from root `app.py`).
- **Dual Persistence:**
  - `backend/db.py`: SQLite in `WAL` mode (`data.db`) for ACID orders, BOM explosions, stock reservations, POs, shipments, receipts, dispatches, invoices, approvals, and `agent_log`.
  - `backend/mongo_db.py` & `backend/monitoring.py`: MongoDB (`nexus_ops_enterprise`) for `bcrypt` users, JWT session tracking, failed-login rate limiting/lockout (`login_attempts`), immutable employee activity logs, Operations floor tasks, and automatically reconciled approval/agent-activity mirrors.
- **6 Agents + Proactive Monitor:**
  - `backend/agents/inventory.py`: BOM explosion, reservation locks, EWMA burn-rate & Days-of-Supply forecasting (`forecast_material_burn_rate`).
  - `backend/agents/procurement.py`: Urgency-adaptive vendor scoring (`score_quote`, `_adaptive_weights`) and split-sourcing optimization (`evaluate_split_sourcing`).
  - `backend/agents/transport.py`: Vendor-grouped shipments, Haversine road routing, and Southern/Western corridor milk-run consolidation (`plan_corridor_consolidation`).
  - `backend/agents/finance.py`: Duplicate invoice detection, `>15%` variance check, `>30d` overdue monitoring, and Z-score statistical anomaly scoring (`audit_invoices`).
  - `backend/agents/ops.py`: Strict material-arrival production gating, QA, dispatch, and finite 2-line EDD capacity queuing (`compute_capacity_schedule`).
  - `backend/orchestrator.py`: Executes all agents in deterministic sequence (`Inventory → Procurement → Transport → Finance → Operations → Orchestrator`), runs Propose–Critique–Resolve debate with confidence escalation, enforces human approvals, and runs delay cascade recovery.
  - `backend/monitor_worker.py`: Autonomous background monitor running `run_proactive_scan` every 45 seconds.
  - `backend/nexos.py`: Local Ollama model management and NEXOS agent routing.
  - `backend/llm.py`: Ollama synthesis + offline deterministic fallback for executive summaries, per-approval decision briefs, and `POST /api/ai/ask`.

---

## Quick Verification Commands (from repository root)

```bash
python -m pytest ops_control_tower/tests -v
python scripts/reproduce_demo.py
```
