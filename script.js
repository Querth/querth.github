// Back-to-top button. Creates its own element and styles, so any page that
// loads this script gets the button without extra HTML or CSS.

(function () {
  var SHOW_AFTER = 20; // px scrolled before the button appears

  function scrollTop() {
    return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function createButton() {
    var button = document.createElement("button");
    button.id = "topButton";
    button.type = "button";
    button.textContent = "↑ Top";
    button.setAttribute("aria-label", "Back to top");

    var style = button.style;
    style.position = "fixed";
    style.right = "20px";
    style.bottom = "20px";
    style.zIndex = "99";
    style.display = "none";
    style.padding = "12px 16px";
    style.border = "none";
    style.borderRadius = "5px";
    style.backgroundColor = "#333";
    style.color = "#fff";
    style.fontFamily = "Arial, sans-serif";
    style.fontSize = "14px";
    style.cursor = "pointer";

    button.addEventListener("mouseenter", function () {
      style.backgroundColor = "#555";
    });
    button.addEventListener("mouseleave", function () {
      style.backgroundColor = "#333";
    });
    button.addEventListener("click", scrollToTop);

    return button;
  }

  function initTopButton() {
    var button = document.getElementById("topButton");
    if (!button) {
      button = document.body.appendChild(createButton());
    }

    function scrollFunction() {
      button.style.display = scrollTop() > SHOW_AFTER ? "block" : "none";
    }

    window.addEventListener("scroll", scrollFunction, { passive: true });
    scrollFunction();
  }

  // The feedback form has no server to post to. Without this handler the
  // browser navigates on submit and silently drops what was typed, so hold
  // the page and say plainly that nothing was sent.
  function initFeedbackForm() {
    var form = document.getElementById("feedbackForm");
    var status = document.getElementById("feedbackStatus");
    if (!form || !status) {
      return;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      status.textContent =
        "Thanks! Note that this form isn't connected to a server yet, " +
        "so your feedback hasn't been sent anywhere.";
    });

    form.addEventListener("reset", function () {
      status.textContent = "";
    });
  }

  function init() {
    initTopButton();
    initFeedbackForm();
  }

  // Expose for inline onclick handlers, if any page uses one.
  window.scrollToTop = scrollToTop;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
