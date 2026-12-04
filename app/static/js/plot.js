// Canvas scatter plot. No chart library.
// drawCurve(canvas, points, line)
//   points: {x, y}[] from ElisaCurve
//   line: null or {slope, intercept, r2}
// Scale the backing store by devicePixelRatio before drawing, and set the
// canvas accessible name from the slope and R² when a line exists.


//This file draws the standard-curve graph (no curve fitting)
(function () {
  "use strict";

  //read a color from the page stylesheet and give it to canvas
  function cssNumber(name, fallback) {
    let value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function niceStep(span) {
    let rough = span / 4;
    let power = Math.pow(10, Math.floor(Math.log10(rough)));
    let error = rough / power;
    let factor = 1;
    if (error >= 7.5) {
      factor = 10;
    } else if (error >= 3.5) {
      factor = 5;
    } else if (error >= 1.5) {
      factor = 2;
    }
    return factor * power;
  }

  //builds the list of numbers written along one axis
  function ticks(min, max) {
    let span = max - min;
    if (!(span > 0)) {
      return [min];
    }
    let step = niceStep(span); //chooses the gap between the numbers
    let start = Math.ceil((min - step * 1e-9) / step) * step;
    let values = [];
    let index;
    for (index = 0; index < 8; index += 1) {
      let value = start + index * step;
      if (value > max + step * 1e-6) {
        break;
      }
      if (value >= min - step * 1e-6) {
        values.push(value);
      }
    }
    return values;
  }

  function tickLabel(value) {
    let absolute = Math.abs(value);
    if (absolute !== 0 && (absolute < 0.001 || absolute >= 10000)) {
      return value.toExponential(1);
    }
    return String(Math.round(value * 10000) / 10000);
  }

  function formatStat(value) {
    if (value === null || !isFinite(value)) {
      return "not defined";
    }
    return String(Math.round(value * 10000) / 10000);
  }

  //pads the range of values with a small amount to make the graph look better
  function paddedRange(values, includeZero) {
    let min = Math.min.apply(null, values);
    let max = Math.max.apply(null, values);
    if (includeZero) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    if (min === max) {
      let pad = Math.abs(min) * 0.1 || 1;
      return { min: min - pad, max: max + pad };
    }
    let span = max - min;
    return { min: min - span * 0.08, max: max + span * 0.08 };
  }

  //graph code
  window.ElisaPlot = {
    drawCurve: function (canvas, points, line) {
      //define sizes and ratios
      let cssWidth = canvas.clientWidth || canvas.width;
      let cssHeight = Math.max(220, Math.round(cssWidth * 360 / 640));
      let ratio = window.devicePixelRatio || 1;
      canvas.style.height = cssHeight + "px";
      canvas.width = Math.round(cssWidth * ratio);
      canvas.height = Math.round(cssHeight * ratio);


      let context = canvas.getContext("2d");
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      let ink = cssNumber("--ink", "#1c1b19");
      let muted = cssNumber("--muted", "#5c5852");
      let grid = cssNumber("--line", "#d9d4cc");
      let accent = cssNumber("--accent", "#1f6b4a");
      let panel = cssNumber("--panel", "#ffffff");

      context.clearRect(0, 0, cssWidth, cssHeight);
      context.fillStyle = panel;
      context.fillRect(0, 0, cssWidth, cssHeight);

      //translate data values into screen pixels
      let plot = { left: 64, right: cssWidth - 20, top: 16, bottom: cssHeight - 48 };
      let xValues = points.length ? points.map(function (point) { return point.x; }) : [0, 1];
      let yValues = points.length ? points.map(function (point) { return point.y; }) : [0, 1];
      let xRange = paddedRange(xValues, true);
      let yRange = paddedRange(yValues, true);

      //converts concentration value into horizontal pixel coordinate
      function xPixel(value) {
        return plot.left + (value - xRange.min) / (xRange.max - xRange.min) * (plot.right - plot.left);
      }

      //converts OD value into vertical pixel coordinate
      function yPixel(value) {
        return plot.bottom - (value - yRange.min) / (yRange.max - yRange.min) * (plot.bottom - plot.top);
      }

      context.strokeStyle = grid;
      context.fillStyle = muted;
      context.lineWidth = 1;
      context.font = "12px system-ui, sans-serif";
      context.textAlign = "right";
      context.textBaseline = "middle";
      ticks(yRange.min, yRange.max).forEach(function (value) {
        let y = yPixel(value);
        context.beginPath();
        context.moveTo(plot.left, y);
        context.lineTo(plot.right, y);
        context.stroke();
        context.fillText(tickLabel(value), plot.left - 8, y);
      });

      context.textAlign = "center";
      context.textBaseline = "top";
      ticks(xRange.min, xRange.max).forEach(function (value) {
        let x = xPixel(value);
        context.beginPath();
        context.moveTo(x, plot.top);
        context.lineTo(x, plot.bottom);
        context.stroke();
        context.fillText(tickLabel(value), x, plot.bottom + 6);
      });

      context.strokeStyle = ink;
      context.strokeRect(plot.left, plot.top, plot.right - plot.left, plot.bottom - plot.top);

      context.fillStyle = ink;
      context.font = "13px system-ui, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "bottom";
      context.fillText("Concentration", (plot.left + plot.right) / 2, cssHeight - 4);

      context.save();
      context.translate(16, (plot.top + plot.bottom) / 2);
      context.rotate(-Math.PI / 2);
      context.textBaseline = "middle";
      context.fillText("Average optical density", 0, 0);
      context.restore();

      //draws the line if it exists
      if (line) {
        context.save();
        context.beginPath();
        context.rect(plot.left, plot.top, plot.right - plot.left, plot.bottom - plot.top);
        context.clip();
        context.strokeStyle = accent;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(xPixel(xRange.min), yPixel(line.slope * xRange.min + line.intercept));
        context.lineTo(xPixel(xRange.max), yPixel(line.slope * xRange.max + line.intercept));
        context.stroke();
        context.restore();
      }

      //draws the points
      points.forEach(function (point) {
        context.beginPath();
        context.fillStyle = accent;
        context.arc(xPixel(point.x), yPixel(point.y), 4.5, 0, Math.PI * 2);
        context.fill();
      });

      if (line) {
        let r2 = line.r2 === null ? "not defined" : formatStat(line.r2);
        canvas.setAttribute("aria-label", "Standard curve, slope " + formatStat(line.slope) + ", R squared " + r2);
      } else {
        canvas.setAttribute("aria-label", "Standard curve plot");
      }
    },
  };
})();
