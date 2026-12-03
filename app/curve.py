"""Linear ELISA standard curve. Pure functions: no Flask, no files.

The browser copy lives in app/static/js/curve.js. Change both in the same
commit. Round only when displaying; keep full float precision here.

Pipeline
1. Blank-correct every replicate: corrected = od - blank_od.
   A missing blank is 0.
2. Skip a row whose fields are all empty. A partly filled row is invalid.
   Row handling belongs to app/validation.py; this module only sees numbers.
3. Mean = arithmetic mean of the two corrected replicates.
4. Percent difference = abs(a - b) / mean * 100.
   If the mean is 0, the percent difference is None and nothing is flagged.
   >= Config.CV_WARN_PERCENT (15) is a warning.
   >= Config.CV_BAD_PERCENT (25) is bad.
5. Fit y = slope * x + intercept by ordinary least squares.
   x is concentration, y is mean corrected OD.
   Need at least two points with different x values.
6. Unknown concentration = (mean_corrected_od - intercept) / slope,
   then multiplied by that sample's dilution. Dilution applies to samples
   only. Standards are entered as the concentration already in the well.
   If the slope is 0, there is no concentration.
7. A sample is extrapolated when its mean corrected OD falls outside the
   range of the standards' mean corrected ODs.
8. A corrected OD above Config.SATURATION_OD (2.5) is "possible saturation".
   It is still used in the fit. OD outside Config.OD_MIN..OD_MAX is invalid
   and is rejected by validation before it reaches this module.

Worked example, blank 0
  standards (0, 0.10, 0.10), (10, 0.30, 0.30), (20, 0.50, 0.50)
  slope 0.02, intercept 0.10, R^2 1
  unknown replicates 0.40 and 0.40, dilution 2 -> concentration 30

Percent difference
  0.30 and 0.36 -> 18.181...% -> warning
  0.30 and 0.40 -> 28.571...% -> bad

OLS, for n points
  m = (n * sum(xy) - sum(x) * sum(y)) / (n * sum(x^2) - sum(x)^2)
  b = (sum(y) - m * sum(x)) / n
  R^2 = 1 - SS_res / SS_tot
  If SS_tot is 0, R^2 is None.

Points are {"x": concentration, "y": mean_corrected_od} so the shape
matches the JavaScript objects and the JSON snapshot.
"""


#not called anywhere. meant to return abs(a - b) / mean * 100 for two replicates
def percent_difference(a: float, b: float) -> float | None:
    raise NotImplementedError #formula is not written yet


#not called anywhere. server copy of fitLine in curve.js
#fits slope, intercept, and R² from concentration (x) and average optical density (y)
def fit_line(points: list[dict]) -> dict | None:
    """Return {"slope", "intercept", "r2"} or None when a line cannot be fit."""
    count = len(points) #number of points
    if count < 2: #a line needs at least two points
        return None
    sum_x = sum(point["x"] for point in points) #sum of the concentrations
    sum_y = sum(point["y"] for point in points) #sum of the average optical densities
    sum_xy = sum(point["x"] * point["y"] for point in points) #sum of x times y
    sum_xx = sum(point["x"] * point["x"] for point in points) #sum of x squared
    denominator = count * sum_xx - sum_x * sum_x #bottom of the slope formula
    if denominator == 0: #every concentration is the same, so the slope cannot be calculated
        return None
    slope = (count * sum_xy - sum_x * sum_y) / denominator #ordinary least squares slope
    intercept = (sum_y - slope * sum_x) / count #optical density where concentration is 0
    mean_y = sum_y / count #average y, used for R²
    ss_residual = 0.0 #how far the points sit from the fitted line
    ss_total = 0.0 #how far the points sit from the average y
    for point in points:
        predicted = slope * point["x"] + intercept #y the line predicts at this concentration
        ss_residual += (point["y"] - predicted) ** 2
        ss_total += (point["y"] - mean_y) ** 2
    r2 = None if ss_total == 0 else 1 - ss_residual / ss_total #R² is left empty when every y is the same
    return {"slope": slope, "intercept": intercept, "r2": r2}


#not called anywhere. server copy of predictConcentration in curve.js
#reads a concentration off the fitted line, then multiplies by the dilution
def predict_concentration(
    slope: float,
    intercept: float,
    mean_corrected_od: float,
    dilution: float,
) -> float | None:
    """Return dilution * (od - intercept) / slope, or None if slope is 0."""
    if slope == 0: #a flat line does not give a concentration
        return None
    return dilution * (mean_corrected_od - intercept) / slope #solve y = slope * x + intercept for x, then apply the dilution
