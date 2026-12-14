/* app.js — ربط الواجهة بالمحرّك */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  /* ---------- التابات ---------- */
  $$('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.tab').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + btn.dataset.panel));
    });
  });

  /* ---------- منطقة السحب ---------- */
  function wireDrop(dropEl, inputEl, onFiles) {
    dropEl.addEventListener('click', () => inputEl.click());
    dropEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        inputEl.click();
      }
    });
    inputEl.addEventListener('change', () => {
      if (inputEl.files && inputEl.files.length) onFiles(Array.from(inputEl.files));
      inputEl.value = '';
    });
    ['dragenter', 'dragover'].forEach((ev) =>
      dropEl.addEventListener(ev, (e) => {
        e.preventDefault();
        dropEl.classList.add('over');
      })
    );
    ['dragleave', 'drop'].forEach((ev) =>
      dropEl.addEventListener(ev, (e) => {
        e.preventDefault();
        dropEl.classList.remove('over');
      })
    );
    dropEl.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      if (files.length) onFiles(files);
    });
  }

  function fileRow(file, onRemove) {
    const row = document.createElement('div');
    row.className = 'file-row';
    const name = document.createElement('span');
    name.className = 'fname';
    name.textContent = file.name;
    const size = document.createElement('span');
    size.className = 'fsize';
    size.textContent = window.CV.fmtSize(file.size);
    const x = document.createElement('button');
    x.className = 'fx';
    x.type = 'button';
    x.setAttribute('aria-label', 'حذف ' + file.name);
    x.textContent = '✕';
    x.addEventListener('click', onRemove);
    row.append(name, size, x);
    return row;
  }

  /* ================= محوّل الملفات ================= */
  const cv = {
    files: [],
    results: [],
    group: null
  };

  function cvRenderFiles() {
    const list = $('#cvFiles');
    list.innerHTML = '';
    cv.files.forEach((f, i) => {
      list.appendChild(
        fileRow(f, () => {
          cv.files.splice(i, 1);
          cvRenderFiles();
          cvSyncOptions();
        })
      );
    });
  }

  function cvSyncOptions() {
    const opts = $('#cvOptions');
    const targetSel = $('#cvTarget');
    const note = $('#cvNote');
    cv.results = [];
    $('#cvResults').innerHTML = '';
    $('#cvZip').classList.add('hidden');
    $('#cvStatus').textContent = '';
    $('#cvStatus').className = 'status';

    if (!cv.files.length) {
      opts.classList.add('hidden');
      note.textContent = '';
      cv.group = null;
      return;
    }

    const g = window.CV.groupOf(cv.files);
    cv.group = g;
    const targets = window.CV.targetsFor(cv.files);

    if (g === 'mixed' || !targets.length) {
      opts.classList.add('hidden');
      note.textContent =
        g === 'mixed'
          ? 'اختار ملفات من نفس النوع في المرة الواحدة (صور مع بعض، PDF مع بعض، وهكذا).'
          : 'النوع ده مش مدعوم للتحويل.';
      return;
    }

    note.textContent = targets[0].warn || '';
    targetSel.innerHTML = '';
    targets.forEach((t) => {
      const o = document.createElement('option');
      o.value = t.value;
      o.textContent = t.label;
      targetSel.appendChild(o);
    });
    opts.classList.remove('hidden');
    cvSyncTargetFields();
  }

  function cvCurrentTarget() {
    const v = $('#cvTarget').value;
    return window.CV.targetsFor(cv.files).find((t) => t.value === v) || {};
  }

  function cvSyncTargetFields() {
    const t = cvCurrentTarget();
    $('#cvQualityWrap').classList.toggle('hidden', !t.quality);
    $('#cvPageWrap').classList.toggle('hidden', !t.pageSize);
    $('#cvRangeWrap').classList.toggle('hidden', !t.range);
    if (t.range) {
      const total = 0;
      $('#cvRange').placeholder = 'مثال: 1-3,5';
      if (!$('#cvRange').value) $('#cvRange').value = '';
    }
  }

  function cvAddFiles(files) {
    const allowed = files.filter((f) => {
      const e = (f.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
      return (
        (f.type || '').startsWith('image/') ||
        ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'pdf', 'docx', 'xlsx', 'xls', 'csv', 'json'].includes(e)
      );
    });
    if (!allowed.length) {
      $('#cvStatus').textContent = 'الملفات دي مش من الأنواع المدعومة.';
      $('#cvStatus').className = 'status error';
      return;
    }
    cv.files = cv.files.concat(allowed);
    cvRenderFiles();
    cvSyncOptions();
  }

  function resultRow(item) {
    const row = document.createElement('div');
    row.className = 'result-row';
    const name = document.createElement('span');
    name.className = 'rname';
    name.textContent = item.name;
    const meta = document.createElement('span');
    meta.className = 'rmeta';
    meta.textContent = window.CV.fmtSize(item.blob.size);
    const btn = document.createElement('button');
    btn.className = 'btn ghost small';
    btn.type = 'button';
    btn.textContent = 'تحميل';
    btn.addEventListener('click', () => window.CV.download(item.blob, item.name));
    row.append(name, meta, btn);
    return row;
  }

  async function cvRun() {
    if (!cv.files.length) return;
    const t = cvCurrentTarget();
    const runBtn = $('#cvRun');
    const status = $('#cvStatus');
    const resultsEl = $('#cvResults');
    runBtn.disabled = true;
    resultsEl.innerHTML = '';
    cv.results = [];
    $('#cvZip').classList.add('hidden');
    status.className = 'status';
    status.textContent = 'جاري التحويل…';

    const quality = +$('#cvQuality').value / 100;
    const opts = {
      quality,
      pageSize: $('#cvPageSize').value,
      range: $('#cvRange').value,
      onProgress: (i, total) => {
        status.textContent = 'جاري تحويل الصفحة ' + i + ' من ' + total + '…';
      }
    };

    try {
      const out = await window.CV.run(cv.files, t.value, opts);
      cv.results = out;
      out.forEach((item) => resultsEl.appendChild(resultRow(item)));
      if (out.length > 1) $('#cvZip').classList.remove('hidden');
      status.className = 'status ok';
      status.textContent =
        out.length === 1
          ? 'تم التحويل: ' + out[0].name + ' (' + window.CV.fmtSize(out[0].blob.size) + ')'
          : 'تم التحويل: ' + out.length + ' ملف. اضغط «تحميل» على أي ملف، أو حمّل الكل ZIP.';
    } catch (e) {
      status.className = 'status error';
      status.textContent = 'حصلت مشكلة: ' + (e && e.message ? e.message : 'خطأ غير معروف');
    } finally {
      runBtn.disabled = false;
    }
  }

  wireDrop($('#cvDrop'), $('#cvInput'), cvAddFiles);
  $('#cvTarget').addEventListener('change', cvSyncTargetFields);
  $('#cvQuality').addEventListener('input', () => ($('#cvQualityVal').textContent = $('#cvQuality').value));
  $('#cvRun').addEventListener('click', cvRun);
  $('#cvZipBtn').addEventListener('click', async () => {
    if (!cv.results.length) return;
    const btn = $('#cvZipBtn');
    btn.disabled = true;
    try {
      const blob = await window.CV.zipFiles(cv.results, 'adawat.zip');
      window.CV.download(blob, 'ملفات-محولة.zip');
    } catch (e) {
      $('#cvStatus').className = 'status error';
      $('#cvStatus').textContent = 'تعذّر تجهيز ملف ZIP: ' + e.message;
    } finally {
      btn.disabled = false;
    }
  });

  /* ================= ضاغط الصور ================= */
  const cp = { files: [], results: [] };

  function cpRenderFiles() {
    const list = $('#cpFiles');
    list.innerHTML = '';
    cp.files.forEach((f, i) => {
      list.appendChild(
        fileRow(f, () => {
          cp.files.splice(i, 1);
          cpRenderFiles();
          cpSync();
        })
      );
    });
  }

  function cpSync() {
    const opts = $('#cpOptions');
    const status = $('#cpStatus');
    if (!cp.files.length) {
      opts.classList.add('hidden');
      return;
    }
    opts.classList.remove('hidden');
    status.textContent = '';
    status.className = 'status';
    $('#cpResults').innerHTML = '';
    $('#cpSummary').classList.add('hidden');
    $('#cpZip').classList.add('hidden');
    cp.results = [];
  }

  function cpAddFiles(files) {
    const imgs = files.filter((f) => window.CV.isImage(f));
    if (!imgs.length) {
      $('#cpStatus').className = 'status error';
      $('#cpStatus').textContent = 'الملفات دي مش صور. اختار صور JPG أو PNG أو WEBP.';
      return;
    }
    cp.files = cp.files.concat(imgs);
    cpRenderFiles();
    cpSync();
  }

  async function cpRun() {
    if (!cp.files.length) return;
    const btn = $('#cpRun');
    const status = $('#cpStatus');
    const grid = $('#cpResults');
    btn.disabled = true;
    grid.innerHTML = '';
    $('#cpSummary').classList.add('hidden');
    $('#cpZip').classList.add('hidden');
    cp.results = [];
    status.className = 'status';

    const opts = {
      quality: +$('#cpQuality').value / 100,
      max: +$('#cpMax').value,
      format: $('#cpFormat').value
    };

    let before = 0;
    let after = 0;
    let done = 0;

    for (const f of cp.files) {
      status.textContent = 'جاري ضغط ' + (done + 1) + ' من ' + cp.files.length + '…';
      try {
        const r = await window.CV.compressImage(f, opts);
        r.previewUrl = URL.createObjectURL(r.blob);
        cp.results.push(r);
        before += r.before;
        after += r.after;
        grid.appendChild(cpCard(r));
      } catch (e) {
        const err = document.createElement('div');
        err.className = 'result-row';
        err.textContent = f.name + ': ' + e.message;
        grid.appendChild(err);
      }
      done++;
      await new Promise((res) => setTimeout(res, 0));
    }

    btn.disabled = false;
    if (cp.results.length) {
      const saved = before ? Math.round((1 - after / before) * 100) : 0;
      const sum = $('#cpSummary');
      sum.classList.remove('hidden');
      sum.textContent =
        'الحجم قبل: ' + window.CV.fmtSize(before) + ' → بعد: ' + window.CV.fmtSize(after) +
        ' (وفّرت ' + saved + '%) · ' + cp.results.length + ' صورة';
      status.className = 'status ok';
      status.textContent = 'خلص الضغط.';
      if (cp.results.length > 1) $('#cpZip').classList.remove('hidden');
    } else {
      status.className = 'status error';
      status.textContent = 'مفيش صور اتضغطت.';
    }
  }

  function cpCard(r) {
    const card = document.createElement('div');
    card.className = 'card';
    const img = document.createElement('img');
    img.src = r.previewUrl;
    img.alt = r.name;
    img.loading = 'lazy';
    const body = document.createElement('div');
    body.className = 'body';

    const name = document.createElement('div');
    name.className = 'cname';
    name.textContent = r.name;

    const sizes = document.createElement('div');
    sizes.className = 'sizes';
    const saved = r.before ? Math.round((1 - r.after / r.before) * 100) : 0;
    sizes.innerHTML =
      window.CV.fmtSize(r.before) + ' → <span class="saved' + (saved < 0 ? ' negative' : '') + '">' +
      window.CV.fmtSize(r.after) + ' (' + (saved >= 0 ? '‑' : '+') + Math.abs(saved) + '%)</span>' +
      '<br>' + r.width + '×' + r.height + ' بكسل';

    const btn = document.createElement('button');
    btn.className = 'btn ghost small';
    btn.type = 'button';
    btn.textContent = 'تحميل';
    btn.addEventListener('click', () => window.CV.download(r.blob, r.name));

    body.append(name, sizes, btn);
    card.append(img, body);
    return card;
  }

  wireDrop($('#cpDrop'), $('#cpInput'), cpAddFiles);
  $('#cpQuality').addEventListener('input', () => ($('#cpQualityVal').textContent = $('#cpQuality').value));
  $('#cpRun').addEventListener('click', cpRun);
  $('#cpZipBtn').addEventListener('click', async () => {
    if (!cp.results.length) return;
    const btn = $('#cpZipBtn');
    btn.disabled = true;
    try {
      const blob = await window.CV.zipFiles(cp.results.map((r) => ({ name: r.name, blob: r.blob })), 'images.zip');
      window.CV.download(blob, 'صور-مضغوطة.zip');
    } catch (e) {
      $('#cpStatus').className = 'status error';
      $('#cpStatus').textContent = 'تعذّر تجهيز ملف ZIP: ' + e.message;
    } finally {
      btn.disabled = false;
    }
  });

  /* ================= مولّد QR ================= */
  const escWifi = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  const digits = (s) => String(s || '').replace(/[^\d+]/g, '');

  function qrPayload() {
    const type = $('#qrType').value;
    if (type === 'text') return $('#qrText').value.trim();
    if (type === 'wifi') {
      const ssid = $('#qrSsid').value.trim();
      if (!ssid) return '';
      const enc = $('#qrWenc').value;
      const pass = $('#qrWpass').value;
      const hidden = $('#qrWhidden').value === 'true';
      let s = 'WIFI:T:' + enc + ';S:' + escWifi(ssid) + ';';
      if (enc !== 'nopass') s += 'P:' + escWifi(pass) + ';';
      if (hidden) s += 'H:true;';
      return s + ';';
    }
    if (type === 'tel') {
      const n = digits($('#qrTel').value);
      return n ? 'tel:' + n : '';
    }
    if (type === 'wa') {
      const n = digits($('#qrWa').value).replace(/^\+/, '');
      if (!n) return '';
      const msg = $('#qrWaMsg').value.trim();
      return 'https://wa.me/' + n + (msg ? '?text=' + encodeURIComponent(msg) : '');
    }
    if (type === 'mail') {
      const to = $('#qrMailTo').value.trim();
      if (!to) return '';
      const q = [];
      if ($('#qrMailSub').value.trim()) q.push('subject=' + encodeURIComponent($('#qrMailSub').value.trim()));
      if ($('#qrMailBody').value.trim()) q.push('body=' + encodeURIComponent($('#qrMailBody').value.trim()));
      return 'mailto:' + to + (q.length ? '?' + q.join('&') : '');
    }
    if (type === 'sms') {
      const n = digits($('#qrSmsTo').value);
      if (!n) return '';
      const body = $('#qrSmsBody').value.trim();
      return 'SMSTO:' + n + ':' + body;
    }
    if (type === 'vcard') {
      const name = $('#qrVname').value.trim();
      if (!name) return '';
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + name + ';;;;', 'FN:' + name];
      const org = $('#qrVorg').value.trim();
      if (org) lines.push('ORG:' + org);
      const tel = digits($('#qrVtel').value);
      if (tel) lines.push('TEL;TYPE=CELL:' + tel);
      const mail = $('#qrVmail').value.trim();
      if (mail) lines.push('EMAIL:' + mail);
      const url = $('#qrVurl').value.trim();
      if (url) lines.push('URL:' + url);
      lines.push('END:VCARD');
      return lines.join('\r\n');
    }
    return '';
  }

  let lastQr = null;

  function qrSvgString(qr, margin, dark, light, px) {
    const count = qr.getModuleCount();
    const total = count + margin * 2;
    let path = '';
    for (let r = 0; r < count; r++) {
      let c = 0;
      while (c < count) {
        if (qr.isDark(r, c)) {
          let end = c;
          while (end + 1 < count && qr.isDark(r, end + 1)) end++;
          path += 'M' + (c + margin) + ' ' + (r + margin) + 'h' + (end - c + 1) + 'v1h-' + (end - c + 1) + 'z';
          c = end + 1;
        } else c++;
      }
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
      '<rect width="' + total + '" height="' + total + '" fill="' + light + '"/>' +
      '<path d="' + path + '" fill="' + dark + '"/></svg>'
    );
  }

  function renderQr() {
    const canvas = $('#qrCanvas');
    const info = $('#qrInfo');
    const ctx = canvas.getContext('2d');
    const payload = qrPayload();

    if (!payload) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 600;
      canvas.height = 600;
      info.textContent = 'املأ البيانات وهيتولّد الرمز هنا.';
      lastQr = null;
      return;
    }

    const level = $('#qrLevel').value;
    const px = +$('#qrSize').value;
    const dark = $('#qrDark').value;
    const light = $('#qrLight').value;

    let qr;
    try {
      window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
      qr = window.qrcode(0, level);
      qr.addData(payload);
      qr.make();
    } catch (e) {
      info.textContent = 'النص طويل أوي على رمز QR. قصّره شوية.';
      lastQr = null;
      return;
    }

    const margin = 4;
    const count = qr.getModuleCount();
    const total = count + margin * 2;
    const cell = Math.max(1, Math.floor(px / total));
    const size = cell * total;
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = dark;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
      }
    }

    lastQr = { qr, margin, dark, light, px };
    info.textContent =
      'أبعاد الرمز: ' + count + '×' + count + ' وحدة · مستوى التصحيح ' + level +
      ' · ' + payload.length + ' حرف';
  }

  function qrSyncFields() {
    const type = $('#qrType').value;
    $$('.qr-fields').forEach((el) => el.classList.toggle('hidden', el.dataset.for !== type));
    renderQr();
  }

  $('#qrType').addEventListener('change', qrSyncFields);
  ['#qrText', '#qrSsid', '#qrWpass', '#qrWenc', '#qrWhidden', '#qrTel', '#qrWa', '#qrWaMsg',
    '#qrMailTo', '#qrMailSub', '#qrMailBody', '#qrSmsTo', '#qrSmsBody', '#qrVname', '#qrVorg',
    '#qrVtel', '#qrVmail', '#qrVurl', '#qrLevel', '#qrSize', '#qrDark', '#qrLight'].forEach((sel) => {
    const el = $(sel);
    el.addEventListener('input', renderQr);
    el.addEventListener('change', renderQr);
  });

  $('#qrPng').addEventListener('click', () => {
    if (!lastQr) return;
    $('#qrCanvas').toBlob((blob) => {
      if (blob) window.CV.download(blob, 'qr.png');
    }, 'image/png');
  });

  $('#qrSvg').addEventListener('click', () => {
    if (!lastQr) return;
    const svg = qrSvgString(lastQr.qr, lastQr.margin, lastQr.dark, lastQr.light, lastQr.px);
    window.CV.download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'qr.svg');
  });

  /* ---------- تشغيل أولي ---------- */
  $('#qrText').value = '';
  qrSyncFields();
})();
