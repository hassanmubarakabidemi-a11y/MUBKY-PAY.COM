// Extra demo features: savings, virtual card, cashback, notifications.
(() => {
  const baseService = service, baseAddHistory = addHistory;

  addHistory = (title, amount, type, details = {}) => {
    if (details.savings) current.savings = (current.savings || 0) + (details.savings === "in" ? amount : -amount);
    if (details.redeem) current.cashback = 0;
    if (title === "Demo airtime purchase" || title === "Demo data purchase")
      current.cashback = (current.cashback || 0) + Math.floor(amount) / 100;
    baseAddHistory(title, amount, type, details);
  };

  function showSavings() {
    openPage("Savings", `
      <p class="muted">Demo savings</p><h1>${money(current.savings || 0)}</h1>
      <form id="savingsForm">
        <label>Amount (₦)</label><input name="amount" type="number" min="1" required>
        <button class="primary full" value="in">Save money</button>
        <button class="primary full" value="out">Move back to wallet</button>
      </form>`);
    $("savingsForm").onsubmit = event => {
      event.preventDefault();
      const amount = Number(new FormData(event.target).get("amount"));
      const way = event.submitter.value;
      if (way === "out" && amount > (current.savings || 0)) return alert("You have not saved that much.");
      startTransaction(way === "in" ? "Moved to demo savings" : "Moved from demo savings",
        amount, way === "in" ? "debit" : "credit", { savings: way });
    };
  }
  function showCard() {
    openPage("Demo card", `
      <div class="balance-card">
        <b>MubkyPay DEMO CARD</b>
        <h2>0000 0000 0000 0000</h2>
        <span>${escapeHTML(current.name)} · ${current.frozen ? "FROZEN" : "Active"}</span>
      </div>
      <button id="freezeCard" class="primary full">${current.frozen ? "Unfreeze" : "Freeze"} card</button>
      <p class="form-note">Display only. This card cannot be used to pay.</p>`);
    $("freezeCard").onclick = () => { current.frozen = !current.frozen; saveAccounts(); showCard(); };
  }
  showRewards = () => {
    openPage("Rewards", `
      <div class="receipt"><div class="receipt-mark">☆</div><h3>Demo cashback</h3>
      <h1>${money(current.cashback || 0)}</h1>
      <p class="muted">Get 1% demo cashback on airtime and data.</p></div>
      <button id="redeem" class="primary full">Move to wallet</button>`);
    setActiveNav("rewards");
    $("redeem").onclick = () => {
      if (!current.cashback) return alert("No cashback yet. Try demo airtime or data.");
      startTransaction("Demo cashback", current.cashback, "credit", { redeem: true });
    };
  };
  service = action => {
    if (action === "savings") return showSavings();
    if (action === "card") return showCard();
    baseService(action);
  };

  const old = $("notificationBtn"), bell = old.cloneNode(true);
  old.replaceWith(bell);
  bell.onclick = () => {
    if (!current) return alert("Log in to see notifications.");
    openPage("Notifications", current.history.length
      ? current.history.slice(0, 10).map(transactionHTML).join("")
      : '<p class="muted">No notifications yet.</p>');
  };
})();

// Auto name check, plus MubkyPay's own demo alert sound.
(() => {
  function alertSound(words) {
    try {
      const audio = new (window.AudioContext || window.webkitAudioContext)();
      [523, 784].forEach((frequency, i) => {
        const osc = audio.createOscillator(), gain = audio.createGain();
        const start = audio.currentTime + i * 0.18;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.2, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(gain).connect(audio.destination);
        osc.start(start); osc.stop(start + 0.3);
      });
      if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(words));
    } catch (e) { console.log("Sound not available", e); }
  }

  $("pageContent").addEventListener("input", event => {
    const form = event.target.closest("[data-service-form]");
    if (!form || event.target.name !== "recipient") return;
    const type = form.dataset.serviceForm;
    if (type !== "transfer" && type !== "bank") return;
    let label = form.querySelector(".account-name");
    if (!label) {
      label = document.createElement("p");
      label.className = "message account-name";
      event.target.after(label);
    }
    const number = cleanPhone(event.target.value);
    if (type === "bank") {
      label.textContent = /^\d{10}$/.test(number) ? "✓ Test Customer " + number.slice(-4) + " (made-up name)" : "";
    } else {
      const found = Object.values(accounts).find(a => a.accountNumber === number && a !== current);
      label.textContent = found ? "✓ " + found.name : number.length >= 10 ? "No other demo account found" : "";
    }
  });

  const baseReceipt = showReceipt;
  showReceipt = tx => {
    baseReceipt(tx);
    alertSound(`Demo transaction successful. ${tx.amount} naira.`);
  };

  // Announce money received, once, when the receiver opens their wallet.
  const baseWallet = showWallet;
  showWallet = () => {
    baseWallet();
    const fresh = current.history.filter(tx => tx.title === "Received demo transfer" && !tx.seen);
    if (!fresh.length) return;
    fresh.forEach(tx => tx.seen = true);
    saveAccounts();
    alertSound(`Demo payment received in M Pay. ${fresh.reduce((sum, tx) => sum + tx.amount, 0)} naira.`);
  };
})();

