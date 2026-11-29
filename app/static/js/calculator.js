//calculator.js operates on Standards


// Standards under the plate: number, concentration, and two optical densities.
// The average cell is the mean of those two readings.
// Add a row by cloning the template. Never use innerHTML.
(function () {
  "use strict"; //turns on strict mode for the function. It throws errors for certain actions, like creating global variables via a typo

  var form = document.getElementById("assay-form");
  var body = document.getElementById("standards-body");
  var template = document.getElementById("standard-row-template");
  if (!form || !body || !template) {
    return; //if the form element, the tbody element, or the template element is not found, the function returns and does nothing
  }

  //listener that prevents the form from submitting and refreshing the page (pressing enter in the input fields will not submit the form).
  form.addEventListener("submit", function (event) { 
    event.preventDefault();
  });

  //returns the standard rows
  function rows() {
    return body.querySelectorAll('tr[data-kind="standard"]');
  }

  //finds one input or cell inside a single standard row.
  //you pass the row and name of the field you want to find
  //used by updateAverage to read OD1 and OD2 to write the average
  //and by addRow to set the new standard's number
  function field(row, name) {
    return row.querySelector('[data-field="' + name + '"]');
  }

  //this function automatically assigns a number to an added row
  function nextNumber() {
    var max = 0;
    Array.prototype.forEach.call(rows(), function (row) {
      var value = Number(String(field(row, "number").value).replace(",", "."));
      if (isFinite(value) && value > max) {
        max = value;
      }
    });
    return String(max + 1);
  }

  //converts a string to a number, trims spaces and treats comma as decimal points (ex. 0,30 becomes 0.3)
  //also checks if the box is empty or not a number, and returns null if so
  function parseDecimal(text) {
    var trimmed = String(text).trim().replace(",", ".");
    if (trimmed === "") { //if the box is empty, return null
      return null;
    }
    var value = Number(trimmed);
    if (!isFinite(value)) { //if value is not a number, return null
      return null;
    }
    return value;
  }

  // it turns the mean into the text shown in the average cell
  // formats a number to 4 decimal places, removes trailing zeros (ex. 0.3000 becomes 0.3)
  function formatAverage(value) {
    return value.toFixed(4).replace(/\.?0+$/, "");
  }

  // it turns the slope, intercept, and r2 into the text shown in the summary
  function formatStat(value) {
    if (value === null || !isFinite(value)) {
      return "—";
    }
    return String(Math.round(value * 10000) / 10000);
  }


  //reads standard wells on the plate. Wells that share a concentration are one standard,
  //and the plotted optical density is the average of those wells.
  function standardPoints() {
    var plateWells = window.ElisaPlate && window.ElisaPlate.wells;
    if (!plateWells) {
      return [];
    }
    var groups = {};
    Object.keys(plateWells).forEach(function (id) {
      var well = plateWells[id];
      if (well.role !== "standard") {
        return;
      }
      var concentration = parseDecimal(well.concentration);
      var od = parseDecimal(well.od);
      if (concentration === null || od === null) {
        return;
      }
      var key = String(concentration);
      if (!Object.prototype.hasOwnProperty.call(groups, key)) {
        groups[key] = { x: concentration, sum: 0, count: 0 };
      }
      groups[key].sum += od;
      groups[key].count += 1;
    });
    return Object.keys(groups).map(function (key) {
      var group = groups[key];
      return { x: group.x, y: group.sum / group.count };
    }).sort(function (a, b) {
      return a.x - b.x;
    });
  }


  
  function plotCurve() {
    var canvas = document.getElementById("curve-canvas");
    var status = document.getElementById("fit-status");
    var summary = document.getElementById("fit-summary");
    if (!canvas || !status || !summary || !window.ElisaCurve || !window.ElisaPlot) {
      return;
    }
    var data = standardPoints();
    var line = window.ElisaCurve.fitLine(data);
    window.ElisaPlot.drawCurve(canvas, data, line);
    if (!line) {
      summary.hidden = true;
      status.textContent = data.length < 2
        ? "Mark at least two standard wells, each with a concentration and an optical density, to plot the curve."
        : "These standards share one concentration, so a line cannot be fit.";
      return;
    }
    summary.hidden = false;
    summary.querySelector('[data-field="slope"]').textContent = formatStat(line.slope);
    summary.querySelector('[data-field="intercept"]').textContent = formatStat(line.intercept);
    summary.querySelector('[data-field="r2"]').textContent = formatStat(line.r2);
    status.textContent = "Line fitted to " + data.length + " standards.";
  }

  function updateAverage(row) {
    var first = parseDecimal(field(row, "od-1").value);
    var second = parseDecimal(field(row, "od-2").value);
    var cell = field(row, "average");
    if (first === null || second === null) {
      cell.textContent = "—";
      return;
    }
    cell.textContent = formatAverage((first + second) / 2);
  }

  function labelRows() {
    Array.prototype.forEach.call(rows(), function (row, index) {
      var n = index + 1;
      field(row, "number").setAttribute("aria-label", "Standard " + n + " number");
      field(row, "concentration").setAttribute("aria-label", "Standard " + n + " concentration");
      field(row, "od-1").setAttribute("aria-label", "Standard " + n + " optical density 1");
      field(row, "od-2").setAttribute("aria-label", "Standard " + n + " optical density 2");
      updateAverage(row);
    });
  }

  function addRow() {
    var row = template.content.firstElementChild.cloneNode(true);
    field(row, "number").value = nextNumber();
    body.appendChild(row);
    labelRows();
    field(row, "concentration").focus();
    plotCurve();
  }

  function removeRow(row) {
    if (rows().length === 1) {
      Array.prototype.forEach.call(row.querySelectorAll("input"), function (input) {
        input.value = "";
      });
      updateAverage(row);
      plotCurve();
      return;
    }
    row.remove();
    labelRows();
    plotCurve();
  }

  body.addEventListener("input", function (event) {
    var row = event.target.closest("tr");
    if (!row || !body.contains(row)) {
      return;
    }
    updateAverage(row);
    plotCurve();
  });

  //removes a standard row
  body.addEventListener("click", function (event) {
    var button = event.target.closest('[data-action="remove-row"]');
    if (!button || !body.contains(button)) {
      return;
    }
    removeRow(button.closest("tr"));
  });

  //adds a standard row
  form.addEventListener("click", function (event) {
    var button = event.target.closest('[data-action="add-standard"]');
    if (!button || !form.contains(button)) {
      return;
    }
    addRow();
  });


  var unit = document.getElementById("unit");
  if (unit) {
    unit.addEventListener("input", plotCurve);
  }
  var plate = document.getElementById("plate");
  if (plate) {
    plate.addEventListener("elisa-plate-change", plotCurve);
  }
  window.addEventListener("resize", plotCurve);
  labelRows();
  plotCurve();
})();
