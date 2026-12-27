// MubkyPay DEMO backend (Supabase Edge Function named "mubky"). No real money moves.
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { Buffer } from "node:buffer";

const DAY = 86400000;
const TIERS = { 1: [10000, 30000], 2: [50000, 100000], 3: [200000, 500000], 5: [Infinity, Infinity] };   // tier 5: no limit
const FIXED_RATES = { USD: 1399.94, GBP: 1786.04, EUR: 1494.71, GHS: 116.18, CAD: 974.32, CNY: 206.06 };
const PAY = ["Demo withdrawal", "Demo bank transfer", "Demo airtime purchase", "Demo data purchase", "Demo bill payment",
  "Demo electricity payment", "Demo TV payment", "Demo education payment"];

class Fail extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const need = (ok, message, status) => { if (!ok) throw new Fail(message, status); };
const round = n => Math.round(n * 100) / 100;
const text = (v, max) => String(v ?? "").slice(0, max);
const amountOf = v => {
  const n = Number(v);
  need(Number.isFinite(n) && n >= 0.01 && n <= 10000000 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Enter a valid amount.");
  return round(n);
};
const sha = v => createHash("sha256").update(String(v)).digest("hex");
const hash = (secret, salt = randomBytes(16).toString("hex")) => salt + ":" + scryptSync(String(secret), salt, 32).toString("hex");
const verify = (secret, stored) => timingSafeEqual(Buffer.from(hash(secret, stored.split(":")[0])), Buffer.from(stored));
// The screens read the date from the ID, so it is "MP" + time, bumped if two share a millisecond.
let lastId = 0;
const newId = () => "MP" + (lastId = Math.max(Date.now(), lastId + 1));
const stamp = () => new Date().toLocaleString("en-NG", { timeZone: "Africa/Lagos" });
const lagosDay = ms => new Date(ms + 3600000).toISOString().slice(0, 10);

// ---------- Database: one row, saved only if nobody else changed it in between ----------
async function db(path, options = {}) {
  // Supabase gives the function its own key. New secret keys first, older projects' key as fallback.
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const key = keys.default || Object.values(keys)[0] || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const auth = key.startsWith("sb_") ? {} : { Authorization: "Bearer " + key };
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    ...options,
    headers: { apikey: key, ...auth, "Content-Type": "application/json", Prefer: "return=representation" },
  });
  if (!res.ok) throw new Error("Database error " + res.status + " " + await res.text());
  return res.json();
}

// ---------- Helpers on the stored data ----------
const byNumber = (s, number) => Object.values(s.users).find(u => u.accountNumber === String(number));
const byToken = (s, token) => {
  const session = s.sessions[sha(token)];
  return session && session.expires > Date.now() ? s.users[session.phone] : null;
};
function newSession(s, phone) {
  for (const [k, v] of Object.entries(s.sessions)) if (v.expires < Date.now()) delete s.sessions[k];
  const token = randomBytes(32).toString("hex");
  s.sessions[sha(token)] = { phone, expires: Date.now() + 30 * 60000 };
  return token;
}
function alive(s, ctx, token) {
  const u = byToken(s, token);
  need(u, "Please log in.", 401);
  s.sessions[sha(token)].expires = Date.now() + 30 * 60000;
  return u;
}
// Five wrong tries locks for 15 minutes. The count is saved even though the request fails.
function guard(s, ctx, key, ok, message, user) {
  const a = s.attempts[key] || { count: 0, until: 0 };
  need(a.until < Date.now(), "Too many wrong tries. Wait 15 minutes.", 429);
  if (ok()) { delete s.attempts[key]; return; }
  a.count++;
  if (a.count >= 5) {
    a.count = 0;
    a.until = Date.now() + 15 * 60000;
    if (user) user.alert = `Someone entered a wrong ${key.startsWith("pin") ? "PIN" : "password"} 5 times on ${stamp()}.`;
  }
  s.attempts[key] = a;
  ctx.keep = true;
  throw new Fail(message, 403);
}
const checkPin = (s, ctx, u, pin) => guard(s, ctx, "pin:" + u.phone, () => verify(pin, u.pin), "Incorrect demo PIN.", u);

