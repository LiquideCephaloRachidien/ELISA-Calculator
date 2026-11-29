// 96-well plate. Pick a type and click wells to mark them, or switch to
// optical density and type a value for the well you click.
// wells is the record. The button only shows that record.
(function () {
  "use strict";

  //note: change to let
  var ROWS = ["A", "B", "C", "D", "E", "F", "G", "H"];
  var plate = document.getElementById("plate");
  var controls = document.getElementById("plate-controls");
  if (!plate || !controls) {
    return;
  }

  var typePicker = document.getElementById("type-picker");
  var odEditor = document.getElementById("od-editor");
  var wellLabel = document.getElementById("well-label");
  var wellOd = document.getElementById("well-od");
  var wellConcentration = document.getElementById("well-concentration");
  var wellName = document.getElementById("well-name");
  var concentrationField = document.getElementById("well-concentration-field");
  var nameField = document.getElementById("well-name-field");

  //change to let
  var ROLE_LABELS = {
    blank: "blank",
    standard: "standard",
    sample: "sample",
    positive: "positive control",
    negative: "negative control",
  };

  //change to let
  var wells = {};
  var selected = "";
  var strokeActive = false;
  var strokeOrigin = "";
  var strokeLast = "";
  var strokeMoved = false;
  var originMatched = false;
  var marking = false;
  var hidingReadings = false;
  var replicateSize = 0;
  var marks = {};
  var assignments = {};
  var standardReplicateSize = 0;

  function mode() {
    var checked = controls.querySelector('input[name="plate-mode"]:checked');
    return checked ? checked.value : "type";
  }

  //reports which well type is selected
  function chosenType() {
    var checked = controls.querySelector('input[name="plate-type"]:checked'); //finds the checked radio button named plate-type
    return checked ? checked.value : "blank";
  }

  function paint(id) {
    var well = wells[id];
    var button = plate.querySelector('[data-well="' + id + '"]');
    var active = mode() === "od" && id === selected;
    button.textContent = marks[id] || (hidingReadings ? "" : well.od);
    button.dataset.role = well.role;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    var parts = ["Well " + id];
    if (ROLE_LABELS[well.role]) {
      parts.push(ROLE_LABELS[well.role]);
    }
    if (well.od && !hidingReadings) {
      parts.push("optical density " + well.od);
    }
    if (well.role === "standard" && well.concentration) {
      parts.push("concentration " + well.concentration);
    }
    if (well.role === "sample" && well.name) {
      parts.push(well.name);
    }
    if (marks[id]) {
      parts.push("marked " + marks[id]);
    }
    button.setAttribute("aria-label", parts.join(", "));
  }

  function paintAll() {
    ROWS.forEach(function (row) {
      for (var col = 1; col <= 12; col += 1) {
        paint(row + col);
      }
    });
  }

  function showRoleFields() {
    if (!selected) {
      concentrationField.hidden = true;
      nameField.hidden = true;
      return;
    }
    var role = wells[selected].role;
    concentrationField.hidden = role !== "standard";
    nameField.hidden = role !== "sample";
  }

  function loadOd(id) {
    var well = wells[id];
    wellLabel.textContent = "Well " + id;
    wellOd.disabled = false;
    wellOd.value = well.od;
    wellConcentration.value = well.concentration;
    wellName.value = well.name;
    showRoleFields();
    wellOd.focus();
  }

  function writeOd() {
    if (mode() !== "od" || !selected) {
      return;
    }
    var well = wells[selected];
    well.od = wellOd.value.trim();
    well.concentration = wellConcentration.value.trim();
    well.name = wellName.value.trim();
    paint(selected);
    changed();
  }

  function applyMode() {
    var typing = mode() === "type";
    typePicker.hidden = !typing;
    odEditor.hidden = typing;
    if (!typing && selected) {
      loadOd(selected);
    }
    if (!typing && !selected) {
      wellLabel.textContent = "Click a well";
      wellOd.disabled = true;
      wellOd.value = "";
      showRoleFields();
    }
    paintAll();
  }

  function onWell(id) {
    selected = id;
    paintAll();
    loadOd(id);
  }

  function wellFromPoint(x, y) {
    var element = document.elementFromPoint(x, y);
    if (!element || !element.closest) {
      return "";
    }
    var button = element.closest("[data-well]");
    if (!button || !plate.contains(button)) {
      return "";
    }
    return button.dataset.well;
  }

  function cell(id) {
    return {
      row: ROWS.indexOf(id.charAt(0)),
      col: Number(id.slice(1)) - 1,
    };
  }

  function applyType(id) {
    var type = chosenType();
    if (wells[id].role === type) {
      return;
    }
    wells[id].role = type;
    selected = "";
    paint(id);
    changed();
  }

  function strokeBetween(fromId, toId) {
    var from = cell(fromId);
    var to = cell(toId);
    var steps = Math.max(Math.abs(to.row - from.row), Math.abs(to.col - from.col));
    var i;
    for (i = 0; i <= steps; i += 1) {
      var row = Math.round(from.row + ((to.row - from.row) * i) / steps);
      var col = Math.round(from.col + ((to.col - from.col) * i) / steps);
      applyType(ROWS[row] + (col + 1));
    }
  }

  function clearPlate() {
    strokeActive = false;
    selected = "";
    ROWS.forEach(function (row) {
      var col;
      for (col = 1; col <= 12; col += 1) {
        var well = wells[row + col];
        well.od = "";
        well.role = "empty";
        well.concentration = "";
        well.name = "";
      }
    });
    wellLabel.textContent = "Click a well";
    wellOd.value = "";
    wellOd.disabled = true;
    wellConcentration.value = "";
    wellName.value = "";
    showRoleFields();
    clearAssignments();
    stopMarking();
    changed();
  }

  function nextMark() {
    var count = Object.keys(marks).length;
    var group = Math.floor(count / replicateSize) + 1;
    var replicate = (count % replicateSize) + 1;
    return group + "." + replicate;
  }

  function assignMark(id) {
    if (marks[id]) {
      return;
    }
    marks[id] = nextMark();
    assignments[id] = marks[id];
    wells[id].role = "standard";
    paint(id);
    changed();
  }

  function clearAssignments() {
    Object.keys(assignments).forEach(function (id) {
      if (wells[id] && wells[id].role === "standard") {
        wells[id].role = "empty";
      }
    });
    assignments = {};
    standardReplicateSize = 0;
  }

  function stopMarking() {
    marking = false;
    hidingReadings = false;
    marks = {};
    document.getElementById("mark-standards").hidden = false;
    document.getElementById("standard-replicate-choice").hidden = true;
    document.getElementById("standard-marking").hidden = true;
    paintAll();
  }

  function finishMarking() {
    stopMarking();
    changed();
  }

  function sharedConcentration(values) {
    var i;
    if (!values.length) {
      return "";
    }
    for (i = 1; i < values.length; i += 1) {
      if (values[i] !== values[0]) {
        return values.join(", ");
      }
    }
    return values[0];
  }

  function standardGroups() {
    var groups = {};
    Object.keys(assignments).forEach(function (id) {
      var parts = assignments[id].split(".");
      var number = Number(parts[0]);
      var replicate = Number(parts[1]);
      if (!groups[number]) {
        groups[number] = [];
      }
      groups[number].push({ replicate: replicate, well: wells[id] });
    });
    return Object.keys(groups).map(function (key) {
      var items = groups[key];
      var ods = [];
      var concentrations = [];
      var index;
      items.sort(function (a, b) {
        return a.replicate - b.replicate;
      });
      for (index = 0; index < standardReplicateSize; index += 1) {
        ods.push("");
      }
      items.forEach(function (item) {
        if (item.replicate >= 1 && item.replicate <= ods.length) {
          ods[item.replicate - 1] = item.well.od;
        }
        var concentration = item.well.concentration.trim();
        if (concentration) {
          concentrations.push(concentration);
        }
      });
      return {
        number: Number(key),
        concentration: sharedConcentration(concentrations),
        ods: ods,
      };
    }).sort(function (a, b) {
      return a.number - b.number;
    });
  }

  function endStroke() {
    if (!strokeActive) {
      return;
    }
    if (!strokeMoved && originMatched) {
      wells[strokeOrigin].role = "empty";
      paint(strokeOrigin);
      changed();
    }
    strokeActive = false;
  }

  //the curve reads these wells, so any edit asks the calculator to redraw
  function changed() {
    plate.dispatchEvent(new CustomEvent("elisa-plate-change"));
  }

  function addLabel(text) {
    var label = document.createElement("span");
    label.className = "plate-label";
    label.textContent = text;
    plate.appendChild(label);
  }

  addLabel("");
  for (var column = 1; column <= 12; column += 1) {
    addLabel(String(column));
  }

  ROWS.forEach(function (row) {
    addLabel(row);
    for (var col = 1; col <= 12; col += 1) {
      var id = row + col;
      var button = document.createElement("button");
      button.type = "button";
      button.dataset.well = id;
      button.dataset.role = "empty";
      button.setAttribute("aria-pressed", "false");
      plate.appendChild(button);
      wells[id] = { id: id, od: "", role: "empty", concentration: "", name: "" };
      paint(id);
    }
  });

  plate.addEventListener("pointerdown", function (event) {
    if (marking || mode() !== "type") {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    var id = wellFromPoint(event.clientX, event.clientY);
    if (!id) {
      return;
    }
    event.preventDefault();
    strokeActive = true;
    strokeOrigin = id;
    strokeLast = id;
    strokeMoved = false;
    originMatched = wells[id].role === chosenType();
    try {
      plate.setPointerCapture(event.pointerId);
    } catch (error) {
      // A press that the browser will not capture still paints wells under the pointer.
    }
    if (!originMatched) {
      applyType(id);
    }
  });

  plate.addEventListener("pointermove", function (event) {
    if (!strokeActive) {
      return;
    }
    var id = wellFromPoint(event.clientX, event.clientY);
    if (!id || id === strokeLast) {
      return;
    }
    strokeMoved = true;
    strokeBetween(strokeLast, id);
    strokeLast = id;
  });

  plate.addEventListener("pointerup", endStroke);
  plate.addEventListener("pointercancel", endStroke);

  plate.addEventListener("click", function (event) {
    var button = event.target.closest("[data-well]");
    if (!button || !plate.contains(button)) {
      return;
    }
    if (marking) {
      assignMark(button.dataset.well);
      return;
    }
    if (mode() === "type") {
      return;
    }
    onWell(button.dataset.well);
  });

  controls.addEventListener("change", function (event) {
    if (event.target.name === "plate-mode") {
      applyMode();
    }
  });
  odEditor.addEventListener("input", writeOd);
  document.getElementById("clear-plate").addEventListener("click", clearPlate);
  document.getElementById("mark-standards").addEventListener("click", function () {
    hidingReadings = true;
    document.getElementById("mark-standards").hidden = true;
    document.getElementById("standard-replicate-choice").hidden = false;
    paintAll();
  });
  document.getElementById("standard-replicate-choice").addEventListener("click", function (event) {
    var choice = event.target.closest("[data-replicates]");
    if (!choice) {
      return;
    }
    clearAssignments();
    replicateSize = Number(choice.getAttribute("data-replicates"));
    standardReplicateSize = replicateSize;
    marks = {};
    marking = true;
    document.getElementById("standard-replicate-choice").hidden = true;
    document.getElementById("standard-marking").hidden = false;
    paintAll();
    changed();
  });
  document.getElementById("standard-mark-done").addEventListener("click", finishMarking);

  window.ElisaPlate = {
    wells: wells,
    standardGroups: standardGroups,
    standardReplicateSize: function () {
      return standardReplicateSize;
    },
  };
})();
