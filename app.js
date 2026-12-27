
const STORAGE_KEY = "mubkypay_v2_demo_users";

let currentUser = null;

function getUsers() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveUsers(users) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

function showMessage(message) {
  document.getElementById("authMessage").textContent = message;
}

function showWallet() {
  document.getElementById("auth").hidden = true;
  document.getElementById("wallet").hidden = false;
  document.getElementById("displayName").textContent = currentUser.name;
  updateWallet();
}

function updateWallet() {
  document.getElementById("balance").textContent =
    "₦" + currentUser.balance.toLocaleString("en-NG", {
      minimumFractionDigits: 2
    });

  const list = document.getElementById("transactions");
  list.replaceChildren();

  if (!currentUser.transactions.length) {
    const item = document.createElement("li");
    item.textContent = "No demo activity yet.";
    list.appendChild(item);
    return;
  }

  currentUser.transactions.forEach(transaction => {
    const item = document.createElement("li");
    item.textContent =
      `${transaction.title} — ₦${transaction.amount.toLocaleString("en-NG")} (${transaction.date})`;
    list.appendChild(item);
  });
}

document.getElementById("registerForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const username = document.getElementById("username").value.trim().toLowerCase();
  const email = document.getElementById("email").value.trim().toLowerCase();
  const password = document.getElementById("password").value;

  const users = getUsers();

  if (users.some(user => user.email === email || user.username === username)) {
    showMessage("That email or username is already registered.");
    return;
  }

  const user = {
    id: crypto.randomUUID(),
    name,
    username,
    email,
    balance: 0,
    transactions: []
  };

  users.push(user);
  saveUsers(users);

  showMessage("Demo account created. You can now sign in.");
  event.target.reset();
});

document.getElementById("loginForm").addEventListener("submit", event => {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim().toLowerCase();
  const password = document.getElementById("loginPassword").value;

  // This local-only prototype does not authenticate passwords.
  // Use the Supabase Auth integration before real account use.
  const user = getUsers().find(account => account.email === email);

  if (!user) {
    showMessage("Demo account not found. Create an account first.");
    return;
  }

  currentUser = user;
  showWallet();
  event.target.reset();
});

document.getElementById("creditForm").addEventListener("submit", event => {
  event.preventDefault();

  const amount = Number(document.getElementById("creditAmount").value);

  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000) {
    return;
  }

  currentUser.balance += amount;

  currentUser.transactions.unshift({
    title: "Simulated demo credit",
    amount,
    date: new Date().toLocaleString()
  });

  const users = getUsers();
  const index = users.findIndex(user => user.id === currentUser.id);
  users[index] = currentUser;
  saveUsers(users);

  updateWallet();
  event.target.reset();
});

document.getElementById("logoutButton").addEventListener("click", () => {
  currentUser = null;
  document.getElementById("wallet").hidden = true;
  document.getElementById("auth").hidden = false;
  showMessage("You have signed out.");
});
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => {
        console.error("Service worker registration failed:", error);
      });
  });
}
