(function () {
  var forms = document.querySelectorAll(".run-delete");
  Array.prototype.forEach.call(forms, function (form) {
    form.addEventListener("submit", function (event) {
      var card = form.closest(".run-card");
      var titleNode = card ? card.querySelector(".run-title") : null;
      var title = titleNode && titleNode.textContent ? titleNode.textContent : "this run";
      if (!window.confirm('Delete "' + title + '"?')) {
        event.preventDefault();
      }
    });
  });
})();
