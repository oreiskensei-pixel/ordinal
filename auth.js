"use strict";
/* Shared by the app (index.html) and the admin page: project address, demo switch and the sign-in card. */

// Public address and publishable key: made to sit in the browser. The data is guarded by row level security (supabase/schema.sql).
const ORD_SB = { url: "https://dnwdymqfqrzhezkwfsxl.supabase.co", key: "sb_publishable_77iNa7pBvQ1MXMef9-w1oQ_VKW8f2lb" };
// Sample data without sign-in, only on this computer (demo.html, deck recordings): add ?demo to a localhost address.
const ORD_DEMO = new URLSearchParams(location.search).has("demo") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const ORD_COMPANIES = ["AOF 1st Coy"];
const ORD_PLATOONS = [["1", "Platoon 1"], ["2", "Platoon 2"], ["3", "Platoon 3"], ["4", "Platoon 4"], ["5", "Platoon 5"], ["Taskforce", "Taskforce"]]; // [stored value, label]
const ordUnit = p => p.company + " · " + (ORD_PLATOONS.find(x => x[0] === p.platoon) || [, p.platoon])[1]; // plain text: escape before putting in HTML

/* Full-screen sign-in / create-account card. recruit: true asks for name, company and platoon on sign-up. Reloads once signed in. */
function ordAuthScreen(sb, { sub, recruit }) {
  const e = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const opt = a => a.map(v => Array.isArray(v) ? `<option value="${e(v[0])}">${e(v[1])}</option>` : `<option>${e(v)}</option>`).join("");
  const el = document.createElement("div");
  el.className = "auth";
  el.innerHTML = `<form class="card auth-card" novalidate>
    <div class="brand"><span class="brand-mark">O</span><span class="brand-name">Ordinal</span></div>
    <h1 class="auth-title">Sign in</h1><p class="muted small">${sub}</p>
    ${recruit ? `<div class="auth-new" hidden>
      <label>Name<input class="field" name="name" maxlength="40" autocomplete="name"></label>
      <div class="auth-2"><label>Company<select class="field" name="company">${opt(ORD_COMPANIES)}</select></label>
      <label>Platoon<select class="field" name="platoon"><option value="" selected disabled>Choose your platoon</option>${opt(ORD_PLATOONS)}</select></label></div>
      <label>Section (optional)<input class="field" name="section" maxlength="40" placeholder="Type your section name" autocomplete="off"></label>
      <label class="auth-check"><input type="checkbox" name="share"><span>Share my check-in numbers (mood, stress, energy) with welfare staff. Never my journal, Ask or Vent text. You can change this in Settings.</span></label></div>` : ""}
    <label>Email<input class="field" name="email" type="email" autocomplete="email" required></label>
    <label>Password<input class="field" name="password" type="password" autocomplete="current-password" required></label>
    <p class="auth-err" role="alert"></p>
    <button class="btn" type="submit">Sign in</button>
    <button class="btn quiet sm" type="button" data-swap>New here? Create an account</button>
  </form>`;
  document.body.appendChild(el);
  const f = el.querySelector("form"), err = el.querySelector(".auth-err"), go = f.querySelector("[type=submit]"), swap = f.querySelector("[data-swap]");
  let signup = false;
  swap.onclick = () => {
    signup = !signup; err.textContent = "";
    el.querySelector(".auth-title").textContent = go.textContent = signup ? "Create account" : "Sign in";
    swap.textContent = signup ? "Have an account? Sign in" : "New here? Create an account";
    f.password.autocomplete = signup ? "new-password" : "current-password";
    const n = el.querySelector(".auth-new"); if (n) n.hidden = !signup;
  };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const email = f.email.value.trim(), password = f.password.value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = "Enter a valid email address."; return; }
    if (password.length < 8) { err.textContent = "Password must be at least 8 characters."; return; }
    if (signup && recruit && !f.name.value.trim()) { err.textContent = "Enter your name."; return; }
    if (signup && recruit && !f.platoon.value) { err.textContent = "Choose your platoon."; return; }
    if (signup && recruit && !f.share.checked) { err.textContent = "Tick the box to share your check-in numbers. It is needed to create an account."; return; }
    go.disabled = true; err.textContent = "";
    const r = signup
      ? await sb.auth.signUp({ email, password, options: { data: recruit ? { name: f.name.value.trim(), company: f.company.value, platoon: f.platoon.value, section: f.section.value.trim(), share: f.share.checked } : {} } })
      : await sb.auth.signInWithPassword({ email, password });
    go.disabled = false;
    if (r.error) { err.textContent = /fetch/i.test(r.error.message) ? "No connection. Try again when you are online." : r.error.message; return; }
    if (!r.data.session) { err.textContent = "Account created. Check your email to confirm it, then sign in."; return; }
    location.reload();
  };
  f.email.focus();
}

