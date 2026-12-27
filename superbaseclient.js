// Talks to the "mubky" function on Supabase. The server decides every balance, PIN and limit.
async function api(action, data = {}) {
  if (!window.MUBKY_SUPABASE_URL) throw new Error("Put your Supabase URL in superbase-config.js first.");
  let res, body;
  try {
    res = await fetch(window.MUBKY_SUPABASE_URL.replace(/\/+$/, "") + "/functions/v1/mubky", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...data })
    });
    body = await res.json();
  } catch { throw new Error("No connection. Check your internet."); }
  if (!res.ok) throw Object.assign(new Error(body.error || body.message || "Server error."), { status: res.status });
  return body;
}
