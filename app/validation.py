#checks the register and login forms

"""Turn untrusted form and JSON input into a clean document.

Client-side checks are only for immediate feedback. Every write goes
through these functions. Raise ValueError with a sentence the user can
read. Callers turn that into a flash message or a 400 response.

Account rules
- Login id is the email, stored lowercase. Email cannot be changed later.
- display_name is 1–40 characters.
- Password is Config.MIN_PASSWORD_LENGTH–MAX_PASSWORD_LENGTH characters.
- A failed login uses one message for a missing email and a wrong
  password: "Email or password is incorrect."

Assay document (what we store; results are not accepted from the client)

{
  "id": "32 hex",
  "title": "1–120 chars",
  "notes": "0–2000 chars",
  "unit": "pg/mL, ng/mL, µg/mL, mg/mL, U/mL, or IU/mL; missing becomes pg/mL",
  "blank_od": 0.0,
  "created_at": "ISO-8601 UTC",
  "updated_at": "ISO-8601 UTC",
  "standards": [
    {"concentration": 10.0, "replicates": [0.30, 0.31]}
  ],
  "samples": [
    {"name": "Sample A", "dilution": 1.0, "replicates": [0.40, 0.42]}
  ]
}

Rules
- Exactly two replicates in the MVP. Decimal dot or a single comma.
- Completely empty rows are dropped. Partly filled rows are errors.
- At least Config.MIN_STANDARDS complete standards, at most MAX_STANDARDS,
  with at least two different concentrations.
- At most Config.MAX_SAMPLES samples. Zero samples is valid.
- OD values lie in Config.OD_MIN..OD_MAX inclusive.
- Concentrations are >= 0. Dilutions are > 0.
- Ignore any client-supplied slope, R^2, or sample concentration.
  Milestone 4 recomputes those with app.curve and stores them under
  "snapshot" on the server. The snapshot is overwritten on every save.
"""

import math
import re

from app.config import Config

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _form_text(form: dict, name: str) -> str:
    value = form.get(name, "")
    if not isinstance(value, str):
        raise ValueError("That form could not be read.")
    return value


def parse_registration(form: dict) -> dict:
    """Return email, display_name, and password. Raise ValueError for the user."""
    email = _form_text(form, "email").strip().lower()
    display_name = _form_text(form, "display_name").strip()
    password = _form_text(form, "password")
    confirm = _form_text(form, "password_confirm")

    if not email or len(email) > 254 or not _EMAIL_RE.fullmatch(email):
        raise ValueError("Enter a valid email address.")
    if not display_name or len(display_name) > 40:
        raise ValueError("Enter a display name of 1–40 characters.")
    if not (Config.MIN_PASSWORD_LENGTH <= len(password) <= Config.MAX_PASSWORD_LENGTH):
        raise ValueError(
            f"Password must be {Config.MIN_PASSWORD_LENGTH}–{Config.MAX_PASSWORD_LENGTH} characters."
        )
    if password != confirm:
        raise ValueError("Passwords do not match.")
    return {"email": email, "display_name": display_name, "password": password}


def parse_login(form: dict) -> dict:
    """Return email and password. Every failure uses the same sentence."""
    email = _form_text(form, "email").strip().lower()
    password = _form_text(form, "password")
    if (
        not email
        or len(email) > 254
        or not _EMAIL_RE.fullmatch(email)
        or not password
        or len(password) > Config.MAX_PASSWORD_LENGTH
    ):
        raise ValueError("Email or password is incorrect.")
    return {"email": email, "password": password}


def parse_assay(payload: dict) -> dict:
    raise NotImplementedError


_UNITS = ("pg/mL", "ng/mL", "µg/mL", "mg/mL", "U/mL", "IU/mL")
_ROWS = "ABCDEFGH"
_WELL_IDS = tuple(f"{row}{col}" for row in _ROWS for col in range(1, 13))
_ROLES = {"empty", "blank", "standard", "sample", "positive", "negative"}
_DECIMAL_RE = re.compile(r"\d+(?:[.,]\d+)?")
_MARK_RE = re.compile(r"^([1-9]\d*)\.([123])$")


