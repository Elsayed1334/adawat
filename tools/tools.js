/* أدواتي — محرّك الأدوات. كل حاجة بتشتغل جوه المتصفح. */
(function () {
  "use strict";

  var LANG = (function () { try { return localStorage.getItem("adawat.lang") || "ar"; } catch (e) { return "ar"; } })();

  var UI = {
    ar: { tools: "الأدوات", run: "نفّذ", reset: "إعادة", back: "← كل الأدوات", dl: "تحميل", lang: "English",
          working: "جاري التنفيذ…", done: "خلص", files: "الملفات", choose: "اختر ملف", drop: "اسحب الملفات هنا أو اضغط للاختيار",
          none: "لسه مفيش ناتج.", err: "حصل خطأ", page: "صفحة", of: "من", prev: "السابق", next: "التالي", clickPlace: "اضغط على الصفحة عشان تحدد مكان العنصر" },
    en: { tools: "Tools", run: "Run", reset: "Reset", back: "← All tools", dl: "Download", lang: "العربية",
          working: "Working…", done: "Done", files: "Files", choose: "Choose file", drop: "Drop files here or click to choose",
          none: "No output yet.", err: "Something went wrong", page: "Page", of: "of", prev: "Prev", next: "Next", clickPlace: "Tap the page to place the element" }
  };
  function t(k) { return (UI[LANG] && UI[LANG][k]) || UI.ar[k] || k; }
  function L(o) { return o && (o[LANG] != null ? o[LANG] : o.ar) || ""; }

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function fmtSize(b) { if (!b && b !== 0) return ""; var u = ["B", "KB", "MB", "GB"], i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return (i ? b.toFixed(b < 10 ? 1 : 0) : b) + " " + u[i]; }

  var _scripts = {};
  function loadScript(src) {
    if (_scripts[src]) return _scripts[src];
    _scripts[src] = new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error("تعذّر تحميل " + src)); };
      document.head.appendChild(s);
    });
    return _scripts[src];
  }
  function pdfLib() { return loadScript("../vendor/pdf-lib.min.js").then(function () { return window.PDFLib; }); }
  function pdfJs() {
    return loadScript("../vendor/pdf.min.js").then(function () {
      var p = window.pdfjsLib; if (p && p.GlobalWorkerOptions) p.GlobalWorkerOptions.workerSrc = "../vendor/pdf.worker.min.js"; return p;
    });
  }
  function xlsxLib() { return loadScript("../vendor/xlsx.full.min.js").then(function () { return window.XLSX; }); }
  function heicLib() { return loadScript("../vendor/heic2any.min.js").then(function () { return window.heic2any; }); }
  function zipLib() { return loadScript("../vendor/jszip.min.js").then(function () { return window.JSZip; }); }

  function readBytes(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(new Uint8Array(r.result)); }; r.onerror = rej; r.readAsArrayBuffer(f); }); }
  function readDataURL(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(f); }); }
  function readText(f) { return f.text ? f.text() : new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsText(f); }); }
  function download(blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
  }
  function parseRanges(s, max) {
    var out = [];
    (s || "").split(/[,،\s]+/).forEach(function (part) {
      if (!part) return;
      var m = part.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if (m) { var a = +m[1], b = +m[2]; if (a > b) { var x = a; a = b; b = x; } for (var i = a; i <= b; i++) if (i >= 1 && i <= max) out.push(i - 1); }
      else if (/^\d+$/.test(part)) { var n = +part; if (n >= 1 && n <= max) out.push(n - 1); }
    });
    return out;
  }
  function baseName(n) { return String(n || "file").replace(/\.[^.]+$/, ""); }
  function extOf(n) { var m = String(n || "").match(/\.([a-z0-9]+)$/i); return m ? m[1].toLowerCase() : ""; }
  function saveBlob(bytes, name, type) { return new Blob([bytes], { type: type || "application/octet-stream" }); }

  /* ---------- local archive (IndexedDB) ---------- */
  var DB = null;
  function db() {
    if (DB) return DB;
    DB = new Promise(function (res, rej) {
      var r = indexedDB.open("adawat-archive", 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains("files")) {
          var st = d.createObjectStore("files", { keyPath: "id" });
          st.createIndex("ts", "ts");
        }
      };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return DB;
  }
  function archivePut(rec) {
    return db().then(function (d) {
      return new Promise(function (res) {
        var tx = d.transaction("files", "readwrite");
        tx.objectStore("files").put(rec);
        tx.oncomplete = function () { res(); }; tx.onerror = function () { res(); };
      });
    }).catch(function () {});
  }
  function archiveList() {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var out = [], tx = d.transaction("files", "readonly"), st = tx.objectStore("files");
        st.openCursor(null, "prev").onsuccess = function (e) { var c = e.target.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function archiveDelete(id) {
    return db().then(function (d) {
      return new Promise(function (res) { var tx = d.transaction("files", "readwrite"); tx.objectStore("files").delete(id); tx.oncomplete = function () { res(); }; });
    }).catch(function () {});
  }

  /* ---------- registry ---------- */
  var TOOLS = [];
  var GROUPS = [
    { id: "pdf", ico: "📄", n: { ar: "أدوات PDF", en: "PDF tools" } },
    { id: "img", ico: "🖼️", n: { ar: "الصور", en: "Images" } },
    { id: "xl", ico: "📊", n: { ar: "إكسل والبيانات", en: "Excel and data" } },
    { id: "misc", ico: "🔧", n: { ar: "أدوات تانية", en: "More tools" } }
  ];
  function reg(o) { TOOLS.push(o); return o; }
  window.__adawat = { reg: reg, L: L, t: t, get lang() { return LANG; } };

  /* ---------- UI ---------- */
  var current = null;
  var state = { files: [], filesBy: {}, primary: "files", v: {} };

  function favList() { try { return window.AdawatAuth ? window.AdawatAuth.favs() : JSON.parse(localStorage.getItem("adawat.favs.v1") || "[]"); } catch (e) { return []; } }
  function cardFor(tl) {
    var wrap = el("div", "tool-wrap");
    var b = el("button", "tool-card");
    b.type = "button";
    b.innerHTML = '<span class="t-ico">' + (tl.ico || "•") + '</span><span class="t-name">' + esc(L(tl.n)) + "</span>" +
      '<span class="t-desc">' + esc(L(tl.d)) + "</span>" + (tl.beta ? '<span class="t-badge">' + (LANG === "en" ? "beta" : "تجريبي") + "</span>" : "");
    b.addEventListener("click", function () { openTool(tl); });
    var star = el("button", "fav-star");
    star.type = "button";
    star.setAttribute("aria-label", "favourite");
    star.textContent = favList().indexOf(tl.id) >= 0 ? "★" : "☆";
    star.addEventListener("click", function (e) {
      e.stopPropagation();
      if (window.AdawatAuth) window.AdawatAuth.toggleFav(tl.id);
      else { var f = favList(), i = f.indexOf(tl.id); if (i >= 0) f.splice(i, 1); else f.push(tl.id); try { localStorage.setItem("adawat.favs.v1", JSON.stringify(f)); } catch (er) {} }
      renderGrid();
    });
    wrap.appendChild(b); wrap.appendChild(star);
    return wrap;
  }

  function renderGrid() {
    var g = $("#grid"); g.innerHTML = "";
    var favs = favList(), favTools = TOOLS.filter(function (x) { return favs.indexOf(x.id) >= 0; });
    if (favTools.length) {
      var fh = el("h2", "group-h"); fh.innerHTML = '<span class="ico">⭐</span>' + (LANG === "en" ? "Favourites" : "المفضلة");
      g.appendChild(fh);
      var fg = el("div", "grid");
      favTools.forEach(function (tl) { fg.appendChild(cardFor(tl)); });
      g.appendChild(fg);
    }
    GROUPS.forEach(function (grp) {
      var tools = TOOLS.filter(function (x) { return x.g === grp.id; });
      if (!tools.length) return;
      var h = el("h2", "group-h"); h.innerHTML = '<span class="ico">' + grp.ico + "</span>" + esc(L(grp.n)); g.appendChild(h);
      var grid = el("div", "grid");
      tools.forEach(function (tl) { grid.appendChild(cardFor(tl)); });
      g.appendChild(grid);
    });
  }

  function syncPrimary() { state.files = state.filesBy[state.primary] || []; }
  function fieldEl(f) {
    var wrap = el("div", "field");
    if (f.type !== "files") { var lb = el("label"); lb.htmlFor = "f_" + f.id; lb.textContent = L(f.label); wrap.appendChild(lb); }
    var input;
    if (f.type === "files") {
      var drop = el("div", "file-drop");
      drop.innerHTML = '<strong>' + esc(L(f.label) || t("drop")) + '</strong><small>' + esc(L(f.hint) || "") + "</small>";
      input = el("input"); input.type = "file"; input.multiple = !!f.multiple; input.accept = f.accept || ""; input.className = "hidden"; input.id = "f_" + f.id;
      var list = el("div", "file-list");
      drop.appendChild(input);
      drop.addEventListener("click", function () { input.click(); });
      drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", function () { drop.classList.remove("over"); });
      drop.addEventListener("drop", function (e) {
        e.preventDefault(); drop.classList.remove("over");
        var fs = Array.prototype.slice.call(e.dataTransfer.files || []);
        input.files = null;
        state.filesBy[f.id] = f.multiple ? (state.filesBy[f.id] || []).concat(fs) : fs.slice(0, 1);
        syncPrimary(); paintFiles();
      });
      input.addEventListener("change", function () {
        var fs = Array.prototype.slice.call(input.files || []);
        state.filesBy[f.id] = f.multiple ? (state.filesBy[f.id] || []).concat(fs) : fs.slice(0, 1);
        syncPrimary(); paintFiles(); input.value = "";
      });
      function paintFiles() {
        list.innerHTML = "";
        (state.filesBy[f.id] || []).forEach(function (fl, i) {
          var row = el("div", "file-row");
          row.innerHTML = '<span class="fn">' + esc(fl.name) + '</span><span class="fs">' + fmtSize(fl.size) + "</span>";
          var x = el("button", "back"); x.type = "button"; x.textContent = "✕";
          x.addEventListener("click", function () { state.filesBy[f.id].splice(i, 1); syncPrimary(); paintFiles(); });
          row.appendChild(x); list.appendChild(row);
        });
      }
      wrap.appendChild(drop); wrap.appendChild(list);
      if (f.hint && !L(f.label)) { var h0 = el("span", "hint", esc(L(f.hint))); wrap.appendChild(h0); }
      return wrap;
    }
    if (f.type === "select") {
      input = el("select");
      (f.options || []).forEach(function (o) { var op = el("option", null, esc(L(o.n))); op.value = o.v; input.appendChild(op); });
      if (f.value != null) input.value = f.value;
    } else if (f.type === "textarea") {
      input = el("textarea"); input.value = f.value || "";
    } else if (f.type === "range") {
      input = el("input"); input.type = "range"; input.min = f.min; input.max = f.max; input.step = f.step || 1; input.value = f.value;
      var lab = wrap.querySelector("label");
      var upd = function () { lab.textContent = L(f.label) + ": " + input.value + (f.unit || ""); state.v[f.id] = +input.value; };
      input.addEventListener("input", upd); setTimeout(upd, 0);
    } else if (f.type === "checkbox") {
      input = el("input"); input.type = "checkbox"; input.checked = !!f.value;
    } else {
      input = el("input"); input.type = f.type === "number" ? "number" : (f.type === "password" ? "password" : "text");
      if (f.placeholder) input.placeholder = L(f.placeholder);
      if (f.value != null) input.value = f.value;
      if (f.min != null) input.min = f.min; if (f.max != null) input.max = f.max;
    }
    input.id = "f_" + f.id;
    state.v[f.id] = f.type === "checkbox" ? !!f.value : (f.type === "range" ? +f.value : (f.value != null ? f.value : ""));
    input.addEventListener("input", function () { state.v[f.id] = f.type === "checkbox" ? input.checked : (f.type === "number" || f.type === "range" ? +input.value : input.value); });
    input.addEventListener("change", function () { state.v[f.id] = f.type === "checkbox" ? input.checked : (f.type === "number" || f.type === "range" ? +input.value : input.value); });
    wrap.appendChild(input);
    if (f.hint) { var h = el("span", "hint"); h.textContent = L(f.hint); wrap.appendChild(h); }
    return wrap;
  }

  function setStatus(msg, kind) {
    var s = $("#status");
    if (!msg) { s.classList.add("hidden"); s.textContent = ""; return; }
    s.classList.remove("hidden"); s.className = "status" + (kind ? " " + kind : ""); s.textContent = msg;
  }
  function addOut(blob, name, note) {
    var box = $("#outputs");
    var row = el("div", "out");
    var id = "o_" + Math.random().toString(36).slice(2);
    row.innerHTML = '<div class="oi"><span class="on">' + esc(name) + '</span><span class="os">' + esc(fmtSize(blob.size) + (note ? " · " + note : "")) + '</span></div>';
    var a = el("a", "dl"); a.textContent = t("dl"); a.href = URL.createObjectURL(blob); a.download = name; a.id = id;
    row.appendChild(a); box.appendChild(row);
    var _tool = current ? L(current.n) : "";
    archivePut({ id: id + "_" + Date.now(), name: name, size: blob.size, type: blob.type, blob: blob, ts: Date.now(), tool: _tool });
    try {
      if (window.AdawatAuth && window.AdawatAuth.isSignedIn()) {
        window.AdawatAuth.pushHistory({ n: name, t: _tool, s: blob.size, ts: Date.now() });
      }
    } catch (e) {}
    return a;
  }

  function openTool(tl) {
    current = tl; state.files = []; state.filesBy = {}; state.v = {};
    var ff = (tl.fields || []).filter(function (x) { return x.type === "files"; })[0];
    state.primary = ff ? ff.id : "files";
    $("#grid").classList.add("hidden");
    $("#panel").classList.remove("hidden");
    $("#panelTitle").textContent = L(tl.n);
    $("#panelDesc").textContent = L(tl.d);
    $("#runBtn").textContent = t("run");
    $("#resetBtn").textContent = t("reset");
    var fx = $("#fields"); fx.innerHTML = "";
    (tl.fields || []).forEach(function (f) { fx.appendChild(fieldEl(f)); });
    $("#outputs").innerHTML = "";
    setStatus("");
    var pre = $("#previewBox"); if (pre) pre.remove();
    if (tl.mount) tl.mount(fx, state);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function closeTool() {
    current = null;
    $("#panel").classList.add("hidden");
    $("#grid").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function runTool() {
    if (!current) return;
    var btn = $("#runBtn"); btn.disabled = true; setStatus(t("working"));
    $("#outputs").innerHTML = "";
    var ctx = {
      files: state.files, v: state.v, lang: LANG,
      file: function (id) { return (state.filesBy[id] || [])[0] || null; },
      status: function (m) { setStatus(m); },
      out: function (blob, name, note) { addOut(blob, name, note); },
      error: function (m) { setStatus(m, "err"); }
    };
    Promise.resolve().then(function () { return current.run(ctx); }).then(function (msg) {
      if (msg !== false) setStatus(typeof msg === "string" ? msg : t("done"), "ok");
    }).catch(function (e) {
      setStatus(t("err") + ": " + (e && e.message ? e.message : e), "err");
    }).then(function () { btn.disabled = false; });
  }

  /* ================= PDF ================= */
  async function openPdf(file, password) {
    var lib = await pdfLib();
    var bytes = await readBytes(file);
    var opts = { ignoreEncryption: false };
    if (password) opts.password = password;
    return lib.PDFDocument.load(bytes, opts);
  }

  reg({ id: "merge", g: "pdf", ico: "🧩",
    n: { ar: "دمج PDF", en: "Merge PDF" },
    d: { ar: "اجمع أكتر من ملف PDF في ملف واحد بالترتيب اللي تحبه.", en: "Combine several PDF files into one, in the order you choose." },
    fields: [{ type: "files", id: "files", multiple: true, accept: ".pdf,application/pdf",
      label: { ar: "ملفات PDF (بالترتيب)", en: "PDF files (in order)" }, hint: { ar: "PDF بس", en: "PDF only" } }],
    run: async function (ctx) {
      if (ctx.files.length < 2) throw new Error(LANG === "en" ? "Pick at least two PDF files." : "اختار ملفين PDF على الأقل.");
      var lib = await pdfLib();
      var out = await lib.PDFDocument.create();
      var total = 0;
      for (var i = 0; i < ctx.files.length; i++) {
        ctx.status((LANG === "en" ? "Merging " : "بدمج ") + (i + 1) + "/" + ctx.files.length + "…");
        var src = await openPdf(ctx.files[i]);
        var pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(function (p) { out.addPage(p); });
        total += pages.length;
      }
      var bytes = await out.save();
      ctx.out(saveBlob(bytes, "merged.pdf", "application/pdf"), "merged.pdf", total + " " + t("page"));
      return (LANG === "en" ? "Merged " + total + " pages." : "اتدمج " + total + " صفحة.");
    } });

  reg({ id: "split", g: "pdf", ico: "✂️",
    n: { ar: "تقسيم PDF", en: "Split PDF" },
    d: { ar: "استخرج صفحات معينة، أو قسّم الملف لمجموعات صفحات كل واحدة ملف لوحدها.", en: "Extract pages, or split into several files by page ranges." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "text", id: "range", label: { ar: "الصفحات", en: "Pages" }, placeholder: { ar: "مثال: 1-3,5,8-10", en: "e.g. 1-3,5,8-10" }, hint: { ar: "سيبها فاضية تاخد كل الصفحات", en: "Leave empty for all pages" } },
      { type: "select", id: "mode", label: { ar: "الطريقة", en: "Mode" }, value: "one",
        options: [{ v: "one", n: { ar: "ملف واحد بالصفحات المختارة", en: "One file with the selected pages" } },
                  { v: "each", n: { ar: "ملف لكل مجموعة (ZIP)", en: "A file per range (ZIP)" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib();
      var src = await openPdf(ctx.files[0]);
      var n = src.getPageCount();
      var idx = parseRanges(ctx.v.range, n);
      if (!idx.length) idx = src.getPageIndices();
      if (ctx.v.mode === "each") {
        var Z = await zipLib(), zip = new Z.Zip();
        var chunks = (ctx.v.range || "").split(/[,،]/).filter(Boolean);
        if (!chunks.length) { for (var i = 0; i < n; i++) chunks.push(String(i + 1)); }
        for (var c = 0; c < chunks.length; c++) {
          var ids = parseRanges(chunks[c], n); if (!ids.length) continue;
          var d = await lib.PDFDocument.create(); var ps = await d.copyPages(src, ids); ps.forEach(function (p) { d.addPage(p); });
          zip.file(baseName(ctx.files[0].name) + "-" + (c + 1) + ".pdf", await d.save());
        }
        var blob = await zip.generateAsync({ type: "blob" });
        ctx.out(blob, baseName(ctx.files[0].name) + "-split.zip", "ZIP");
        return (LANG === "en" ? "Split into " + chunks.length + " files." : "اتقسم لـ" + chunks.length + " ملف.");
      }
      var out = await lib.PDFDocument.create();
      var pages = await out.copyPages(src, idx); pages.forEach(function (p) { out.addPage(p); });
      ctx.out(saveBlob(await out.save(), baseName(ctx.files[0].name) + "-pages.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-pages.pdf", idx.length + " " + t("page"));
      return (LANG === "en" ? "Extracted " + idx.length + " pages." : "اتاستخرج " + idx.length + " صفحة.");
    } });

  reg({ id: "rotate", g: "pdf", ico: "🔄",
    n: { ar: "تدوير الصفحات", en: "Rotate pages" },
    d: { ar: "لفّ الصفحات ٩٠ أو ١٨٠ أو ٢٧٠ درجة — لكل الصفحات أو لصفحات معينة.", en: "Turn pages by 90, 180 or 270 degrees, for all or selected pages." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "select", id: "deg", label: { ar: "زاوية التدوير", en: "Rotation" }, value: "90",
        options: [{ v: "90", n: { ar: "٩٠ درجة يمين", en: "90° right" } }, { v: "180", n: { ar: "١٨٠ درجة", en: "180°" } }, { v: "270", n: { ar: "٢٧٠ درجة (٩٠ شمال)", en: "270° (90° left)" } }] },
      { type: "text", id: "range", label: { ar: "الصفحات", en: "Pages" }, placeholder: { ar: "فاضي = كل الصفحات", en: "empty = all pages" } }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib(); var doc = await openPdf(ctx.files[0]);
      var n = doc.getPageCount(); var idx = parseRanges(ctx.v.range, n);
      if (!idx.length) idx = doc.getPageIndices();
      idx.forEach(function (i) {
        var p = doc.getPage(i); var cur = p.getRotation().angle || 0;
        p.setRotation(lib.degrees((cur + (+ctx.v.deg) + 360) % 360));
      });
      ctx.out(saveBlob(await doc.save(), baseName(ctx.files[0].name) + "-rotated.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-rotated.pdf", idx.length + " " + t("page"));
      return (LANG === "en" ? "Rotated " + idx.length + " pages." : "اتلفّت " + idx.length + " صفحة.");
    } });

  reg({ id: "order", g: "pdf", ico: "🔢",
    n: { ar: "ترتيب الصفحات", en: "Reorder pages" },
    d: { ar: "اكتب ترتيب الصفحات اللي عايزه — مثال: 3,1,2 يعني الصفحة التالتة الأول.", en: "Type the new page order, e.g. 3,1,2 puts page 3 first." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "text", id: "order", label: { ar: "الترتيب الجديد", en: "New order" }, placeholder: { ar: "3,1,2,4-6", en: "3,1,2,4-6" } }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib(); var src = await openPdf(ctx.files[0]);
      var idx = parseRanges(ctx.v.order, src.getPageCount());
      if (!idx.length) throw new Error(LANG === "en" ? "Type a valid page order." : "اكتب ترتيب صفحات صحيح.");
      var out = await lib.PDFDocument.create();
      var pages = await out.copyPages(src, idx); pages.forEach(function (p) { out.addPage(p); });
      ctx.out(saveBlob(await out.save(), baseName(ctx.files[0].name) + "-ordered.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-ordered.pdf", idx.length + " " + t("page"));
      return (LANG === "en" ? "Reordered " + idx.length + " pages." : "اترتّبت " + idx.length + " صفحة.");
    } });

  reg({ id: "protect", g: "pdf", ico: "🔐",
    n: { ar: "حماية بكلمة سر", en: "Password protect" },
    d: { ar: "حطّ كلمة سر على ملف PDF تمنع فتحه أو تمنع التعديل والطباعة.", en: "Add a password so the file cannot be opened, or block editing and printing." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "password", id: "pw", label: { ar: "كلمة السر", en: "Password" } },
      { type: "select", id: "perm", label: { ar: "الصلاحيات", en: "Permissions" }, value: "none",
        options: [{ v: "none", n: { ar: "فتح بس — ممنوع التعديل والطباعة", en: "Open only — no editing or printing" } },
                  { v: "print", n: { ar: "فتح وطباعة", en: "Open and print" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      if (!ctx.v.pw) throw new Error(LANG === "en" ? "Type a password." : "اكتب كلمة السر.");
      var doc = await openPdf(ctx.files[0]);
      var perm = ctx.v.perm === "print"
        ? { printing: "highResolution", modifying: false, copying: false, annotating: false, fillingForms: false, contentAccessibility: true, documentAssembly: false }
        : { printing: "none", modifying: false, copying: false, annotating: false, fillingForms: false, contentAccessibility: false, documentAssembly: false };
      await doc.encrypt({ userPassword: ctx.v.pw, ownerPassword: ctx.v.pw + "#owner", permissions: perm });
      ctx.out(saveBlob(await doc.save(), baseName(ctx.files[0].name) + "-protected.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-protected.pdf", "AES");
      return (LANG === "en" ? "The file is protected." : "الملف اتحمي بكلمة سر.");
    } });

  reg({ id: "unprotect", g: "pdf", ico: "🔓",
    n: { ar: "فك الحماية", en: "Remove password" },
    d: { ar: "شيل كلمة السر من ملف PDF بشرط إنك تعرف كلمة سر الفتح (مش مفتاح المالك).", en: "Remove the password when you know the open password (not an owner key)." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "password", id: "pw", label: { ar: "كلمة السر الحالية", en: "Current password" } }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var doc;
      try { doc = await openPdf(ctx.files[0], ctx.v.pw || undefined); }
      catch (e) { throw new Error(LANG === "en" ? "Wrong password, or the file uses an owner key only." : "كلمة السر غلط، أو الملف مقفول بمفتاح مالك بس."); }
      var bytes = await doc.save();
      ctx.out(saveBlob(bytes, baseName(ctx.files[0].name) + "-unlocked.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-unlocked.pdf");
      return (LANG === "en" ? "Password removed." : "اتشالت كلمة السر.");
    } });

  reg({ id: "compress", g: "pdf", ico: "🗜️",
    n: { ar: "ضغط PDF", en: "Compress PDF" },
    d: { ar: "قلّل حجم الملف بتحويل الصفحات لصور بجودة تختارها. مناسب للمستندات الممسوحة.", en: "Shrink the file by re-rendering pages as images at a quality you pick. Best for scanned documents." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "select", id: "q", label: { ar: "الجودة", en: "Quality" }, value: "med",
        options: [{ v: "low", n: { ar: "أصغر حجم (جودة أقل)", en: "Smallest (lower quality)" } },
                  { v: "med", n: { ar: "متوازن", en: "Balanced" } },
                  { v: "high", n: { ar: "أعلى جودة (حجم أكبر)", en: "Higher quality (bigger)" } }] },
      { type: "checkbox", id: "gray", label: { ar: "تدرّج رمادي (أصغر)", en: "Grayscale (smaller)" }, value: false }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib(), pj = await pdfJs();
      var Q = { low: { s: 1.1, q: 0.5 }, med: { s: 1.6, q: 0.72 }, high: { s: 2.2, q: 0.88 } }[ctx.v.q];
      var data = await readBytes(ctx.files[0]);
      var src = await pj.getDocument({ data: data }).promise;
      var out = await lib.PDFDocument.create();
      for (var i = 1; i <= src.numPages; i++) {
        ctx.status((LANG === "en" ? "Page " : "صفحة ") + i + "/" + src.numPages + "…");
        var page = await src.getPage(i);
        var vp = page.getViewport({ scale: Q.s });
        var cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
        if (ctx.v.gray) cx.filter = "grayscale(1)";
        await page.render({ canvasContext: cx, viewport: vp }).promise;
        var url = cv.toDataURL("image/jpeg", Q.q);
        var img = await out.embedJpg(url);
        var p = out.addPage([page.getViewport({ scale: 1 }).width, page.getViewport({ scale: 1 }).height]);
        p.drawImage(img, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
      }
      var bytes = await out.save();
      ctx.out(saveBlob(bytes, baseName(ctx.files[0].name) + "-compressed.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-compressed.pdf",
        fmtSize(ctx.files[0].size) + " → " + fmtSize(bytes.length));
      return (LANG === "en" ? "Done: " + fmtSize(ctx.files[0].size) + " → " + fmtSize(bytes.length) : "خلص: " + fmtSize(ctx.files[0].size) + " ← " + fmtSize(bytes.length));
    } });

  reg({ id: "number", g: "pdf", ico: "🔖",
    n: { ar: "ترقيم وعلامة مائية", en: "Page numbers and watermark" },
    d: { ar: "حطّ أرقام صفحات، و/أو علامة مائية نصية مائلة على كل صفحة.", en: "Stamp page numbers and/or a diagonal text watermark on every page." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "checkbox", id: "num", label: { ar: "أرقام الصفحات", en: "Page numbers" }, value: true },
      { type: "select", id: "pos", label: { ar: "مكان الأرقام", en: "Number position" }, value: "bc",
        options: [{ v: "bc", n: { ar: "أسفل النص", en: "Bottom center" } }, { v: "br", n: { ar: "أسفل يمين", en: "Bottom right" } },
                  { v: "bl", n: { ar: "أسفل شمال", en: "Bottom left" } }, { v: "tc", n: { ar: "أعلى النص", en: "Top center" } }] },
      { type: "text", id: "start", label: { ar: "ابدأ من رقم", en: "Start at" }, value: "1" },
      { type: "text", id: "wm", label: { ar: "العلامة المائية (سيبها فاضية لو مش عايزها)", en: "Watermark text (leave empty for none)" }, placeholder: { ar: "مثال: مسودة", en: "e.g. DRAFT" } },
      { type: "range", id: "op", label: { ar: "شفافية العلامة", en: "Watermark opacity" }, min: 5, max: 40, value: 14, unit: "%" }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib(), doc = await openPdf(ctx.files[0]);
      var font = await doc.embedFont(lib.StandardFonts.Helvetica);
      var pages = doc.getPages(), start = parseInt(ctx.v.start, 10) || 1;
      pages.forEach(function (p, i) {
        var w = p.getWidth(), h = p.getHeight(), m = 24;
        if (ctx.v.num) {
          var txt = String(start + i), tw = font.widthOfTextAtSize(txt, 11);
          var x = ctx.v.pos === "br" ? w - m - tw : (ctx.v.pos === "bl" ? m : (w - tw) / 2);
          var y = (ctx.v.pos === "tc") ? h - m : m;
          p.drawText(txt, { x: x, y: y, size: 11, font: font, color: lib.rgb(0.35, 0.35, 0.35) });
        }
        if (ctx.v.wm) {
          var size = Math.max(28, Math.min(w, h) / 9);
          var wtxt = ctx.v.wm, ww = font.widthOfTextAtSize(wtxt, size);
          p.drawText(wtxt, { x: (w - ww * 0.72) / 2, y: h / 2 - size / 2, size: size, font: font,
            color: lib.rgb(0.45, 0.45, 0.45), opacity: (+ctx.v.op || 14) / 100, rotate: lib.degrees(35) });
        }
      });
      ctx.out(saveBlob(await doc.save(), baseName(ctx.files[0].name) + "-numbered.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-numbered.pdf", pages.length + " " + t("page"));
      return (LANG === "en" ? "Applied to " + pages.length + " pages." : "اتطبّق على " + pages.length + " صفحة.");
    } });

  reg({ id: "img2pdf", g: "pdf", ico: "🖼️",
    n: { ar: "صور → PDF", en: "Images → PDF" },
    d: { ar: "حوّل صور كتير لملف PDF واحد بترتيب اختيارك، بمقاس A4 أو بمقاس الصورة.", en: "Turn many images into one PDF in the order you pick, on A4 or at image size." },
    fields: [
      { type: "files", id: "files", multiple: true, accept: "image/*", label: { ar: "الصور (بالترتيب)", en: "Images (in order)" }, hint: { ar: "JPG / PNG / WEBP", en: "JPG / PNG / WEBP" } },
      { type: "select", id: "size", label: { ar: "مقاس الصفحة", en: "Page size" }, value: "a4",
        options: [{ v: "a4", n: { ar: "A4", en: "A4" } }, { v: "auto", n: { ar: "بمقاس الصورة", en: "Image size" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick at least one image." : "اختار صورة واحدة على الأقل.");
      var lib = await pdfLib(), doc = await lib.PDFDocument.create();
      for (var i = 0; i < ctx.files.length; i++) {
        var f = ctx.files[i]; ctx.status((LANG === "en" ? "Adding " : "بضيف ") + (i + 1) + "/" + ctx.files.length + "…");
        var buf = await readBytes(f), img;
        var ext = extOf(f.name);
        if (ext === "png") img = await doc.embedPng(buf);
        else if (ext === "jpg" || ext === "jpeg") img = await doc.embedJpg(buf);
        else { img = await doc.embedJpg(await toJpegBytes(f, 0.9)); }
        if (ctx.v.size === "auto") {
          var pg = doc.addPage([img.width, img.height]); pg.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        } else {
          var A4 = [595.28, 841.89], m = 24;
          var pg2 = doc.addPage(A4);
          var r = Math.min((A4[0] - 2 * m) / img.width, (A4[1] - 2 * m) / img.height);
          var w = img.width * r, h = img.height * r;
          pg2.drawImage(img, { x: (A4[0] - w) / 2, y: (A4[1] - h) / 2, width: w, height: h });
        }
      }
      ctx.out(saveBlob(await doc.save(), "images.pdf", "application/pdf"), "images.pdf", ctx.files.length + " " + t("page"));
      return (LANG === "en" ? "Made a PDF of " + ctx.files.length + " images." : "اتعمل PDF فيه " + ctx.files.length + " صورة.");
    } });

  async function toJpegBytes(file, q) {
    var url = await readDataURL(file), img = await new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = url; });
    var cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
    var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0);
    var b = await new Promise(function (res) { cv.toBlob(res, "image/jpeg", q || 0.9); });
    return new Uint8Array(await b.arrayBuffer());
  }

  reg({ id: "pdf2img", g: "pdf", ico: "🖨️",
    n: { ar: "PDF → صور", en: "PDF → images" },
    d: { ar: "حوّل كل صفحة لصورة PNG أو JPG، وتنزّلهم كلهم في ملف ZIP.", en: "Turn each page into a PNG or JPG and download them all as a ZIP." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "select", id: "fmt", label: { ar: "الصيغة", en: "Format" }, value: "png",
        options: [{ v: "png", n: { ar: "PNG (أوضح)", en: "PNG (sharpest)" } }, { v: "jpg", n: { ar: "JPG (أصغر)", en: "JPG (smaller)" } }] },
      { type: "select", id: "scale", label: { ar: "الدقة", en: "Resolution" }, value: "2",
        options: [{ v: "1", n: { ar: "عادية", en: "Normal" } }, { v: "2", n: { ar: "عالية (2x)", en: "High (2x)" } }, { v: "3", n: { ar: "عالية جدًا (3x)", en: "Very high (3x)" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var pj = await pdfJs(), Z = await zipLib();
      var src = await pj.getDocument({ data: await readBytes(ctx.files[0]) }).promise;
      var zip = new Z.Zip(), sc = +ctx.v.scale || 2;
      for (var i = 1; i <= src.numPages; i++) {
        ctx.status((LANG === "en" ? "Page " : "صفحة ") + i + "/" + src.numPages + "…");
        var page = await src.getPage(i), vp = page.getViewport({ scale: sc });
        var cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
        await page.render({ canvasContext: cx, viewport: vp }).promise;
        var blob = await new Promise(function (res) { cv.toBlob(res, ctx.v.fmt === "jpg" ? "image/jpeg" : "image/png", 0.9); });
        zip.file("page-" + String(i).padStart(3, "0") + "." + ctx.v.fmt, blob);
      }
      ctx.out(await zip.generateAsync({ type: "blob" }), baseName(ctx.files[0].name) + "-images.zip", src.numPages + " " + t("page"));
      return (LANG === "en" ? "Exported " + src.numPages + " images." : "اتصدّر " + src.numPages + " صورة.");
    } });

  reg({ id: "sign", g: "pdf", ico: "✍️",
    n: { ar: "توقيع ونص وختم", en: "Sign, text and stamp" },
    d: { ar: "حطّ توقيعك (صورة) أو نص أو ختم على الصفحة، واضغط على المعاينة عشان تحدد المكان.", en: "Place your signature image, text or a stamp, then tap the preview to set where it goes." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "select", id: "kind", label: { ar: "نوع العنصر", en: "Element" }, value: "text",
        options: [{ v: "text", n: { ar: "نص", en: "Text" } }, { v: "image", n: { ar: "صورة (توقيع/ختم)", en: "Image (signature/stamp)" } }] },
      { type: "text", id: "text", label: { ar: "النص", en: "Text" }, value: "" },
      { type: "files", id: "img", accept: "image/png,image/jpeg", label: { ar: "صورة التوقيع (PNG شفاف أفضل)", en: "Signature image (transparent PNG works best)" } },
      { type: "range", id: "size", label: { ar: "الحجم", en: "Size" }, min: 8, max: 80, value: 24, unit: "pt" },
      { type: "text", id: "pages", label: { ar: "الصفحات", en: "Pages" }, placeholder: { ar: "فاضي = كل الصفحات", en: "empty = all pages" } }
    ],
    mount: function (fx, st) {
      var box = el("div", "preview"); box.id = "previewBox";
      var cv = el("canvas"); box.appendChild(cv);
      var hint = el("p", "hint"); hint.style.textAlign = "center"; hint.style.margin = "6px 0 0"; hint.textContent = t("clickPlace");
      box.appendChild(hint); fx.appendChild(box);
      st.v.sx = 0.5; st.v.sy = 0.5;
      var filesInput = $("#f_files");
      async function draw() {
        if (!st.files.length) return;
        try {
          var pj = await pdfJs();
          var doc = await pj.getDocument({ data: await readBytes(st.files[0]) }).promise;
          var page = await doc.getPage(1);
          var vp = page.getViewport({ scale: 1 });
          var scale = Math.min(560 / vp.width, 1.6);
          var v2 = page.getViewport({ scale: scale });
          cv.width = Math.round(v2.width); cv.height = Math.round(v2.height);
          var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: cx, viewport: v2 }).promise;
          var dot = el("div");
          cv.addEventListener("click", function (e) {
            var r = cv.getBoundingClientRect();
            st.v.sx = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width));
            st.v.sy = Math.min(0.98, Math.max(0.02, 1 - (e.clientY - r.top) / r.height));
            cx.save(); cx.fillStyle = "rgba(31,169,160,.35)"; cx.strokeStyle = "#1fa9a0"; cx.lineWidth = 2;
            cx.beginPath(); cx.arc(st.v.sx * cv.width, (1 - st.v.sy) * cv.height, 9, 0, 7); cx.fill(); cx.stroke(); cx.restore();
          });
        } catch (e) { hint.textContent = String(e.message || e); }
      }
      setTimeout(function () { filesInput.addEventListener("change", function () { setTimeout(draw, 120); }); }, 0);
    },
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var lib = await pdfLib(), doc = await openPdf(ctx.files[0]);
      var pages = doc.getPages(), n = pages.length;
      var idx = parseRanges(ctx.v.pages, n); if (!idx.length) idx = pages.map(function (_, i) { return i; });
      var sx = ctx.v.sx == null ? 0.5 : ctx.v.sx, sy = ctx.v.sy == null ? 0.5 : ctx.v.sy;
      if (ctx.v.kind === "image") {
        if (!ctx.files.length) throw new Error("no file");
        var imgFile = ctx.file("img");
        if (!imgFile) throw new Error(LANG === "en" ? "Choose the signature image too." : "اختار صورة التوقيع كمان.");
        var ib = await readBytes(imgFile), img;
        img = extOf(imgFile.name) === "png" ? await doc.embedPng(ib) : await doc.embedJpg(ib);
        var wpt = (+ctx.v.size || 24) * 4, hpt = wpt * (img.height / img.width);
        idx.forEach(function (i) {
          var p = pages[i];
          p.drawImage(img, { x: sx * p.getWidth() - wpt / 2, y: sy * p.getHeight() - hpt / 2, width: wpt, height: hpt });
        });
      } else {
        if (!ctx.v.text) throw new Error(LANG === "en" ? "Type the text." : "اكتب النص.");
        var font = await doc.embedFont(lib.StandardFonts.Helvetica);
        idx.forEach(function (i) {
          var p = pages[i], size = +ctx.v.size || 24, txt = ctx.v.text;
          var tw = font.widthOfTextAtSize(txt, size);
          p.drawText(txt, { x: sx * p.getWidth() - tw / 2, y: sy * p.getHeight() - size / 2, size: size, font: font, color: lib.rgb(0.05, 0.2, 0.19) });
        });
      }
      ctx.out(saveBlob(await doc.save(), baseName(ctx.files[0].name) + "-signed.pdf", "application/pdf"), baseName(ctx.files[0].name) + "-signed.pdf", idx.length + " " + t("page"));
      return (LANG === "en" ? "Added to " + idx.length + " pages." : "اتضاف على " + idx.length + " صفحة.");
    } });

/* ================= Images ================= */
  async function loadImage(file) {
    var url = await readDataURL(file);
    return await new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { rej(new Error("مش قادر أقرا الصورة")); }; i.src = url; });
  }
  async function compressToTarget(file, targetBytes, maxDim) {
    var img = await loadImage(file);
    var w = img.width, h = img.height;
    if (maxDim && Math.max(w, h) > maxDim) { var r = maxDim / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    var lo = 0.25, hi = 0.95, best = null;
    for (var i = 0; i < 7; i++) {
      var q = (lo + hi) / 2;
      var blob = await new Promise(function (res) { cv.toBlob(res, "image/jpeg", q); });
      if (blob.size <= targetBytes) { best = blob; lo = q; } else { hi = q; }
      if (blob.size <= targetBytes && blob.size > targetBytes * 0.85) { best = blob; break; }
    }
    if (!best) {
      var scale = 0.85;
      for (var k = 0; k < 6 && !best; k++) {
        var w2 = Math.max(80, Math.round(w * scale)), h2 = Math.max(80, Math.round(h * scale));
        var cv2 = document.createElement("canvas"); cv2.width = w2; cv2.height = h2;
        var cx2 = cv2.getContext("2d"); cx2.fillStyle = "#fff"; cx2.fillRect(0, 0, w2, h2); cx2.drawImage(img, 0, 0, w2, h2);
        var b2 = await new Promise(function (res) { cv2.toBlob(res, "image/jpeg", 0.7); });
        if (b2.size <= targetBytes) best = b2;
        scale -= 0.13;
      }
    }
    if (!best) { var c3 = document.createElement("canvas"); c3.width = 200; c3.height = 200; best = await new Promise(function (res) { c3.toBlob(res, "image/jpeg", 0.4); }); }
    return best;
  }

  reg({ id: "imgkb", g: "img", ico: "📉",
    n: { ar: "ضغط صورة لمقاس معيّن", en: "Compress image to a size" },
    d: { ar: "خلّي الصورة تحت الحجم اللي تحدده بالكيلوبايت — مثلاً ٢٠٠KB لبوابات التقديم.", en: "Get the image under a size in KB — e.g. 200KB for application portals." },
    fields: [
      { type: "files", id: "files", multiple: true, accept: "image/*", label: { ar: "الصور", en: "Images" } },
      { type: "number", id: "kb", label: { ar: "الحجم المطلوب (KB)", en: "Target size (KB)" }, value: 200, min: 10 },
      { type: "number", id: "dim", label: { ar: "أقصى عرض/طول بالبكسل (اختياري)", en: "Max width/height in px (optional)" }, value: 0 }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick an image." : "اختار صورة.");
      var target = Math.max(10, +ctx.v.kb || 200) * 1024, dim = +ctx.v.dim || 0;
      var Z = ctx.files.length > 1 ? await zipLib() : null, zip = Z ? new Z.Zip() : null;
      for (var i = 0; i < ctx.files.length; i++) {
        ctx.status((LANG === "en" ? "Compressing " : "بضغط ") + (i + 1) + "/" + ctx.files.length + "…");
        var blob = await compressToTarget(ctx.files[i], target, dim);
        var nm = baseName(ctx.files[i].name) + "-" + Math.round(blob.size / 1024) + "kb.jpg";
        if (zip) zip.file(nm, blob); else ctx.out(blob, nm, fmtSize(ctx.files[i].size) + " → " + fmtSize(blob.size));
      }
      if (zip) ctx.out(await zip.generateAsync({ type: "blob" }), "compressed-images.zip", ctx.files.length + " " + (LANG === "en" ? "images" : "صورة"));
      return (LANG === "en" ? "Compressed " + ctx.files.length + " image(s)." : "اتضغطت " + ctx.files.length + " صورة.");
    } });

  reg({ id: "heic", g: "img", ico: "🍎",
    n: { ar: "HEIC → JPG", en: "HEIC → JPG" },
    d: { ar: "صور الآيفون HEIC تتحوّل JPG أو PNG تشتغل على أي جهاز.", en: "Turn iPhone HEIC photos into JPG or PNG that open anywhere." },
    fields: [
      { type: "files", id: "files", multiple: true, accept: ".heic,.heif,image/heic", label: { ar: "صور HEIC", en: "HEIC images" } },
      { type: "select", id: "fmt", label: { ar: "الصيغة", en: "Format" }, value: "jpeg",
        options: [{ v: "jpeg", n: { ar: "JPG", en: "JPG" } }, { v: "png", n: { ar: "PNG", en: "PNG" } }] },
      { type: "range", id: "q", label: { ar: "الجودة", en: "Quality" }, min: 60, max: 100, value: 90, unit: "%" }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a HEIC image." : "اختار صورة HEIC.");
      var conv = await heicLib();
      var Z = await zipLib(), zip = new Z.Zip();
      for (var i = 0; i < ctx.files.length; i++) {
        ctx.status((LANG === "en" ? "Converting " : "بحوّل ") + (i + 1) + "/" + ctx.files.length + "…");
        var res = await conv({ blob: ctx.files[i], toType: ctx.v.fmt === "png" ? "image/png" : "image/jpeg", quality: (+ctx.v.q || 90) / 100 });
        var blob = Array.isArray(res) ? res[0] : res;
        zip.file(baseName(ctx.files[i].name) + "." + (ctx.v.fmt === "png" ? "png" : "jpg"), blob);
      }
      ctx.out(await zip.generateAsync({ type: "blob" }), "heic-converted.zip", ctx.files.length + " " + (LANG === "en" ? "images" : "صورة"));
      return (LANG === "en" ? "Converted " + ctx.files.length + " image(s)." : "اتحوّلت " + ctx.files.length + " صورة.");
    } });

  /* ================= Excel ================= */
  function sheetToRows(wb, name) { return window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" }); }

  reg({ id: "xlmerge", g: "xl", ico: "📑",
    n: { ar: "دمج ملفات إكسل", en: "Merge Excel files" },
    d: { ar: "اجمع شيتات من أكتر من ملف إكسل في شيت واحد — العناوين مرة واحدة بس.", en: "Combine sheets from several workbooks into one — headers kept once." },
    fields: [
      { type: "files", id: "files", multiple: true, accept: ".xlsx,.xls,.csv", label: { ar: "ملفات إكسل أو CSV", en: "Excel or CSV files" } },
      { type: "select", id: "hdr", label: { ar: "الصف الأول", en: "First row" }, value: "one",
        options: [{ v: "one", n: { ar: "عنوان مرة واحدة (احذفه من الباقي)", en: "Header once (skip it in the rest)" } },
                  { v: "all", n: { ar: "كل الصفوف زي ما هي", en: "Keep every row as is" } }] }
    ],
    run: async function (ctx) {
      if (ctx.files.length < 1) throw new Error(LANG === "en" ? "Pick the files." : "اختار الملفات.");
      var X = await xlsxLib(), rows = [], hdrCount = 0;
      for (var i = 0; i < ctx.files.length; i++) {
        var wb = X.read(await readBytes(ctx.files[i]), { type: "array" });
        var sh = wb.SheetNames[0];
        var r = sheetToRows(wb, sh);
        if (ctx.v.hdr === "one" && i > 0 && hdrCount) r = r.slice(1);
        if (i === 0) hdrCount = 1;
        r.forEach(function (x) { rows.push(x); });
      }
      var out = X.utils.book_new(), ws = X.utils.aoa_to_sheet(rows);
      X.utils.book_append_sheet(out, ws, "merged");
      var buf = X.write(out, { bookType: "xlsx", type: "array" });
      ctx.out(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "merged.xlsx", rows.length + " " + (LANG === "en" ? "rows" : "صف"));
      return (LANG === "en" ? "Merged " + rows.length + " rows." : "اتدمج " + rows.length + " صف.");
    } });

  reg({ id: "xlcsv", g: "xl", ico: "🔁",
    n: { ar: "إكسل ↔ CSV", en: "Excel ↔ CSV" },
    d: { ar: "حوّل إكسل لـCSV أو العكس، مع اختيار الشيت والترميز.", en: "Convert Excel to CSV or back, with sheet choice and encoding." },
    fields: [
      { type: "files", id: "files", accept: ".xlsx,.xls,.csv", label: { ar: "الملف", en: "File" } },
      { type: "select", id: "dir", label: { ar: "الاتجاه", en: "Direction" }, value: "auto",
        options: [{ v: "auto", n: { ar: "تلقائي حسب نوع الملف", en: "Auto by file type" } }, { v: "toCsv", n: { ar: "إكسل → CSV", en: "Excel → CSV" } }, { v: "toXlsx", n: { ar: "CSV → إكسل", en: "CSV → Excel" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a file." : "اختار ملف.");
      var X = await xlsxLib(), f = ctx.files[0], isCsv = extOf(f.name) === "csv";
      var dir = ctx.v.dir === "auto" ? (isCsv ? "toXlsx" : "toCsv") : ctx.v.dir;
      if (dir === "toCsv") {
        var wb = X.read(await readBytes(f), { type: "array" });
        var csv = X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
        ctx.out(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), baseName(f.name) + ".csv", wb.SheetNames[0]);
        return (LANG === "en" ? "Converted to CSV." : "اتحوّل لـCSV.");
      }
      var txt = await readText(f);
      var wb2 = X.read(txt, { type: "string" });
      var buf = X.write(wb2, { bookType: "xlsx", type: "array" });
      ctx.out(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), baseName(f.name) + ".xlsx");
      return (LANG === "en" ? "Converted to Excel." : "اتحوّل لإكسل.");
    } });

  reg({ id: "xlclean", g: "xl", ico: "🧹",
    n: { ar: "تنظيف الأرقام والمسافات", en: "Clean numbers and spaces" },
    d: { ar: "الأرقام العربية ٠١٢ تتحوّل إنجليزي، والمسافات والفواصل الزايدة تتشال — من ملف أو من نص ملزوق.", en: "Arabic-Indic digits become 0-9, stray spaces and separators are removed — from a file or pasted text." },
    fields: [
      { type: "files", id: "files", accept: ".xlsx,.xls,.csv,.txt", label: { ar: "الملف (اختياري)", en: "File (optional)" } },
      { type: "textarea", id: "text", label: { ar: "أو الصق النص هنا", en: "Or paste text here" }, value: "" },
      { type: "select", id: "fmt", label: { ar: "الناتج", en: "Output" }, value: "xlsx",
        options: [{ v: "xlsx", n: { ar: "إكسل", en: "Excel" } }, { v: "csv", n: { ar: "CSV", en: "CSV" } }] }
    ],
    run: async function (ctx) {
      var X = await xlsxLib(), rows = [];
      if (ctx.files.length) {
        var f = ctx.files[0];
        if (extOf(f.name) === "csv" || extOf(f.name) === "txt") {
          var t0 = await readText(f);
          rows = t0.split(/\r?\n/).map(function (l) { return l.split(",").map(cleanCell); });
        } else {
          var wb = X.read(await readBytes(f), { type: "array" });
          rows = sheetToRows(wb, wb.SheetNames[0]).map(function (r) { return r.map(cleanCell); });
        }
      } else if (ctx.v.text) {
        rows = ctx.v.text.split(/\r?\n/).map(function (l) { return l.split(/[,\t;]/).map(cleanCell); });
      }
      if (!rows.length) throw new Error(LANG === "en" ? "Pick a file or paste text." : "اختار ملف أو الصق نص.");
      if (ctx.v.fmt === "csv") {
        var csv = rows.map(function (r) { return r.map(function (c) { return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(","); }).join("\n");
        ctx.out(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), "cleaned.csv", rows.length + " " + (LANG === "en" ? "rows" : "صف"));
      } else {
        var wb2 = X.utils.book_new(); X.utils.book_append_sheet(wb2, X.utils.aoa_to_sheet(rows), "clean");
        ctx.out(new Blob([X.write(wb2, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "cleaned.xlsx", rows.length + " " + (LANG === "en" ? "rows" : "صف"));
      }
      return (LANG === "en" ? "Cleaned " + rows.length + " rows." : "اتنضّف " + rows.length + " صف.");
    } });

  function cleanCell(v) {
    if (v == null) return "";
    var s = String(v)
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[\u066b]/g, ".").replace(/[\u066c]/g, "")
      .replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    var num = s.replace(/[\s,٬]/g, "");
    if (/^-?\d+(\.\d+)?%?$/.test(num)) return num;
    return s;
  }

  reg({ id: "pdftable", g: "xl", ico: "📋", beta: true,
    n: { ar: "جدول من PDF لإكسل", en: "Table from PDF to Excel" },
    d: { ar: "بيستخرج النص من صفحات PDF ويرتّبه صفوف وأعمدة. بيشتغل أحسن مع الجداول اللي ليها حدود واضحة.", en: "Pulls text out of PDF pages and lines it up into rows and columns. Works best on tables with clear columns." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "ملف PDF", en: "PDF file" } },
      { type: "text", id: "pages", label: { ar: "الصفحات", en: "Pages" }, placeholder: { ar: "فاضي = كل الصفحات", en: "empty = all pages" } }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var pj = await pdfJs(), X = await xlsxLib();
      var doc = await pj.getDocument({ data: await readBytes(ctx.files[0]) }).promise;
      var idx = parseRanges(ctx.v.pages, doc.numPages); if (!idx.length) idx = doc.getPageIndices ? doc.getPageIndices() : Array.from({ length: doc.numPages }, function (_, i) { return i; });
      var rows = [];
      for (var k = 0; k < idx.length; k++) {
        ctx.status((LANG === "en" ? "Page " : "صفحة ") + (k + 1) + "/" + idx.length + "…");
        var page = await doc.getPage(idx[k] + 1);
        var tc = await page.getTextContent();
        var items = tc.items.filter(function (it) { return it.str && it.str.trim(); });
        /* cluster x positions into columns so empty cells keep their place */
        var xsAll = items.map(function (it) { return Math.round(it.transform[4]); }).sort(function (a, b) { return a - b; });
        var cols = [];
        xsAll.forEach(function (x) {
          if (!cols.length || x - cols[cols.length - 1] > 14) cols.push(x);
        });
        function colOf(x) {
          var best = 0, bd = 1e9;
          cols.forEach(function (c, i) { var d = Math.abs(c - x); if (d < bd) { bd = d; best = i; } });
          return best;
        }
        var lines = {};
        items.forEach(function (it) {
          var y = Math.round(it.transform[5] / 3) * 3;
          (lines[y] = lines[y] || []).push({ x: it.transform[4], s: it.str, c: colOf(it.transform[4]) });
        });
        Object.keys(lines).sort(function (a, b) { return b - a; }).forEach(function (y) {
          var arr = new Array(cols.length).fill("");
          lines[y].sort(function (a, b) { return a.x - b.x; }).forEach(function (o) {
            arr[o.c] = (arr[o.c] ? arr[o.c] + " " : "") + o.s.trim();
          });
          rows.push(arr);
        });
        rows.push([]);
      }
      if (!rows.length) throw new Error(LANG === "en" ? "No text found — the PDF may be a scan." : "مفيش نص — يمكن الـPDF صورة ممسوحة.");
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), "table");
      ctx.out(new Blob([X.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), baseName(ctx.files[0].name) + "-table.xlsx", rows.length + " " + (LANG === "en" ? "rows" : "صف"));
      return (LANG === "en" ? "Extracted " + rows.length + " rows. Check the columns — this is a beta tool." : "اتاستخرج " + rows.length + " صف. راجع الأعمدة — الأداة دي تجريبية.");
    } });

  /* ================= Numbers and dates ================= */
  reg({ id: "numconv", g: "misc", ico: "🔢",
    n: { ar: "أرقام وتواريخ", en: "Numbers and dates" },
    d: { ar: "حوّل الأرقام بين العربي والإنجليزي، والتاريخ بين الميلادي والهجري (أم القرى).", en: "Convert digits between Arabic and Western, and dates between Gregorian and Hijri (Umm al-Qura)." },
    fields: [
      { type: "text", id: "num", label: { ar: "رقم أو نص فيه أرقام", en: "A number or text with digits" }, placeholder: { ar: "مثال: ١٢٣٤٥٦٧٨٩٠", en: "e.g. ١٢٣٤٥٦٧٨٩٠" } },
      { type: "text", id: "date", label: { ar: "تاريخ (ميلادي أو هجري)", en: "Date (Gregorian or Hijri)" }, placeholder: { ar: "2026-12-16 أو 1448-07-07", en: "2026-12-16 or 1448-07-07" } }
    ],
    run: async function (ctx) {
      var out = [], n = ctx.v.num || "";
      if (n) {
        var western = cleanCell(n).replace(/[^\d.,%-]/g, "");
        var arabic = String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; });
        out.push((LANG === "en" ? "Western digits: " : "أرقام إنجليزي: ") + western);
        out.push((LANG === "en" ? "Arabic digits: " : "أرقام عربي: ") + arabic);
      }
      var d = (ctx.v.date || "").trim();
      if (d) {
        var wd = cleanCell(d);
        var m = wd.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
        if (m) {
          var dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
          var fp = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).formatToParts(dt);
          var mp = {}; fp.forEach(function (x) { mp[x.type] = x.value; });
          out.push((LANG === "en" ? "Hijri (Umm al-Qura): " : "هجري (أم القرى): ") + mp.year + "-" + mp.month + "-" + mp.day);
          var back = new Intl.DateTimeFormat("ar-u-ca-gregory", { dateStyle: "full", timeZone: "UTC" }).format(dt);
          out.push((LANG === "en" ? "Gregorian: " : "ميلادي: ") + back);
        } else out.push(LANG === "en" ? "Date format: use YYYY-MM-DD." : "صيغة التاريخ: استخدم YYYY-MM-DD.");
      }
      if (!out.length) throw new Error(LANG === "en" ? "Type a number or a date." : "اكتب رقم أو تاريخ.");
      var blob = new Blob([out.join("\n")], { type: "text/plain;charset=utf-8" });
      ctx.out(blob, "converted.txt", "");
      return out.join(" · ");
    } });

  /* ================= QR ================= */
  function qrSvg(text, ecl) {
    var q = window.qrcode(0, ecl || "M");
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 8, margin: 4, scalable: true });
  }
  function qrPng(text, ecl, size) {
    var q = window.qrcode(0, ecl || "M");
    q.addData(text);
    q.make();
    var n = q.getModuleCount(), cell = Math.max(2, Math.round((size || 512) / (n + 8)));
    var cv = document.createElement("canvas");
    cv.width = cv.height = (n + 8) * cell;
    var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.fillStyle = "#000";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) cx.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
    return new Promise(function (res) { cv.toBlob(function (b) { res(b); }, "image/png"); });
  }
  function tlv(tag, val) {
    var v = new TextEncoder().encode(val);
    var out = [tag, v.length].concat(Array.from(v));
    return out;
  }

  reg({ id: "qr", g: "misc", ico: "🔳",
    n: { ar: "مولّد QR", en: "QR generator" },
    d: { ar: "واتساب، واي فاي، جهة اتصال، نص، أو فاتورة ضريبية (رمز ZATCA).", en: "WhatsApp, Wi-Fi, contact card, text, or a tax invoice QR (ZATCA)." },
    fields: [
      { type: "select", id: "kind", label: { ar: "النوع", en: "Type" }, value: "text",
        options: [{ v: "text", n: { ar: "نص أو رابط", en: "Text or link" } }, { v: "wa", n: { ar: "واتساب", en: "WhatsApp" } },
                  { v: "wifi", n: { ar: "واي فاي", en: "Wi-Fi" } }, { v: "vcard", n: { ar: "جهة اتصال", en: "Contact card" } },
                  { v: "inv", n: { ar: "فاتورة ضريبية (ZATCA)", en: "Tax invoice (ZATCA)" } }] },
      { type: "textarea", id: "text", label: { ar: "النص / الرابط / رقم الواتساب / بيانات الفاتورة", en: "Text / link / WhatsApp number / invoice fields" }, value: "" },
      { type: "text", id: "ssid", label: { ar: "اسم شبكة الواي فاي", en: "Wi-Fi name" }, value: "" },
      { type: "password", id: "wpass", label: { ar: "باسورد الواي فاي", en: "Wi-Fi password" }, value: "" },
      { type: "text", id: "vname", label: { ar: "اسم جهة الاتصال", en: "Contact name" }, value: "" },
      { type: "text", id: "vphone", label: { ar: "تليفون جهة الاتصال", en: "Contact phone" }, value: "" },
      { type: "text", id: "seller", label: { ar: "اسم المنشأة (للفاتورة)", en: "Seller name (invoice)" }, value: "" },
      { type: "text", id: "vatno", label: { ar: "الرقم الضريبي (للفاتورة)", en: "VAT number (invoice)" }, value: "" },
      { type: "text", id: "total", label: { ar: "الإجمالي شامل الضريبة (للفاتورة)", en: "Total with VAT (invoice)" }, value: "" },
      { type: "text", id: "vatamt", label: { ar: "قيمة الضريبة (للفاتورة)", en: "VAT amount (invoice)" }, value: "" }
    ],
    run: async function (ctx) {
      await loadScript("../vendor/qrcode.min.js");
      var payload = "", kind = ctx.v.kind;
      if (kind === "text") { if (!ctx.v.text) throw new Error(LANG === "en" ? "Type the text." : "اكتب النص."); payload = ctx.v.text; }
      else if (kind === "wa") {
        var ph = String(ctx.v.text || "").replace(/[^\d+]/g, "").replace(/^\+/, "");
        if (!ph) throw new Error(LANG === "en" ? "Type the number with country code." : "اكتب الرقم بكود الدولة.");
        payload = "https://wa.me/" + ph;
      } else if (kind === "wifi") {
        if (!ctx.v.ssid) throw new Error(LANG === "en" ? "Type the Wi-Fi name." : "اكتب اسم الشبكة.");
        payload = "WIFI:T:" + (ctx.v.wpass ? "WPA" : "nopass") + ";S:" + ctx.v.ssid + ";" + (ctx.v.wpass ? "P:" + ctx.v.wpass + ";" : "") + ";";
      } else if (kind === "vcard") {
        if (!ctx.v.vname) throw new Error(LANG === "en" ? "Type the contact name." : "اكتب اسم جهة الاتصال.");
        payload = "BEGIN:VCARD\nVERSION:3.0\nFN:" + ctx.v.vname + "\n" + (ctx.v.vphone ? "TEL;TYPE=CELL:" + ctx.v.vphone + "\n" : "") + "END:VCARD";
      } else {
        if (!ctx.v.seller || !ctx.v.vatno || !ctx.v.total || !ctx.v.vatamt) throw new Error(LANG === "en" ? "Fill seller, VAT number, total and VAT amount." : "املأ اسم المنشأة والرقم الضريبي والإجمالي وقيمة الضريبة.");
        var bytes = [];
        bytes = bytes.concat(tlv(1, ctx.v.seller));
        bytes = bytes.concat(tlv(2, ctx.v.vatno));
        bytes = bytes.concat(tlv(3, new Date().toISOString()));
        bytes = bytes.concat(tlv(4, String(ctx.v.total)));
        bytes = bytes.concat(tlv(5, String(ctx.v.vatamt)));
        payload = btoa(String.fromCharCode.apply(null, bytes));
      }
      var png = await qrPng(payload, "M", 640);
      ctx.out(png, "qr.png", payload.length + " chars");
      var svg = qrSvg(payload, "M");
      ctx.out(new Blob([svg], { type: "image/svg+xml" }), "qr.svg", "vector");
      var box = document.getElementById("qrPreview");
      if (box) { box.innerHTML = svg; box.querySelector("svg").style.maxWidth = "260px"; }
      return LANG === "en" ? "QR ready." : "الـQR جاهز.";
    },
    mount: function (fx) {
      var d = el("div", "preview"); d.id = "qrPreview"; d.style.textAlign = "center"; fx.appendChild(d);
    } });

  /* ================= Archive ================= */
  reg({ id: "archive", g: "misc", ico: "🗄️",
    n: { ar: "أرشيفي", en: "My archive" },
    d: { ar: "آخر الملفات اللي طلعت من الأدوات، محفوظة على جهازك بس — تنزّلها تاني أو تمسحها.", en: "Recent output files, stored on your device only — download again or delete." },
    fields: [],
    run: async function () { return false; },
    mount: function (fx) {
      var box = el("div", "preview"); fx.appendChild(box);
      function paint() {
        box.innerHTML = "";
        archiveList().then(function (list) {
          if (!list.length) { box.innerHTML = '<p class="hint" style="text-align:center;margin:14px 0">' + (LANG === "en" ? "Nothing yet." : "لسه مفيش حاجة.") + "</p>"; return; }
          var tb = el("table", "mini");
          tb.innerHTML = "<tr><th>" + (LANG === "en" ? "File" : "الملف") + "</th><th>" + (LANG === "en" ? "Size" : "الحجم") + "</th><th>" + (LANG === "en" ? "When" : "الوقت") + "</th><th></th></tr>";
          list.slice(0, 60).forEach(function (r) {
            var tr = el("tr");
            tr.innerHTML = "<td>" + esc(r.name) + "</td><td>" + fmtSize(r.size) + "</td><td>" + new Date(r.ts).toLocaleString(LANG === "en" ? "en-GB" : "ar-EG") + "</td>";
            var td = el("td");
            var a = el("a", "back"); a.href = URL.createObjectURL(r.blob); a.download = r.name; a.textContent = t("dl");
            var del = el("button", "back"); del.type = "button"; del.textContent = "🗑";
            del.addEventListener("click", function () { archiveDelete(r.id).then(paint); });
            td.appendChild(a); td.appendChild(del); tr.appendChild(td); tb.appendChild(tr);
          });
          box.appendChild(tb);
        });
      }
      paint();
    } });

  /* ================= Document sizes / crop ================= */
  var SIZES = [
    { v: "passport", mm: [35, 45], n: { ar: "جواز سفر ٣٥×٤٥ مم", en: "Passport 35×45 mm" } },
    { v: "id", mm: [85.6, 54], n: { ar: "هوية / بطاقة ٨٥.٦×٥٤ مم", en: "ID card 85.6×54 mm" } },
    { v: "photo46", mm: [102, 152], n: { ar: "صورة ٤×٦ بوصة (١٠×١٥ سم)", en: "4×6 inch photo (10×15 cm)" } },
    { v: "visa", mm: [51, 51], n: { ar: "فيزا أمريكا ٢×٢ بوصة", en: "US visa 2×2 inch" } },
    { v: "square", mm: [0, 0], n: { ar: "مربعة ١٠٨٠×١٠٨٠", en: "Square 1080×1080" } }
  ];
  reg({ id: "imgsize", g: "img", ico: "📐",
    n: { ar: "مقاسات المستندات", en: "Document photo sizes" },
    d: { ar: "اقصّ الصورة على مقاس جواز أو هوية أو ٤×٦ بدقة الطباعة، مع قص تلقائي للنص من النص.", en: "Crop a photo to passport, ID or 4×6 at print resolution, centered on the subject." },
    fields: [
      { type: "files", id: "files", multiple: true, accept: "image/*", label: { ar: "الصور", en: "Images" } },
      { type: "select", id: "size", label: { ar: "المقاس", en: "Size" }, value: "passport", options: SIZES },
      { type: "number", id: "dpi", label: { ar: "الدقة (DPI)", en: "DPI" }, value: 300, min: 72, max: 600 }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick an image." : "اختار صورة.");
      var S = SIZES.filter(function (x) { return x.v === ctx.v.size; })[0] || SIZES[0];
      var dpi = Math.max(72, +ctx.v.dpi || 300);
      var W = S.mm[0] ? Math.round(S.mm[0] / 25.4 * dpi) : 1080;
      var H = S.mm[1] ? Math.round(S.mm[1] / 25.4 * dpi) : 1080;
      var Z = ctx.files.length > 1 ? await zipLib() : null, zip = Z ? new Z.Zip() : null;
      for (var i = 0; i < ctx.files.length; i++) {
        var img = await loadImage(ctx.files[i]);
        var targetRatio = W / H, srcRatio = img.width / img.height;
        var sw = img.width, sh = img.height, sx = 0, sy = 0;
        if (srcRatio > targetRatio) { sw = Math.round(img.height * targetRatio); sx = Math.round((img.width - sw) / 2); }
        else { sh = Math.round(img.width / targetRatio); sy = Math.round((img.height - sh) / 2); }
        var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, W, H);
        cx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
        var blob = await new Promise(function (res) { cv.toBlob(res, "image/jpeg", 0.92); });
        var nm = baseName(ctx.files[i].name) + "-" + S.v + ".jpg";
        if (zip) zip.file(nm, blob); else ctx.out(blob, nm, W + "×" + H + " px");
      }
      if (zip) ctx.out(await zip.generateAsync({ type: "blob" }), "sized.zip", ctx.files.length + " " + (LANG === "en" ? "images" : "صورة"));
      return (LANG === "en" ? "Ready at " + W + "×" + H + " px." : "جاهزة بمقاس " + W + "×" + H + " بكسل.");
    } });

  /* ================= Camera scanner ================= */
  reg({ id: "scanner", g: "img", ico: "📷",
    n: { ar: "سكانر مستندات", en: "Document scanner" },
    d: { ar: "صوّر الورقة بالكاميرا، والأداة تشيل الحواف الفاضية وتزوّد الوضوح وتطلع PDF.", en: "Photograph a page, and the tool trims the empty borders, boosts contrast and exports a PDF." },
    fields: [
      { type: "select", id: "mode", label: { ar: "المعالجة", en: "Processing" }, value: "gray",
        options: [{ v: "gray", n: { ar: "أبيض وأسود (أوضح للطباعة)", en: "Black and white (best for printing)" } },
                  { v: "color", n: { ar: "ملوّن", en: "Colour" } }] }
    ],
    run: async function (ctx) {
      if (!state.shots || !state.shots.length) throw new Error(LANG === "en" ? "Take a photo first." : "صوّر الورقة الأول.");
      var lib = await pdfLib(), doc = await lib.PDFDocument.create();
      for (var i = 0; i < state.shots.length; i++) {
        ctx.status((LANG === "en" ? "Processing " : "بمعالج ") + (i + 1) + "/" + state.shots.length + "…");
        var cv = await trimAndEnhance(state.shots[i], ctx.v.mode === "gray");
        var jpg = await new Promise(function (res) { cv.toBlob(res, "image/jpeg", 0.9); });
        var bytes = new Uint8Array(await jpg.arrayBuffer());
        var img = await doc.embedJpg(bytes);
        var A4 = [595.28, 841.89], m = 18;
        var r = Math.min((A4[0] - 2 * m) / img.width, (A4[1] - 2 * m) / img.height);
        var pg = doc.addPage(A4);
        pg.drawImage(img, { x: (A4[0] - img.width * r) / 2, y: (A4[1] - img.height * r) / 2, width: img.width * r, height: img.height * r });
      }
      ctx.out(saveBlob(await doc.save(), "scan.pdf", "application/pdf"), "scan.pdf", state.shots.length + " " + t("page"));
      return (LANG === "en" ? "Scanned " + state.shots.length + " page(s)." : "اتعمل سكان لـ" + state.shots.length + " صفحة.");
    },
    mount: function (fx, st) {
      st.shots = [];
      var box = el("div", "preview"); fx.appendChild(box);
      var live = el("video"); live.autoplay = true; live.muted = true; live.playsInline = true;
      live.style.width = "100%"; live.style.maxWidth = "420px"; live.style.borderRadius = "10px";
      var strip = el("div"); strip.style.display = "flex"; strip.style.gap = "8px"; strip.style.flexWrap = "wrap"; strip.style.marginTop = "8px";
      var row = el("div"); row.style.display = "flex"; row.style.gap = "8px"; row.style.flexWrap = "wrap"; row.style.marginTop = "8px";
      var start = el("button", "btn"); start.type = "button"; start.textContent = LANG === "en" ? "Start camera" : "شغّل الكاميرا";
      var shot = el("button", "btn primary"); shot.type = "button"; shot.textContent = LANG === "en" ? "Capture" : "صوّر";
      var cam = null;
      start.addEventListener("click", async function () {
        try {
          cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } } });
          live.srcObject = cam; box.insertBefore(live, strip);
        } catch (e) { box.insertAdjacentHTML("afterbegin", '<p class="hint">' + (LANG === "en" ? "Camera not available: " : "الكاميرا مش متاحة: ") + esc(e.message) + "</p>"); }
      });
      shot.addEventListener("click", function () {
        if (!live.videoWidth) return;
        var cv = document.createElement("canvas"); cv.width = live.videoWidth; cv.height = live.videoHeight;
        cv.getContext("2d").drawImage(live, 0, 0);
        st.shots.push(cv);
        var th = document.createElement("img"); th.src = cv.toDataURL("image/jpeg", 0.6); th.style.width = "72px"; th.style.borderRadius = "8px";
        strip.appendChild(th);
      });
      row.appendChild(start); row.appendChild(shot);
      box.appendChild(row); box.appendChild(strip);
      var note = el("p", "hint"); note.textContent = LANG === "en" ? "Photos never leave the device. On a phone, allow the camera when asked." : "الصور مش بتطلع من جهازك. على الموبايل اسمح بالكاميرا لما يطلب.";
      box.appendChild(note);
    } });

  async function trimAndEnhance(cv, gray) {
    var cx = cv.getContext("2d"), w = cv.width, h = cv.height;
    var d = cx.getImageData(0, 0, w, h), p = d.data;
    function lum(i) { return 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; }
    var thr = 205;
    function rowBlank(y) { for (var x = 0; x < w; x += 3) { if (lum((y * w + x) * 4) < thr) return false; } return true; }
    function colBlank(x) { for (var y = 0; y < h; y += 3) { if (lum((y * w + x) * 4) < thr) return false; } return true; }
    var top = 0, bot = h - 1, left = 0, right = w - 1;
    while (top < bot && rowBlank(top)) top++;
    while (bot > top && rowBlank(bot)) bot--;
    while (left < right && colBlank(left)) left++;
    while (right > left && colBlank(right)) right--;
    var mw = right - left + 1, mh = bot - top + 1;
    if (mw < w * 0.2 || mh < h * 0.2) { top = 0; left = 0; mw = w; mh = h; }
    var out = document.createElement("canvas"); out.width = mw; out.height = mh;
    var oc = out.getContext("2d"); oc.drawImage(cv, left, top, mw, mh, 0, 0, mw, mh);
    if (gray) {
      var id = oc.getImageData(0, 0, mw, mh), dd = id.data;
      for (var i = 0; i < dd.length; i += 4) {
        var l = 0.299 * dd[i] + 0.587 * dd[i + 1] + 0.114 * dd[i + 2];
        l = l < 110 ? Math.max(0, l - 30) : Math.min(255, l + 45);
        dd[i] = dd[i + 1] = dd[i + 2] = l;
      }
      oc.putImageData(id, 0, 0);
    }
    return out;
  }

  /* ================= Bank statement ================= */
  reg({ id: "bank", g: "xl", ico: "🏦", beta: true,
    n: { ar: "كشف حساب بنكي → إكسل", en: "Bank statement to Excel" },
    d: { ar: "بيقرا الحركات من كشف الحساب PDF ويطلّعها صفوف: التاريخ، البيان، مدين، دائن. بيشتغل مع الكشوف اللي فيها نص مش صورة.", en: "Reads transactions out of a bank statement PDF into rows: date, description, debit, credit. Works on text-based statements, not scans." },
    fields: [
      { type: "files", id: "files", accept: ".pdf,application/pdf", label: { ar: "كشف الحساب PDF", en: "Statement PDF" } },
      { type: "select", id: "fmt", label: { ar: "الناتج", en: "Output" }, value: "xlsx",
        options: [{ v: "xlsx", n: { ar: "إكسل", en: "Excel" } }, { v: "csv", n: { ar: "CSV", en: "CSV" } }] }
    ],
    run: async function (ctx) {
      if (!ctx.files.length) throw new Error(LANG === "en" ? "Pick a PDF file." : "اختار ملف PDF.");
      var pj = await pdfJs(), X = await xlsxLib();
      var doc = await pj.getDocument({ data: await readBytes(ctx.files[0]) }).promise;
      var rows = [["التاريخ", "البيان", "مدين", "دائن", "الرصيد"]];
      var dateRe = /(\d{1,4}[-\/.]\d{1,2}[-\/.]\d{1,4})/;
      var amtRe = /(-?\d{1,3}(?:[,\u066c]?\d{3})*(?:[.\u066b]\d{2}))/g;
      for (var i = 1; i <= doc.numPages; i++) {
        ctx.status((LANG === "en" ? "Page " : "صفحة ") + i + "/" + doc.numPages + "…");
        var page = await doc.getPage(i), tc = await page.getTextContent();
        var byLine = {};
        tc.items.forEach(function (it) {
          if (!it.str || !it.str.trim()) return;
          var y = Math.round(it.transform[5] / 4) * 4;
          (byLine[y] = byLine[y] || []).push({ x: it.transform[4], s: it.str.trim() });
        });
        Object.keys(byLine).sort(function (a, b) { return b - a; }).forEach(function (y) {
          var parts = byLine[y].sort(function (a, b) { return a.x - b.x; }).map(function (o) { return o.s; });
          var line = parts.join(" ");
          var dm = line.match(dateRe);
          if (!dm) return;
          var amts = (line.replace(dm[1], "").match(amtRe) || []).map(function (a) { return +a.replace(/[,\u066c]/g, "").replace(/[\u066b]/, "."); });
          if (!amts.length) return;
          var desc = line.replace(dm[1], "").replace(amtRe, "").replace(/\s+/g, " ").trim().slice(0, 90);
          var debit = "", credit = "", bal = "";
          if (amts.length >= 3) { debit = amts[0]; credit = ""; bal = amts[amts.length - 1]; }
          else if (amts.length === 2) { debit = amts[0]; bal = amts[1]; }
          else { debit = amts[0]; }
          rows.push([cleanCell(dm[1]), desc, debit, credit, bal]);
        });
      }
      if (rows.length < 2) throw new Error(LANG === "en" ? "No transactions found — the statement may be a scan." : "مفيش حركات — يمكن الكشف صورة ممسوحة.");
      if (ctx.v.fmt === "csv") {
        var csv = rows.map(function (r) { return r.map(function (c) { return /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c; }).join(","); }).join("\n");
        ctx.out(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }), "statement.csv", (rows.length - 1) + " " + (LANG === "en" ? "rows" : "حركة"));
      } else {
        var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), "statement");
        ctx.out(new Blob([X.write(wb, { bookType: "xlsx", type: "array" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "statement.xlsx", (rows.length - 1) + " " + (LANG === "en" ? "rows" : "حركة"));
      }
      return (LANG === "en" ? "Read " + (rows.length - 1) + " transactions. Check them — this is a beta tool." : "اتقرأ " + (rows.length - 1) + " حركة. راجعها — الأداة تجريبية.");
    } });

/* ---------- boot ---------- */
  function boot() {
    document.documentElement.lang = LANG;
    document.documentElement.dir = LANG === "en" ? "ltr" : "rtl";
    $("#langBtn").textContent = t("lang");
    $("#langBtn").addEventListener("click", function () {
      try { localStorage.setItem("adawat.lang", LANG === "ar" ? "en" : "ar"); } catch (e) {}
      location.reload();
    });
    $("#privacy").textContent = LANG === "en" ? "🔒 Everything runs on your device — no file is uploaded anywhere." : "🔒 كل العمليات بتتم على جهازك — مفيش ملف بيترفع لأي سيرفر.";
    $("#footNote").textContent = LANG === "en" ? "Adawat — every tool runs in your browser. Open-source libraries only." : "أدواتي — كل أداة بتشتغل جوه المتصفح. مكتبات مفتوحة المصدر بس.";
    $("#panelBack").textContent = t("back");
    $("#panelBack").addEventListener("click", closeTool);
    $("#runBtn").addEventListener("click", runTool);
    $("#resetBtn").addEventListener("click", function () { if (current) openTool(current); });
    renderGrid();
    try {
      if (window.AdawatAuth) {
        window.AdawatAuth.onChange(function (u) {
          if (u) window.AdawatAuth.pullFavsFromCloud().then(renderGrid).catch(function () {});
          else renderGrid();
        });
      }
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

})();
