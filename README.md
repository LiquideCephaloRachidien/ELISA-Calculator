# ELISA Studio

Web calculator for ELISA standard curves. Individual SOEN 287 project, Fall 2026.

Visitors enter optical densities and get a linear standard curve in the browser, without an account. Signed-in users save runs to their own JSON file.

## Stack

- HTML5, CSS, and browser JavaScript. No npm and no front-end framework.
- Flask, Jinja2 templates, session cookies.
- One JSON file per user under `data/users/`. 
- Passwords hashed with Werkzeug (scrypt).

## Run locally

Python 3.13. From this directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python3 -c "import secrets; print(secrets.token_hex(32))"
```

Paste that token into `.env` as `SECRET_KEY`, then:

```bash
flask run
```

Open http://127.0.0.1:5001 . The port is 5001 because macOS AirPlay uses 5000.

## Where code goes

| Concern | File |
| --- | --- |
| Pages and routes | `app/blueprints/` |
| HTML | `app/templates/` |
| Layout | `app/static/css/main.css` |
| Curve math (browser) | `app/static/js/curve.js` |
| Curve math (server) | `app/curve.py` |
| Plot | `app/static/js/plot.js` |
| Live plate UI | `app/static/js/calculator.js` |
| Input rules | `app/validation.py` |
| Accounts, CSRF, sessions | `app/security.py` |
| JSON files | `app/storage.py` |
| Limits and cutoffs | `app/config.py` |
