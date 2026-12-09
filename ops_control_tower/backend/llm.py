import json
import os
import urllib.request
from typing import Any


def _call_gemini(prompt: str, timeout: float = 4.0) -> str | None:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={api_key}"
        )
        payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
                .strip()
            )
            return text or None
    except Exception:
        return None


def generate_executive_summary(kpis: dict[str, Any], alerts: list[str]) -> dict[str, Any]:
    """
    Produces an executive management narrative.
    Uses Gemini API optionally when GEMINI_API_KEY is configured;
    always falls back cleanly to deterministic Python synthesis with zero errors.
    """
    fallback_text = (
        f"Control Tower is monitoring {kpis.get('orders', 0)} active orders worth "
        f"₹{kpis.get('revenue', 0):,.0f}. Currently {kpis.get('pending', 0)} approvals await "
        f"manager review, {kpis.get('in_transit', 0)} material shipments are moving, "
        f"{kpis.get('at_risk', 0)} orders are flagged at risk, and "
        f"{kpis.get('alerts', 0)} finance/inventory anomalies require attention."
    )
    if alerts:
        fallback_text += " Priority focus: " + "; ".join(alerts[:3]) + "."

    prompt = (
        "You are an enterprise operations analyst. In 2 concise sentences, summarize "
        f"these deterministic metrics: {json.dumps(kpis)}. Top alerts: {json.dumps(alerts[:4])}. "
        "Do not invent numbers."
    )
    text = _call_gemini(prompt, timeout=4.0)
    if text:
        return {"mode": "gemini", "text": text}
    return {"mode": "deterministic", "text": fallback_text}


def generate_approval_decision_brief(debate_data: dict[str, Any]) -> dict[str, Any]:
    """
    Generates a structured Executive Decision Brief for a pending approval
    from the Propose-Critique-Resolve agent debate. Falls back cleanly offline.
    """
    order_id = debate_data.get("order_id", "")
    confidence = debate_data.get("confidence_score", 80)
    rec_vendor = debate_data.get("recommended_vendor", "Selected Vendor")
    total_spend = float(debate_data.get("total_exposure", 0))
    slack = int(debate_data.get("slack_days", 0))

    fallback = {
        "mode": "deterministic",
        "headline": f"{order_id}: {rec_vendor} recommended (Confidence {confidence}%)",
        "rationale": (
            f"Procurement & Transport aligned on {rec_vendor} for ₹{total_spend:,.0f} total exposure "
            f"with projected slack {slack:+d}d."
        ),
        "risk_note": debate_data.get("escalation_reason", "Requires human sign-off per policy matrix."),
    }

    prompt = (
        "Return strict JSON with keys headline, rationale, risk_note (max 25 words each). "
        f"Summarize this multi-agent debate without inventing numbers: {json.dumps(debate_data)}"
    )
    raw = _call_gemini(prompt, timeout=3.5)
    if raw:
        cleaned = raw.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, dict) and parsed.get("headline") and parsed.get("rationale"):
                return {
                    "mode": "gemini",
                    "headline": str(parsed["headline"]),
                    "rationale": str(parsed["rationale"]),
                    "risk_note": str(parsed.get("risk_note", fallback["risk_note"])),
                }
        except Exception:
            pass
    return fallback


def answer_ops_query(
    question: str,
    state_snapshot: dict[str, Any],
    mongo_summary: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Grounded natural-language Q&A over live SQLite + MongoDB telemetry.
    Uses Gemini when available, with deterministic Python synthesis offline.
    """
    q = (question or "").strip()
    kpis = state_snapshot.get("kpis", {})
    low_stock = [
        f"{m['code']} ({m['name']}: avail {m['available']}/{m['safety_stock']})"
        for m in state_snapshot.get("inventory", [])
        if m.get("stock_status") != "In Stock"
    ]
    pending_aps = [
        f"{a['id']} ({a['title']}, ₹{a['amount']:,.0f})"
        for a in state_snapshot.get("approvals", [])
        if a.get("status") == "pending"
    ]
    at_risk_orders = [
        f"{o['id']} ({o['product_id']}, slack {o['slack_days']}d)"
        for o in state_snapshot.get("orders", [])
        if o.get("status") in ("at_risk", "needs_attention") or int(o.get("slack_days", 0)) < 0
    ]
    fin = state_snapshot.get("finance_summary", {})
    roi = state_snapshot.get("roi_metrics", {})

    context_obj = {
        "kpis": kpis,
        "low_stock": low_stock[:6],
        "pending_approvals": pending_aps[:6],
        "at_risk_orders": at_risk_orders[:6],
        "finance_summary": fin,
        "roi_metrics": roi,
        "monitoring_summary": mongo_summary or {},
    }

    prompt = (
        "You are the NEXUS OPS AI Copilot. Answer the operator question concisely using ONLY "
        f"this verified enterprise snapshot: {json.dumps(context_obj)}. Question: {q}"
    )
    gem_answer = _call_gemini(prompt, timeout=4.5)
    if gem_answer:
        return {"mode": "gemini", "answer": gem_answer, "context": context_obj}

    q_low = q.lower()
    if any(k in q_low for k in ("stock", "inventory", "material", "shortage")):
        ans = (
            f"Inventory Alert Summary: {len(low_stock)} item(s) below optimal stock: "
            + (", ".join(low_stock) if low_stock else "All materials are healthy.")
        )
    elif any(k in q_low for k in ("approv", "pending", "decision")):
        ans = (
            f"Pending Approvals ({len(pending_aps)}): "
            + (", ".join(pending_aps) if pending_aps else "No pending approvals right now.")
        )
    elif any(k in q_low for k in ("delay", "risk", "order", "sla")):
        ans = (
            f"Order Risk Summary: {len(at_risk_orders)} order(s) flagged: "
            + (", ".join(at_risk_orders) if at_risk_orders else "All active orders are on schedule.")
        )
    elif any(k in q_low for k in ("finance", "invoice", "cost", "roi", "saving")):
        ans = (
            f"Finance & ROI: Pending payables ₹{fin.get('total_pending_payables', 0):,.0f}, "
            f"{fin.get('total_anomalies', 0)} invoice anomalies detected, "
            f"estimated multi-agent cost savings ₹{roi.get('estimated_cost_saved_rs', 0):,.0f}."
        )
    else:
        ans = (
            f"Live Snapshot: {kpis.get('orders', 0)} active orders (₹{kpis.get('revenue', 0):,.0f}), "
            f"{kpis.get('pending', 0)} pending approvals, {len(low_stock)} stock alerts, "
            f"and {fin.get('total_anomalies', 0)} finance anomalies."
        )

    return {"mode": "deterministic", "answer": ans, "context": context_obj}
