# ELISA Studio
Louis Racine, 40340949
Web calculator for ELISA standard curves. Individual SOEN 287 project, Fall 2026.

Visitors enter optical densities and get a linear standard curve in the browser, without an account. Signed-in users save runs to their own JSON file.

## Features

Note: Please read appendix first (bottom completely) if you are not familiar with the process of an ELISA


Project features:
-	The tab “Dilutions” helps calculate reagents needed for the test (Step 2). 
-	The tab “Calculator” (the first page that opens when the program runs) contains the plate, logs the optical densities, plots the graph and calculates unknown concentrations. It also contains a saving feature, which will save runs and display them in the dashboard (must be logged in to save). 
-	The dashboard lets you review a saved run via the calculator page, delete the run, export a run, and import a run as well. 
-	The “click me for a demo” button located beside the “ELISA Studio” logo on the top left automatically fills up the calculator page for demonstration, testing and evaluation purposes. Essentially, it fills up the “plate” section, then all the other sections are automatically computed from that plate.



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



## Appendix

This website is designed to streamline the process of a biomedical test called the ELISA (Enzyme Linked Immunosorbent Assay), which is a test used in labs to detect the concentration of some agent (proteins, hormones, etc) within biological samples. This lab test requires to perform a mix of manual work (preparing samples, mixing liquids, loading a small plate containing 96 wells (holes) with liquid, etc) and mathematical processing of the collected data, and requires proper organization beforehand to not get confused. Normally, the test’s steps are:

1.	Prepare an excel sheet to map the plate’s wells. Each well has a different biological sample with different properties, and some of them serve different purposes. This excel sheet should describe what is each well’s purpose (standard, blank, positive control, negative control, sample), and log each well’s optical density (OD) (a measurement by a machine of how much a well absorbs light, which is measured at the end of the test)
2.	Prepare reagents before performing the test. Biological samples need to be mixed with other liquids such as buffers, to preserve its content’s integrity and often times to dilute them/liquify them, so that they can easily be transferred into wells
3.	Perform the actual test. Samples are injected into the wells. Before and after the injection, each well requires the injection of other substances and some manual lab work needs to be performed as well (which are abstracted in this document for the purpose of this course). At the end, the plate will be passed through a machine which will measure each well’s OD
4.	As said earlier, some wells contain substances that serve different purposes; notably, the standards are a group of substances which contain a known concentration of the agent which we wish to measure on other samples. Usually, 7-8 standards are loaded on a plate (each having a decreasing concentration). The terms “duplicates” and “triplicates” describes how many copies of the same standard is loaded on the plate. Their OD is plotted on a graph, and a curve fitting is performed, such as a linear regression. With the obtained equation, we can then measure each sample’s unknown concentration using their recorded OD, and solving for the unknown

Therefore, this website is designed to organize steps 1, 2 and 4 all into one website, offer a more visual way of showing data, compute the core mathematical operation for biological analysis, and speed up the process of repetitively logging data so that scientists can focus on the lab. The ELISA is not a test that is hard to perform, but contains repetitive steps and requires organization (the whole test can last 6-7 hours), and it is easy to make mistakes if the scientist does not pay close attention to what he/she does for the whole duration. The main users intended for are lab scientists and medical personnel (to speed up the process), but also students learning the test for the first time, which clears up confusion from learning.