// Original logos for the made-up banks, shown beside the bank picker.
(() => {
  const logo = (color, shape) => `<svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true"><rect width="40" height="40" rx="10" fill="${color}"/><g fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${shape}</g></svg>`;
  // One neutral icon for every bank: real bank logos are not used.
  const icon = logo("#1f3fae", '<path d="M8 16l12-7 12 7H8zm4 4v8m8-8v8m8-8v8M8 32h24"/>');
  const baseService = service;
  service = action => {
    baseService(action);
    if (action !== "bank") return;
    const select = $("pageContent").querySelector('select[name="network"]');
    const row = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:10px";
    const badge = document.createElement("span");
    select.before(row);
    row.append(badge, select);
    const show = () => {
      const name = select.value.replace(" - Demo", "");
      const words = name.split(" ");
      const initials = words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2);
      badge.innerHTML = logo("#1f3fae", "") .replace("</svg>",
        `<text x="20" y="26" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${initials.toUpperCase()}</text></svg>`);
    };
    select.addEventListener("change", show);
    show();
  };
})();

// Bank transfer receipts: hide most of the account number and stamp them as demo.
(() => {
  const baseAddHistory = addHistory, baseReceipt = showReceipt;
  addHistory = (title, amount, type, details = {}) => {
    if (title === "Demo bank transfer") details = { ...details, recipient: "******" + details.recipient.slice(-4) };
    baseAddHistory(title, amount, type, details);
  };
  showReceipt = tx => {
    baseReceipt(tx);
    if (tx.title !== "Demo bank transfer") return;
    const stamp = document.createElement("div");
    stamp.textContent = "DEMO ONLY · NO MONEY SENT";
    stamp.style.cssText = "border:3px dashed #bd4c43;color:#bd4c43;font-weight:900;text-align:center;padding:12px;margin:12px 0;font-size:18px";
    $("pageContent").querySelector(".receipt h1").after(stamp);
  };
})();

