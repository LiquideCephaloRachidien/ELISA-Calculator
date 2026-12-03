#this file checks the CSRF token (checks whether the form came from this site) 

"""Session gate, CSRF, and password hashing.

Passwords go through Werkzeug's generate_password_hash (scrypt). Do not
replace this with hashlib — a bare SHA-256 has no salt and is not a
password hash.

Login and registration use these helpers.
"""

import secrets
from functools import wraps

from flask import abort, redirect, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

#turns a password into the string that gets stored
def hash_password(password: str) -> str:
    return generate_password_hash(password)

#checks a typed password against the hash stored in the account file (called by login)
def verify_password(password: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    return check_password_hash(password_hash, password)


#returns the random token stored for this login session
def csrf_token() -> str:
    token = session.get("_csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["_csrf_token"] = token
    return token


def _sent_csrf() -> str:
    header = request.headers.get("X-CSRF-Token", "")
    if isinstance(header, str) and header:
        return header
    form_token = request.form.get("_csrf_token", "")
    if isinstance(form_token, str):
        return form_token
    return ""


def csrf_matches() -> bool:
    expected = session.get("_csrf_token", "")
    sent = _sent_csrf()
    if not isinstance(expected, str) or not expected or not sent:
        return False
    return secrets.compare_digest(expected, sent)


def validate_csrf() -> None:
    if not csrf_matches():
        abort(400)


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("user_id"):
            return redirect(url_for("auth.login", next=request.path))
        return view(*args, **kwargs)

    return wrapped


def safe_next(target: str | None) -> str:
    """Only allow a same-site path back after login.

    Rejects scheme-relative URLs (`//evil.example`) and backslashes.
    """
    if (
        target
        and target.startswith("/")
        and not target.startswith("//")
        and "\\" not in target
    ):
        return target
    return url_for("dashboard.index")
