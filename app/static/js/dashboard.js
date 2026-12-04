(function () {
  let forms = document.querySelectorAll(".run-delete");
  Array.prototype.forEach.call(forms, function (form) {
    form.addEventListener("submit", function (event) {
      let card = form.closest(".run-card");
      let titleNode = card ? card.querySelector(".run-title") : null;
      let title = titleNode && titleNode.textContent ? titleNode.textContent : "this run";
      if (!window.confirm('Delete "' + title + '"?')) {
        event.preventDefault();
      }
    });
  });
})();
