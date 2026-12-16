/* أدواتي — واجهة الحساب: زرار في الهيدر + نافذة تسجيل الدخول. */
(function () {
  "use strict";
  var EN = document.documentElement.lang === "en";
  function T(ar, en) { return EN ? en : ar; }
  var A = window.AdawatAuth;

  function el(t, c, h) { var n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }

  var css = document.createElement("style");
  css.textContent = [
    ".au-pill{display:inline-flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);color:var(--ink);border-radius:999px;padding:8px 14px;font:inherit;font-size:13.5px;cursor:pointer;min-height:40px}",
    ".au-pill:hover{border-color:var(--brand)}",
    ".au-pill b{color:var(--brand);font-weight:700}",
    ".au-modal{position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:16px;z-index:99}",
    ".au-card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;width:min(420px,100%);display:grid;gap:12px}",
    ".au-card h3{margin:0;font-size:18px}",
    ".au-card p.h{margin:0;color:var(--muted);font-size:13px}",
    ".au-card input{background:var(--bg-2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font:inherit;font-size:15px;min-height:46px;width:100%}",
    ".au-row{display:flex;gap:8px;flex-wrap:wrap}",
    ".au-btn{flex:1;background:var(--card-2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font:inherit;font-weight:600;font-size:14.5px;cursor:pointer;min-height:46px}",
    ".au-btn.p{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}",
    ".au-btn.g{display:flex;align-items:center;justify-content:center;gap:8px}",
    ".au-link{background:none;border:0;color:var(--muted);font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;padding:6px 0}",
    ".au-msg{font-size:13px;border-radius:10px;padding:9px 12px;background:var(--bg-2);border:1px solid var(--line)}",
    ".au-msg.ok{border-color:rgba(31,169,160,.5);color:var(--brand)}",
    ".au-msg.err{border-color:rgba(255,123,114,.5);color:#ffd9d5}",
    ".au-x{position:absolute;top:14px;inset-inline-end:16px;background:none;border:0;color:var(--muted);font-size:22px;cursor:pointer}",
    ".au-wrap{position:relative}"
  ].join("");
  document.head.appendChild(css);

  var slot = document.getElementById("authSlot");
  if (!slot) return;

  var pill = el("button", "au-pill");
  pill.type = "button";
  slot.appendChild(pill);

  function paint() {
    var u = A.user();
    pill.innerHTML = u
      ? '<span>👤 ' + esc(u.displayName || u.email || "") + "</span>"
      : '<span>👋 ' + T("ضيف", "Guest") + "</span><b>" + T("سجّل دخول", "Sign in") + "</b>";
    pill.onclick = function () { if (A.user()) location.href = "/account/"; else openModal(); };
  }

  function openModal() {
    var wrap = el("div", "au-modal au-wrap");
    var card = el("div", "au-card");
    card.innerHTML =
      '<button class="au-x" type="button" aria-label="close">×</button>' +
      "<h3>" + T("سجّل دخول أو اعمل حساب", "Sign in or create an account") + "</h3>" +
      '<p class="h">' + T("الحساب بيحفظ سجل الأدوات والمفضلة على كل أجهزتك. وكل الأدوات شغالة من غير حساب زي ما هي.", "An account keeps your tool history and favourites on every device. Every tool still works without one.") + "</p>" +
      '<input id="auEmail" type="email" placeholder="' + T("الإيميل", "Email") + '" autocomplete="email">' +
      '<input id="auPass" type="password" placeholder="' + T("كلمة السر", "Password") + '" autocomplete="current-password">' +
      '<div class="au-msg" id="auMsg" style="display:none"></div>' +
      '<div class="au-row"><button class="au-btn p" id="auIn" type="button">' + T("دخول", "Sign in") + '</button>' +
      '<button class="au-btn" id="auUp" type="button">' + T("حساب جديد", "Create account") + "</button></div>" +
      '<div class="au-row"><button class="au-btn g" id="auG" type="button">🔵 ' + T("الدخول بجوجل", "Continue with Google") + "</button></div>" +
      '<div class="au-row" style="justify-content:space-between"><button class="au-link" id="auReset" type="button">' + T("نسيت كلمة السر؟", "Forgot password?") + "</button>" +
      '<button class="au-link" id="auGuest" type="button">' + T("استخدم كضيف", "Use as guest") + "</button></div>";
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    var msg = card.querySelector("#auMsg");
    function say(text, ok) { msg.style.display = "block"; msg.className = "au-msg" + (ok ? " ok" : " err"); msg.textContent = text; }
    function busy(b) { ["auIn", "auUp", "auG"].forEach(function (id) { card.querySelector("#" + id).disabled = b; }); }
    card.querySelector(".au-x").onclick = function () { wrap.remove(); };
    card.querySelector("#auGuest").onclick = function () { wrap.remove(); };
    wrap.addEventListener("click", function (e) { if (e.target === wrap) wrap.remove(); });

    var email = function () { return (card.querySelector("#auEmail").value || "").trim(); };
    var pass = function () { return card.querySelector("#auPass").value || ""; };

    card.querySelector("#auIn").onclick = async function () {
      if (!email() || !pass()) return say(T("اكتب الإيميل وكلمة السر.", "Enter email and password."));
      busy(true); say(T("بسجّل الدخول…", "Signing in…"), true);
      try { await A.signIn(email(), pass()); await afterLogin(); wrap.remove(); }
      catch (e) { say(A.errMsg(e)); } finally { busy(false); }
    };
    card.querySelector("#auUp").onclick = async function () {
      if (!email() || !pass()) return say(T("اكتب الإيميل وكلمة السر (٦ حروف على الأقل).", "Enter email and a password (6+ characters)."));
      busy(true); say(T("بعمل الحساب…", "Creating the account…"), true);
      try { await A.signUp(email(), pass(), ""); await afterLogin(); wrap.remove(); }
      catch (e) { say(A.errMsg(e)); } finally { busy(false); }
    };
    card.querySelector("#auG").onclick = async function () {
      busy(true); say(T("بفتح نافذة جوجل…", "Opening Google…"), true);
      try { await A.google(); await afterLogin(); wrap.remove(); }
      catch (e) { say(A.errMsg(e)); } finally { busy(false); }
    };
    card.querySelector("#auReset").onclick = async function () {
      if (!email()) return say(T("اكتب الإيميل الأول.", "Enter your email first."));
      try { await A.reset(email()); say(T("بعتنا رابط تغيير كلمة السر على الإيميل.", "Password reset link sent."), true); }
      catch (e) { say(A.errMsg(e)); }
    };
    setTimeout(function () { card.querySelector("#auEmail").focus(); }, 50);
  }

  async function afterLogin() {
    try {
      var local = await localHistory();
      await A.mergeLocal(local);
      await A.pullFavsFromCloud();
      await A.saveProfile({});
    } catch (e) {}
    location.reload();
  }
  function localHistory() {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open("adawat-archive", 1);
        r.onsuccess = function () {
          var d = r.result; if (!d.objectStoreNames.contains("files")) return res([]);
          var tx = d.transaction("files", "readonly"), out = [];
          tx.objectStore("files").openCursor(null, "prev").onsuccess = function (e) {
            var c = e.target.result; if (c) { out.push({ n: c.value.name, t: c.value.tool || "", s: c.value.size || 0, ts: c.value.ts || 0 }); c.continue(); } else res(out.slice(0, 100));
          };
        };
        r.onerror = function () { res([]); };
      } catch (e) { res([]); }
    });
  }

  A.init().then(function () { paint(); A.onChange(paint); }).catch(function () { paint(); });
  window.AdawatUI = { open: openModal, paint: paint };
})();
