import json
import re
from datetime import datetime, timezone

from flask import (
    Blueprint,
    Response,
    abort,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from app.config import Config
from app.security import csrf_matches, login_required, validate_csrf
from app.storage import USER_ID_RE, new_id, read_user, write_user
from app.validation import parse_run

bp = Blueprint("dashboard", __name__)

_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _saved_on(value: object) -> str:
    if not isinstance(value, str):
        return ""
    try:
        moment = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return ""
    return f"{moment.day} {moment.strftime('%b %Y, %H:%M')} UTC"


def _download_name(title: object, run_id: str) -> str:
    text = title if isinstance(title, str) else ""
    slug = _FILENAME_RE.sub("-", text).strip("-._")
    if not slug:
        slug = "run"
    return f"{slug[:80]}-{run_id[:8]}.json"


def _append_run(user_id: str, clean: dict) -> tuple[str | None, str | None]:
    record = read_user(user_id)
    runs = record.get("runs") if isinstance(record, dict) else None
    if not isinstance(record, dict) or not isinstance(runs, list):
        return None, "That account could not be read."
    if len(runs) >= Config.FREE_RUN_LIMIT:
        return None, f"This account can save {Config.FREE_RUN_LIMIT} runs."
    run_id = new_id()
    runs.append(
        {
            "id": run_id,
            "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            **clean,
        }
    )
    write_user(user_id, record)
    return run_id, None


def _uploaded_run() -> dict:
    upload = request.files.get("run_file")
    if upload is None or not upload.filename:
        raise ValueError("Choose a JSON file to import.")
    raw = upload.read()
    if not raw:
        raise ValueError("That file could not be read.")
    try:
        payload = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ValueError("That file could not be read.") from None
    return parse_run(payload)


def _find_run(record: dict | None, run_id: str) -> dict | None:
    runs = record.get("runs") if isinstance(record, dict) else None
    if not isinstance(runs, list):
        return None
    for run in runs:
        if isinstance(run, dict) and run.get("id") == run_id:
            return run
    return None


def _preview(value: object) -> str:
    if not isinstance(value, str):
        return ""
    text = " ".join(value.split())
    if len(text) > 140:
        return text[:137].rstrip() + "…"
    return text


def _banners(record: dict | None) -> list[dict]:
    raw = record.get("runs") if isinstance(record, dict) else None
    if not isinstance(raw, list):
        return []
    banners = []
    for run in reversed(raw):
        if not isinstance(run, dict):
            continue
        run_id = run.get("id")
        title = run.get("title")
        if not isinstance(run_id, str) or not USER_ID_RE.fullmatch(run_id):
            continue
        if not isinstance(title, str) or not title:
            continue
        unit = run.get("unit")
        banners.append(
            {
                "id": run_id,
                "title": title,
                "unit": unit.strip() if isinstance(unit, str) else "",
                "saved_on": _saved_on(run.get("created_at")),
                "notes": _preview(run.get("notes")),
            }
        )
    return banners


@bp.get("/dashboard")
@login_required
def index():
    # The session holds the only user id this page will open.
    user_id = session.get("user_id")
    record = read_user(user_id) if isinstance(user_id, str) else None
    return render_template("dashboard.html", runs=_banners(record))


@bp.post("/runs")
def save_run():
    if not csrf_matches():
        return jsonify(error="Reload the page and try again."), 400
    user_id = session.get("user_id")
    if not isinstance(user_id, str):
        return jsonify(error="Log in to save a run."), 401
    payload = request_json()
    if payload is None:
        return jsonify(error="That run could not be read."), 400
    try:
        clean = parse_run(payload)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    run_id, error = _append_run(user_id, clean)
    if error:
        return jsonify(error=error), 400
    return jsonify(id=run_id), 201


@bp.post("/runs/import")
@login_required
def import_run():
    validate_csrf()
    try:
        clean = _uploaded_run()
    except ValueError as error:
        flash(str(error), "error")
        return redirect(url_for("dashboard.index"))
    user_id = session.get("user_id")
    if not isinstance(user_id, str):
        return redirect(url_for("auth.login", next=url_for("dashboard.index")))
    run_id, error = _append_run(user_id, clean)
    if error or run_id is None:
        flash(error or "That account could not be read.", "error")
        return redirect(url_for("dashboard.index"))
    flash("Run imported.", "info")
    return redirect(url_for("dashboard.index"))


@bp.get("/runs/<run_id>/export")
@login_required
def export_run(run_id: str):
    if not USER_ID_RE.fullmatch(run_id):
        abort(404)
    user_id = session.get("user_id")
    record = read_user(user_id) if isinstance(user_id, str) else None
    run = _find_run(record, run_id)
    if run is None:
        abort(404)
    body = json.dumps(run, indent=2, ensure_ascii=False) + "\n"
    response = Response(body, mimetype="application/json; charset=utf-8")
    response.headers["Content-Disposition"] = (
        f'attachment; filename="{_download_name(run.get("title"), run_id)}"'
    )
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.post("/runs/<run_id>/delete")
@login_required
def delete_run(run_id: str):
    validate_csrf()
    if not USER_ID_RE.fullmatch(run_id):
        abort(404)
    user_id = session.get("user_id")
    record = read_user(user_id) if isinstance(user_id, str) else None
    runs = record.get("runs") if isinstance(record, dict) else None
    if not isinstance(record, dict) or not isinstance(runs, list):
        flash("That account could not be read.", "error")
        return redirect(url_for("dashboard.index"))
    kept = []
    found = False
    for run in runs:
        if isinstance(run, dict) and run.get("id") == run_id:
            found = True
            continue
        kept.append(run)
    if not found:
        abort(404)
    record["runs"] = kept
    write_user(user_id, record)
    flash("Run deleted.", "info")
    return redirect(url_for("dashboard.index"))


def request_json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data
