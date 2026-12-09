# NEXUS OPS — AI-Powered Enterprise Multi-Agent Operations & Control Tower

NEXUS OPS unifies **Inventory**, **Procurement**, **Transport**, **Finance**, and **Operations** under a central **Orchestrator Agent**, featuring an **Enterprise Butterfly Effect AI Engine**, a **4-Round Multi-Agent Negotiation Engine**, risk-tiered **Human-in-the-Loop Governance**, and live **Admin Control Tower** auditability.

---

## Technology Stack

- **Backend & Multi-Agent Engine:** Python 3, Flask, Waitress WSGI (8 threads, production server)
- **Frontend UI:** React 19 + Vite + Tailwind CSS (served directly by Python Flask from `dist/`)
- **Polyglot Persistence (Single Unified Telemetry Story):**
  - **SQLite (`ops_control_tower/data.db`, WAL mode):** ACID transactions for orders, Bills of Materials (BOM), stock reservations (`order_reservations`), stock movements (`stock_movements`), vendor quotes, Purchase Orders, vendor-grouped shipments, material receipts, finished-goods dispatches, invoices, approvals, `agent_negotiations`, and `agent_log`.
  - **MongoDB (`nexus_ops_enterprise`):** Employee accounts (`bcrypt` password hashes), JWT RBAC & login lockout tracking (`login_attempts`), login/logout session history, immutable employee activity audit logs, Operations floor tasks, and automatically reconciled approval/agent-activity mirrors.
- **Local Generative AI & Offline Copilot:** Ollama for local NEXOS chat, grounded telemetry Q&A (`POST /api/nexos/chat`), and deterministic offline fallback.

---

## Key Capabilities & Upgraded Modules

1. **Enterprise Butterfly Effect AI (`ops_control_tower/backend/butterfly.py` & `POST /api/ai/butterfly-effect`):**
   - Injects 6 shock scenarios (`supplier_delay`, `material_shortage`, `demand_surge`, `corridor_disruption`, `price_spike`, `line_outage`) and propagates **Tier 1 → Tier 2 → Tier 3 → Tier 4** ripples across BOM buffers, backup vendor quotes, 2-line factory queues, freight costs, and customer SLA exposure.
2. **Multi-Agent Negotiation Engine (`ops_control_tower/backend/negotiation.py` & `POST /api/agents/negotiate`):**
   - Runs a 4-round **Offer → Counter-Offer → Concession → Nash Consensus** protocol across Inventory, Procurement, Transport, Finance, and Operations Agents weighted by Cost, Speed, Reliability, and Sustainability presets (`balanced`, `deadline_crisis`, `cost_containment`, `zero_risk`).
   - Persists sessions in `agent_negotiations` and routes winning plans to the **Human Approval Center** (`POST /api/agents/negotiations/<id>/apply`)—never auto-committing consequential spend.
3. **Redesigned Login & Admin Control Tower (`AuthView.jsx`, `AdminDashboardView.jsx`):**
   - Luminous NEXUS OPS glassmorphism login with searchable **Quick Role Test Presets**.
   - Central Admin Control Tower featuring top KPI cards, full Enterprise Operational Pulse metrics, Department-wise Activity Distribution donut chart, Department Incident & Readiness bars, Real-Time Audit Events, Employee CRUD, Role & Access Matrix, CSV Audit Export, and Approval Management (`Approve`, `Request Changes`, `Reject`).
4. **Upgraded Department Intelligence Consoles (`DepartmentPanels.jsx`, `ControlTowerView.jsx`):**
   - **Inventory Agent:** 14-day EWMA burn-rate & stockout forecasting, BOM availability matrix, stock movement ledger, adjust/receive & add SKU actions.
   - **Procurement Agent:** Vendor reliability directory, weighted quotation comparator & split-sourcing analysis, add/update quote, submit purchase request for approval.
   - **Transport Agent:** Corridor milk-run consolidation savings (₹ & CO₂), sample route planner & vehicle allocator, shipment creation, rescheduling, and delay cascade simulator.
   - **Finance Agent:** Cash-flow mix, automated invoice audit (duplicates, >15% variance, >30d overdue, Z-score outliers), record & audit invoice, payment release guardrails.
   - **Operations Agent:** 2-line finite capacity Earliest-Due-Date (EDD) schedule, floor task board, and 7-stage order lifecycle execution.

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | HTTP port for Python Flask / Waitress server |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/` | MongoDB connection URI |
| `MONGO_DB` | `nexus_ops_enterprise` | MongoDB database name |
| `JWT_SECRET` | dev fallback | Secret key for signing JWT bearer tokens |
| `NEXOS_AI_ENABLED` | `true` | Enables or disables NEXOS Ollama inference |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama runtime URL |
| `OLLAMA_MODEL` | `qwen2.5:3b` | Locally installed Ollama model |
| `OLLAMA_TIMEOUT_SECONDS` | `30` | Ollama request timeout |

---

## Installation & Run Instructions

1. **Install Python & Node dependencies:**
   ```bash
   pip install -r requirements.txt
   npm install
   ```
2. **Build the React frontend bundle (served by Python Flask):**
   ```bash
   npm run build
   ```
3. **Ensure MongoDB is running** on `mongodb://127.0.0.1:27017/` (or set `MONGO_URI`).
4. **Seed the database & start the Python Flask server:**
   ```bash
   python ops_control_tower/backend/seed.py
   python app.py
   ```
   Open **http://localhost:5000** in your browser.

---

## Demo Credentials (MongoDB, `bcrypt` hashed)

| Role | Username | Password | Scope |
|---|---|---|---|
| **Admin (Executive)** | `admin` | `Admin@123` | Full Admin Control Tower + 6-Agent Console + Reset |
| **Inventory Manager** | `inv_mgr` | `Nexus@123` | 6-Agent Control Tower & Inventory Workflows |
| **Procurement Manager** | `proc_mgr` | `Nexus@123` | 6-Agent Control Tower & Procurement Workflows |
| **Transport Manager** | `trans_mgr` | `Nexus@123` | 6-Agent Control Tower & Transport Workflows |
| **Finance Manager** | `fin_mgr` | `Nexus@123` | 6-Agent Control Tower & Finance Workflows |
| **Operations Manager** | `ops_mgr` | `Nexus@123` | 6-Agent Control Tower & Operations Workflows |
| **Inventory Staff** | `rahul_inv` | `Nexus@123` | Employee Scope (Admin Console restricted) |

---

## Testing & Reproducible Demo Workflow

Run the automated pytest suite (covers RBAC, 14-step order workflow, delay cascade, Butterfly Effect AI, Multi-Agent Negotiation Engine, Finance guardrails, and MongoDB sync):

```bash
python -m pytest ops_control_tower/tests -v
```

Run the reproducible CLI end-to-end demonstration:

```bash
python scripts/reproduce_demo.py
```

In the UI, Administrators can reset operational SQLite + mirrored MongoDB data anytime via **Reset Demo** (`POST /api/reset`).

## Added: NEXOS LLM Lab

A new **NEXOS LLM Lab** entry has been added to the existing landing page. It opens a separate feature view using the site's existing Nexus visual theme and leaves current dashboard pages, navigation, and agent workflows unchanged. The page includes dataset upload UI, training status, model blueprint, and a prompt playground.

An educational mini Transformer training script is included at `nexos_llm/train.py` and trains from random initialization (no pretrained LLM or hosted model API). See `nexos_llm/README.md` for setup and commands. The page UI is currently a frontend workflow/demo and is not yet wired to the Python training process; the README states this clearly.
