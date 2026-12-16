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

  function renderGrid() {
    var g = $("#grid"); g.innerHTML = "";
    GROUPS.forEach(function (grp) {
      var tools = TOOLS.filter(function (x) { return x.g === grp.id; });
      if (!tools.length) return;
      var h = el("h2", "group-h"); h.innerHTML = '<span class="ico">' + grp.ico + "</span>" + esc(L(grp.n)); g.appendChild(h);
      var grid = el("div", "grid");
      tools.forEach(function (tl) {
        var b = el("button", "tool-card");
        b.type = "button";
        b.innerHTML = '<span class="t-ico">' + (tl.ico || "•") + '</span><span class="t-name">' + esc(L(tl.n)) + "</span>" +
          '<span class="t-desc">' + esc(L(tl.d)) + "</span>" + (tl.beta ? '<span class="t-badge">' + (LANG === "en" ? "beta" : "تجريبي") + "</span>" : "");
        b.addEventListener("click", function () { openTool(tl); });
        grid.appendChild(b);
      });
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
    archivePut({ id: id + "_" + Date.now(), name: name, size: blob.size, type: blob.type, blob: blob, ts: Date.now(), tool: current ? L(current.n) : "" });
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
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
