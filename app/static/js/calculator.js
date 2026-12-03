//calculator.js operates on Standards


// Standards under the plate list the groups marked on the plate.
// Each row shows that standard's concentration, optical densities, and average.
// Results under the curve list each sample's concentration read from that line.
// Cells are built with createElement. Never use innerHTML.
(function () {
  "use strict"; //turns on strict mode for the function. It throws errors for certain actions, like creating global variables via a typo

  var form = document.getElementById("assay-form");
  var body = document.getElementById("standards-body");
  var head = document.getElementById("standards-head");
  if (!form || !body || !head) {
    return; //if the form, the table head, or the table body is missing, do nothing
  }

  //listener that prevents the form from submitting and refreshing the page (pressing enter in the input fields will not submit the form).
  form.addEventListener("submit", function (event) { 
    event.preventDefault();
  });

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


  //one numeric concentration for a marked standard, or null when the replicates disagree or are blank
  function singleConcentration(text) {
    var values = [];
    var seen = {};
    String(text).split(", ").forEach(function (part) {
      var value = parseDecimal(part);
      if (value === null || seen[value]) {
        return;
      }
      seen[value] = true;
      values.push(value);
    });
    if (values.length !== 1) {
      return null;
    }
    return values[0];
  }

  //the plate keeps the entered readings. When the box is checked, calculations
  //use each reading minus the mean of the wells marked blank.
  function subtractBlanks() {
    var box = document.getElementById("subtract-blanks");
    return !!(box && box.checked);
  }

  function blankMean() {
    var wells = window.ElisaPlate && window.ElisaPlate.wells;
    var sum = 0;
    var count = 0;
    if (!subtractBlanks() || !wells) {
      return 0;
    }
    Object.keys(wells).forEach(function (id) {
      var well = wells[id];
      var od;
      if (well.role !== "blank") {
        return;
      }
      od = parseDecimal(well.od);
      if (od === null) {
        return;
      }
      sum += od;
      count += 1;
    });
    if (!count) {
      return 0;
    }
    return sum / count;
  }

  function corrected(text) {
    var value = parseDecimal(text);
    if (value === null) {
      return null;
    }
    return value - blankMean();
  }

  //reads the standards marked on the plate. Each group is one point:
  //its concentration on x, and the average of its optical densities on y.
  function standardPoints() {
    var groups = window.ElisaPlate && window.ElisaPlate.standardGroups
      ? window.ElisaPlate.standardGroups()
      : [];
    var points = [];
    groups.forEach(function (group) {
      var concentration = singleConcentration(group.concentration);
      if (concentration === null) {
        return;
      }
      var sum = 0;
      var count = 0;
      group.ods.forEach(function (text) {
        var od = corrected(text);
        if (od === null) {
          return;
        }
        sum += od;
        count += 1;
      });
      if (!count) {
        return;
      }
      points.push({ x: concentration, y: sum / count });
    });
    points.sort(function (a, b) {
      return a.x - b.x;
    });
    return points;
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
        ? "Mark at least two standards on the plate, each with one concentration and an optical density, to plot the curve."
        : "These standards share one concentration, so a line cannot be fit.";
      renderResults(null);
      return;
    }
    summary.hidden = false;
    summary.querySelector('[data-field="slope"]').textContent = formatStat(line.slope);
    summary.querySelector('[data-field="intercept"]').textContent = formatStat(line.intercept);
    summary.querySelector('[data-field="r2"]').textContent = formatStat(line.r2);
    status.textContent = "Line fitted to " + data.length + " standards.";
    renderResults(line);
  }

  function textCell(tag, text) {
    var cell = document.createElement(tag);
    cell.textContent = text;
    return cell;
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function replicateCount() {
    var plateApi = window.ElisaPlate;
    var size = plateApi && plateApi.standardReplicateSize && plateApi.standardReplicateSize();
    return size || 2;
  }

  function concentrationText(group) {
    var raw = [];
    var seen = {};
    String(group.concentration).split(", ").forEach(function (part) {
      var value = parseDecimal(part);
      if (value === null || seen[value]) {
        return;
      }
      seen[value] = true;
      raw.push(part);
    });
    if (!raw.length) {
      return "—";
    }
    if (raw.length === 1) {
      return raw[0];
    }
    return raw.join(", ");
  }

  function averageText(ods) {
    var sum = 0;
    var count = 0;
    ods.forEach(function (text) {
      var value = corrected(text);
      if (value === null) {
        return;
      }
      sum += value;
      count += 1;
    });
    if (!count) {
      return "—";
    }
    return formatAverage(sum / count);
  }

  //one row per sample name. A blank name stays attached to its own well.
  function sampleGroups() {
    var wells = window.ElisaPlate && window.ElisaPlate.wells;
    var groups = {};
    var order = [];
    if (!wells) {
      return [];
    }
    Object.keys(wells).forEach(function (id) {
      var well = wells[id];
      var name;
      var od;
      if (well.role !== "sample") {
        return;
      }
      name = String(well.name || "").trim() || id;
      var row = id.charAt(0);
      var col = Number(id.slice(1));
      if (!groups[name]) {
        groups[name] = { name: name, sum: 0, count: 0, row: row, col: col };
        order.push(name);
      } else if (row < groups[name].row || (row === groups[name].row && col < groups[name].col)) {
        groups[name].row = row;
        groups[name].col = col;
      }
      od = corrected(well.od);
      if (od === null) {
        return;
      }
      groups[name].sum += od;
      groups[name].count += 1;
    });
    order.sort(function (a, b) {
      var left = groups[a];
      var right = groups[b];
      if (left.row !== right.row) {
        return left.row < right.row ? -1 : 1;
      }
      return left.col - right.col;
    });
    return order.map(function (name) {
      var group = groups[name];
      return {
        name: group.name,
        count: group.count,
        mean: group.count ? group.sum / group.count : null,
      };
    });
  }

  function renderResults(line) {
    var resultsBody = document.getElementById("sample-results-body");
    var samples;
    if (!resultsBody) {
      return;
    }
    clearChildren(resultsBody);
    samples = sampleGroups();
    if (!samples.length) {
      var empty = document.createElement("tr");
      var message = textCell("td", "No samples on the plate.");
      message.colSpan = 3;
      empty.appendChild(message);
      resultsBody.appendChild(empty);
      return;
    }
    samples.forEach(function (sample) {
      var row = document.createElement("tr");
      var name = textCell("th", sample.name);
      var concentration = null;
      name.scope = "row";
      row.appendChild(name);
      row.appendChild(textCell("td", sample.count ? formatAverage(sample.mean) : "—"));
      if (line && sample.count && window.ElisaCurve) {
        concentration = window.ElisaCurve.predictConcentration(line.slope, line.intercept, sample.mean, 1);
      }
      row.appendChild(textCell("td", formatStat(concentration)));
      resultsBody.appendChild(row);
    });
  }

  function renderStandards() {
    var size = replicateCount();
    var groups = window.ElisaPlate && window.ElisaPlate.standardGroups
      ? window.ElisaPlate.standardGroups()
      : [];
    var header = document.createElement("tr");
    var index;
    clearChildren(head);
    clearChildren(body);
    header.appendChild(textCell("th", "Standard"));
    header.appendChild(textCell("th", "Concentration"));
    for (index = 1; index <= size; index += 1) {
      header.appendChild(textCell("th", "OD " + index));
    }
    header.appendChild(textCell("th", "Average"));
    Array.prototype.forEach.call(header.children, function (cell) {
      cell.scope = "col";
    });
    head.appendChild(header);
    if (!groups.length) {
      var empty = document.createElement("tr");
      var message = textCell("td", "No standards marked on the plate.");
      message.colSpan = size + 3;
      empty.appendChild(message);
      body.appendChild(empty);
      return;
    }
    groups.forEach(function (group) {
      var row = document.createElement("tr");
      var number = textCell("th", String(group.number));
      number.scope = "row";
      row.appendChild(number);
      row.appendChild(textCell("td", concentrationText(group)));
      group.ods.forEach(function (od) {
        var shown = subtractBlanks() ? corrected(od) : null;
        var text = subtractBlanks()
          ? (shown === null ? "—" : formatAverage(shown))
          : (String(od).trim() || "—");
        row.appendChild(textCell("td", text));
      });
      row.appendChild(textCell("td", averageText(group.ods)));
      body.appendChild(row);
    });
  }


  var subtract = document.getElementById("subtract-blanks");
  if (subtract) {
    subtract.addEventListener("change", function () {
      renderStandards();
      plotCurve();
    });
  }
  var plate = document.getElementById("plate");
  if (plate) {
    plate.addEventListener("elisa-plate-change", function () {
      renderStandards();
      plotCurve();
    });
  }
  window.addEventListener("resize", plotCurve);
  renderStandards();
  plotCurve();

  var saveButton = document.getElementById("save-assay");
  var saveStatus = document.getElementById("save-status");
  var titleInput = document.getElementById("assay-title");
  var unitInput = document.getElementById("assay-unit");
  var notesInput = document.getElementById("notes");
  if (saveButton && saveStatus && titleInput && unitInput && notesInput) {
    saveButton.addEventListener("click", function () {
      var tokenNode = document.querySelector('meta[name="csrf-token"]');
      var token = tokenNode ? tokenNode.getAttribute("content") : "";
      var plateState = window.ElisaPlate && window.ElisaPlate.snapshot && window.ElisaPlate.snapshot();
      saveStatus.classList.remove("is-error");
      if (!titleInput.value.trim()) {
        saveStatus.textContent = "Enter a title.";
        saveStatus.classList.add("is-error");
        titleInput.focus();
        return;
      }
      if (!token || !plateState) {
        saveStatus.textContent = "Reload the page and try again.";
        saveStatus.classList.add("is-error");
        return;
      }
      saveButton.disabled = true;
      saveButton.textContent = "Saving…";
      fetch("/runs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": token,
        },
        body: JSON.stringify({
          title: titleInput.value,
          unit: unitInput.value,
          notes: notesInput.value,
          subtract_blanks: subtractBlanks(),
          wells: plateState.wells,
          assignments: plateState.assignments,
          replicate_size: plateState.replicate_size,
        }),
      }).then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      }).then(function (result) {
        if (result.ok) {
          window.location.assign("/dashboard");
          return;
        }
        saveStatus.textContent = result.data && result.data.error
          ? result.data.error
          : "That run could not be saved.";
        saveStatus.classList.add("is-error");
        saveButton.disabled = false;
        saveButton.textContent = "Save";
      }).catch(function () {
        saveStatus.textContent = "That run could not be saved.";
        saveStatus.classList.add("is-error");
        saveButton.disabled = false;
        saveButton.textContent = "Save";
      });
    });
  }
})();
