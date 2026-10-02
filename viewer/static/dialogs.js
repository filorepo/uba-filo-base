/* Shared keyboard/focus lifecycle for the existing dialogs. */
(() => {
  "use strict";
  const focusable = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]';
  const stack = [];
  let lastOutside = null;
  function active() { return stack[stack.length - 1]?.dialog || document.querySelector('dialog[open]') || null; }
  function candidates(dialog) { return [...dialog.querySelectorAll(focusable)].filter(el => el.getClientRects().length && !el.closest("[hidden]")); }
  document.addEventListener("DOMContentLoaded", () => {
    const shell = document.querySelector(".shell");
    document.addEventListener("focusin", event => {
      if (!event.target.closest('[role="dialog"],dialog')) lastOutside = event.target;
    });
    document.querySelectorAll('[role="dialog"][aria-modal="true"]').forEach(dialog => {
      const overlay = dialog.parentElement;
      dialog.tabIndex = -1;
      const observer = new MutationObserver(() => {
        const index = stack.findIndex(entry => entry.dialog === dialog);
        if (!overlay.hidden && index < 0) {
          const previous = dialog.contains(document.activeElement) ? lastOutside : document.activeElement;
          stack.push({dialog, overlay, previous});
          shell.inert = true;
          if (!dialog.contains(document.activeElement)) (candidates(dialog)[0] || dialog).focus({preventScroll:true});
        } else if (overlay.hidden && index >= 0) {
          const [entry] = stack.splice(index, 1);
          shell.inert = stack.length > 0;
          const target = active() ? candidates(active())[0] : entry.previous;
          if (target?.isConnected) target.focus({preventScroll:true});
        }
      });
      observer.observe(overlay, {attributes:true, attributeFilter:["hidden"]});
    });
    document.addEventListener("keydown", event => {
      const dialog = active();
      if (!dialog) return;
      if (event.key === "Tab") {
        const list = candidates(dialog), first = list[0] || dialog, last = list[list.length - 1] || dialog;
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      } else if (event.key === "Escape") {
        event.preventDefault(); event.stopImmediatePropagation();
        const close = dialog.querySelector('[id$="-close"],button[aria-label="Cerrar"]');
        if (close) close.click();
        else dialog.parentElement.hidden = true;
      } else if (event.key.toLowerCase() === "h" && !event.ctrlKey && !event.metaKey && !event.altKey && dialog.closest("#help-overlay")) {
        event.preventDefault(); event.stopImmediatePropagation();
        document.getElementById("help-close").click();
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey &&
          !event.target.matches("input,textarea,select,[contenteditable='true']") &&
          ["b","v","n","p","m","z","x","h","\\"].includes(event.key.toLowerCase())) {
        event.stopImmediatePropagation();
      }
    }, true);
  });
  window.ViewerDialogs = {active};
})();