function entry(u, title, amount, type, details = {}) {
  u.history.unshift({ id: newId(), title, amount, type, status: "Demo successful", date: stamp(), day: lagosDay(Date.now()), details });
  u.history = u.history.slice(0, 200);
  return u.history[0];
}
const counts = t => t.type === "debit" && !t.details.savings && !t.details.loan && !t.details.fx;
const spentToday = u => u.history.filter(t => counts(t) && t.day === lagosDay(Date.now())).reduce((sum, t) => sum + t.amount, 0);
function overLimit(u, amount) {
  const [each, daily] = TIERS[u.tier || 1];
  if (amount > each) return `Tier ${u.tier || 1} limit is N${each.toLocaleString("en-NG")} per transaction.`;
  if (spentToday(u) + amount > daily) return `Tier ${u.tier || 1} daily limit of N${daily.toLocaleString("en-NG")} reached.`;
  return "";
}
function move(sender, receiver, amount, extra = {}) {
  sender.balance = round(sender.balance - amount);
  receiver.balance = round(receiver.balance + amount);
  const tx = entry(sender, "Demo transfer", amount, "debit", { recipient: receiver.accountNumber, ...extra });
  entry(receiver, "Received demo transfer", amount, "credit", { from: sender.accountNumber, fromName: sender.name });
  return tx;
}
// Scheduled payments that are due run whenever anyone uses the app.
function runSchedules(s) {
  for (const u of Object.values(s.users)) {
    for (const p of u.schedules || []) {
      if (p.next > Date.now()) continue;
      while (p.next <= Date.now()) p.next += (p.every === "week" ? 7 : 30) * DAY;
      const friend = byNumber(s, p.to);
      if (!friend || u.blocked || p.amount > u.balance || overLimit(u, p.amount)) { p.last = "skipped"; continue; }
      move(u, friend, p.amount);
      p.last = "paid";
    }
  }
}

// ---------- What one user is allowed to see ----------
function publicPerson(u) {
  return { name: u.name, phone: u.accountNumber, accountNumber: u.accountNumber, photo: u.photo || "" };
}
function snapshot(s, u) {
  const { password, pin, device, ...me } = u;
  const requests = s.requests.filter(r => r.from === u.accountNumber || r.to === u.accountNumber).slice(-30);
  const numbers = new Set([
    ...requests.flatMap(r => [r.from, r.to]),
    ...(u.schedules || []).map(p => p.to),
    ...u.history.map(t => t.details.recipient).filter(Boolean),
  ]);
  numbers.delete(u.accountNumber);
  const me_ = n => (n === u.accountNumber ? u.phone : n);
  return {
    me,
    requests: requests.map(r => ({ ...r, from: me_(r.from), to: me_(r.to) })),
    people: [...numbers].map(n => byNumber(s, n)).filter(Boolean).map(publicPerson),
    announcement: s.announcement,
  };
}

