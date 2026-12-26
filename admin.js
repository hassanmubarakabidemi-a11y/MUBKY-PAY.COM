const $ = id => document.getElementById(id);
const KEY = "mubkypay_demo_accounts_v1", ADMIN = "mubkypay_demo_admin_v2";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const money = v => "₦" + Number(v).toLocaleString("en-NG", { minimumFractionDigits: 2 });
const el = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const line = (name, value) => { const row = el("div", "", "receipt-line"); row.append(el("span", name), el("strong", value)); return row; };

function change(phone, edit) {
  const accounts = read();
  if (!accounts[phone]) return;
  edit(accounts, accounts[phone]);
  localStorage.setItem(KEY, JSON.stringify(accounts));
  render();
}
function render() {
  const users = Object.values(read());
  const all = users.flatMap(u => u.history.map(tx => ({ ...tx, name: u.name })));
  $("totals").replaceChildren(
    line("Users", users.length),
    line("Total demo balance", money(users.reduce((s, u) => s + u.balance, 0))),
    line("Total savings", money(users.reduce((s, u) => s + (u.savings || 0), 0))),
    line("Loans owed", money(users.reduce((s, u) => s + (u.loan || 0), 0))),
    line("Transaction records", all.length));

  const term = $("search").value.toLowerCase();
  $("users").replaceChildren(...users.filter(u => (u.name + u.phone + u.accountNumber).toLowerCase().includes(term)).map(u => {
    const box = el("div", "", "profile-row");
    box.append(el("strong", u.name + (u.blocked ? " (BLOCKED)" : "")), el("div", `Acct ${u.accountNumber || "-"} · ${u.phone} · ${money(u.balance)}`));
    const button = (label, run) => { const b = el("button", label, "text-btn"); b.style.marginRight = "16px"; b.onclick = run; box.append(b); };
    button(u.blocked ? "Unblock" : "Block", () => change(u.phone, (a, x) => x.blocked = !x.blocked));
    button("Add ₦1,000", () => change(u.phone, (a, x) => {
      x.balance += 1000;
      x.history.unshift({ id: "MP" + Date.now(), title: "Demo admin credit", amount: 1000, type: "credit",
        status: "Demo successful", date: new Date().toLocaleString(), details: {} });
    }));
    if (u.photo) { const img = el("img", "", "photo"); img.src = u.photo; img.style.cssText = "width:44px;height:44px;display:block"; box.prepend(img); }
    const ask = (question, valid, apply) => {
      const value = prompt(question);
      if (value === null) return;
      if (!valid(value.trim())) return alert("That value is not allowed.");
      change(u.phone, (a, x) => apply(x, value.trim()));
    };
    button("Edit name", () => ask("New name", v => v.length >= 2 && v.length <= 40, (x, v) => x.name = v));
    button("Edit username", () => ask("New username",
      v => /^\w{3,20}$/.test(v) && !Object.values(read()).some(o => o.phone !== u.phone && o.username === v.toLowerCase()),
      (x, v) => x.username = v.toLowerCase()));
    button("Reset password", () => ask("Temporary demo password (8+ characters)", v => v.length >= 8, (x, v) => x.password = v));
    button("Reset PIN", () => ask("New 4-digit demo PIN", v => /^\d{4}$/.test(v), (x, v) => x.pin = v));
    button(`Tier ${u.tier || 1} (change)`, () => ask("Tier: 1, 2 or 3", v => /^[123]$/.test(v), (x, v) => x.tier = Number(v)));
    if (u.photo) button("Remove picture", () => change(u.phone, (a, x) => delete x.photo));
    if (u.fingerprint) button("Turn off fingerprint", () => change(u.phone, (a, x) => delete x.fingerprint));
    else box.append(el("div", "Fingerprint: off. The user turns it on under Me, on their own device.", "muted"));
    button("Delete", () => confirm(`Delete ${u.name}'s demo account?`) && change(u.phone, a => delete a[u.phone]));
    return box;
  }));

  all.sort((a, b) => b.id.slice(2) - a.id.slice(2));
  $("transactions").replaceChildren(...all.slice(0, 20).map(tx =>
    line(`${tx.name}: ${tx.title}`, (tx.type === "credit" ? "+" : "−") + money(tx.amount))));
}
$("gate").onsubmit = async event => {
  event.preventDefault();
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode($("adminName").value.trim().toLowerCase() + "\n" + $("adminPassword").value));
  const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
  const saved = localStorage.getItem(ADMIN);
  if (saved && saved !== hash) return $("message").textContent = "Wrong name or password.";
  localStorage.setItem(ADMIN, hash);
  $("gate").hidden = true;
  $("dashboard").hidden = false;
  render();
};
$("search").oninput = render;
window.addEventListener("storage", () => !$("dashboard").hidden && render());

// Announcement posted by the admin
(() => {
  const NEWS = "mubkypay_demo_news";
  const panel = el("section", "", "panel");
  const input = el("textarea", "");
  input.maxLength = 300;
  input.rows = 3;
  input.placeholder = "Write an announcement";
  input.style.cssText = "width:100%;padding:10px;font:inherit;border-radius:10px";
  const status = el("p", "", "message");
  const post = el("button", "Post announcement", "primary full");
  const remove = el("button", "Remove announcement", "text-btn");
  post.onclick = () => {
    const text = input.value.trim();
    if (!text) return status.textContent = "Type a message first.";
    localStorage.setItem(NEWS, JSON.stringify({ text, date: new Date().toLocaleString() }));
    status.textContent = "Posted.";
  };
  remove.onclick = () => { localStorage.removeItem(NEWS); input.value = ""; status.textContent = "Removed."; };
  try { input.value = JSON.parse(localStorage.getItem(NEWS))?.text || ""; } catch {}
  panel.append(el("h3", "Announcement"), input, post, remove, status);
  $("dashboard").prepend(panel);
})();