// Fingerprint / face login using the device's own screen lock (WebAuthn).
// Demo only: a real app must verify the signature on a server.
(() => {
  const supported = window.isSecureContext && !!window.PublicKeyCredential;
  const random = () => crypto.getRandomValues(new Uint8Array(32));
  const encode = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

  async function enable() {
    if (!supported) return alert("Fingerprint login needs the app to be opened from an https:// address or localhost.");
    try {
      const credential = await navigator.credentials.create({ publicKey: {
        challenge: random(), rp: { name: "MubkyPay Demo" },
        user: { id: random(), name: current.username, displayName: current.name },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000
      }});
      current.fingerprint = encode(credential.rawId);
      saveAccounts();
      alert("Fingerprint login is on. Log out to try it.");
    } catch { alert("Fingerprint setup was cancelled or is not available on this device."); }
  }

  async function login() {
    if (!supported) return showMessage("authMessage", "Open the app from an https:// address to use fingerprint.");
    const identity = $("loginUser").value.trim().toLowerCase();
    const enrolled = Object.values(accounts).filter(a => a.fingerprint &&
      (!identity || a.username === identity || a.phone === identity));
    if (!enrolled.length) return showMessage("authMessage", "Log in with your password, then turn on fingerprint under Me.");
    try {
      const result = await navigator.credentials.get({ publicKey: {
        challenge: random(), userVerification: "required", timeout: 60000,
        allowCredentials: enrolled.map(a => ({ type: "public-key", id: decode(a.fingerprint) }))
      }});
      const found = enrolled.find(a => a.fingerprint === encode(result.rawId));
      if (!found) throw new Error("Unknown credential");
      current = found;
      localStorage.setItem(SESSION, found.phone);
      $("loginForm").reset();
      showMessage("authMessage", "");
      showWallet();
    } catch { showMessage("authMessage", "Fingerprint not confirmed. Use your password."); }
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "primary full";
  button.textContent = "Login with fingerprint";
  button.onclick = login;
  $("loginForm").append(button);

  function addToggle() {
    const toggle = document.createElement("button");
    toggle.className = "primary full";
    toggle.textContent = current.fingerprint ? "Turn off fingerprint login" : "Turn on fingerprint login";
    toggle.onclick = async () => {
      if (current.fingerprint) { delete current.fingerprint; saveAccounts(); }
      else await enable();
      showProfile();
    };
    $("pageContent").querySelector("[data-logout]").before(toggle);
  }
  const baseProfile = showProfile;
  showProfile = () => { baseProfile(); addToggle(); };
  $("profileShortcut").addEventListener("click", addToggle);
})();

// Dark mode, history search, spending summary and password change.
(() => {
  const theme = () => { try { return localStorage.getItem("mubkypay_theme"); } catch { return ""; } };
  document.body.classList.toggle("dark", theme() === "dark");

  function showSummary() {
    const month = new Date();
    const list = current.history.filter(tx => {
      const date = new Date(Number(tx.id.slice(2)));
      return date.getMonth() === month.getMonth() && date.getFullYear() === month.getFullYear();
    });
    const total = type => list.filter(tx => tx.type === type).reduce((sum, tx) => sum + tx.amount, 0);
    const groups = {};
    list.filter(tx => tx.type === "debit").forEach(tx => groups[tx.title] = (groups[tx.title] || 0) + tx.amount);
    const line = (name, value) => `<div class="receipt-line"><span>${escapeHTML(name)}</span><strong>${money(value)}</strong></div>`;
    openPage("This month", line("Money in", total("credit")) + line("Money out", total("debit")) +
      "<h3>Where it went</h3>" + (Object.entries(groups).map(([k, v]) => line(k, v)).join("") || '<p class="muted">Nothing spent yet.</p>'));
  }
  function changePassword() {
    openPage("Change password", `<form id="passwordForm">
      <label>Current demo password</label><input name="old" type="password" required>
      <label>New demo password</label><input name="next" type="password" minlength="8" required>
      <button class="primary full">Save password</button></form>`);
    $("passwordForm").onsubmit = event => {
      event.preventDefault();
      const data = new FormData(event.target);
      if (data.get("old") !== current.password) return alert("Current password is incorrect.");
      current.password = data.get("next");
      saveAccounts();
      alert("Demo password updated.");
      showProfile();
    };
  }

  const baseHistory = showHistory;
  showHistory = () => {
    baseHistory();
    const search = document.createElement("input");
    search.placeholder = "Search transactions";
    search.oninput = () => $("pageContent").querySelectorAll(".transaction").forEach(row =>
      row.hidden = !row.textContent.toLowerCase().includes(search.value.toLowerCase()));
    $("pageContent").querySelector("h3").after(search);
    const summary = document.createElement("button");
    summary.className = "primary full";
    summary.textContent = "Spending summary";
    summary.onclick = showSummary;
    search.after(summary);
  };

  function addSettings() {
    const make = (text, run) => {
      const button = document.createElement("button");
      button.className = "primary full";
      button.textContent = text;
      button.onclick = run;
      $("pageContent").querySelector("[data-logout]").before(button);
    };
    make("Change password", changePassword);
    make("Dark mode on/off", () => {
      const dark = document.body.classList.toggle("dark");
      try { localStorage.setItem("mubkypay_theme", dark ? "dark" : "light"); } catch {}
    });
  }
  const baseProfile = showProfile;
  showProfile = () => { baseProfile(); addSettings(); };
  $("profileShortcut").addEventListener("click", addSettings);
})();

// Amount keypad and quick amounts for every amount box.
(() => {
  function addKeypad(input) {
    if (input.dataset.keypad) return;
    input.dataset.keypad = "1";
    input.inputMode = "none";       // hide the phone keyboard
    input.step = "0.01";
    input.classList.add("amount-input");
    const pad = document.createElement("div");
    const keys = (list, type) => `<div class="${type}">` + list.map(k =>
      `<button type="button" data-key="${k}">${type === "quick" ? "₦" + Number(k).toLocaleString() : k}</button>`).join("") + "</div>";
    pad.innerHTML = keys(["500", "1000", "2000", "5000", "10000", "20000"], "quick") +
      keys(["1","2","3","4","5","6","7","8","9",".","0","⌫"], "keypad");
    let text = input.value;
    input.addEventListener("input", () => text = input.value);
    pad.onclick = event => {
      const button = event.target.closest("[data-key]");
      if (!button) return;
      const key = button.dataset.key;
      if (button.parentElement.className === "quick") text = key;
      else if (key === "⌫") text = text.slice(0, -1);
      else {
        const next = (text === "" && key === "." ? "0." : text + key);
        if (/^\d{0,9}(\.\d{0,2})?$/.test(next)) text = next;
      }
      input.value = text.endsWith(".") ? text.slice(0, -1) : text;
    };
    input.after(pad);
  }
  new MutationObserver(() => $("pageContent").querySelectorAll('input[name="amount"]').forEach(addKeypad))
    .observe($("pageContent"), { childList: true, subtree: true });

  // Notes are optional.
  const baseService = service;
  service = action => {
    baseService(action);
    const note = $("pageContent").querySelector('input[name="description"]');
    if (note) note.required = false;
  };
})();

// Transfers: show the amount keypad only after the account name is confirmed.
(() => {
  const baseService = service;
  service = action => {
    baseService(action);
    if (action !== "transfer" && action !== "bank") return;
    const form = $("pageContent").querySelector("[data-service-form]");
    form.querySelector('input[name="amount"]').previousElementSibling.classList.add("amount-label");
    form.classList.add("unconfirmed");
  };
  // Runs after the name check above has updated its label.
  $("pageContent").addEventListener("input", event => {
    if (event.target.name !== "recipient") return;
    const form = event.target.closest("[data-service-form]");
    const label = form && form.querySelector(".account-name");
    if (label) form.classList.toggle("unconfirmed", !label.textContent.startsWith("✓"));
  });
})();

// Welcome greeting after sign up or login.
(() => {
  const baseWallet = showWallet;
  showWallet = () => {
    if (window.speechSynthesis)
      speechSynthesis.speak(new SpeechSynthesisUtterance(`Welcome to Mubky Pay, ${current.name.split(" ")[0]}.`));
    baseWallet();
  };
})();

// Demo loan: one at a time, up to N50,000, with a flat 5% demo fee.
(() => {
  const baseAddHistory = addHistory;
  addHistory = (title, amount, type, details = {}) => {
    if (details.loan === "take") current.loan = Math.round(amount * 105) / 100;
    if (details.loan === "repay") current.loan = Math.round((current.loan - amount) * 100) / 100;
    baseAddHistory(title, amount, type, details);
  };

  function showLoan() {
    const owed = current.loan || 0;
    openPage("Demo loan", `
      <p class="muted">You owe</p><h1>${money(owed)}</h1>
      <p class="form-note">Practice only. Borrow up to ₦50,000 of demo money. A 5% demo fee is added.</p>
      <form id="loanForm">
        <label>${owed ? "Amount to repay" : "Amount to borrow"} (₦)</label>
        <input name="amount" type="number" min="1" required>
        <button class="primary full">${owed ? "Repay" : "Borrow"}</button>
      </form>`);
    $("loanForm").onsubmit = event => {
      event.preventDefault();
      const amount = Number(new FormData(event.target).get("amount"));
      if (owed) {
        if (amount > owed) return alert("That is more than you owe.");
        startTransaction("Demo loan repayment", amount, "debit", { loan: "repay" });
      } else {
        if (amount > 50000) return alert("The demo limit is ₦50,000.");
        startTransaction("Demo loan", amount, "credit", { loan: "take" });
      }
    };
  }
  const baseService = service;
  service = action => action === "loan" ? showLoan() : baseService(action);

  const button = document.createElement("button");
  button.dataset.action = "loan";
  button.innerHTML = '<span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/></svg></span>Loan';
  document.querySelector(".service-grid").append(button);
})();

// Keep in step with the admin page, and stop blocked accounts transacting.
(() => {
  window.addEventListener("storage", event => {
    if (event.key !== KEY) return;
    accounts = readAccounts();
    if (!current) return;
    current = accounts[current.phone] || null;
    if (!current) return logout();
    if (!$("wallet").hidden) renderWallet();
  });
  const baseStart = startTransaction;
  startTransaction = (...args) => current.blocked
    ? alert("This demo account is blocked by the admin.")
    : baseStart(...args);
})();

// Profile picture, success tick and demo receipt sharing.
(() => {
  function paintAvatar(box) {
    const img = document.createElement("img");
    img.src = current.photo;
    img.alt = "Profile picture";
    img.className = "photo";
    box.replaceChildren(img);
  }
  const baseRender = renderWallet;
  renderWallet = () => {
    baseRender();
    if (current && current.photo) paintAvatar($("profileShortcut"));
  };

  function addPhoto() {
    const wrap = document.createElement("div");
    wrap.className = "photo-wrap";
    const circle = document.createElement("div");
    circle.className = "photo-circle";
    if (current.photo) paintAvatar(circle);
    else circle.textContent = current.name.charAt(0).toUpperCase();
    const label = document.createElement("label");
    label.className = "text-btn";
    label.textContent = current.photo ? "Change picture" : "Add profile picture";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    input.onchange = () => {
      const file = input.files[0];
      if (!file) return;
      const image = new Image(), url = URL.createObjectURL(file);
      image.onload = () => {
        // Crop to a small square so it fits in browser storage.
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 200;
        const side = Math.min(image.width, image.height);
        canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 200, 200);
        URL.revokeObjectURL(url);
        current.photo = canvas.toDataURL("image/jpeg", 0.8);
        try { saveAccounts(); } catch { delete current.photo; alert("Not enough browser storage for this picture."); }
        showProfile();
      };
      image.onerror = () => alert("That picture could not be opened. Try a JPG or PNG.");
      image.src = url;
    };
    label.append(input);
    wrap.append(circle, label);
    $("pageContent").prepend(wrap);
  }
  const baseProfile = showProfile;
  showProfile = () => { baseProfile(); addPhoto(); };
  $("profileShortcut").addEventListener("click", addPhoto);

  const baseReceipt = showReceipt;
  showReceipt = tx => {
    baseReceipt(tx);
    const mark = $("pageContent").querySelector(".receipt-mark");
    mark.textContent = "✓";
    mark.classList.add("tick");
    const share = document.createElement("button");
    share.className = "primary full";
    share.textContent = "Share demo receipt";
    share.onclick = async () => {
      const text = ["*** DEMO ONLY - NO REAL MONEY MOVED ***", "MubkyPay practice receipt",
        "✅ Demo transaction successful", tx.title, money(tx.amount), tx.date, tx.id,
        "*** NOT PROOF OF PAYMENT ***"].join("\n");
      try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); alert("Demo receipt copied."); }
      } catch (error) { if (error.name !== "AbortError") alert(text); }
    };
    $("pageContent").querySelector("[data-home]").before(share);
  };
  renderWallet();
})();

