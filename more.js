// Offline versions of: requests, split bill, schedules, savings goal, QR, referral,
// language, statement, help chat, PIN alerts and auto logout.
(() => {
  const load = () => { try { return JSON.parse(localStorage.getItem(REQUESTS) || "[]"); } catch { return []; } };
  const byNumber = n => Object.values(accounts).find(a => a.accountNumber === n);
  const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
  const button = (text, run, className = "primary full") => Object.assign(el("button", text, className), { type: "button", onclick: run });
  const values = form => Object.fromEntries(new FormData(form));

  // ---- Request money and split bill ----
  async function ask(numbers, amount) {
    try { await send("request", { numbers, amount }); return true; }
    catch (error) { failed(error); return false; }
  }
  function showRequests() {
    openPage("Request money", `
      <form id="askForm"><label>Their account number</label><input name="account" inputmode="numeric" maxlength="10" required>
        <label>Amount (₦)</label><input name="value" type="number" min="1" step="0.01" required><button class="primary full">Send request</button></form>
      <h3>Requests</h3><div id="requestList"></div>`);
    $("askForm").onsubmit = async event => {
      event.preventDefault();
      const d = values(event.target);
      if (await ask([d.account.trim()], Number(d.value))) showRequests();
    };
    const mine = load().filter(r => r.from === current.phone || r.to === current.phone).reverse();
    $("requestList").replaceChildren(...mine.map(r => {
      const incoming = r.to === current.phone, other = accounts[incoming ? r.from : r.to];
      const row = el("div", "", "profile-row");
      row.append(el("div", `${incoming ? (other?.name || "Someone") + " asks you for" : "You asked " + (other?.name || "someone") + " for"} ${money(r.amount)} · ${r.status}`));
      if (incoming && r.status === "pending") {
        row.append(button("Approve", () => {
          if (!other) return alert("That account no longer exists.");
          startTransaction("Demo transfer", r.amount, "debit", { recipient: other.accountNumber, recipientPhone: other.phone, requestId: r.id });
        }), button("Decline", () => send("decline", { id: r.id }).then(showRequests).catch(failed)));
      }
      return row;
    }));
  }
  function showSplit() {
    openPage("Split bill", `<form id="splitForm"><label>Total amount (₦)</label><input name="total" type="number" min="1" step="0.01" required>
      <label>Friends' account numbers (up to 5, separated by commas)</label><input name="friends" required>
      <button class="primary full">Send requests</button><p class="muted">The total is shared equally between you and your friends.</p></form>`);
    $("splitForm").onsubmit = async event => {
      event.preventDefault();
      const d = values(event.target), friends = [...new Set(d.friends.split(",").map(x => x.trim()).filter(Boolean))];
      if (!friends.length || friends.length > 5) return alert("Enter 1 to 5 friends.");
      const share = Math.floor(Number(d.total) * 100 / (friends.length + 1)) / 100;
      if (share < 1) return alert("Each share must be at least ₦1.");
      if (await ask(friends, share)) { alert(`Requests sent: ${money(share)} each.`); showRequests(); }
    };
  }
  function showSchedules() {
    openPage("Scheduled payments", `<form id="planForm"><label>Account number</label><input name="to" inputmode="numeric" maxlength="10" required>
      <label>Amount (₦)</label><input name="value" type="number" min="1" step="0.01" required>
      <label>Repeat</label><select name="every"><option value="week">Every week</option><option value="month">Every 30 days</option></select>
      <label>PIN</label><input name="pin" type="password" inputmode="numeric" maxlength="4" required>
      <button class="primary full">Schedule</button></form><div id="planList"></div>`);
    $("planForm").onsubmit = event => {
      event.preventDefault();
      const d = values(event.target);
      send("schedule", { to: d.to.trim(), amount: Number(d.value), every: d.every, pin: d.pin }).then(showSchedules).catch(failed);
    };
    $("planList").replaceChildren(...(current.schedules || []).map(s => {
      const row = el("div", `${money(s.amount)} to ${byNumber(s.to)?.name || s.to} every ${s.every === "week" ? "week" : "30 days"}. Next: ${new Date(s.next).toLocaleDateString()}${s.last ? " · last: " + s.last : ""}`, "profile-row");
      row.append(button("Stop", () => send("schedule", { remove: s.id }).then(showSchedules).catch(failed)));
      return row;
    }));
  }

  // ---- My QR ----
  function showQr() {
    openPage("My QR code", `<canvas id="qrCanvas"></canvas><p id="qrText"></p>
      <label>Amount to ask for (optional, ₦)</label><input id="qrAmount" type="number" min="1">
      <button id="qrMake" class="primary full">Put amount on my QR</button><button id="qrSave" class="primary full">Save QR picture</button>
      <p class="form-note">Another MubkyPay user scans this with their phone camera, logs in, and your account is filled in. Demo money only.</p>`);
    const draw = () => {
      const amount = Number($("qrAmount").value);
      // A link to this app: scanning it opens "To MPay" with this account filled in.
      const text = `${location.origin}${location.pathname}?to=${current.accountNumber}` + (amount > 0 ? `&amount=${amount}` : "");
      QRCode.toCanvas($("qrCanvas"), text, { width: 240 });
      $("qrText").textContent = text;
    };
    draw();
    $("qrMake").onclick = draw;
    $("pageContent").insertBefore(button("Share my payment link", async () => {
      const url = $("qrText").textContent;
      try {
        if (navigator.share) await navigator.share({ title: "MubkyPay demo", text: "Send me MubkyPay demo money", url });
        else { await navigator.clipboard.writeText(url); alert("Link copied."); }
      } catch (error) { if (error.name !== "AbortError") alert(url); }
    }), $("qrSave"));
    $("qrSave").onclick = () => Object.assign(el("a"), { href: $("qrCanvas").toDataURL(), download: "mubkypay-demo-qr.png" }).click();
  }

  const pages = { request: showRequests, split: showSplit, schedule: showSchedules, qr: showQr };
  const baseService = service;
  service = action => {
    if (pages[action]) return pages[action]();
    baseService(action);
    if (action === "savings") {
      const saved = current.savings || 0, goal = current.goal;
      const box = el("form");
      box.innerHTML = `<h3>Savings goal</h3><p></p><progress max="1"></progress><label>Goal name</label><input name="name" maxlength="40" required>
        <label>Target (₦)</label><input name="target" type="number" min="1" required><button class="primary full">Set goal</button>`;
      box.querySelector("p").textContent = goal ? `${money(saved)} of ${money(goal.target)} for ${goal.name}` : "No goal yet.";
      box.querySelector("progress").value = goal ? Math.min(1, saved / goal.target) : 0;
      box.onsubmit = event => {
        event.preventDefault();
        const d = values(box);
        current.goal = { name: d.name, target: Number(d.target) };
        saveAccounts();
        service("savings");
      };
      $("pageContent").append(box);
    }
    if (action === "help") {
      const chat = el("div"), form = el("form");
      form.innerHTML = '<label>Message to admin</label><input name="text" maxlength="500" required><button class="primary full">Send</button>';
      chat.replaceChildren(...(current.messages || []).map(m => el("p", (m.from === "admin" ? "Admin: " : "You: ") + m.text)));
      form.onsubmit = event => {
        event.preventDefault();
        send("message", { text: values(form).text }).then(() => service("help")).catch(failed);
      };
      $("pageContent").append(el("h3", "Help chat"), chat, form);
    }
  };
  const ICONS = { request: '<path d="M12 4v12m-5-5 5 5 5-5M5 20h14"/>', split: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="16" r="3"/><path d="M19 5 5 19"/>',
    schedule: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>', qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 20h.01"/>' };
  for (const [action, label] of [["request", "Request"], ["split", "Split bill"], ["schedule", "Schedule"], ["qr", "My QR"]]) {
    const tile = document.createElement("button");
    tile.dataset.action = action;
    tile.innerHTML = `<span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[action]}</svg></span>${label}`;
    document.querySelector(".service-grid").append(tile);
  }

  // ---- Statement ----
  const printout = el("div");
  printout.id = "printout";
  document.body.append(printout);
  const baseHistory = showHistory;
  showHistory = () => {
    baseHistory();
    $("pageContent").append(button("Statement (save as PDF)", () => {
      const now = new Date();
      const lines = current.history.filter(t => { const d = new Date(Number(t.id.slice(2))); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
        .map(t => `${t.date}   ${t.type === "credit" ? "+" : "-"}${money(t.amount)}   ${t.title}`);
      printout.replaceChildren(...["DEMO STATEMENT - NOT A BANK DOCUMENT", "MubkyPay · " + current.name, ...lines, "DEMO ONLY · No real money was moved."].map(t => el("p", t)));
      print();
    }));
  };

  // ---- Language (main labels) ----
  const WORDS = {
    ha: { Home: "Gida", Rewards: "Lada", History: "Tarihi", Me: "Ni", "To MPay": "Zuwa MPay", "To Bank": "Zuwa Banki", Loan: "Rance", Help: "Taimako", Request: "Nema", Savings: "Ajiya", "My QR": "QR ɗina", Currencies: "Kuɗaɗe", Schedule: "Tsara biya", "Split bill": "Raba kuɗi" },
    yo: { Home: "Ilé", Rewards: "Ẹ̀bùn", History: "Ìtàn", Me: "Èmi", "To MPay": "Sí MPay", "To Bank": "Sí Báǹkì", Loan: "Awin", Help: "Ìrànwọ́", Request: "Béèrè", Savings: "Ìfowópamọ́", "My QR": "QR mi", Currencies: "Àwọn owó", Schedule: "Ètò ìsanwó", "Split bill": "Pín owó" },
    ig: { Home: "Ụlọ", Rewards: "Ihe nrite", History: "Akụkọ", Me: "Mụ", "To MPay": "Gaa MPay", "To Bank": "Gaa Ụlọ akụ", Loan: "Mbinye ego", Help: "Enyemaka", Request: "Rịọ", Savings: "Nchekwa ego", "My QR": "QR m", Currencies: "Ego mba", Schedule: "Hazie ịkwụ ụgwọ", "Split bill": "Kee ụgwọ" }
  };
  const labels = [...document.querySelectorAll(".quick-item b, .service-grid button, .nav-item")]
    .map(x => [x.lastChild, x.lastChild.textContent.trim()]);
  function translate(language) {
    labels.forEach(([node, english]) => node.textContent = WORDS[language]?.[english] || english);
    try { localStorage.setItem("mubkypay_language", language); } catch {}
  }
  const savedLanguage = () => { try { return localStorage.getItem("mubkypay_language") || "en"; } catch { return "en"; } };
  translate(savedLanguage());

  // ---- Referral code and language under Me; PIN alerts on the home screen ----
  function addToProfile() {
    const select = el("select");
    for (const [code, name] of [["en", "English"], ["ha", "Hausa"], ["yo", "Yorùbá"], ["ig", "Igbo"]]) select.add(new Option(name, code));
    select.value = savedLanguage();
    select.onchange = () => translate(select.value);
    $("pageContent").querySelector("[data-logout]").before(
      el("p", `Your referral code: ${current.accountNumber}. A new user who enters it gets ₦500 demo cashback, and so do you.`, "form-note"), el("label", "Language"), select);
  }
  const baseProfile = showProfile;
  showProfile = () => { baseProfile(); addToProfile(); };
  $("profileShortcut").addEventListener("click", addToProfile);

  const code = Object.assign(el("input"), { id: "referral", placeholder: "Referral code (optional)", inputMode: "numeric", maxLength: 10 });
  $("registerForm").querySelector("button.primary").before(code);
  const alerts = el("p", "", "form-note");
  $("wallet").prepend(alerts);
  const baseRender = renderWallet;
  renderWallet = () => {
    baseRender();
    if (!current) return;
    alerts.textContent = current.alert ? "⚠️ " + current.alert : "";
    alerts.hidden = !current.alert;
  };

  // ---- Auto logout after 3 minutes without activity ----
  let active = Date.now();
  ["pointerdown", "keydown", "scroll"].forEach(name => addEventListener(name, () => active = Date.now(), true));
  setInterval(() => { if (current && Date.now() - active > 180000) logout(); }, 10000);
  // Background refresh: redraw the home screen and announce money, without the welcome voice.
  showWallet.quiet = () => { renderWallet(); window.announceReceived(); };
  restoreSession();
})();

// Payment links, install button and a "no internet" warning.
(() => {
  const params = new URLSearchParams(location.search);
  let payee = /^58\d{8}$/.test(params.get("to") || "") ? params.get("to") : "", amount = Number(params.get("amount"));
  const baseWallet = showWallet;
  const quiet = showWallet.quiet;
  showWallet = () => {
    baseWallet();
    if (!payee) return;
    const to = payee;
    payee = "";
    history.replaceState(null, "", location.pathname);
    if (to === current.accountNumber) return;
    service("transfer");
    const form = $("pageContent").querySelector("[data-service-form]");
    if (amount > 0) form.elements.amount.value = amount;
    form.elements.recipient.value = to;
    form.elements.recipient.dispatchEvent(new Event("input", { bubbles: true }));
  };
  showWallet.quiet = quiet;

  let prompt = null;
  addEventListener("beforeinstallprompt", event => { event.preventDefault(); prompt = event; });
  function addInstall() {
    const install = Object.assign(document.createElement("button"), { type: "button", className: "primary full", textContent: "Install app" });
    install.onclick = async () => {
      if (!prompt) return alert("iPhone: tap Share, then Add to Home Screen. Chrome: open the browser menu and choose Install app.");
      prompt.prompt();
      await prompt.userChoice;
      prompt = null;
    };
    $("pageContent").querySelector("[data-logout]").before(install);
  }
  const baseProfile = showProfile;
  showProfile = () => { baseProfile(); addInstall(); };
  $("profileShortcut").addEventListener("click", addInstall);

  const offline = Object.assign(document.createElement("p"), { className: "slip-demo", textContent: "No internet. Money cannot be sent until you reconnect." });
  document.querySelector(".topbar").after(offline);
  const check = () => offline.hidden = navigator.onLine;
  addEventListener("online", check);
  addEventListener("offline", check);
  check();
})();
