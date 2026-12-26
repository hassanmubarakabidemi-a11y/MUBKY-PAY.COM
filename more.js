// Offline versions of: requests, split bill, schedules, savings goal, QR, referral,
// language, statement, help chat, PIN alerts and auto logout.
(() => {
  const REQUESTS = "mubkypay_requests";
  const load = () => { try { return JSON.parse(localStorage.getItem(REQUESTS) || "[]"); } catch { return []; } };
  const store = list => localStorage.setItem(REQUESTS, JSON.stringify(list));
  const byNumber = n => Object.values(accounts).find(a => a.accountNumber === n);
  const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
  const button = (text, run, className = "primary full") => Object.assign(el("button", text, className), { type: "button", onclick: run });
  const values = form => Object.fromEntries(new FormData(form));

  // ---- Request money and split bill ----
  function ask(numbers, amount) {
    const list = load();
    for (const number of numbers) {
      const friend = byNumber(number);
      if (!friend || friend.phone === current.phone) return alert("No other MPay account with number " + number + " in this browser."), false;
      list.push({ id: "R" + Date.now() + Math.random().toString(36).slice(2, 6), from: current.phone, to: friend.phone, amount, status: "pending" });
    }
    store(list);
    return true;
  }
  function showRequests() {
    openPage("Request money", `
      <form id="askForm"><label>Their account number</label><input name="account" inputmode="numeric" maxlength="10" required>
        <label>Amount (₦)</label><input name="value" type="number" min="1" step="0.01" required><button class="primary full">Send request</button></form>
      <h3>Requests</h3><div id="requestList"></div>`);
    $("askForm").onsubmit = event => {
      event.preventDefault();
      const d = values(event.target);
      if (ask([d.account.trim()], Number(d.value))) showRequests();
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
        }), button("Decline", () => { store(load().map(x => x.id === r.id ? { ...x, status: "declined" } : x)); showRequests(); }));
      }
      return row;
    }));
  }
  function showSplit() {
    openPage("Split bill", `<form id="splitForm"><label>Total amount (₦)</label><input name="total" type="number" min="1" step="0.01" required>
      <label>Friends' account numbers (up to 5, separated by commas)</label><input name="friends" required>
      <button class="primary full">Send requests</button><p class="muted">The total is shared equally between you and your friends.</p></form>`);
    $("splitForm").onsubmit = event => {
      event.preventDefault();
      const d = values(event.target), friends = [...new Set(d.friends.split(",").map(x => x.trim()).filter(Boolean))];
      if (!friends.length || friends.length > 5) return alert("Enter 1 to 5 friends.");
      const share = Math.floor(Number(d.total) * 100 / (friends.length + 1)) / 100;
      if (share < 1) return alert("Each share must be at least ₦1.");
      if (ask(friends, share)) { alert(`Requests sent: ${money(share)} each.`); showRequests(); }
    };
  }
  const baseAddHistory = addHistory;
  addHistory = (title, amount, type, details = {}) => {
    baseAddHistory(title, amount, type, details);
    if (details.requestId) store(load().map(r => r.id === details.requestId ? { ...r, status: "paid" } : r));
  };

  // ---- Scheduled payments (run while the app is open, or the next time it opens) ----
  const DAY = 86400000;
  function runSchedules() {
    let changed = false;
    const now = Date.now();
    for (const user of Object.values(accounts)) {
      for (const s of user.schedules || []) {
        if (s.next > now) continue;
        while (s.next <= now) s.next += (s.every === "week" ? 7 : 30) * DAY;
        changed = true;
        const friend = byNumber(s.to), [each, daily] = { 1: [10000, 30000], 2: [50000, 100000], 3: [200000, 500000] }[user.tier || 1];
        const spent = user.history.filter(t => t.type === "debit" && !t.details?.savings && !t.details?.loan && !t.details?.fx &&
          new Date(Number(t.id.slice(2))).toDateString() === new Date().toDateString()).reduce((sum, t) => sum + t.amount, 0);
        if (!friend || user.blocked || s.amount > user.balance || s.amount > each || spent + s.amount > daily) { s.last = "skipped"; continue; }
        const entry = (title, type, details) => ({ id: "MP" + Date.now(), title, amount: s.amount, type, status: "Demo successful", date: new Date().toLocaleString(), details });
        user.balance -= s.amount;
        friend.balance += s.amount;
        user.history.unshift(entry("Demo transfer", "debit", { recipient: s.to }));
        friend.history.unshift(entry("Received demo transfer", "credit", { from: user.phone }));
        s.last = "paid";
      }
    }
    if (changed) { saveAccounts(); if (current && !$("wallet").hidden) renderWallet(); }
  }
  function showSchedules() {
    openPage("Scheduled payments", `<form id="planForm"><label>Account number</label><input name="to" inputmode="numeric" maxlength="10" required>
      <label>Amount (₦)</label><input name="value" type="number" min="1" step="0.01" required>
      <label>Repeat</label><select name="every"><option value="week">Every week</option><option value="month">Every 30 days</option></select>
      <label>PIN</label><input name="pin" type="password" inputmode="numeric" maxlength="4" required>
      <button class="primary full">Schedule</button></form><div id="planList"></div>`);
    $("planForm").onsubmit = event => {
      event.preventDefault();
      const d = values(event.target), friend = byNumber(d.to.trim());
      if (!friend || friend.phone === current.phone) return alert("No other MPay account with that number.");
      if (d.pin !== current.pin) return alert("Incorrect demo PIN.");
      current.schedules = [...(current.schedules || []), { to: d.to.trim(), amount: Number(d.value), every: d.every,
        next: Date.now() + (d.every === "week" ? 7 : 30) * DAY, last: "" }].slice(0, 5);
      saveAccounts();
      showSchedules();
    };
    $("planList").replaceChildren(...(current.schedules || []).map(s => {
      const row = el("div", `${money(s.amount)} to ${byNumber(s.to)?.name || s.to} every ${s.every === "week" ? "week" : "30 days"}. Next: ${new Date(s.next).toLocaleDateString()}${s.last ? " · last: " + s.last : ""}`, "profile-row");
      row.append(button("Stop", () => { current.schedules = current.schedules.filter(x => x !== s); saveAccounts(); showSchedules(); }));
      return row;
    }));
  }

  // ---- My QR ----
  function showQr() {
    openPage("My QR code", `<canvas id="qrCanvas"></canvas><p id="qrText"></p>
      <label>Amount to ask for (optional, ₦)</label><input id="qrAmount" type="number" min="1">
      <button id="qrMake" class="primary full">Put amount on my QR</button><button id="qrSave" class="primary full">Save QR picture</button>
      <p class="form-note">Scanning shows your demo account number. Offline, it cannot move money to another phone.</p>`);
    const draw = () => {
      const amount = Number($("qrAmount").value);
      const text = `MubkyPay DEMO\n${current.name}\nAccount ${current.accountNumber}` + (amount > 0 ? `\nAmount N${amount}` : "");
      QRCode.toCanvas($("qrCanvas"), text, { width: 240 });
      $("qrText").textContent = text;
    };
    draw();
    $("qrMake").onclick = draw;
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
        current.messages = [...(current.messages || []), { from: "user", text: values(form).text }].slice(-50);
        saveAccounts();
        service("help");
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
  let pendingCode = "";
  $("registerForm").addEventListener("submit", () => pendingCode = code.value.trim(), true);
  const baseWallet = showWallet;
  showWallet = () => {
    const friend = pendingCode && current.history.length === 0 && byNumber(pendingCode);
    pendingCode = "";
    if (friend && friend !== current && (friend.referrals || 0) < 10) {
      friend.referrals = (friend.referrals || 0) + 1;
      for (const user of [friend, current]) user.cashback = (user.cashback || 0) + 500;
      saveAccounts();
    }
    code.value = "";
    baseWallet();
    runSchedules();
  };
  const alerts = el("p", "", "form-note");
  $("wallet").prepend(alerts);
  const baseRender = renderWallet;
  renderWallet = () => {
    baseRender();
    if (!current) return;
    alerts.textContent = current.alert ? "⚠️ " + current.alert : "";
    alerts.hidden = !current.alert;
  };

  // ---- Five wrong PINs lock payments for 15 minutes ----
  const baseFinish = finishTransaction;
  finishTransaction = () => {
    const entered = [...document.querySelectorAll(".pin")].map(x => x.value).join("");
    if (!pendingTransaction || entered.length !== 4) return;
    if ((current.lockedUntil || 0) > Date.now()) { closePin(); return alert("Too many wrong PINs. Wait 15 minutes."); }
    if (entered !== current.pin) {
      current.wrong = (current.wrong || 0) + 1;
      if (current.wrong >= 5) {
        current.wrong = 0;
        current.lockedUntil = Date.now() + 15 * 60000;
        current.alert = "Someone entered a wrong PIN 5 times on " + new Date().toLocaleString() + ".";
      }
      saveAccounts();
    } else current.wrong = 0;
    baseFinish();
  };

  // ---- Auto logout after 3 minutes without activity ----
  let active = Date.now();
  ["pointerdown", "keydown", "scroll"].forEach(name => addEventListener(name, () => active = Date.now(), true));
  setInterval(() => { if (current && Date.now() - active > 180000) logout(); runSchedules(); }, 10000);
  if (current) { runSchedules(); renderWallet(); }
})();