// Success screen with selfies, and a button to take one with the front camera.
(() => {
  function face(person) {
    const box = document.createElement("div");
    box.className = "person";
    const circle = document.createElement("div");
    circle.className = "photo-circle";
    if (person.photo) {
      const img = document.createElement("img");
      img.className = "photo";
      img.src = person.photo;
      img.alt = person.name;
      circle.append(img);
    } else circle.textContent = person.name.charAt(0).toUpperCase();
    const name = document.createElement("b");
    name.textContent = person.name;
    box.append(circle, name);
    return box;
  }
  const baseReceipt = showReceipt;
  showReceipt = tx => {
    baseReceipt(tx);
    if (tx.title !== "Demo transfer" && tx.title !== "Demo bank transfer") return;
    const receiver = Object.values(accounts).find(a => tx.title === "Demo transfer" && a.accountNumber === tx.details.recipient)
      || { name: tx.details.network.replace(" - Demo", "") };
    const row = document.createElement("div");
    row.className = "people";
    const arrow = document.createElement("span");
    arrow.textContent = "➜";
    row.append(face(current), arrow, face(receiver));
    $("pageContent").querySelector(".receipt h1").after(row);
  };

  // Phones open the front camera; computers open a file picker.
  const baseProfile = showProfile;
  const addSelfie = () => {
    const picker = $("pageContent").querySelector('.photo-wrap input[type="file"]');
    const button = document.createElement("button");
    button.className = "text-btn";
    button.textContent = "📷 Take a selfie";
    button.onclick = () => {
      picker.setAttribute("capture", "user");
      picker.click();
    };
    picker.closest("label").addEventListener("click", event => {
      if (event.target !== picker) picker.removeAttribute("capture");
    });
    $("pageContent").querySelector(".photo-wrap").append(document.createElement("br"), button);
  };
  showProfile = () => { baseProfile(); addSelfie(); };
  $("profileShortcut").addEventListener("click", addSelfie);
})();

