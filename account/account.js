(function () {
  "use strict";
  var A = window.AdawatAuth, $ = function (s) { return document.querySelector(s); };
  var EN = document.documentElement.lang === "en";
  function T(a, b) { return EN ? b : a; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function fmtSize(b) { if (!b) return ""; var u = ["B", "KB", "MB"], i = 0; while (b >= 1024 && i < 2) { b /= 1024; i++; } return b.toFixed(i ? 1 : 0) + " " + u[i]; }
  function say(m, ok) { var s = $("#acMsg"); s.classList.remove("hidden"); s.className = "status " + (ok ? "ok" : "err"); s.textContent = m; }

  $("#goSignin").onclick = function () { if (window.AdawatUI) window.AdawatUI.open(); };

  function paint(u) {
    $("#guest").classList.toggle("hidden", !!u);
    $("#signed").classList.toggle("hidden", !u);
    if (!u) return;
    $("#acName").value = u.displayName || "";
    $("#acEmail").textContent = u.email + (u.emailVerified ? " ✓" : "");
    loadHist();
  }
  async function loadHist() {
    var box = $("#acHist");
    box.innerHTML = '<p class="hint">' + T("بجيب السجل…", "Loading…") + "</p>";
    var h = await A.history();
    if (!h.length) { box.innerHTML = '<p class="hint">' + T("مفيش ملفات في السجل لسه.", "No files in the history yet.") + "</p>"; return; }
    var t = '<table class="mini"><tr><th>' + T("الملف", "File") + "</th><th>" + T("الأداة", "Tool") + "</th><th>" + T("الحجم", "Size") + "</th><th>" + T("الوقت", "When") + "</th></tr>";
    h.slice(0, 60).forEach(function (r) {
      t += "<tr><td>" + esc(r.n) + "</td><td>" + esc(r.t || "") + "</td><td>" + fmtSize(r.s) + "</td><td>" + new Date(r.ts).toLocaleString(EN ? "en-GB" : "ar-EG") + "</td></tr>";
    });
    box.innerHTML = t + "</table>";
  }

  $("#acSave").onclick = async function () {
    try { await A.rename($("#acName").value.trim()); say(T("الاسم اتحفظ.", "Name saved."), true); }
    catch (e) { say(A.errMsg(e)); }
  };
  $("#acOut").onclick = async function () { await A.signOut(); location.href = "../tools/"; };
  $("#acClear").onclick = async function () {
    if (!confirm(T("متأكد إنك عايز تمسح السجل؟", "Clear the whole history?"))) return;
    await A.clearHistory(); say(T("السجل اتمسح.", "History cleared."), true); loadHist();
  };
  $("#acDelete").onclick = async function () {
    if (!confirm(T("ده هيمسح الحساب وكل السجل نهائيًا. متأكد؟", "This deletes the account and all its history for good. Sure?"))) return;
    try { await A.deleteAccount(); alert(T("الحساب اتمسح.", "Account deleted.")); location.href = "../tools/"; }
    catch (e) { say(A.errMsg(e)); }
  };

  A.init().then(function () { A.onChange(paint); }).catch(function () {});
})();
