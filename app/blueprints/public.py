from flask import Blueprint, abort, redirect, render_template, request, session, url_for

from app.storage import USER_ID_RE, read_user

bp = Blueprint("public", __name__)


def _owned_run(run_id: str) -> dict | None:
    user_id = session.get("user_id")
    record = read_user(user_id) if isinstance(user_id, str) else None
    runs = record.get("runs") if isinstance(record, dict) else None
    if not isinstance(runs, list):
        return None
    for run in runs:
        if isinstance(run, dict) and run.get("id") == run_id:
            return run
    return None


@bp.get("/")
def home():
    run_id = request.args.get("run", "")
    if not run_id:
        return render_template("calculator.html", saved_run=None)
    if not USER_ID_RE.fullmatch(run_id):
        abort(404)
    if not session.get("user_id"):
        return redirect(url_for("auth.login", next=f"/?run={run_id}"))
    saved = _owned_run(run_id)
    if saved is None:
        abort(404)
    return render_template("calculator.html", saved_run=saved)


@bp.get("/dilutions")
def dilutions():
    return render_template("dilutions.html")


@bp.get("/health")
def health():
    return "ok", 200, {"Content-Type": "text/plain; charset=utf-8"}