// Demo currency wallets. Fixed sample rates: CBN official rates shown on nairatoday.com, 26 Dec 2026.
(() => {
  const RATES = { USD: 1399.94, GBP: 1786.04, EUR: 1494.71, GHS: 116.18, CAD: 974.32, CNY: 206.06 };
  const baseAddHistory = addHistory, baseService = service;
  addHistory = (title, amount, type, details = {}) => {
    if (details.fx) {
      current.fx ||= {};
      current.fx[details.code] = Math.round(((current.fx[details.code] || 0) + details.fx) * 100) / 100;
    }
    baseAddHistory(title, amount, type, details);
  };
  const named = new Intl.DisplayNames(["en"], { type: "currency" });
  const label = code => `${code} - ${named.of(code)}`;
  const price = rate => "₦" + rate.toLocaleString("en-NG", { maximumSignificantDigits: 6 });

  // Daily rates for all currencies. The fixed rates above are used when offline.
  async function loadRates() {
    try {
      let saved = JSON.parse(localStorage.getItem("mubkypay_rates") || "null");
      if (!saved || Date.now() - saved.time > 86400000) {
        const data = await (await fetch("https://open.er-api.com/v6/latest/USD")).json();
        if (data.result !== "success") return;
        saved = { time: Date.now(), rates: data.rates };
        localStorage.setItem("mubkypay_rates", JSON.stringify(saved));
      }
      for (const [code, value] of Object.entries(saved.rates))
        if (code !== "NGN" && /^[A-Z]{3}$/.test(code) && value > 0) RATES[code] = saved.rates.NGN / value;
    } catch (e) { console.log("Using fixed sample rates", e); }
  }
  async function show() {
    openPage("Currencies", '<p class="muted">Loading currencies…</p>');
    await loadRates();
    if ($("pageTitle").textContent !== "Currencies" || $("page").hidden) return;
    const held = Object.entries(current.fx || {}).filter(([, amount]) => amount > 0);
    openPage("Currencies", `<h3>My currencies</h3>` + (held.map(([code, amount]) =>
      `<div class="receipt-line"><span>${escapeHTML(label(code))}</span><strong>${amount.toFixed(2)}</strong></div>`).join("") || '<p class="muted">None yet.</p>') +
      `<form id="fxForm">
        <label>Currency (${Object.keys(RATES).length} available)</label>
        <select name="code">${Object.keys(RATES).sort().map(c => `<option value="${c}">${escapeHTML(label(c))}</option>`).join("")}</select>
        <p id="fxRate" class="message"></p>
        <label>Buy: naira to spend. Sell: currency to sell.</label><input name="value" type="number" min="0.01" step="0.01" required>
        <button class="primary full" value="buy">Buy</button><button class="primary full" value="sell">Sell</button>
      </form><p class="form-note">Practice only. No real currency is bought. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a></p>`);
    const select = $("fxForm").elements.code;
    const showRate = () => $("fxRate").textContent = `1 ${select.value} = ${price(RATES[select.value])}`;
    select.value = "USD";
    select.onchange = showRate;
    showRate();
    $("fxForm").onsubmit = event => {
      event.preventDefault();
      const data = new FormData(event.target), code = data.get("code"), value = Number(data.get("value"));
      if (event.submitter.value === "buy") {
        const units = Math.floor(value / RATES[code] * 100) / 100;
        if (!units) return alert("Amount is too small.");
        startTransaction(`Bought ${units} ${code} (demo)`, value, "debit", { code, fx: units });
      } else {
        if (value > (current.fx?.[code] || 0)) return alert("You do not have that much " + code + ".");
        startTransaction(`Sold ${value} ${code} (demo)`, Math.floor(value * RATES[code] * 100) / 100, "credit", { code, fx: -value });
      }
    };
  }
  service = action => action === "fx" ? show() : baseService(action);
  const button = document.createElement("button");
  button.dataset.action = "fx";
  button.innerHTML = '<span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg></span>Currencies';
  document.querySelector(".service-grid").append(button);
})();

// Beneficiaries: save, pick and remove recipients on To MPay and To Bank.
(() => {
  const baseService = service;
  service = action => {
    baseService(action);
    if (action !== "transfer" && action !== "bank") return;
    const form = $("pageContent").querySelector("[data-service-form]");
    const number = form.querySelector('input[name="recipient"]'), bank = form.querySelector('select[name="network"]');
    const box = document.createElement("div");
    form.prepend(box);
    const button = (text, run) => Object.assign(document.createElement("button"), { type: "button", textContent: text, onclick: run });
    function draw() {
      const list = (current.beneficiaries || []).filter(b => b.type === action);
      const save = button("＋ Save this number as beneficiary", () => {
        const account = cleanPhone(number.value);
        const found = Object.values(accounts).find(a => a.accountNumber === account && a !== current);
        if (action === "transfer" ? !found : !/^\d{10}$/.test(account)) return alert("Enter a valid account number first.");
        const item = { type: action, account, bank: bank ? bank.value : "",
          name: found ? found.name : bank.value.replace(" - Demo", "") };
        current.beneficiaries = [item, ...(current.beneficiaries || []).filter(b => !(b.type === action && b.account === account && b.bank === item.bank))].slice(0, 20);
        saveAccounts();
        draw();
      });
      save.className = "text-btn";
      box.replaceChildren(...list.map(item => {
        const row = document.createElement("div");
        row.className = "choice-row";
        row.append(button(`${item.name} · ${item.account}`, () => {
          if (bank) { bank.value = item.bank; bank.dispatchEvent(new Event("change")); }
          number.value = item.account;
          number.dispatchEvent(new Event("input", { bubbles: true }));
        }), button("Remove", () => {
          current.beneficiaries = current.beneficiaries.filter(b => b !== item);
          saveAccounts();
          draw();
        }));
        return row;
      }), save);
    }
    draw();
  };
})();

