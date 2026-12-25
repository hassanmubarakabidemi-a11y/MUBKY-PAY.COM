// Success screen, profile photo and fingerprint confirmation
(() => {
  const receipt = showReceipt;
  showReceipt = tx => {
    receipt(tx);
    if (/transfer/i.test(tx.title) && tx.type === "debit")
      $("pageContent").querySelector(".receipt h3").textContent = "Transfer Successful ✅ (Demo)";
  };

  const paint = (node, fallback) => {
    node.textContent = current.photo ? "" : fallback;
    node.style.background = current.photo ? `center / cover url("${current.photo}")` : "";
  };
  const wallet = renderWallet;
  renderWallet = () => { wallet(); paint($("profileShortcut"), current.name.charAt(0).toUpperCase()); };

  function addPhoto() {
    const content = $("pageContent");
    if (content.querySelector(".photo-pick")) return;
    const label = document.createElement("label");
    label.className = "photo-pick";
    label.innerHTML = '<span class="photo"></span>Change profile picture<input type="file" accept="image/*" hidden>';
    content.prepend(label);
    paint(label.querySelector(".photo"), "📷");
    label.querySelector("input").onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const image = await createImageBitmap(file);
        const side = Math.min(image.width, image.height);
        const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
        canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
        current.photo = canvas.toDataURL("image/jpeg", 0.8);
        saveAccounts();
        renderWallet();
        paint(label.querySelector(".photo"), "📷");
      } catch { alert("That picture could not be saved. Try a JPG or PNG."); }
    };
  }
  const profile = showProfile;
  showProfile = () => { profile(); addPhoto(); };
  $("profileShortcut").addEventListener("click", addPhoto);

  const button = Object.assign(document.createElement("button"), { type: "button", className: "primary full", textContent: "Confirm with fingerprint" });
  $("cancelPin").before(button);
  const start = startTransaction;
  startTransaction = (...args) => { button.hidden = !(current.fingerprint && window.PublicKeyCredential); return start(...args); };
  button.onclick = async () => {
    try {
      const id = Uint8Array.from(atob(current.fingerprint), c => c.charCodeAt(0));
      await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: "required", timeout: 60000,
        allowCredentials: [{ type: "public-key", id }]
      }});
      if (!pendingTransaction) return;
      [...document.querySelectorAll(".pin")].forEach((input, i) => input.value = current.pin[i]);
      finishTransaction();
    } catch { showMessage("pinMessage", "Fingerprint not confirmed. Use your PIN."); }
  };
})();

// On-screen PIN keypad with auto submit
(() => {
  const boxes = [...document.querySelectorAll(".pin")];
  boxes.forEach(box => { box.readOnly = true; box.type = "password"; box.tabIndex = -1; });
  const pad = document.createElement("div");
  pad.className = "pin-pad";
  const press = key => {
    if (!pendingTransaction) return;
    if (key === "⌫") {
      const last = boxes.filter(b => b.value).pop();
      if (last) last.value = "";
      return;
    }
    const empty = boxes.find(b => !b.value);
    if (!empty) return;
    empty.value = key;
    showMessage("pinMessage", "");
    if (boxes.every(b => b.value)) setTimeout(finishTransaction, 150);
  };
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].forEach(key => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: key });
    if (!key) button.style.visibility = "hidden";
    if (key === "⌫") button.setAttribute("aria-label", "Delete digit");
    button.onclick = () => press(key);
    pad.append(button);
  });
  $("pinMessage").after(pad);
  document.addEventListener("keydown", event => {
    if ($("pinPanel").hidden) return;
    if (/^[0-9]$/.test(event.key)) press(event.key);
    else if (event.key === "Backspace") press("⌫");
  });
})();