def _decimal_text(raw: str, *, minimum: float, maximum: float | None, bad: str) -> str:
    text = raw.strip()
    if text == "":
        return ""
    if not _DECIMAL_RE.fullmatch(text):
        raise ValueError(bad)
    normalized = text.replace(",", ".", 1)
    try:
        value = float(normalized)
    except ValueError:
        raise ValueError(bad) from None
    if not math.isfinite(value) or value < minimum or (maximum is not None and value > maximum):
        raise ValueError(bad)
    return normalized


def _concentration_unit(value: object) -> str:
    if value is None or value == "":
        return "pg/mL"
    if not isinstance(value, str) or value not in _UNITS:
        raise ValueError("Choose a concentration unit.")
    return value


def parse_run(payload: dict) -> dict:
    """Return the plate, title, notes, and unit worth storing. Raise ValueError for the user.

    Computed slope, R², and sample concentrations are not accepted. The
    calculator fits those again when the run is opened.
    """
    if not isinstance(payload, dict):
        raise ValueError("That run could not be read.")

    title = payload.get("title", "")
    notes = payload.get("notes", "")
    if not isinstance(title, str) or not isinstance(notes, str):
        raise ValueError("That run could not be read.")
    title = title.strip()
    if not title:
        raise ValueError("Enter a title.")
    if len(title) > 120:
        raise ValueError("Title must be 120 characters or fewer.")
    if len(notes) > 2000:
        raise ValueError("Notes must be 2000 characters or fewer.")

    subtract = payload.get("subtract_blanks", False)
    if not isinstance(subtract, bool):
        raise ValueError("That run could not be read.")

    size = payload.get("replicate_size", 0)
    if isinstance(size, bool) or size not in (0, 2, 3):
        raise ValueError("That run could not be read.")

    incoming = payload.get("wells")
    if not isinstance(incoming, list) or len(incoming) != len(_WELL_IDS):
        raise ValueError("That plate could not be read.")
    by_id = {}
    for item in incoming:
        if not isinstance(item, dict):
            raise ValueError("That plate could not be read.")
        well_id = item.get("id")
        role = item.get("role")
        od = item.get("od", "")
        concentration = item.get("concentration", "")
        name = item.get("name", "")
        if well_id not in _WELL_IDS or well_id in by_id or role not in _ROLES:
            raise ValueError("That plate could not be read.")
        if not isinstance(od, str) or not isinstance(concentration, str) or not isinstance(name, str):
            raise ValueError("That plate could not be read.")
        name = name.strip()
        if len(name) > 80:
            raise ValueError("Sample names must be 80 characters or fewer.")
        by_id[well_id] = {
            "id": well_id,
            "role": role,
            "od": _decimal_text(od, minimum=Config.OD_MIN, maximum=Config.OD_MAX, bad="Enter optical densities from 0 to 4."),
            "concentration": _decimal_text(
                concentration,
                minimum=0,
                maximum=None,
                bad="Enter concentrations that are zero or greater.",
            ),
            "name": name,
        }

    raw_assignments = payload.get("assignments", {})
    if not isinstance(raw_assignments, dict):
        raise ValueError("That plate could not be read.")
    if size == 0 and raw_assignments:
        raise ValueError("That plate could not be read.")
    assignments = {}
    seen_marks = set()
    for well_id, mark in raw_assignments.items():
        if not isinstance(well_id, str) or not isinstance(mark, str):
            raise ValueError("That plate could not be read.")
        found = _MARK_RE.fullmatch(mark)
        if well_id not in by_id or by_id[well_id]["role"] != "standard" or found is None:
            raise ValueError("That plate could not be read.")
        group = int(found.group(1))
        replicate = int(found.group(2))
        if group > len(_WELL_IDS) or replicate > size or mark in seen_marks:
            raise ValueError("That plate could not be read.")
        seen_marks.add(mark)
        assignments[well_id] = mark

    return {
        "title": title,
        "notes": notes,
        "unit": _concentration_unit(payload.get("unit", "")),
        "subtract_blanks": subtract,
        "replicate_size": size,
        "wells": [by_id[well_id] for well_id in _WELL_IDS],
        "assignments": assignments,
    }