// MubkyPay's own transfer success screen.
(() => {
  const baseReceipt = showReceipt;
  showReceipt = tx => {
    baseReceipt(tx);
    if (tx.title !== "Demo transfer" && tx.title !== "Demo bank transfer") return;
    const content = $("pageContent"), head = content.querySelector(".receipt");
    head.classList.add("slip-top");
    head.querySelector("h3").textContent = "Transfer successful";
    const demo = document.createElement("div");
    demo.className = "slip-demo";
    demo.textContent = "DEMO ONLY · NOT A REAL TRANSACTION";
    content.querySelectorAll('.receipt > p, .receipt + .slip-demo').forEach(x => x.remove());
    [...head.children].filter(x => x.textContent === "DEMO ONLY · NO MONEY SENT").forEach(x => x.remove());
    head.after(demo);
    const done = content.querySelector("[data-home]");
    done.textContent = "Done";
  };
})();

// Help page with common questions.
(() => {
  const baseService = service;
  service = action => action === "help" ? openPage("Help", '<h3>Common questions</h3>' + "<details><summary>Is this real money?</summary><p>No. MubkyPay is a demo. No money is received, held or sent, and receipts are not proof of payment.</p></details><details><summary>How do I send money?</summary><p>Tap To MPay, enter the other user's 58 account number, check the name, enter the amount and your PIN.</p></details><details><summary>How do I change my password or PIN?</summary><p>Open Me, then choose Change password or Change demo PIN.</p></details><details><summary>Why can't I send to another phone?</summary><p>This version keeps accounts in one browser. Use the online version for different phones.</p></details><details><summary>I forgot my password</summary><p>The person managing this demo can reset it from the admin page in the same browser.</p></details>") : baseService(action);
  const button = document.createElement("button");
  button.dataset.action = "help";
  button.innerHTML = '<span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01"/></svg></span>Help';
  document.querySelector(".service-grid").append(button);
})();

