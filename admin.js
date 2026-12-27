const $ = id => document.getElementById(id);
const money = v => "₦" + Number(v).toLocaleString("en-NG", { minimumFractionDigits: 2 });
const el = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const line = (name, value) => { const row = el("div", "", "receipt-line"); row.append(el("span", name), el("strong", value)); return row; };
let token = "", data = null;

async function run(body = {}) {
  try { data = await api("admin", { token, ...body }); render(); return true; }
  catch (error) {
    if (error.status === 401) { $("dashboard").hidden = true; $("gate").hidden = false; }
    alert(error.message);
    return false;
  }
}
function render() {
  const users = data.users;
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
    box.append(el("strong", u.name + (u.blocked ? " (BLOCKED)" : "")), el("div", `Acct ${u.accountNumber} · ${u.phone} · ${money(u.balance)}`));
    if (u.photo) { const img = el("img", "", "photo"); img.src = u.photo; img.style.cssText = "width:44px;height:44px;display:block"; box.prepend(img); }
    const button = (label, fn) => { const b = el("button", label, "text-btn"); b.style.marginRight = "16px"; b.onclick = fn; box.append(b); };
    const act = (what, value) => run({ do: what, phone: u.phone, value });
    const ask = (question, what) => { const value = prompt(question); if (value !== null) act(what, value); };
    button(u.blocked ? "Unblock" : "Block", () => act("block"));
    button("Add ₦1,000", () => act("credit"));
    button("Edit name", () => ask("New name", "name"));
    button("Edit username", () => ask("New username", "username"));
    button("Reset password", () => ask("Temporary demo password (8+ characters)", "password"));
    button("Reset PIN", () => ask("New 4-digit demo PIN", "pin"));
    if (u.photo) button("Remove picture", () => act("photo"));
    if (u.fingerprint) button("Turn off fingerprint", () => act("fingerprint"));
    else box.append(el("div", "Fingerprint: off. The user turns it on under Me, on their own device.", "muted"));
    button(u.tier === 5 ? "Tier 5 unlimited (change)" : `Tier ${u.tier || 1} (change)`, () => act("tier"));
    (u.messages || []).forEach(m => box.append(el("div", (m.from === "admin" ? "You: " : u.name + ": ") + m.text, "muted")));
    button("Reply", () => ask("Reply to " + u.name, "reply"));
    button("Delete", () => confirm(`Delete ${u.name}'s demo account?`) && act("delete"));
    return box;
  }));

  all.sort((a, b) => b.id.slice(2) - a.id.slice(2));
  $("transactions").replaceChildren(...all.slice(0, 20).map(tx =>
    line(`${tx.name}: ${tx.title}`, (tx.type === "credit" ? "+" : "−") + money(tx.amount))));
}
$("gate").onsubmit = async event => {
  event.preventDefault();
  $("message").textContent = "Opening…";
  try {
    token = (await api("adminLogin", { name: $("adminName").value, password: $("adminPassword").value })).token;
    $("message").textContent = "";
    $("adminPassword").value = "";
    if (await run()) { $("gate").hidden = true; $("dashboard").hidden = false; }
  } catch (error) { $("message").textContent = error.message; }
};
$("search").oninput = () => data && render();
$("announce").onsubmit = async event => {
  event.preventDefault();
  if (await run({ do: "announce", text: event.target.text.value })) alert("Announcement saved.");
};
