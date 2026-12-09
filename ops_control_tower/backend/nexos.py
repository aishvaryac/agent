import json
import os
import subprocess
import sys
import threading
import uuid
from pathlib import Path
from typing import Any, Iterator

import requests


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATASET_DIR = PROJECT_ROOT / "nexos_llm" / "datasets"
CHECKPOINT_DIR = PROJECT_ROOT / "nexos_llm" / "checkpoints"
DATASET_DIR.mkdir(parents=True, exist_ok=True)
CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)

_training_lock = threading.Lock()
_training_job: dict[str, Any] = {
    "id": None,
    "status": "idle",
    "progress": None,
    "log": [],
    "error": None,
    "dataset": None,
    "output_dir": None,
}


def enabled() -> bool:
    return os.environ.get("NEXOS_AI_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")


def base_url() -> str:
    return os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")


def selected_model() -> str:
    return os.environ.get("OLLAMA_MODEL", "qwen2.5:3b").strip()


def timeout_seconds() -> float:
    try:
        return max(1.0, float(os.environ.get("OLLAMA_TIMEOUT_SECONDS", "30")))
    except ValueError:
        return 30.0


def ollama_status() -> dict[str, Any]:
    result = {
        "ok": False,
        "enabled": enabled(),
        "base_url": base_url(),
        "model": selected_model(),
        "models": [],
        "error": None,
    }
    if not enabled():
        result["error"] = "NEXOS AI is disabled by NEXOS_AI_ENABLED."
        return result
    try:
        response = requests.get(f"{base_url()}/api/tags", timeout=min(timeout_seconds(), 5.0))
        response.raise_for_status()
        models = response.json().get("models", [])
        names = sorted(str(model.get("name") or model.get("model") or "") for model in models)
        result["ok"] = True
        result["models"] = [name for name in names if name]
        if selected_model() not in result["models"] and result["models"]:
            result["error"] = f"Selected model '{selected_model()}' is not installed."
    except requests.RequestException as exc:
        result["error"] = f"Ollama connection failed: {exc}"
    return result


def generate(prompt: str, system: str | None = None, temperature: float = 0.2) -> dict[str, Any]:
    if not enabled():
        raise RuntimeError("NEXOS AI is disabled. Set NEXOS_AI_ENABLED=true.")
    model = selected_model()
    payload: dict[str, Any] = {
        "model": model,
        "messages": [],
        "stream": False,
        "options": {"temperature": max(0.0, min(2.0, temperature))},
    }
    if system:
        payload["messages"].append({"role": "system", "content": system})
    payload["messages"].append({"role": "user", "content": prompt})

    try:
        response = requests.post(
            f"{base_url()}/api/chat",
            json=payload,
            timeout=timeout_seconds(),
        )
        response.raise_for_status()
        data = response.json()
        message = data.get("message") or {}
        text = str(message.get("content") or "").strip()
        if not text:
            raise RuntimeError("Ollama returned an empty response.")
        return {"mode": "ollama", "model": model, "answer": text}
    except requests.Timeout as exc:
        raise RuntimeError("Ollama timed out. The model may be loading or the hardware may be busy.") from exc
    except requests.RequestException as exc:
        raise RuntimeError(f"Ollama request failed: {exc}") from exc


def generate_stream(prompt: str, system: str | None = None, temperature: float = 0.2) -> Iterator[str]:
    payload: dict[str, Any] = {
        "model": selected_model(),
        "messages": ([{"role": "system", "content": system}] if system else [])
        + [{"role": "user", "content": prompt}],
        "stream": True,
        "options": {"temperature": max(0.0, min(2.0, temperature))},
    }
    with requests.post(
        f"{base_url()}/api/chat",
        json=payload,
        timeout=timeout_seconds(),
        stream=True,
    ) as response:
        response.raise_for_status()
        for line in response.iter_lines(decode_unicode=True):
            if not line:
                continue
            chunk = json.loads(line)
            text = ((chunk.get("message") or {}).get("content") or "")
            if text:
                yield text


def select_model(model: str) -> dict[str, Any]:
    model = str(model or "").strip()
    if not model:
        raise ValueError("Model name is required.")
    status = ollama_status()
    if not status["ok"]:
        raise RuntimeError(status["error"] or "Ollama is unavailable.")
    if model not in status["models"]:
        raise ValueError(f"Model '{model}' is not installed in Ollama.")
    os.environ["OLLAMA_MODEL"] = model
    return ollama_status()


def validate_jsonl(path: Path) -> dict[str, Any]:
    if path.suffix.lower() != ".jsonl":
        raise ValueError("Training dataset must be a .jsonl file.")
    count = 0
    domains = set()
    with path.open("r", encoding="utf-8") as handle:
        for line_no, line in enumerate(handle, 1):
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON on line {line_no}: {exc.msg}") from exc
            instruction = str(row.get("instruction") or row.get("prompt") or "").strip()
            answer = str(row.get("response") or row.get("output") or "").strip()
            if not instruction or not answer:
                raise ValueError(
                    f"Line {line_no} requires instruction/prompt and response/output fields."
                )
            if row.get("domain"):
                domains.add(str(row["domain"]))
            count += 1
    if count == 0:
        raise ValueError("Training dataset contains no examples.")
    return {"examples": count, "domains": sorted(domains), "path": str(path)}