// Account tiers, transfer limits and QR code (demo values)
(() => {
  const TIERS = { 1: { single: 50000, daily: 100000 }, 2: { single: 200000, daily: 500000 }, 3: { single: 1000000, daily: 5000000 } };
  document.head.append(Object.assign(document.createElement("style"), { textContent:
    ".tier-box{text-align:center;margin-bottom:16px}.qr{width:200px;max-width:100%;border-radius:10px}.scan-qr{display:block;cursor:pointer}" }));

  // QR encoder: version 2, level M, up to 26 characters
  function qrSvg(text) {
    const exp = [], log = [];
    for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 285; }
    const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
    const bytes = new TextEncoder().encode(text).slice(0, 26);
    let bits = "0100" + bytes.length.toString(2).padStart(8, "0") + [...bytes].map(b => b.toString(2).padStart(8, "0")).join("") + "0000";
    bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
    const data = bits.match(/.{8}/g).map(b => parseInt(b, 2)).slice(0, 28);
    for (let p = 236; data.length < 28; p ^= 236 ^ 17) data.push(p);
    let generator = [1];
    for (let i = 0; i < 16; i++) {
      const next = [...generator, 0];
      generator.forEach((g, j) => next[j + 1] ^= mul(g, exp[i]));
      generator = next;
    }
    const rest = [...data, ...Array(16).fill(0)];
    for (let i = 0; i < 28; i++) { const f = rest[i]; generator.forEach((g, j) => rest[i + j] ^= mul(g, f)); }
    const stream = [...data, ...rest.slice(28)].map(b => b.toString(2).padStart(8, "0")).join("");
    const size = 25, grid = Array.from({ length: size }, () => Array(size).fill(null));
    const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < size && c < size) grid[r][c] = v ? 1 : 0; };
    for (const [top, left] of [[0, 0], [0, 18], [18, 0]])
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(top + r, left + c, d !== 2 && d !== 4);
      }
    for (let i = 8; i < 17; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(18 + r, 18 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    for (let i = 0; i < 15; i++) {
      const bit = (0b101010000010010 >> i) & 1;
      if (i < 6) set(i, 8, bit); else if (i < 8) set(i + 1, 8, bit); else if (i === 8) set(8, 7, bit); else set(8, 14 - i, bit);
      if (i < 8) set(8, size - 1 - i, bit); else set(size - 15 + i, 8, bit);
    }
    set(17, 8, 1);
    let k = 0, up = true;
    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      for (let i = 0; i < size; i++) for (const c of [right, right - 1]) {
        const r = up ? size - 1 - i : i;
        if (grid[r][c] === null) grid[r][c] = Number(stream[k++] || 0) ^ ((r + c) % 2 === 0 ? 1 : 0);
      }
      up = !up;
    }
    const path = grid.flatMap((row, r) => row.map((v, c) => v ? `M${c + 4} ${r + 4}h1v1h-1z` : "")).join("");
    return `<svg viewBox="0 0 33 33" class="qr" role="img" aria-label="QR code of account number"><rect width="33" height="33" fill="#fff"/><path fill="#000" d="${path}"/></svg>`;
  }

  const tier = () => TIERS[current.tier] ? current.tier : 1;
  const today = () => new Date().toDateString();
  const used = () => current.daily && current.daily.day === today() ? current.daily.total : 0;
  const isTransfer = (title, type) => type === "debit" && /transfer/i.test(title);

  const start = startTransaction;
  startTransaction = (title, amount, type, details) => {
    if (isTransfer(title, type)) {
      const limit = TIERS[tier()];
      if (Number(amount) > limit.single) return alert(`Tier ${tier()} limit is ${money(limit.single)} per transfer.`);
      if (used() + Number(amount) > limit.daily) return alert(`Daily limit: you have ${money(limit.daily - used())} left today.`);
    }
    return start(title, amount, type, details);
  };
  const receipt = showReceipt;
  showReceipt = tx => {
    if (isTransfer(tx.title, tx.type)) { current.daily = { day: today(), total: used() + Number(tx.amount) }; saveAccounts(); }
    receipt(tx);
  };

  const profile = showProfile;
  showProfile = () => {
    profile();
    const limit = TIERS[tier()], box = document.createElement("div");
    box.className = "tier-box";
    box.innerHTML = `<h3>Tier ${tier()} account</h3>
      <div class="receipt-line"><span>Per transfer</span><strong>${money(limit.single)}</strong></div>
      <div class="receipt-line"><span>Daily limit</span><strong>${money(limit.daily)}</strong></div>
      <div class="receipt-line"><span>Left today</span><strong>${money(Math.max(0, limit.daily - used()))}</strong></div>
      <p class="muted">Ask the demo admin to upgrade your tier.</p>
      <h3>My QR code</h3>${qrSvg(current.accountNumber)}<p>${current.accountNumber}</p>`;
    $("pageContent").prepend(box);
  };

  // Scan a QR photo to fill the recipient (only in browsers with BarcodeDetector)
  if ("BarcodeDetector" in window) new MutationObserver(() => {
    const input = $("pageContent").querySelector('input[name="recipient"]');
    if (!input || $("pageContent").querySelector(".scan-qr")) return;
    const label = document.createElement("label");
    label.className = "scan-qr text-btn";
    label.innerHTML = 'Scan QR code<input type="file" accept="image/*" capture="environment" hidden>';
    input.before(label);
    label.querySelector("input").onchange = async event => {
      try {
        const [code] = await new BarcodeDetector({ formats: ["qr_code"] }).detect(await createImageBitmap(event.target.files[0]));
        if (!/^\d{10}$/.test(code.rawValue)) throw new Error();
        input.value = code.rawValue;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } catch { alert("No account QR code was found in that picture."); }
    };
  }).observe($("pageContent"), { childList: true, subtree: true });
})();

// Success screen layout (MubkyPay demo)
(() => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: `
    .done-slip{position:relative;text-align:center}
    .done-slip .tick-ring{width:96px;height:96px;margin:8px auto 14px;border-radius:50%;display:grid;place-items:center;background:var(--green);color:var(--gold);font-size:54px;font-weight:900;box-shadow:0 0 0 14px var(--green-light)}
    .done-slip .big{font-size:34px;font-weight:900;margin:10px 0 14px}
    .done-slip .sent{background:var(--green-light);border-radius:16px;padding:14px;text-align:left;margin-bottom:8px}
    .done-slip .sent strong{display:block;font-size:17px}
    .done-slip .pill{background:var(--green-light);border-radius:20px;padding:4px 12px}
    .done-slip .stamp{display:inline-block;transform:rotate(-6deg);border:3px solid #c62828;color:#c62828;font-weight:900;padding:8px 14px;margin:18px 0;border-radius:6px}` }));
  const base = showReceipt;
  showReceipt = tx => {
    base(tx);
    if (tx.type !== "debit" || !/transfer/i.test(tx.title)) return;
    const details = tx.details || {};
    const person = Object.values(accounts).find(a => a.accountNumber === details.recipient);
    const bank = /bank/i.test(tx.title);
    const row = (name, value) => `<div class="receipt-line"><span>${name}</span><strong>${escapeHTML(String(value))}</strong></div>`;
    $("pageContent").innerHTML = `<div class="done-slip">
      <p><b>MubkyPay</b> · Demo</p>
      <div class="tick-ring">✓</div>
      <h2>Transfer Successful!</h2>
      <p class="muted">Your demo transfer has been completed.</p>
      <p class="big">${money(tx.amount)}</p>
      <div class="sent">Sent to<strong>${escapeHTML(String(details.name || (person && person.name) || "Recipient"))}</strong>
        ${escapeHTML(String((bank && details.network) || "MubkyPay"))} account: ${escapeHTML(String(details.recipient || "-"))}</div>
      ${row("Transaction type", bank ? "Bank Transfer" : "MubkyPay Transfer")}
      ${row("Transaction ref", tx.id)}
      ${row("Transaction time", tx.date)}
      <div class="receipt-line"><span>Status</span><strong class="pill">Successful (demo)</strong></div>
      <div class="stamp">SAMPLE –<br>NOT A REAL TRANSACTION</div>
      <button type="button" class="primary full">Done</button></div>`;
    $("pageContent").querySelector(".done-slip button").onclick = () => $("backHome").click();
  };
})();