// ---------- Money ----------
async function rates(s) {
  if (!s.rates || Date.now() - s.rates.time > DAY) {
    try {
      const data = await (await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) })).json();
      if (data.result === "success") {
        const list = {};
        for (const [code, value] of Object.entries(data.rates))
          if (code !== "NGN" && /^[A-Z]{3}$/.test(code) && value > 0) list[code] = data.rates.NGN / value;
        s.rates = { time: Date.now(), list };
      }
    } catch (e) { console.log("Using fixed sample rates", e.message); }
  }
  return { ...FIXED_RATES, ...(s.rates?.list || {}) };
}
async function transact(s, ctx, u, b) {
  need(!u.blocked, "This demo account is blocked by the admin.", 403);
  const key = text(b.key, 64);
  need(key.length >= 8, "Missing request key.");
  const repeat = u.history.find(t => t.key === key);
  if (repeat) return repeat;                       // a retried request is not paid twice
  checkPin(s, ctx, u, b.pin);
  const d = b.details || {}, title = String(b.title);
  let amount = amountOf(b.amount);
  const pay = () => need(amount <= u.balance, "Your demo balance is not enough for this transaction.");
  const limit = () => { const m = overLimit(u, amount); need(!m, m); };
  let tx;
  if (title === "Demo transfer") {
    const friend = byNumber(s, d.recipient);
    need(friend && friend !== u, "No other MubkyPay account with that number.");
    pay(); limit();
    let request = null;
    if (d.requestId) {
      request = s.requests.find(r => r.id === d.requestId && r.to === u.accountNumber && r.status === "pending");
      need(request && request.amount === amount && request.from === friend.accountNumber, "That request was already answered.");
    }
    tx = move(u, friend, amount, { description: text(d.description, 100) });
    if (request) request.status = "paid";
  } else if (title === "Demo wallet top-up") {
    need(amount <= 100000, "Add up to N100,000 of demo money at a time.");
    u.balance = round(u.balance + amount);
    tx = entry(u, title, amount, "credit");
  } else if (PAY.includes(title)) {
    pay(); limit();
    const details = {};
    for (const k of ["recipient", "network", "plan", "billType", "description"]) if (d[k]) details[k] = text(d[k], 100);
    if (title === "Demo bank transfer") {
      need(/^\d{10}$/.test(details.recipient), "Enter 10 made-up digits.");
      details.recipient = "******" + details.recipient.slice(-4);
    }
    u.balance = round(u.balance - amount);
    if (title === "Demo airtime purchase" || title === "Demo data purchase") u.cashback = round((u.cashback || 0) + Math.floor(amount) / 100);
    tx = entry(u, title, amount, "debit", details);
  } else if (title === "Moved to demo savings") {
    pay();
    u.balance = round(u.balance - amount);
    u.savings = round((u.savings || 0) + amount);
    tx = entry(u, title, amount, "debit", { savings: "in" });
  } else if (title === "Moved from demo savings") {
    need(amount <= (u.savings || 0), "You have not saved that much.");
    u.balance = round(u.balance + amount);
    u.savings = round(u.savings - amount);
    tx = entry(u, title, amount, "credit", { savings: "out" });
  } else if (title === "Demo cashback") {
    amount = u.cashback || 0;
    need(amount > 0, "No cashback yet.");
    u.balance = round(u.balance + amount);
    u.cashback = 0;
    tx = entry(u, title, amount, "credit", { redeem: true });
  } else if (title === "Demo loan") {
    need(!u.loan, "Repay your current loan first.");
    need(amount <= 50000, "The demo limit is N50,000.");
    u.balance = round(u.balance + amount);
    u.loan = round(amount * 1.05);
    tx = entry(u, title, amount, "credit", { loan: "take" });
  } else if (title === "Demo loan repayment") {
    need(amount <= (u.loan || 0), "That is more than you owe.");
    pay();
    u.balance = round(u.balance - amount);
    u.loan = round(u.loan - amount);
    tx = entry(u, title, amount, "debit", { loan: "repay" });
  } else if (d.code && d.fx) {
    const code = String(d.code), rate = (await rates(s))[code];
    need(rate, "Choose a currency.");
    u.fx ||= {};
    const held = u.fx[code] || 0;
    if (d.fx > 0) {                                 // buy: amount is naira
      pay();
      const units = Math.floor(amount / rate * 100) / 100;
      need(units > 0, "Amount is too small.");
      u.balance = round(u.balance - amount);
      u.fx[code] = round(held + units);
      tx = entry(u, `Bought ${units} ${code} (demo)`, amount, "debit", { code, fx: units });
    } else {                                        // sell: d.fx is minus the currency units
      const units = amountOf(-d.fx);
      need(units <= held, "You do not have that much " + code + ".");
      const naira = Math.floor(units * rate * 100) / 100;
      u.balance = round(u.balance + naira);
      u.fx[code] = round(held - units);
      tx = entry(u, `Sold ${units} ${code} (demo)`, naira, "credit", { code, fx: -units });
    }
  } else need(false, "Unknown transaction.");
  tx.key = key;
  return tx;
}

