// On-screen keypad for every PIN box.
(() => {
  const PINS = '.pin, input[name="pin"], input[name="oldPin"], input[name="newPin"], #newPin';
  let target = null;
  const pad = document.createElement("div");
  pad.className = "pinpad";
  pad.hidden = true;
  for (const key of ["1","2","3","4","5","6","7","8","9","Done","0","⌫"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = key;
    button.onclick = () => press(key);
    pad.append(button);
  }
  // Keep the PIN box focused while tapping keys.
  pad.addEventListener("pointerdown", event => event.preventDefault());
  document.body.append(pad);

  function close() {
    pad.hidden = true;
    document.body.classList.remove("pinpad-open");
  }
  function type(value) {
    target.value = value;
    target.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function press(key) {
    if (!target || !target.getClientRects().length || key === "Done") { if (target) target.blur(); return close(); }
    const boxes = target.classList.contains("pin") ? [...document.querySelectorAll(".pin")] : null;
    if (key === "⌫") {
      if (boxes && !target.value) {
        const previous = boxes[boxes.indexOf(target) - 1];
        if (!previous) return;
        previous.focus();
      }
      return type(boxes ? "" : target.value.slice(0, -1));
    }
    if (boxes) type(key);
    else if (target.value.length < 4) type(target.value + key);
    if (!target || !target.getClientRects().length) close();   // the PIN window has closed
  }
  function open(event) {
    if (!event.target.matches || !event.target.matches(PINS)) return;
    target = event.target;
    target.inputMode = "none";          // hide the phone's own keyboard
    pad.hidden = false;
    document.body.classList.add("pinpad-open");
    target.scrollIntoView({ block: "center" });
  }
  document.addEventListener("focusin", open);
  document.addEventListener("click", open);
  document.addEventListener("focusout", () => setTimeout(() => {
    if (!document.activeElement.matches(PINS)) close();
  }, 0));
  document.addEventListener("click", () => setTimeout(() => {
    if (target && !target.getClientRects().length) close();
  }, 0));
})();
