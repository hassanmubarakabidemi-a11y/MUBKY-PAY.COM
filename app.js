
const $ = (id) => document.getElementById(id);
const KEY = "mubkypay_online";          // nothing about accounts is stored under this
const TOKEN = "mubkypay_online_token";
const REQUESTS = "mubkypay_requests";   // copy of this user's requests, from the server

let accounts = {};
let current = null;
let pendingTransaction = null;
let hideBalance = false;
let token = sessionStorage.getItem(TOKEN) || "";
let savedProfile = "", busy = false;

const profileFields = () => ({ frozen: !!current.frozen, goal: current.goal || null, photo: current.photo || "", beneficiaries: current.beneficiaries || [] });

// Put what the server sent into the objects the screens already use.
function apply(data) {
  const me = data.me;
  current = accounts[me.phone] && !accounts[me.phone].stub ? accounts[me.phone] : {};
  Object.keys(current).forEach(k => delete current[k]);
  Object.assign(current, me);
  accounts = { [me.phone]: current };
  data.people.forEach(p => accounts[p.phone] = { ...p, stub: true, history: [] });
  localStorage.setItem(REQUESTS, JSON.stringify(data.requests));
  localStorage.setItem("mubkypay_announcement", data.announcement || "");
  // "seen" is remembered on this device, so money received is announced once.
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem("mubkypay_seen") || "[]"); } catch {}
  current.history.forEach(t => t.seen = seen.includes(t.id));
  savedProfile = JSON.stringify(profileFields());
}
function failed(error) {
  if (error.status === 401) { endSession(); showAuth(); showMessage("authMessage", "Your session ended. Please log in again."); }
  else alert(error.message);
}
async function send(action, data = {}) {
  const result = await api(action, { token, ...data });
  if (result.me) apply(result);
  return result;
}
// Screens call this after changing card, goal, picture or beneficiaries.
function saveAccounts() {
  if (!current) return;
  const now = profileFields(), before = JSON.parse(savedProfile || "{}"), patch = {};
  for (const k in now) if (JSON.stringify(now[k]) !== JSON.stringify(before[k])) patch[k] = now[k];
  try { localStorage.setItem("mubkypay_seen", JSON.stringify(current.history.filter(t => t.seen).map(t => t.id))); } catch {}
  if (!Object.keys(patch).length) return;
  savedProfile = JSON.stringify(now);
  send("save", { patch }).then(() => { if (!$("wallet").hidden) renderWallet(); }).catch(failed);
}
function signIn(result) {
  token = result.token;
  sessionStorage.setItem(TOKEN, token);
  apply(result);
  showWallet();
}
function endSession() {
  token = "";
  sessionStorage.removeItem(TOKEN);
  localStorage.removeItem(REQUESTS);
  current = null;
  accounts = {};
}
function money(value) {
  return "₦" + Number(value).toLocaleString("en-NG", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
}
function cleanPhone(value) {
  return String(value || "").replace(/[\s-]/g, "");
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
}
function showMessage(id, message) {
  $(id).textContent = message;
}
function showAuth() {
  $("auth").hidden = false;
  $("wallet").hidden = true;
  $("page").hidden = true;
  $("bottomNav").hidden = true;
  $("pinPanel").hidden = true;
}
function showWallet() {
  $("auth").hidden = true;
  $("wallet").hidden = false;
  $("page").hidden = true;
  $("bottomNav").hidden = false;
  $("pinPanel").hidden = true;
  renderWallet();
}
function renderWallet() {
  if (!current) return;
  $("welcomeName").textContent = current.name.split(" ")[0];
  $("accountNumber").textContent = current.accountNumber;
  $("balance").textContent = hideBalance ? "₦ ••••••" : money(current.balance);
  $("toggleBalance").textContent = hideBalance ? "Show" : "Hide";
  $("profileShortcut").textContent = current.name.charAt(0).toUpperCase();

  const recent = current.history.slice(0, 4);
  $("recentTransactions").innerHTML = recent.length
    ? recent.map(transactionHTML).join("")
    : '<p class="muted">No transactions yet. Try a demo service.</p>';
}
function transactionHTML(tx) {
  const positive = tx.type === "credit";
  return `
    <div class="transaction">
      <div>
        <div class="tx-title">${escapeHTML(tx.title)}</div>
        <div class="tx-meta">${escapeHTML(tx.date)} · ${escapeHTML(tx.status)}</div>
      </div>
      <div class="tx-amount ${positive ? "positive" : "negative"}">
        ${positive ? "+" : "−"}${money(tx.amount)}
      </div>
    </div>`;
}
function addHistory(title, amount, type, details = {}) {
  current.history.unshift({
    id: "MP" + Date.now(),
    title, amount, type,
    status: "Demo successful",
    date: new Date().toLocaleString(),
    details
  });
  saveAccounts();
}
function openPage(title, html) {
  $("wallet").hidden = true;
  $("page").hidden = false;
  $("pageTitle").textContent = title;
  $("pageContent").innerHTML = html;
  $("bottomNav").hidden = false;
  window.scrollTo(0, 0);
}
function home() {
  $("page").hidden = true;
  $("wallet").hidden = false;
  renderWallet();
  setActiveNav("home");
}
function setActiveNav(name) {
  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.nav === name);
  });
}
function makeForm(title, fields, action, note = "") {
  const inputs = fields.map(field => {
    if (field.type === "select") {
      return `<label>${escapeHTML(field.label)}</label>
        <select name="${escapeHTML(field.name)}" required>
          ${field.options.map(option =>
            `<option value="${escapeHTML(option)}">${escapeHTML(option)}</option>`
          ).join("")}
        </select>`;
    }
    return `<label>${escapeHTML(field.label)}</label>
      <input name="${escapeHTML(field.name)}"
        type="${field.type || "text"}"
        ${field.inputmode ? `inputmode="${field.inputmode}"` : ""}
        ${field.min ? `min="${field.min}"` : ""}
        ${field.max ? `max="${field.max}"` : ""}
        ${field.placeholder ? `placeholder="${escapeHTML(field.placeholder)}"` : ""}
        required>`;
  }).join("");
  return `
    <h3>${escapeHTML(title)}</h3>
    ${note ? `<p class="form-note">${escapeHTML(note)}</p>` : ""}
    <form class="service-form" data-service-form="${action}">
      ${inputs}
      <button class="primary" type="submit">Continue</button>
      <p class="message form-message" aria-live="polite"></p>
    </form>`;
}
function service(action) {
  const forms = {
    transfer: {
      title: "Send to MPay user",
      fields: [
        {label:"Recipient account number",name:"recipient",inputmode:"numeric",placeholder:"MubkyPay number starting 58"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"},
        {label:"Description (optional)",name:"description",placeholder:"What is this for?"}
      ],
      note:"Send to any MubkyPay demo account, on any phone."
    },
    bank: {
      title:"Demo bank transfer",
      fields:[
        {label:"Bank (demo only)",name:"network",type:"select",options:["Access Bank - Demo","Alpha Morgan Bank - Demo","Citibank - Demo","Ecobank - Demo","Fidelity Bank - Demo","First Bank - Demo","FCMB - Demo","Globus Bank - Demo","Greenwich Bank - Demo","GTBank - Demo","Keystone Bank - Demo","Nova Commercial Bank - Demo","Optimus Bank - Demo","Parallex Bank - Demo","Parthian Bank - Demo","Polaris Bank - Demo","PremiumTrust Bank - Demo","Providus Bank - Demo","Signature Bank - Demo","Stanbic IBTC - Demo","Standard Chartered - Demo","Sterling Bank - Demo","SunTrust Bank - Demo","Tatum Bank - Demo","Titan Trust Bank - Demo","Union Bank - Demo","UBA - Demo","Unity Bank - Demo","Wema Bank - Demo","Zenith Bank - Demo"]},
        {label:"Account number (made up)",name:"recipient",inputmode:"numeric",placeholder:"10 digits"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"Practice only. No bank is contacted and no money is sent. Do not enter a real account number."
    },
    add: {
      title:"Add demo money",
      fields:[
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"This adds simulated funds to your demo balance. No payment is collected."
    },
    withdraw: {
      title:"Withdraw demo money",
      fields:[
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"},
        {label:"Withdrawal note",name:"description",placeholder:"Optional note"}
      ],
      note:"This is a balance simulation. No cash or bank transfer is provided."
    },
    airtime: {
      title:"Buy demo airtime",
      fields:[
        {label:"Network",name:"network",type:"select",options:["MTN","Airtel","Glo","9mobile"]},
        {label:"Phone number",name:"recipient",type:"tel",inputmode:"tel",placeholder:"Enter phone number"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"Demo purchase only. No airtime will be delivered."
    },
    data: {
      title:"Buy demo data",
      fields:[
        {label:"Network",name:"network",type:"select",options:["MTN","Airtel","Glo","9mobile"]},
        {label:"Phone number",name:"recipient",type:"tel",inputmode:"tel",placeholder:"Enter phone number"},
        {label:"Data plan",name:"plan",type:"select",options:["750MB - Demo","1.5GB - Demo","3GB - Demo","5GB - Demo"]},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter demo price"}
      ],
      note:"Demo data purchase only. No data bundle will be activated."
    },
    bills: {
      title:"Pay a demo bill",
      fields:[
        {label:"Bill type",name:"billType",type:"select",options:["Electricity","Cable TV","Education","Other demo bill"]},
        {label:"Customer / reference number",name:"recipient",placeholder:"Enter a fictional reference"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"Use fictional details. This does not pay a real bill."
    },
    electricity: {
      title:"Electricity bill simulation",
      fields:[
        {label:"Provider",name:"network",type:"select",options:["Ikeja Electric - Demo","Eko Electric - Demo","Ibadan Electric - Demo","Other - Demo"]},
        {label:"Meter number (fictional)",name:"recipient",placeholder:"Demo meter reference"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"No meter will be credited and no token will be generated."
    },
    tv: {
      title:"TV subscription simulation",
      fields:[
        {label:"Provider",name:"network",type:"select",options:["DStv - Demo","GOtv - Demo","Startimes - Demo"]},
        {label:"Smartcard number (fictional)",name:"recipient",placeholder:"Demo reference"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"No real subscription will be renewed."
    },
    education: {
      title:"Education payment simulation",
      fields:[
        {label:"Institution / exam",name:"network",type:"select",options:["School fee - Demo","Exam fee - Demo","Other - Demo"]},
        {label:"Reference (fictional)",name:"recipient",placeholder:"Demo reference"},
        {label:"Amount (₦)",name:"amount",type:"number",min:"1",placeholder:"Enter amount"}
      ],
      note:"No institution receives this payment."
    }
  };

  if (action === "history") return showHistory();
  if (action === "profile") return showProfile();
  if (action === "rewards") return showRewards();

  const config = forms[action];
  if (!config) return;
  openPage(config.title, makeForm(config.title, config.fields, action, config.note));
}
function showHistory() {
  const list = current.history.length
    ? current.history.map(transactionHTML).join("")
    : '<p class="muted">No demo transactions yet.</p>';
  openPage("Transaction history", `
    <h3>All transactions</h3>
    <div>${list}</div>
    <button class="primary full" data-export-history>Export demo history</button>
  `);
  setActiveNav("history");
}
function showProfile() {
  openPage("My profile", `
    <div class="profile-row"><strong>Name</strong>${escapeHTML(current.name)}</div>
    <div class="profile-row"><strong>Demo account number</strong>${escapeHTML(current.accountNumber)}</div>
    <div class="profile-row"><strong>Phone number</strong>${escapeHTML(current.phone)}</div>
    <div class="profile-row"><strong>Username</strong>${escapeHTML(current.username)}</div>
    <div class="profile-row"><strong>Account type</strong>Demo wallet</div>
    <div class="profile-row"><strong>Balance</strong>${money(current.balance)}</div>
    <button class="primary full" data-change-pin>Change demo PIN</button>
    <button class="primary full" data-logout>Logout</button>
    <p class="form-note">This is a demo account. It is not a real financial account.</p>
  `);
  setActiveNav("profile");
}
function showRewards() {
  openPage("Rewards", `
    <div class="receipt">
      <div class="receipt-mark">☆</div>
      <h3>Demo rewards</h3>
      <p class="muted">This section is a visual preview. No cash rewards or redeemable points are available.</p>
      <p class="form-note">Thanks for trying MubkyPay!</p>
    </div>
  `);
  setActiveNav("rewards");
}
function startTransaction(title, amount, type, details = {}) {
  amount = Number(amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Enter a valid demo amount.");
    return;
  }
  if (type === "debit" && amount > current.balance) {
    alert("Your demo balance is not enough for this transaction.");
    return;
  }
  pendingTransaction = {title, amount, type, details, key: crypto.randomUUID()};
  $("pinSummary").textContent = `${title} · ${money(amount)}`;
  $("pinMessage").textContent = "";
  document.querySelectorAll(".pin").forEach(input => input.value = "");
  $("pinPanel").hidden = false;
  document.querySelector(".pin").focus();
}
async function finishTransaction() {
  if (!pendingTransaction || !current || busy) return;
  const enteredPin = [...document.querySelectorAll(".pin")]
    .map(input => input.value).join("");
  if (enteredPin.length !== 4) return;
  const {title, amount, details, key} = pendingTransaction;
  busy = true;
  showMessage("pinMessage", "Please wait…");
  try {
    const result = await send("tx", { title, amount, details, key, pin: enteredPin });
    pendingTransaction = null;
    $("pinPanel").hidden = true;
    renderWallet();
    showReceipt(result.tx);
  } catch (error) {
    if (error.status === 401) { $("pinPanel").hidden = true; return failed(error); }
    showMessage("pinMessage", error.message);
    document.querySelectorAll(".pin").forEach(input => input.value = "");
    document.querySelector(".pin").focus();
  } finally { busy = false; }
}
function showReceipt(tx) {
  const details = tx.details || {};
  openPage("Transaction receipt", `
    <div class="receipt">
      <div class="receipt-mark">✓</div>
      <h3>Demo transaction complete</h3>
      <h1>${money(tx.amount)}</h1>
      <p class="muted">This is a simulated receipt, not proof of a real payment.</p>
    </div>
    <div class="receipt-line"><span>Transaction</span><strong>${escapeHTML(tx.title)}</strong></div>
    <div class="receipt-line"><span>Status</span><strong class="positive">Demo successful</strong></div>
    <div class="receipt-line"><span>Reference</span><strong>${escapeHTML(tx.id)}</strong></div>
    <div class="receipt-line"><span>Date</span><strong>${escapeHTML(tx.date)}</strong></div>
    ${details.recipient ? `<div class="receipt-line"><span>Recipient</span><strong>${escapeHTML(details.recipient)}</strong></div>` : ""}
    ${details.network ? `<div class="receipt-line"><span>Provider</span><strong>${escapeHTML(details.network)}</strong></div>` : ""}
    <button class="primary full" data-home>Back to home</button>
  `);
}
function logout() {
  if (token) api("logout", { token }).catch(() => {});
  endSession();
  showAuth();
}
async function restoreSession() {
  showAuth();
  if (!token) return;
  try { apply(await api("sync", { token })); showWallet(); }
  catch (error) { if (error.status === 401) endSession(); else showMessage("authMessage", error.message); }
}
// Look for money received and changes made on other devices.
setInterval(async () => {
  if (!current || busy || document.hidden) return;
  try {
    await send("sync");
    if (current && !$("wallet").hidden) showWallet.quiet();
  } catch (error) { if (error.status === 401) failed(error); }
}, 10000);

// Registration
$("registerForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = $("fullName").value.trim();
  const phone = cleanPhone($("phone").value);
  const username = $("username").value.trim().toLowerCase();
  const password = $("password").value;
  const pin = $("newPin").value;

  if (!/^[0-9+]{7,16}$/.test(phone)) {
    return showMessage("authMessage", "Enter a valid demo phone number.");
  }
  if (password.length < 8) {
    return showMessage("authMessage", "Password needs at least 8 characters.");
  }
  if (!/^[0-9]{4}$/.test(pin)) {
    return showMessage("authMessage", "Your demo PIN must be four digits.");
  }

  showMessage("authMessage", "Creating your account…");
  api("register", { name, phone, username, password, pin, referral: ($("referral")?.value || "").trim() })
    .then(result => { $("registerForm").reset(); showMessage("authMessage", ""); signIn(result); })
    .catch(error => showMessage("authMessage", error.message));
});

// Login
$("loginForm").addEventListener("submit", event => {
  event.preventDefault();
  const identity = $("loginUser").value.trim().toLowerCase();
  const password = $("loginPassword").value;
  showMessage("authMessage", "Logging in…");
  api("login", { identity, password })
    .then(result => { $("loginForm").reset(); showMessage("authMessage", ""); signIn(result); })
    .catch(error => showMessage("authMessage", error.message));
});

$("switchAuth").addEventListener("click", () => {
  const registering = !$("registerForm").hidden;
  $("registerForm").hidden = registering;
  $("loginForm").hidden = !registering;
  $("authTitle").textContent = registering ? "Login to MubkyPay" : "Create your account";
  $("switchAuth").textContent = registering ? "New here? Create account" : "Already registered? Login";
  showMessage("authMessage", "");
});

document.addEventListener("click", event => {
  const actionButton = event.target.closest("[data-action]");
  if (actionButton) service(actionButton.dataset.action);

  const nav = event.target.closest("[data-nav]");
  if (nav) {
    const name = nav.dataset.nav;
    if (name === "home") home();
    else if (name === "history") showHistory();
    else if (name === "profile") showProfile();
    else if (name === "rewards") showRewards();
  }

  if (event.target.closest("[data-home]")) home();
  if (event.target.closest("[data-logout]")) logout();
  if (event.target.closest("[data-change-pin]")) changePin();
  if (event.target.closest("[data-export-history]")) exportHistory();
});

$("pageContent").addEventListener("submit", event => {
  const form = event.target.closest("[data-service-form]");
  if (!form) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const action = form.dataset.serviceForm;
  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return form.querySelector(".form-message").textContent = "Enter a valid amount.";
  }

  if (action === "transfer") {
    const number = cleanPhone(data.recipient);
    const message = form.querySelector(".form-message");
    if (number === current.accountNumber) return message.textContent = "You cannot transfer to your own demo account.";
    const found = Object.values(accounts).find(account => account.accountNumber === number);
    if (!found) return message.textContent = "No MubkyPay account with that number.";
    return startTransaction("Demo transfer", amount, "debit", {
      recipient:number,
      recipientPhone:found.phone,
      description:data.description || ""
    });
  }

  if (action === "add") {
    return startTransaction("Demo wallet top-up", amount, "credit", {});
  }
  if (action === "withdraw") {
    return startTransaction("Demo withdrawal", amount, "debit", {
      description:data.description || ""
    });
  }
  if (action === "bank" && !/^[0-9]{10}$/.test(data.recipient.trim())) {
    return form.querySelector(".form-message").textContent = "Enter 10 made-up digits.";
  }
  const titles = {
    bank:"Demo bank transfer",
    airtime:"Demo airtime purchase",
    data:"Demo data purchase",
    bills:"Demo bill payment",
    electricity:"Demo electricity payment",
    tv:"Demo TV payment",
    education:"Demo education payment"
  };
  startTransaction(titles[action] || "Demo payment", amount, "debit", {
    recipient:data.recipient || "",
    network:data.network || "",
    plan:data.plan || "",
    billType:data.billType || ""
  });
});

function changePin() {
  openPage("Change demo PIN", `
    <form id="changePinForm">
      <label>Current demo PIN</label>
      <input name="oldPin" type="password" inputmode="numeric" maxlength="4" required>
      <label>New 4-digit demo PIN</label>
      <input name="newPin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required>
      <button class="primary full">Save new PIN</button>
      <p class="message" id="changePinMessage"></p>
    </form>
  `);
  $("changePinForm").addEventListener("submit", event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    send("secret", { what: "pin", old: form.get("oldPin"), next: form.get("newPin") })
      .then(() => showMessage("changePinMessage", "Demo PIN updated."))
      .catch(error => showMessage("changePinMessage", error.message));
  });
}
function exportHistory() {
  const text = current.history.map(tx =>
    `${tx.date},${tx.title},${tx.type},${tx.amount},${tx.id}`
  ).join("\n");
  const blob = new Blob(["Date,Description,Type,Amount,Reference\n" + text], {
    type:"text/csv"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "mubkypay-demo-history.csv";
  link.click();
  URL.revokeObjectURL(url);
}

// PIN boxes: one digit per box, move forward and submit after digit four.
document.querySelectorAll(".pin").forEach((input, index, all) => {
  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "").slice(-1);
    if (input.value && index < all.length - 1) all[index + 1].focus();
    if (index === all.length - 1 && input.value) finishTransaction();
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Backspace" && !input.value && index > 0) {
      all[index - 1].focus();
    }
  });
  input.addEventListener("paste", event => {
    const pasted = (event.clipboardData || window.clipboardData)
      .getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    event.preventDefault();
    pasted.split("").forEach((digit, i) => { if (all[i]) all[i].value = digit; });
    if (pasted.length === 4) finishTransaction();
    else all[pasted.length]?.focus();
  });
});

function closePin() {
  pendingTransaction = null;
  $("pinPanel").hidden = true;
}
$("closePin").addEventListener("click", closePin);
$("cancelPin").addEventListener("click", closePin);
$("backHome").addEventListener("click", home);
$("toggleBalance").addEventListener("click", () => {
  hideBalance = !hideBalance;
  renderWallet();
});
$("copyAccount").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(current.accountNumber);
    $("copyAccount").textContent = "Copied!";
    setTimeout(() => $("copyAccount").innerHTML =
      `<strong id="accountNumber">${escapeHTML(current.accountNumber)}</strong> &nbsp; Copy`, 1200);
  } catch {
    alert("Your demo account number is " + current.accountNumber);
  }
});
$("profileShortcut").addEventListener("click", showProfile);
$("notificationBtn").addEventListener("click", () => {
  alert("You have no new MubkyPay demo notifications.");
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error =>
      console.log("Offline support could not start:", error)
    );
  });
}

// restoreSession() is called at the end of more.js, after every screen is set up.

let lookupTimer;
document.addEventListener("input", event => {
  const box = event.target;
  if (!current || !box.matches('input[name="recipient"], input[name="account"], input[name="to"], input[name="friends"]')) return;
  const form = box.closest("form");
  if (box.name === "recipient" && form?.dataset.serviceForm !== "transfer") return;
  const numbers = box.value.split(",").map(x => x.trim()).filter(n => /^58\d{8}$/.test(n) && n !== current.accountNumber &&
    !Object.values(accounts).some(a => a.accountNumber === n));
  if (!numbers.length) return;
  clearTimeout(lookupTimer);
  lookupTimer = setTimeout(async () => {
    for (const account of numbers) {
      try {
        const { person } = await api("lookup", { token, account });
        if (person) accounts[person.phone] = { ...person, stub: true, history: [] };
      } catch (error) { return failed(error); }
    }
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }, 250);
});
