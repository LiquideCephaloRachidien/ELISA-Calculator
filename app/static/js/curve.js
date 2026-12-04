// Linear ELISA curve. Keep in sync with app/curve.py (that file is the spec).
// Points are {x: concentration, y: meanCorrectedOd}.
// Thresholds are duplicated from app/config.py.


//POTENTIAL IMPROVEMENT: ADD A 4PL CURVE FITTING ALGORITHM (4 PARAMETER LOGISTIC CURVE)
//it would avoid negative concentrations
(function () {
  "use strict";

  window.ElisaCurve = {
    THRESHOLDS: Object.freeze({
      warnPercent: 15,
      badPercent: 25,
      odMin: 0,
      odMax: 4,
      saturationOd: 2.5,
    }),

    percentDifference: function (_a, _b) {
      throw new Error("ElisaCurve.percentDifference is not implemented");
    },

    fitLine: function (points) {
      let n = points.length;
      if (n < 2) {
        return null;
      }
      let sumX = 0;
      let sumY = 0;
      let sumXY = 0;
      let sumXX = 0;
      let i;
      for (i = 0; i < n; i += 1) {
        sumX += points[i].x;
        sumY += points[i].y;
        sumXY += points[i].x * points[i].y;
        sumXX += points[i].x * points[i].x;
      }
      let denominator = n * sumXX - sumX * sumX;
      if (denominator === 0) {
        return null;
      }
      let slope = (n * sumXY - sumX * sumY) / denominator;
      let intercept = (sumY - slope * sumX) / n;
      let meanY = sumY / n;
      let ssResidual = 0;
      let ssTotal = 0;
      for (i = 0; i < n; i += 1) {
        let predicted = slope * points[i].x + intercept;
        ssResidual += (points[i].y - predicted) * (points[i].y - predicted);
        ssTotal += (points[i].y - meanY) * (points[i].y - meanY);
      }
      return {
        slope: slope,
        intercept: intercept,
        r2: ssTotal === 0 ? null : 1 - ssResidual / ssTotal,
      };
    },

    predictConcentration: function (slope, intercept, meanCorrectedOd, dilution) {
      if (slope === 0 || !isFinite(slope) || !isFinite(intercept) || !isFinite(meanCorrectedOd) || !isFinite(dilution)) {
        return null;
      }
      return dilution * (meanCorrectedOd - intercept) / slope;
    },
  };
})();