// Opening screen, sound on/off and share receipt
(() => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: `
    #splash{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:linear-gradient(135deg,#132773,#2f57d6);color:#fff;font-size:30px;font-weight:900;transition:opacity .5s}
    #splash img{width:130px;height:130px;border-radius:30px;animation:roll 1.2s ease-out both,dance .6s 1.2s ease-in-out 3}
    @keyframes roll{from{transform:translateX(-70vw) rotate(-720deg)}to{transform:none}}
    @keyframes dance{25%{transform:translateY(-22px) rotate(-14deg)}75%{transform:translateY(-22px) rotate(14deg)}}
    @media(prefers-reduced-motion:reduce){#splash img{animation:none}}` }));
  const splash = document.createElement("div");
  splash.id = "splash";
  splash.innerHTML = '<img src="icon-512.png" alt="">MUBKYPAY<small>Demo wallet · tap to skip</small>';
  document.body.append(splash);
  const close = () => { splash.style.opacity = 0; splash.style.pointerEvents = "none"; setTimeout(() => splash.remove(), 500); };
  splash.onclick = close;
  setTimeout(close, 3300);

  const KEY = "mubkypay_sound";
  let sound = true;
  try { sound = localStorage.getItem(KEY) !== "off"; } catch {}
  let audio;
  const beep = notes => {
    if (!sound || !window.AudioContext) return;
    audio ||= new AudioContext();
    audio.resume();
    notes.forEach((frequency, i) => {
      const tone = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * 0.12;
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.15, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
      tone.connect(gain).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.22);
    });
  };
  const toggle = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn" });
  const draw = () => { toggle.textContent = sound ? "🔊" : "🔇"; toggle.setAttribute("aria-label", sound ? "Turn sound off" : "Turn sound on"); };
  toggle.onclick = () => {
    sound = !sound;
    try { localStorage.setItem(KEY, sound ? "on" : "off"); } catch {}
    draw();
    beep([880]);
  };
  draw();
  document.querySelector(".top-actions").append(toggle);
  document.addEventListener("click", event => { if (event.target.closest(".pinpad button")) beep([600]); });

  // The shared picture always carries the sample stamp
  async function share(tx) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 720, height: 900 });
    const c = canvas.getContext("2d");
    const write = (text, y, size, color = "#141b3c") => {
      c.fillStyle = color;
      c.font = `bold ${size}px Arial`;
      c.textAlign = "center";
      c.fillText(text, 360, y, 660);
    };
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 720, 900);
    write("MubkyPay · DEMO", 90, 40, "#1f3fae");
    write("Transfer Successful!", 200, 48);
    write(money(tx.amount), 310, 76);
    write(`Account: ${(tx.details || {}).recipient || "-"}`, 400, 32);
    write(`Ref: ${tx.id}`, 460, 30);
    write(String(tx.date), 515, 30);
    c.translate(360, 680);
    c.rotate(-0.15);
    c.strokeStyle = "#c62828";
    c.lineWidth = 8;
    c.strokeRect(-310, -80, 620, 160);
    c.fillStyle = "#c62828";
    c.font = "bold 46px Arial";
    c.fillText("SAMPLE –", 0, -15);
    c.fillText("NOT A REAL TRANSACTION", 0, 48, 580);
    const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
    const file = new File([blob], "mubkypay-demo-receipt.png", { type: "image/png" });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file] });
    } catch (error) { if (error.name === "AbortError") return; }
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file.name });
    link.click();
  }
  const base = showReceipt;
  showReceipt = tx => {
    base(tx);
    const done = $("pageContent").querySelector(".done-slip button");
    if (!done) return;
    beep([660, 880, 1320]);
    const button = Object.assign(document.createElement("button"), { type: "button", className: "text-btn share-receipt", textContent: "Share receipt" });
    button.onclick = () => share(tx);
    done.before(button);
  };
})();

// Announcement button and banner
(() => {
  const NEWS = "mubkypay_demo_news";
  const read = () => { try { return JSON.parse(localStorage.getItem(NEWS)); } catch { return null; } };
  const button = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn" });
  button.setAttribute("aria-label", "Announcements");
  const banner = Object.assign(document.createElement("div"), { className: "promo", hidden: true });
  banner.style.whiteSpace = "pre-wrap";
  document.querySelector(".top-actions").append(button);
  document.querySelector(".topbar").after(banner);
  let seen = "";
  try { seen = localStorage.getItem(NEWS + "_seen") || ""; } catch {}
  const draw = () => {
    const news = read();
    button.textContent = news && news.date + news.text !== seen ? "📢•" : "📢";
    if (!news) banner.hidden = true;
    else if (!banner.hidden) banner.textContent = `${news.text}\n${news.date}`;
  };
  button.onclick = () => {
    const news = read();
    banner.hidden = !banner.hidden;
    banner.textContent = news ? `${news.text}\n${news.date}` : "No announcements yet.";
    if (news) {
      seen = news.date + news.text;
      try { localStorage.setItem(NEWS + "_seen", seen); } catch {}
      button.textContent = "📢";
    }
  };
  window.addEventListener("storage", draw);
  draw();
})();

// Keep the top buttons on screen
document.head.append(Object.assign(document.createElement("style"), { textContent:
  ".top-actions{gap:6px}.top-actions .icon-btn{width:34px;height:34px;font-size:16px}.topbar .brand{font-size:20px}" }));