def save_training_dataset(filename: str, content: bytes) -> dict[str, Any]:
    safe_name = Path(filename or "").name
    if not safe_name.lower().endswith(".jsonl"):
        raise ValueError("Only .jsonl datasets are accepted.")
    path = DATASET_DIR / safe_name
    path.write_bytes(content)
    validation = validate_jsonl(path)
    return validation


def training_status() -> dict[str, Any]:
    with _training_lock:
        return dict(_training_job, log=list(_training_job["log"]))


def start_training(dataset_name: str, params: dict[str, Any]) -> dict[str, Any]:
    with _training_lock:
        if _training_job["status"] in ("running", "starting"):
            raise RuntimeError("A training job is already running.")

    dataset_path = (DATASET_DIR / Path(dataset_name).name).resolve()
    if not dataset_path.is_file():
        raise ValueError("Dataset not found.")
    validation = validate_jsonl(dataset_path)

    base_model = str(params.get("base_model") or "Qwen/Qwen2.5-0.5B-Instruct").strip()
    output_name = str(params.get("output_name") or f"nexos-{uuid.uuid4().hex[:8]}").strip()
    output_dir = (CHECKPOINT_DIR / output_name).resolve()
    if CHECKPOINT_DIR not in output_dir.parents:
        raise ValueError("Invalid output name.")

    job_id = uuid.uuid4().hex
    job = {
        "id": job_id,
        "status": "starting",
        "progress": None,
        "log": [],
        "error": None,
        "dataset": str(dataset_path),
        "output_dir": str(output_dir),
    }
    with _training_lock:
        _training_job.clear()
        _training_job.update(job)

    command = [
        sys.executable,
        str(PROJECT_ROOT / "nexos_llm" / "fine_tune.py"),
        "--data", str(dataset_path),
        "--base-model", base_model,
        "--output-dir", str(output_dir),
        "--epochs", str(max(1, min(100, int(params.get("epochs", 3))))),
        "--batch-size", str(max(1, min(64, int(params.get("batch_size", 1))))),
        "--learning-rate", str(float(params.get("learning_rate", 2e-4))),
        "--max-length", str(max(128, min(4096, int(params.get("max_length", 1024))))),
    ]

    def run_job() -> None:
        process = None
        try:
            with _training_lock:
                _training_job["status"] = "running"
            process = subprocess.Popen(
                command,
                cwd=str(PROJECT_ROOT),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
            )
            assert process.stdout is not None
            for line in process.stdout:
                with _training_lock:
                    _training_job["log"].append(line.rstrip())
                    if len(_training_job["log"]) > 500:
                        del _training_job["log"][:-500]
                    if "step=" in line:
                        _training_job["progress"] = line.strip()
            code = process.wait()
            with _training_lock:
                if code == 0:
                    _training_job["status"] = "completed"
                    _training_job["progress"] = "Training completed."
                else:
                    _training_job["status"] = "failed"
                    _training_job["error"] = f"Training process exited with code {code}."
        except Exception as exc:
            with _training_lock:
                _training_job["status"] = "failed"
                _training_job["error"] = str(exc)

    threading.Thread(target=run_job, daemon=True, name=f"nexos-training-{job_id}").start()
    return {"ok": True, "job": training_status(), "validation": validation}


def route_question(question: str) -> str:
    text = (question or "").lower()
    scores = {
        "Inventory Agent": sum(text.count(word) for word in ("stock", "inventory", "material", "shortage", "reorder")),
        "Procurement Agent": sum(text.count(word) for word in ("supplier", "vendor", "purchase", "procurement", "quote")),
        "Transportation Agent": sum(text.count(word) for word in ("delivery", "shipment", "transport", "delay", "freight")),
        "Finance Agent": sum(text.count(word) for word in ("invoice", "finance", "cost", "payable", "saving", "roi")),
        "Operations Agent": sum(text.count(word) for word in ("capacity", "production", "workflow", "bottleneck", "operations")),
    }
    agent = max(scores, key=scores.get)
    if scores[agent] == 0:
        return "Orchestrator Agent"
    return agent


def verified_agent_context(question: str, state: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    agent = route_question(question)
    if agent == "Inventory Agent":
        evidence = {
            "inventory": state.get("inventory", [])[:30],
            "inventory_forecast": state.get("inventory_forecast", [])[:30],
        }
    elif agent == "Procurement Agent":
        evidence = {
            "quotes": state.get("quotes", [])[:30],
            "purchase_orders": state.get("purchase_orders", [])[:30],
            "vendors": state.get("vendors", [])[:30],
        }
    elif agent == "Transportation Agent":
        evidence = {
            "shipments": state.get("shipments", [])[:30],
            "corridor_consolidation": state.get("corridor_consolidation", {}),
        }
    elif agent == "Finance Agent":
        evidence = {
            "finance_summary": state.get("finance_summary", {}),
            "invoices": state.get("invoices", [])[:30],
            "roi_metrics": state.get("roi_metrics", {}),
        }
    elif agent == "Operations Agent":
        evidence = {
            "orders": state.get("orders", [])[:30],
            "capacity_schedule": state.get("capacity_schedule", {}),
            "department_health": state.get("department_health", {}),
        }
    else:
        evidence = {
            "kpis": state.get("kpis", {}),
            "inventory_risks": [item for item in state.get("inventory", []) if item.get("stock_status") != "In Stock"][:15],
            "shipment_risks": [item for item in state.get("shipments", []) if item.get("status") == "Delayed" or item.get("delay_days", 0) > 0][:15],
            "finance_summary": state.get("finance_summary", {}),
            "capacity_schedule": state.get("capacity_schedule", {}),
        }
    return agent, evidence
