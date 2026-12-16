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
    ".au-card{position:relative;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;width:min(420px,100%);display:grid;gap:12px}",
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
    var wrap = el("div", "au-modal");
    var card = el("div", "au-card");
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    var msg = el("div", "au-msg");
    msg.style.display = "none";

    function say(text, ok) { msg.style.display = "block"; msg.className = "au-msg" + (ok ? " ok" : " err"); msg.textContent = text; }
    function clearMsg() { msg.style.display = "none"; msg.textContent = ""; }

    function head(title, sub) {
      card.innerHTML = '<button class="au-x" type="button" aria-label="close">×</button>' +
        "<h3>" + title + "</h3>" + (sub ? '<p class="h">' + sub + "</p>" : "");
      card.querySelector(".au-x").onclick = function () { wrap.remove(); };
      card.appendChild(msg);
    }

    /* ---- step 1: the three choices ---- */
    function choose() {
      clearMsg();
      head(T("حسابك في أدواتي", "Your Adawat account"),
        T("اختار اللي يناسبك — مفيش أي إجبار على التسجيل.", "Pick what suits you — nothing forces you to sign up."));
      var g1 = el("button", "au-btn p", "🔑 " + T("تسجيل دخول", "Sign in"));
      var g2 = el("button", "au-btn", "✨ " + T("إنشاء حساب جديد", "Create an account"));
      var g3 = el("button", "au-btn g");
      g3.style.flexDirection = "column";
      g3.style.gap = "2px";
      g3.style.alignItems = "flex-start";
      g3.innerHTML = '<span style="font-weight:700">👋 ' + T("المتابعة كضيف", "Continue as guest") + '</span>' +
        '<span style="font-size:12px;color:var(--muted);font-weight:400">' + T("كل الأدوات شغالة من غير حساب", "Every tool works without an account") + "</span>";
      [g1, g2, g3].forEach(function (b) { b.type = "button"; b.style.width = "100%"; card.appendChild(b); });
      g1.onclick = function () { form("in"); };
      g2.onclick = function () { form("up"); };
      g3.onclick = function () { wrap.remove(); };
    }

    /* ---- step 2: the form ---- */
    function form(mode) {
      clearMsg();
      var isUp = mode === "up";
      head(isUp ? T("إنشاء حساب", "Create an account") : T("تسجيل الدخول", "Sign in"),
        isUp ? T("الإيميل وكلمة سر بس — وبعدها سجل الأدوات والمفضلة يفضلوا معاك على أي جهاز.", "Just an email and a password — your history and favourites then follow you to any device.")
             : T("ادخل بياناتك عشان ترجع لسجل الأدوات والمفضلة.", "Enter your details to get your history and favourites back."));
      var em = el("input"); em.type = "email"; em.placeholder = T("الإيميل", "Email"); em.autocomplete = "email";
      var pw = el("input"); pw.type = "password"; pw.placeholder = T("كلمة السر", "Password");
      pw.autocomplete = isUp ? "new-password" : "current-password";
      card.appendChild(em); card.appendChild(pw);
      var row = el("div", "au-row");
      var go = el("button", "au-btn p", isUp ? T("اعمل الحساب", "Create account") : T("دخول", "Sign in"));
      go.type = "button"; row.appendChild(go); card.appendChild(row);
      var row2 = el("div", "au-row");
      var gg = el("button", "au-btn g", "🔵 " + T("الدخول بجوجل", "Continue with Google"));
      gg.type = "button"; row2.appendChild(gg); card.appendChild(row2);
      var foot = el("div", "au-row");
      foot.style.justifyContent = "space-between";
      var back = el("button", "au-link", "← " + T("رجوع", "Back"));
      back.type = "button"; foot.appendChild(back);
      if (!isUp) {
        var rst = el("button", "au-link", T("نسيت كلمة السر؟", "Forgot password?"));
        rst.type = "button"; foot.appendChild(rst);
        rst.onclick = async function () {
          if (!em.value.trim()) return say(T("اكتب الإيميل الأول.", "Enter your email first."));
          try { await A.reset(em.value.trim()); say(T("بعتنا رابط تغيير كلمة السر على الإيميل.", "Password reset link sent."), true); }
          catch (e) { say(A.errMsg(e)); }
        };
      }
      card.appendChild(foot);
      back.onclick = choose;
      function busy(b) { go.disabled = b; gg.disabled = b; }
      go.onclick = async function () {
        if (!em.value.trim() || !pw.value) return say(T("اكتب الإيميل وكلمة السر.", "Enter email and password."));
        busy(true); say(T("شوية…", "One moment…"), true);
        try {
          if (isUp) await A.signUp(em.value.trim(), pw.value, "");
          else await A.signIn(em.value.trim(), pw.value);
          await afterLogin(); wrap.remove();
        } catch (e) { say(A.errMsg(e)); } finally { busy(false); }
      };
      gg.onclick = async function () {
        busy(true); say(T("بفتح نافذة جوجل…", "Opening Google…"), true);
        try { await A.google(); await afterLogin(); wrap.remove(); }
        catch (e) { say(A.errMsg(e)); } finally { busy(false); }
      };
      setTimeout(function () { em.focus(); }, 50);
    }

    wrap.addEventListener("click", function (e) { if (e.target === wrap) wrap.remove(); });
    choose();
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
