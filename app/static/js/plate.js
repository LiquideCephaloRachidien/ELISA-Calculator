// 96-well plate. Pick a type and click wells to mark them, or switch to
// optical density and type a value for the well you click.
// wells is the record. The button only shows that record.
(function () {
  "use strict";

  let ROWS = ["A", "B", "C", "D", "E", "F", "G", "H"];
  let plate = document.getElementById("plate");
  let controls = document.getElementById("plate-controls");
  if (!plate || !controls) {
    return;
  }

  //find the elements on the page
  let typePicker = document.getElementById("type-picker");
  let odEditor = document.getElementById("od-editor");
  let wellLabel = document.getElementById("well-label");
  let wellOd = document.getElementById("well-od");
  let wellConcentration = document.getElementById("well-concentration");
  let wellName = document.getElementById("well-name");
  let concentrationField = document.getElementById("well-concentration-field");
  let nameField = document.getElementById("well-name-field");

  let ROLE_LABELS = {
    blank: "blank",
    standard: "standard",
    sample: "sample",
    positive: "positive control",
    negative: "negative control",
  };

  let wells = {};
  let selected = "";
  let strokeActive = false;
  let strokeOrigin = "";
  let strokeLast = "";
  let strokeMoved = false;
  let originMatched = false;
  let marking = false;
  let hidingReadings = false;
  let replicateSize = 0;
  let marks = {};
  let assignments = {};
  let standardReplicateSize = 0;
  let DECIMAL_COMPLETE = /^\d+(?:[.,]\d+)?$/;
  let DECIMAL_PARTIAL = /^\d+[.,]$/;

  // checks the optical density or concentration string while it is being typed
  function decimalState(text, maximum) {
    let head;
    let value;
    if (text === "") {
      return "empty";
    }
    if (DECIMAL_PARTIAL.test(text)) {
      head = Number(text.slice(0, -1));
      if (!isFinite(head) || head < 0 || (maximum !== null && head > maximum)) {
        return "bad";
      }
      return "partial";
    }
    if (!DECIMAL_COMPLETE.test(text)) {
      return "bad";
    }
    value = Number(text.replace(",", "."));
    if (!isFinite(value) || value < 0 || (maximum !== null && value > maximum)) {
      return "bad";
    }
    return "ok";
  }

  function decimalMessage(maximum) {
    if (maximum === null) {
      return "Enter concentrations that are zero or greater.";
    }
    return "Enter optical densities from 0 to 4.";
  }

  function showValue(input, value) {
    input.value = value;
    input.dataset.accepted = value;
    input.setCustomValidity("");
  }

  function rejectInput(input, message) {
    input.value = input.dataset.accepted || "";
    input.setCustomValidity(message);
    input.reportValidity();
    input.setCustomValidity("");
  }

  function guardDecimal(input, maximum, event) {
    let start;
    let end;
    let next;
    if (!event.data) {
      return;
    }
    start = input.selectionStart || 0;
    end = input.selectionEnd || 0;
    next = (input.value.slice(0, start) + event.data + input.value.slice(end)).trim();
    if (decimalState(next, maximum) === "bad") {
      event.preventDefault();
      input.setCustomValidity(decimalMessage(maximum));
      input.reportValidity();
      input.setCustomValidity("");
    }
  }

  //makes decision based on decimalState (empty, partial, ok)
  function commitDecimal(input, maximum) {
    let text = input.value.trim();
    let state = decimalState(text, maximum);
    if (state === "bad") {
      rejectInput(input, decimalMessage(maximum)); //if the number is bad, reject the input
      return input.dataset.accepted || "";
    }
    if (state === "partial") {
      return null; //if the number is partial, return null
    }
    if (text !== input.value) {
      input.value = text; //if the number is ok, update the input
    }
    input.dataset.accepted = text;
    input.setCustomValidity("");
    return text;
  }

  function finishDecimal(input, maximum) {
    let text = input.value.trim();
    if (decimalState(text, maximum) === "partial") {
      input.value = text.slice(0, -1);
    }
    writeOd();
  }




  //reports which mode is selected
  function mode() {
    let checked = controls.querySelector('input[name="plate-mode"]:checked');
    return checked ? checked.value : "type";
  }

  //reports which well type is selected
  function chosenType() {
    let checked = controls.querySelector('input[name="plate-type"]:checked'); //finds the checked radio button named plate-type
    return checked ? checked.value : "blank";
  }

  //paints the well button with the appropriate text and color
  function paint(id) {
    let well = wells[id];
    let button = plate.querySelector('[data-well="' + id + '"]');
    let active = mode() === "od" && id === selected;
    button.textContent = marks[id] || (hidingReadings ? "" : well.od);
    button.dataset.role = well.role;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    let parts = ["Well " + id];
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

  //redraws every well button on the plate, for example when you switch between type and values mode, selecting well, standard marking, filling demo well
  function paintAll() {
    ROWS.forEach(function (row) {
      for (let col = 1; col <= 12; col += 1) {
        paint(row + col);
      }
    });
  }

  //shows the role fields for the selected well
  function showRoleFields() {
    if (!selected) {
      concentrationField.hidden = true;
      nameField.hidden = true;
      return;
    }
    let role = wells[selected].role;
    concentrationField.hidden = role !== "standard";
    nameField.hidden = role !== "sample";
  }

  //loads the optical density for the selected well
  function loadOd(id) {
    let well = wells[id];
    wellLabel.textContent = "Well " + id;
    wellOd.disabled = false;
    showValue(wellOd, well.od);
    showValue(wellConcentration, well.concentration);
    showValue(wellName, well.name);
    showRoleFields();
    wellOd.focus();
  }

  //writes optical density, concentration and name for selected mode
  function writeOd() {
    if (mode() !== "od" || !selected) {
      return;
    }
    let well = wells[selected];
    let od = commitDecimal(wellOd, 4);
    let concentration = commitDecimal(wellConcentration, null);
    let name = wellName.value.trim();
    if (od !== null) {
      well.od = od;
    }
    if (concentration !== null) {
      well.concentration = concentration;
    }
    if (name.length > 80) {
      rejectInput(wellName, "Sample names must be 80 characters or fewer.");
      name = wellName.dataset.accepted || "";
    }
    wellName.dataset.accepted = name;
    well.name = name;
    paint(selected);
    changed();
  }

  function applyMode() {
    let typing = mode() === "type";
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

  //runs when you click a well in values mode; selects that well and fills editor with its readings
  function onWell(id) {
    selected = id;
    paintAll();
    loadOd(id);
  }

  function wellFromPoint(x, y) {
    let element = document.elementFromPoint(x, y);
    if (!element || !element.closest) {
      return "";
    }
    let button = element.closest("[data-well]");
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
    let type = chosenType();
    if (wells[id].role === type) {
      return;
    }
    wells[id].role = type;
    selected = "";
    paint(id);
    changed();
  }

  function strokeBetween(fromId, toId) {
    let from = cell(fromId);
    let to = cell(toId);
    let steps = Math.max(Math.abs(to.row - from.row), Math.abs(to.col - from.col));
    let i;
    for (i = 0; i <= steps; i += 1) {
      let row = Math.round(from.row + ((to.row - from.row) * i) / steps);
      let col = Math.round(from.col + ((to.col - from.col) * i) / steps);
      applyType(ROWS[row] + (col + 1));
    }
  }

  function clearPlate() {
    strokeActive = false;
    selected = "";
    ROWS.forEach(function (row) {
      let col;
      for (col = 1; col <= 12; col += 1) {
        let well = wells[row + col];
        well.od = "";
        well.role = "empty";
        well.concentration = "";
        well.name = "";
      }
    });
    wellLabel.textContent = "Click a well";
    showValue(wellOd, "");
    wellOd.disabled = true;
    showValue(wellConcentration, "");
    showValue(wellName, "");
    showRoleFields();
    clearAssignments();
    stopMarking();
    changed();
  }

  function nextMark() {
    let count = Object.keys(marks).length;
    let group = Math.floor(count / replicateSize) + 1;
    let replicate = (count % replicateSize) + 1;
    return group + "." + replicate;
  }

  function assignMark(id) {
    if (marks[id] || wells[id].role !== "standard") {
      return;
    }
    marks[id] = nextMark();
    assignments[id] = marks[id];
    paint(id);
    changed();
  }

  function clearAssignments() {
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
    let i;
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
    let groups = {};
    Object.keys(assignments).forEach(function (id) {
      let parts = assignments[id].split(".");
      let number = Number(parts[0]);
      let replicate = Number(parts[1]);
      if (!groups[number]) {
        groups[number] = [];
      }
      groups[number].push({ replicate: replicate, well: wells[id] });
    });
    return Object.keys(groups).map(function (key) {
      let items = groups[key];
      let ods = [];
      let concentrations = [];
      let index;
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
        let concentration = item.well.concentration.trim();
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
    let label = document.createElement("span");
    label.className = "plate-label";
    label.textContent = text;
    plate.appendChild(label);
  }

  addLabel("");
  for (let column = 1; column <= 12; column += 1) {
    addLabel(String(column));
  }

  ROWS.forEach(function (row) {
    addLabel(row);
    for (let col = 1; col <= 12; col += 1) {
      let id = row + col;
      let button = document.createElement("button");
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
    let id = wellFromPoint(event.clientX, event.clientY);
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
    let id = wellFromPoint(event.clientX, event.clientY);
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
    let button = event.target.closest("[data-well]");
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
  wellOd.addEventListener("beforeinput", function (event) {
    guardDecimal(wellOd, 4, event);
  });
  wellConcentration.addEventListener("beforeinput", function (event) {
    guardDecimal(wellConcentration, null, event);
  });
  wellOd.addEventListener("blur", function () {
    finishDecimal(wellOd, 4);
  });
  wellConcentration.addEventListener("blur", function () {
    finishDecimal(wellConcentration, null);
  });
  wellName.addEventListener("beforeinput", function (event) {
    let start;
    let end;
    let next;
    if (!event.data) {
      return;
    }
    start = wellName.selectionStart || 0;
    end = wellName.selectionEnd || 0;
    next = wellName.value.slice(0, start) + event.data + wellName.value.slice(end);
    if (next.length > 80) {
      event.preventDefault();
      wellName.setCustomValidity("Sample names must be 80 characters or fewer.");
      wellName.reportValidity();
      wellName.setCustomValidity("");
    }
  });
  wellName.addEventListener("blur", function () {
    wellName.value = wellName.value.trim();
    writeOd();
  });
  document.getElementById("clear-plate").addEventListener("click", clearPlate);
  document.getElementById("mark-standards").addEventListener("click", function () {
    hidingReadings = true;
    document.getElementById("mark-standards").hidden = true;
    document.getElementById("standard-replicate-choice").hidden = false;
    paintAll();
  });
  document.getElementById("standard-replicate-choice").addEventListener("click", function (event) {
    let choice = event.target.closest("[data-replicates]");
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

  // Seven duplicate standards down columns 1 and 2 (A through G), blanks at
  // H1 and H2, and a named sample in every remaining well. Concentrations are ng/mL.
  let DEMO_CONCENTRATIONS = ["500", "250", "125", "62.5", "31.25", "15.625", "7.8125"];
  let DEMO_STANDARD_ODS = [
    ["2.482", "2.514"],
    ["1.895", "1.868"],
    ["1.240", "1.262"],
    ["0.745", "0.729"],
    ["0.422", "0.435"],
    ["0.248", "0.241"],
    ["0.145", "0.151"],
  ];
  let DEMO_SAMPLE_ODS = {
    A3: "1.412", A4: "1.398", A5: "0.512", A6: "0.525", A7: "2.110", A8: "2.085", A9: "0.188", A10: "0.194", A11: "0.945", A12: "0.962",
    B3: "0.318", B4: "0.326", B5: "1.654", B6: "1.671", B7: "0.812", B8: "0.798", B9: "1.120", B10: "1.105", B11: "0.340", B12: "0.352",
    C3: "1.725", C4: "1.710", C5: "0.618", C6: "0.631", C7: "1.502", C8: "1.489", C9: "0.275", C10: "0.281", C11: "1.940", C12: "1.918",
    D3: "0.885", D4: "0.901", D5: "0.210", D6: "0.204", D7: "1.320", D8: "1.345", D9: "0.490", D10: "0.478", D11: "1.775", D12: "1.792",
    E3: "0.410", E4: "0.419", E5: "1.185", E6: "1.170", E7: "0.672", E8: "0.684", E9: "2.240", E10: "2.215", E11: "0.695", E12: "0.710",
    F3: "1.045", F4: "1.060", F5: "0.312", F6: "0.305", F7: "1.580", F8: "1.564", F9: "0.840", F10: "0.855", F11: "0.215", F12: "0.222",
    G3: "0.560", G4: "0.548", G5: "1.820", G6: "1.845", G7: "0.990", G8: "0.975", G9: "0.385", G10: "0.392", G11: "1.455", G12: "1.440",
    H3: "0.258", H4: "0.264", H5: "0.770", H6: "0.782", H7: "2.015", H8: "1.995", H9: "0.640", H10: "0.652", H11: "1.290", H12: "1.308",
  };

  function fillDemo() {
    let rowIndex;
    strokeActive = false;
    selected = "";
    clearAssignments();
    stopMarking();
    for (rowIndex = 0; rowIndex < ROWS.length; rowIndex += 1) {
      let row = ROWS[rowIndex];
      let col;
      for (col = 1; col <= 12; col += 1) {
        let id = row + col;
        let well = wells[id];
        well.od = "";
        well.role = "empty";
        well.concentration = "";
        well.name = "";
        if (col <= 2 && row !== "H") {
          well.role = "standard";
          well.concentration = DEMO_CONCENTRATIONS[rowIndex];
          well.od = DEMO_STANDARD_ODS[rowIndex][col - 1];
          assignments[id] = (rowIndex + 1) + "." + col;
        } else if (row === "H" && col <= 2) {
          well.role = "blank";
          well.od = col === 1 ? "0.054" : "0.058";
        } else {
          well.role = "sample";
          well.name = id;
          well.od = DEMO_SAMPLE_ODS[id];
        }
      }
    }
    standardReplicateSize = 2;
    replicateSize = 2;
    wellLabel.textContent = "Click a well";
    wellOd.value = "";
    wellOd.disabled = true;
    wellConcentration.value = "";
    wellName.value = "";
    showRoleFields();
    paintAll();
    changed();
  }

  function snapshot() {
    let list = [];
    let savedAssignments = {};
    ROWS.forEach(function (row) {
      let col;
      for (col = 1; col <= 12; col += 1) {
        let well = wells[row + col];
        list.push({
          id: well.id,
          od: well.od,
          role: well.role,
          concentration: well.concentration,
          name: well.name,
        });
      }
    });
    Object.keys(assignments).forEach(function (id) {
      savedAssignments[id] = assignments[id];
    });
    return {
      wells: list,
      assignments: savedAssignments,
      replicate_size: standardReplicateSize,
    };
  }

  function resetEditor() {
    wellLabel.textContent = "Click a well";
    showValue(wellOd, "");
    wellOd.disabled = true;
    showValue(wellConcentration, "");
    showValue(wellName, "");
    showRoleFields();
  }

  function loadSaved(run) {
    let title = document.getElementById("assay-title");
    let unit = document.getElementById("assay-unit");
    let notes = document.getElementById("notes");
    let blanks = document.getElementById("subtract-blanks");
    if (!run || !run.wells) {
      return;
    }
    strokeActive = false;
    selected = "";
    clearAssignments();
    stopMarking();
    run.wells.forEach(function (item) {
      let well = wells[item.id];
      if (!well) {
        return;
      }
      well.od = item.od || "";
      well.role = item.role || "empty";
      well.concentration = item.concentration || "";
      well.name = item.name || "";
    });
    Object.keys(run.assignments || {}).forEach(function (id) {
      if (wells[id]) {
        assignments[id] = run.assignments[id];
      }
    });
    standardReplicateSize = run.replicate_size || 0;
    replicateSize = standardReplicateSize;
    if (title) {
      title.value = run.title || "";
    }
    if (unit && run.unit) {
      unit.value = run.unit;
    }
    if (notes) {
      notes.value = run.notes || "";
    }
    if (blanks) {
      blanks.checked = !!run.subtract_blanks;
    }
    resetEditor();
    paintAll();
    changed();
  }

  let demoLink = document.getElementById("demo-plate");
  if (demoLink) {
    demoLink.addEventListener("click", function (event) {
      event.preventDefault();
      fillDemo();
    });
  }
  let savedNode = document.getElementById("saved-run");
  if (savedNode) {
    try {
      loadSaved(JSON.parse(savedNode.textContent));
    } catch (error) {
      // A damaged saved run leaves the empty plate in place.
    }
  } else if (new URLSearchParams(window.location.search).get("demo") === "1") {
    fillDemo();
    let cleaned = new URL(window.location.href);
    cleaned.searchParams.delete("demo");
    window.history.replaceState(null, "", cleaned.pathname + cleaned.search + cleaned.hash);
  }

  window.ElisaPlate = {
    wells: wells,
    standardGroups: standardGroups,
    standardReplicateSize: function () {
      return standardReplicateSize;
    },
    snapshot: snapshot,
  };
})();
