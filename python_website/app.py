from pathlib import Path
from flask import Flask, jsonify, render_template, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_ASSETS_DIR = BASE_DIR.parent / "public" / "assets"

app = Flask(__name__, template_folder="templates")

HERO_METRICS = [
    {"title": "6 AI Agents", "subtitle": "For Every Department"},
    {"title": "Real-Time Insights", "subtitle": "Drive Smart Decisions"},
    {"title": "Greater Efficiency", "subtitle": "Grow Faster"},
]

CORE_CAPABILITIES = [
    {"title": "Unified Enterprise Management", "description": "CRM, ERP, Inventory, Finance & more"},
    {"title": "Department AI Agents", "description": "Monitor & Assist Departments"},
    {"title": "Multi-Agent Collaboration", "description": "Share Insights & Recommend Solutions"},
    {"title": "AI What-If Simulator", "description": "Predict & Plan Ahead"},
    {"title": "Agent Debate & Decision System", "description": "Compare Solutions with Evidence"},
    {"title": "Operations Automation", "description": "Track Workflows & Reduce Delays"},
]

PROJECT_HIGHLIGHTS = [
    "Real-Time Analytics",
    "Predictive Insights",
    "Risk Detection",
    "Scalable Growth",
    "Smart Alerts",
]

WHY_CHOOSE = [
    "Faster Operations",
    "Higher Productivity",
    "Reduced Bottlenecks",
    "Scalable Architecture",
    "Seamless Integration",
]


@app.route("/")
def home():
    return render_template(
        "index.html",
        hero_metrics=HERO_METRICS,
        capabilities=CORE_CAPABILITIES,
        highlights=PROJECT_HIGHLIGHTS,
        why_choose=WHY_CHOOSE,
    )


@app.route("/assets/<path:filename>")
def serve_assets(filename: str):
    return send_from_directory(PUBLIC_ASSETS_DIR, filename)


@app.route("/api/contact", methods=["POST"])
def submit_contact():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip()
    topic = str(data.get("topic", "Platform Walkthrough")).strip()
    if not name or "@" not in email:
        return jsonify({"ok": False, "error": "Please provide a valid name and work email."}), 400
    return jsonify(
        {
            "ok": True,
            "message": f"Thank you, {name}. Our team will contact {email} about {topic}.",
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5050, debug=True)