// ---------- Actions ----------
const actions = {
  register(s, ctx, b) {
    const name = text(b.name, 40).trim(), phone = String(b.phone || ""), username = String(b.username || "").trim().toLowerCase();
    need(name.length >= 2, "Enter your name.");
    need(/^\+?\d{7,15}$/.test(phone), "Enter a valid demo phone number.");
    need(/^[a-z0-9_.]{3,20}$/.test(username), "Username: 3 to 20 letters, numbers, _ or .");
    need(typeof b.password === "string" && b.password.length >= 8 && b.password.length <= 100, "Password needs at least 8 characters.");
    need(/^\d{4}$/.test(b.pin), "Your demo PIN must be four digits.");
    need(Object.keys(s.users).length < 200, "This demo is full.", 403);
    need(!s.users[phone], "That phone number already has a demo account.", 409);
    need(!Object.values(s.users).some(u => u.username === username), "That username is already taken.", 409);
    const friend = b.referral ? byNumber(s, String(b.referral).trim()) : null;
    need(!b.referral || friend, "Referral code not found.");
    let accountNumber;
    do accountNumber = "58" + String(randomInt(100000000)).padStart(8, "0"); while (byNumber(s, accountNumber));
    const u = s.users[phone] = { name, phone, username, password: hash(b.password), pin: hash(b.pin), accountNumber, balance: 125000, history: [] };
    if (friend && (friend.referrals || 0) < 10) {
      friend.referrals = (friend.referrals || 0) + 1;
      for (const x of [friend, u]) x.cashback = round((x.cashback || 0) + 500);
    }
    return { token: newSession(s, phone), ...snapshot(s, u) };
  },
  login(s, ctx, b) {
    const who = String(b.identity || "").trim().toLowerCase();
    const u = Object.values(s.users).find(x => x.phone === who || x.username === who);
    guard(s, ctx, "login:" + (u ? u.phone : who.slice(0, 30)), () => !!u && verify(b.password, u.password), "Login details not recognised.", u);
    return { token: newSession(s, u.phone), ...snapshot(s, u) };
  },
  // Fingerprint: the phone unlocks a random device key that was saved after a password login.
  deviceLogin(s, ctx, b) {
    const u = Object.values(s.users).find(x => x.phone === b.phone);
    need(u && u.device && u.device === sha(b.device), "Fingerprint login has expired. Use your password.", 403);
    return { token: newSession(s, u.phone), ...snapshot(s, u) };
  },
  sync(s, ctx, b) { return snapshot(s, alive(s, ctx, b.token)); },
  logout(s, ctx, b) { delete s.sessions[sha(b.token)]; return {}; },
  lookup(s, ctx, b) {
    const u = alive(s, ctx, b.token), found = byNumber(s, b.account);
    return { person: found && found !== u ? publicPerson(found) : null };
  },
  async tx(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    const tx = await transact(s, ctx, u, b);
    return { tx, ...snapshot(s, u) };
  },
  save(s, ctx, b) {
    const u = alive(s, ctx, b.token), p = b.patch || {};
    if ("frozen" in p) u.frozen = !!p.frozen;
    if (p.goal) u.goal = { name: text(p.goal.name, 40), target: amountOf(p.goal.target) };
    if ("photo" in p) {
      need(!p.photo || (String(p.photo).length < 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/]+=*$/.test(p.photo)), "That picture is not allowed.");
      u.photo = p.photo || "";
    }
    if (Array.isArray(p.beneficiaries))
      u.beneficiaries = p.beneficiaries.slice(0, 20).map(x => ({ type: x.type === "bank" ? "bank" : "transfer",
        account: text(x.account, 12), bank: text(x.bank, 50), name: text(x.name, 50) }));
    return snapshot(s, u);
  },
  secret(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    if (b.what === "pin") {
      need(/^\d{4}$/.test(b.next), "PIN must be 4 digits.");
      checkPin(s, ctx, u, b.old);
      u.pin = hash(b.next);
    } else {
      need(typeof b.next === "string" && b.next.length >= 8 && b.next.length <= 100, "Password needs 8+ characters.");
      guard(s, ctx, "login:" + u.phone, () => verify(b.old, u.password), "Current password is incorrect.", u);
      u.password = hash(b.next);
      delete u.device; delete u.fingerprint;
    }
    return snapshot(s, u);
  },
  fingerprint(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    if (!b.credential) { delete u.device; delete u.fingerprint; return snapshot(s, u); }
    const device = randomBytes(32).toString("hex");
    u.device = sha(device);
    u.fingerprint = text(b.credential, 400);
    return { device, ...snapshot(s, u) };
  },
  request(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    need(!u.blocked, "This demo account is blocked by the admin.", 403);
    const numbers = [...new Set((b.numbers || []).map(String))];
    need(numbers.length >= 1 && numbers.length <= 5, "Enter 1 to 5 friends.");
    const amount = amountOf(b.amount);
    need(amount >= 1 && amount <= 200000, "Request N1 to N200,000.");
    need(s.requests.filter(r => r.from === u.accountNumber && r.status === "pending").length + numbers.length <= 10, "Too many pending requests.", 429);
    for (const n of numbers) {
      const friend = byNumber(s, n);
      need(friend && friend !== u, "No other MPay account with number " + n.slice(0, 12) + ".");
      s.requests.push({ id: "R" + newId(), from: u.accountNumber, to: friend.accountNumber, amount, status: "pending" });
    }
    s.requests = s.requests.slice(-500);
    return snapshot(s, u);
  },
  decline(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    const r = s.requests.find(x => x.id === b.id && x.to === u.accountNumber && x.status === "pending");
    need(r, "Request not found.");
    r.status = "declined";
    return snapshot(s, u);
  },
  schedule(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    u.schedules ||= [];
    if (b.remove !== undefined) u.schedules = u.schedules.filter(p => p.id !== b.remove);
    else {
      need(!u.blocked, "This demo account is blocked by the admin.", 403);
      checkPin(s, ctx, u, b.pin);
      const friend = byNumber(s, b.to);
      need(friend && friend !== u, "No other MPay account with that number.");
      need(u.schedules.length < 5, "You can have up to 5 scheduled payments.");
      need(b.every === "week" || b.every === "month", "Choose weekly or monthly.");
      u.schedules.push({ id: newId(), to: friend.accountNumber, amount: amountOf(b.amount), every: b.every,
        next: Date.now() + (b.every === "week" ? 7 : 30) * DAY, last: "" });
    }
    return snapshot(s, u);
  },
  message(s, ctx, b) {
    const u = alive(s, ctx, b.token);
    need(String(b.text || "").trim(), "Write a message.");
    u.messages = [...(u.messages || []), { from: "user", text: text(b.text, 500) }].slice(-50);
    return snapshot(s, u);
  },

  // ---- Admin. Name and password are Supabase secrets, never in the website. ----
  adminLogin(s, ctx, b) {
    // Two admins: ADMIN_NAME/ADMIN_PASSWORD and ADMIN2_NAME/ADMIN2_PASSWORD.
    const admins = ["ADMIN", "ADMIN2"].map(p => [Deno.env.get(p + "_NAME"), Deno.env.get(p + "_PASSWORD")])
      .filter(([name, password]) => name && password && password.length >= 10);
    need(admins.length, "Admin is off. Add ADMIN_NAME and ADMIN_PASSWORD (10+ characters) in Supabase secrets.", 403);
    const given = String(b.name).trim().toLowerCase();
    guard(s, ctx, "admin:" + given.slice(0, 30), () => admins.some(([name, password]) =>
      sha(JSON.stringify([given, b.password])) === sha(JSON.stringify([name.trim().toLowerCase(), password]))), "Wrong name or password.");
    const token = randomBytes(32).toString("hex");
    for (const [k, expires] of Object.entries(s.admins)) if (expires < Date.now()) delete s.admins[k];
    s.admins[sha(token)] = Date.now() + 30 * 60000;
    return { token };
  },
  admin(s, ctx, b) {
    need(s.admins[sha(b.token)] > Date.now(), "Admin login needed.", 401);
    if (b.do === "announce") s.announcement = text(b.text, 300).trim();
    else if (b.do) {
      const u = Object.values(s.users).find(x => x.phone === b.phone);
      need(u, "User not found.", 404);
      const value = String(b.value ?? "").trim();
      if (b.do === "block") u.blocked = !u.blocked;
      else if (b.do === "credit") { u.balance = round(u.balance + 1000); entry(u, "Demo admin credit", 1000, "credit"); }
      else if (b.do === "name") { need(value.length >= 2 && value.length <= 40, "Name: 2 to 40 letters."); u.name = value; }
      else if (b.do === "username") {
        need(/^[a-z0-9_.]{3,20}$/.test(value.toLowerCase()) && !Object.values(s.users).some(x => x !== u && x.username === value.toLowerCase()), "That username is not allowed.");
        u.username = value.toLowerCase();
      }
      else if (b.do === "password" || b.do === "pin") {
        need(b.do === "pin" ? /^\d{4}$/.test(value) : value.length >= 8, "That value is not allowed.");
        u[b.do] = hash(value);
        delete s.attempts["pin:" + u.phone]; delete s.attempts["login:" + u.phone];
        delete u.device; delete u.fingerprint;
        for (const [k, v] of Object.entries(s.sessions)) if (v.phone === u.phone) delete s.sessions[k];
      }
      else if (b.do === "photo") u.photo = "";
      else if (b.do === "fingerprint") { delete u.device; delete u.fingerprint; }
      else if (b.do === "tier") u.tier = { 1: 2, 2: 3, 3: 5 }[u.tier || 1] || 1;
      else if (b.do === "reply") { need(value, "Write a reply."); u.messages = [...(u.messages || []), { from: "admin", text: value.slice(0, 500) }].slice(-50); }
      else if (b.do === "delete") {
        delete s.users[u.phone];
        for (const [k, v] of Object.entries(s.sessions)) if (v.phone === u.phone) delete s.sessions[k];
        s.requests = s.requests.filter(r => r.from !== u.accountNumber && r.to !== u.accountNumber);
      }
      else need(false, "Unknown action.");
    }
    return { announcement: s.announcement, users: Object.values(s.users).map(({ password, pin, device, ...u }) => u) };
  },
};

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: HEADERS });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEADERS });
  try {
    need(req.method === "POST", "Not found.", 404);
    const raw = await req.text();
    need(raw.length < 60000, "Request too large.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { throw new Fail("Bad request."); }
    need(body && Object.hasOwn(actions, body.action), "Bad request.");
    for (let attempt = 0; attempt < 8; attempt++) {
      const [row] = await db("mubky_state?id=eq.1&select=version,data");
      need(row, "Run 1-database.sql first.", 500);
      const s = { users: {}, sessions: {}, attempts: {}, admins: {}, requests: [], announcement: "", ...row.data };
      const before = JSON.stringify(s);
      const ctx = { keep: false };
      let result, failure;
      try {
        runSchedules(s);
        result = await actions[body.action](s, ctx, body);
      } catch (e) {
        if (!(e instanceof Fail) || !ctx.keep) throw e;
        failure = e;
      }
      if (JSON.stringify(s) !== before) {
        const saved = await db(`mubky_state?id=eq.1&version=eq.${row.version}`,
          { method: "PATCH", body: JSON.stringify({ version: row.version + 1, data: s }) });
        if (!saved.length) {                        // someone else saved first: start again
          await new Promise(r => setTimeout(r, 30 + randomInt(120)));
          continue;
        }
      }
      if (failure) throw failure;
      return reply(200, result);
    }
    throw new Fail("Busy. Try again.", 503);
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return reply(e instanceof Fail ? e.status : 500, { error: e instanceof Fail ? e.message : "Server error." });
  }
});
