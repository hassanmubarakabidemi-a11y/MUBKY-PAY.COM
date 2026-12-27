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
  const announce = () => {
    const fresh = current.history.filter(tx => tx.title === "Received demo transfer" && !tx.seen);
    if (!fresh.length) return;
    fresh.forEach(tx => tx.seen = true);
    saveAccounts();
    alertSound(`Demo payment received in M Pay. ${fresh.reduce((sum, tx) => sum + tx.amount, 0)} naira.`);
  };
  showWallet = () => { baseWallet(); announce(); };
  window.announceReceived = announce;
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
      const result = await send("fingerprint", { credential: encode(credential.rawId) });
      localStorage.setItem("mubkypay_fp", JSON.stringify({ phone: current.phone, id: current.fingerprint, device: result.device }));
      alert("Fingerprint login is on. Log out to try it.");
    } catch { alert("Fingerprint setup was cancelled or is not available on this device."); }
  }

  async function login() {
    if (!supported) return showMessage("authMessage", "Open the app from an https:// address to use fingerprint.");
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("mubkypay_fp")); } catch {}
    if (!saved) return showMessage("authMessage", "Log in with your password, then turn on fingerprint under Me.");
    try {
      const result = await navigator.credentials.get({ publicKey: {
        challenge: random(), userVerification: "required", timeout: 60000,
        allowCredentials: [{ type: "public-key", id: decode(saved.id) }]
      }});
      if (encode(result.rawId) !== saved.id) throw new Error("Unknown credential");
    } catch { return showMessage("authMessage", "Fingerprint not confirmed. Use your password."); }
    try {
      const session = await api("deviceLogin", { phone: saved.phone, device: saved.device });
      showMessage("authMessage", "");
      signIn(session);
    } catch (error) { showMessage("authMessage", error.message); }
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
      if (current.fingerprint) { await send("fingerprint", { credential: "" }).catch(failed); localStorage.removeItem("mubkypay_fp"); }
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
      send("secret", { what: "password", old: data.get("old"), next: data.get("next") })
        .then(() => { localStorage.removeItem("mubkypay_fp"); alert("Demo password updated."); showProfile(); })
        .catch(failed);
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
        current.photo = canvas.toDataURL("image/jpeg", 0.7);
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
  service = action => action === "help" ? openPage("Help", '<h3>Common questions</h3>' + "<details><summary>Is this real money?</summary><p>No. MubkyPay is a demo. No money is received, held or sent, and receipts are not proof of payment.</p></details><details><summary>How do I send money?</summary><p>Tap To MPay, enter the other user's 58 account number, check the name, enter the amount and your PIN.</p></details><details><summary>How do I change my password or PIN?</summary><p>Open Me, then choose Change password or Change demo PIN.</p></details><details><summary>Can I send to another phone?</summary><p>Yes. Any MubkyPay demo account can receive, using its 58 account number. Both phones need internet.</p></details><details><summary>I forgot my password</summary><p>The person managing this demo can reset it from the admin page.</p></details>") : baseService(action);
  const button = document.createElement("button");
  button.dataset.action = "help";
  button.innerHTML = '<span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01"/></svg></span>Help';
  document.querySelector(".service-grid").append(button);
})();

// Tiers, limits and the admin's announcement.
(() => {
  const TIERS = { 1: [10000, 30000], 2: [50000, 100000], 3: [200000, 500000], 5: [Infinity, Infinity] };
  const limited = (type, details) => type === "debit" && !details.savings && !details.loan && !details.fx;
  const spentToday = () => current.history.filter(tx => limited(tx.type, tx.details || {}) &&
    new Date(Number(tx.id.slice(2))).toDateString() === new Date().toDateString()).reduce((sum, tx) => sum + tx.amount, 0);
  const baseStart = startTransaction;
  startTransaction = (title, amount, type, details = {}) => {
    const [each, daily] = TIERS[current.tier || 1];
    if (limited(type, details)) {
      if (Number(amount) > each) return alert(`Tier ${current.tier || 1} limit is ${money(each)} per transaction.`);
      if (spentToday() + Number(amount) > daily) return alert(`Tier ${current.tier || 1} daily limit of ${money(daily)} reached.`);
    }
    baseStart(title, amount, type, details);
  };
  const tierBox = document.createElement("p"), notice = document.createElement("p");
  tierBox.className = "tier-card";
  notice.className = "form-note";
  $("wallet").querySelector(".balance-card").after(notice, tierBox);
  const baseRender = renderWallet;
  renderWallet = () => {
    baseRender();
    if (!current) return;
    const [each, daily] = TIERS[current.tier || 1];
    tierBox.textContent = each === Infinity ? "Tier 5 · Unlimited payments" : `Tier ${current.tier || 1} · Per transaction ${money(each)} · Daily ${money(daily)} · Used today ${money(spentToday())}`;
    let text = "";
    try { text = localStorage.getItem("mubkypay_announcement") || ""; } catch {}
    notice.textContent = "📢 " + text;
    notice.hidden = !text;
  };
  window.addEventListener("storage", event => {
    if (event.key === "mubkypay_announcement" && current) renderWallet();
  });
  renderWallet();
})();
