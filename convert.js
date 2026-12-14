/* convert.js — محرّك التحويل. كل العمليات بتتم جوه المتصفح، مفيش أي رفع لسيرفر. */
(function () {
  'use strict';

  const IMG_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
  const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

  const extOf = (name) => ((name.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1] || '').toLowerCase();
  const baseOf = (name) => name.replace(/\.[^.]+$/, '');

  const isImage = (f) => (f.type || '').startsWith('image/') || IMG_RE.test(f.name);
  const isPdf = (f) => f.type === 'application/pdf' || extOf(f.name) === 'pdf';
  const isDocx = (f) => extOf(f.name) === 'docx';
  const isXlsx = (f) => extOf(f.name) === 'xlsx';
  const isXls = (f) => extOf(f.name) === 'xls';
  const isCsv = (f) => extOf(f.name) === 'csv' || f.type === 'text/csv';
  const isJson = (f) => extOf(f.name) === 'json' || f.type === 'application/json';

  function fmtSize(n) {
    if (n < 1024) return n + ' بايت';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' كيلوبايت';
    return (n / 1024 / 1024).toFixed(2) + ' ميجا';
  }

  function groupOf(files) {
    if (!files.length) return null;
    if (files.every(isImage)) return 'image';
    if (files.every(isPdf)) return 'pdf';
    if (files.length === 1 && isDocx(files[0])) return 'docx';
    if (files.every(isXlsx)) return 'xlsx';
    if (files.length === 1 && isXls(files[0])) return 'xls';
    if (files.length === 1 && isCsv(files[0])) return 'csv';
    if (files.length === 1 && isJson(files[0])) return 'json';
    return 'mixed';
  }

  function targetsFor(files) {
    const g = groupOf(files);
    if (g === 'image') {
      return [
        { value: 'jpg', label: 'JPG', quality: true },
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WEBP', quality: true },
        { value: 'pdf', label: 'PDF (صفحة لكل صورة)', pageSize: true }
      ];
    }
    if (g === 'pdf') {
      const t = [
        { value: 'png', label: 'صور PNG (صفحة لكل ملف)' },
        { value: 'jpg', label: 'صور JPG (صفحة لكل ملف)', quality: true }
      ];
      if (files.length > 1) t.push({ value: 'pdf-merge', label: 'دمج الملفات في PDF واحد' });
      else t.push({ value: 'pdf-pages', label: 'استخراج صفحات في PDF جديد', range: true });
      return t;
    }
    if (g === 'docx') return [
      { value: 'txt', label: 'نص TXT' },
      { value: 'html', label: 'صفحة HTML' }
    ];
    if (g === 'xlsx') return [
      { value: 'csv', label: 'CSV (شيت لكل ملف)' },
      { value: 'json', label: 'JSON' }
    ];
    if (g === 'xls') return [
      { value: 'csv', label: 'CSV', warn: 'صيغة xls القديمة مش مدعومة. افتح الملف في إكسل واعمله حفظ باسم xlsx.' }
    ];
    if (g === 'csv') return [
      { value: 'xlsx', label: 'Excel (xlsx)' },
      { value: 'json', label: 'JSON' }
    ];
    if (g === 'json') return [{ value: 'csv', label: 'CSV' }];
    return [];
  }

  /* ---------------- أدوات مساعدة ---------------- */

  function download(blob, name) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function zipFiles(items, zipName) {
    if (!window.JSZip) throw new Error('مكتبة ZIP مش محمّلة');
    const zip = new JSZip();
    const used = {};
    for (const it of items) {
      let name = it.name;
      if (used[name]) {
        const dot = name.lastIndexOf('.');
        const b = dot > 0 ? name.slice(0, dot) : name;
        const e = dot > 0 ? name.slice(dot) : '';
        used[name] += 1;
        name = b + '-' + used[name] + e;
      } else used[name] = 1;
      zip.file(name, it.blob);
    }
    return await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  }

  async function toCanvas(file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file);
    } catch (e) {
      throw new Error('المتصفح مش قادر يقرا الصورة دي (' + (extOf(file.name) || 'صيغة غير معروفة') + '). جرّب JPG أو PNG.');
    }
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close();
    return c;
  }

  function canvasBlob(canvas, mime, quality) {
    return new Promise((res, rej) => {
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر إنتاج الملف من المتصفح'))), mime, quality);
    });
  }

  async function imageToBlob(file, mime, quality) {
    const src = await toCanvas(file);
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(src, 0, 0);
    return await canvasBlob(c, mime, quality);
  }

  /* ---------------- تحويل الصور ---------------- */

  async function convertImages(files, target, opts) {
    const out = [];
    for (const f of files) {
      if (target === 'pdf') continue;
      const mime = MIME[target];
      const ext = target === 'jpeg' ? 'jpg' : target;
      const blob = await imageToBlob(f, mime, opts.quality);
      out.push({ name: baseOf(f.name) + '.' + ext, blob });
    }
    if (target === 'pdf') return await imagesToPdf(files, opts);
    return out;
  }

  async function imagesToPdf(files, opts) {
    if (!window.PDFLib) throw new Error('مكتبة PDF مش محمّلة');
    const { PDFDocument } = window.PDFLib;
    const doc = await PDFDocument.create();
    const A4 = [595.28, 841.89];

    for (const f of files) {
      const e = extOf(f.name);
      let img;
      if (e === 'jpg' || e === 'jpeg' || f.type === 'image/jpeg') {
        img = await doc.embedJpg(await f.arrayBuffer());
      } else if (e === 'png' || f.type === 'image/png') {
        try {
          img = await doc.embedPng(await f.arrayBuffer());
        } catch (err) {
          const blob = await imageToBlob(f, 'image/jpeg', 0.92);
          img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        }
      } else {
        const blob = await imageToBlob(f, 'image/jpeg', 0.92);
        img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      }

      if (opts.pageSize === 'auto') {
        const page = doc.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      } else {
        const page = doc.addPage(A4);
        const m = 24;
        const scale = Math.min((A4[0] - 2 * m) / img.width, (A4[1] - 2 * m) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        page.drawImage(img, { x: (A4[0] - w) / 2, y: (A4[1] - h) / 2, width: w, height: h });
      }
    }

    const bytes = await doc.save();
    return [{ name: 'صور.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }];
  }

  /* ---------------- PDF ---------------- */

  function ensurePdfJs() {
    if (!window.pdfjsLib) throw new Error('مكتبة قراءة PDF مش محمّلة');
    if (!window.pdfjsLib.__workerSet) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      window.pdfjsLib.__workerSet = true;
    }
  }

  async function pdfToImages(file, mime, opts) {
    ensurePdfJs();
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await window.pdfjsLib.getDocument({ data }).promise;
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const out = [];
    const scale = opts.pdfScale || 2;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.ceil(vp.width);
      c.height = Math.ceil(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await canvasBlob(c, mime, opts.quality);
      out.push({ name: baseOf(file.name) + '-صفحة-' + i + '.' + ext, blob });
      if (opts.onProgress) opts.onProgress(i, pdf.numPages);
    }
    return out;
  }

  async function pdfMerge(files) {
    const { PDFDocument } = window.PDFLib;
    const out = await PDFDocument.create();
    for (const f of files) {
      const src = await PDFDocument.load(await f.arrayBuffer());
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
    }
    const bytes = await out.save();
    return [{ name: 'مدموج.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }];
  }

  function parseRange(text, total) {
    const idx = [];
    for (const part of String(text || '').split(',')) {
      const p = part.trim();
      if (!p) continue;
      const m = /^(\d+)\s*-\s*(\d+)$/.exec(p);
      if (m) {
        let a = +m[1];
        let b = +m[2];
        if (a > b) [a, b] = [b, a];
        for (let i = a; i <= b; i++) if (i >= 1 && i <= total) idx.push(i - 1);
      } else if (/^\d+$/.test(p)) {
        const n = +p;
        if (n >= 1 && n <= total) idx.push(n - 1);
      }
    }
    return [...new Set(idx)];
  }

  async function pdfExtract(file, rangeText) {
    const { PDFDocument } = window.PDFLib;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const total = src.getPageCount();
    const idx = parseRange(rangeText, total);
    if (!idx.length) throw new Error('اكتب أرقام الصفحات بشكل صح، مثال: 1-3,5 (الملف فيه ' + total + ' صفحة)');
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, idx);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return [{ name: baseOf(file.name) + '-صفحات.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }];
  }

  /* ---------------- Word (docx) ---------------- */

  async function docxBlocks(file) {
    if (!window.JSZip) throw new Error('مكتبة ZIP مش محمّلة');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const f = zip.file('word/document.xml');
    if (!f) throw new Error('الملف مش مستند Word صالح (docx).');
    const xml = await f.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const root = doc.documentElement;
    const body = root.querySelector('body') || root;
    const blocks = [];
    collectBlocks(body, blocks);
    return blocks;
  }

  function styleOf(p) {
    for (const c of p.children || []) {
      if (c.localName === 'pPr') {
        for (const s of c.children) {
          if (s.localName === 'pStyle') return (s.getAttribute('w:val') || '').toLowerCase();
        }
      }
    }
    return '';
  }

  function runsOf(p) {
    const runs = [];
    const walk = (node, fmt) => {
      for (const c of node.children || []) {
        const n = c.localName;
        if (n === 'rPr') {
          const f = Object.assign({}, fmt);
          for (const r of c.children) {
            if (r.localName === 'b') f.b = true;
            else if (r.localName === 'i') f.i = true;
            else if (r.localName === 'u') f.u = true;
          }
          walk(c, f);
        } else if (n === 'r') {
          walk(c, fmt);
        } else if (n === 't') {
          runs.push(Object.assign({ text: c.textContent || '' }, fmt));
        } else if (n === 'tab') {
          runs.push(Object.assign({ text: '\t' }, fmt));
        } else if (n === 'br' || n === 'cr') {
          runs.push(Object.assign({ text: '\n' }, fmt));
        } else if (n === 'hyperlink' || n === 'ins' || n === 'smartTag' || n === 'sdt' || n === 'sdtContent') {
          walk(c, fmt);
        }
      }
    };
    walk(p, {});
    return runs;
  }

  function tableRows(tbl) {
    const rows = [];
    const collectRows = (node) => {
      for (const c of node.children || []) {
        if (c.localName === 'tr') {
          const cells = [];
          for (const tc of c.children) {
            if (tc.localName !== 'tc') continue;
            let txt = '';
            for (const p of tc.getElementsByTagName('*')) {
              if (p.localName === 'p') txt += (txt ? ' ' : '') + runsOf(p).map((r) => r.text).join('');
            }
            cells.push(txt.trim());
          }
          rows.push(cells);
        } else if (c.localName === 'sdt' || c.localName === 'sdtContent' || c.localName === 'tbl') {
          if (c.localName === 'tbl') collectRows(c);
          else collectRows(c);
        }
      }
    };
    collectRows(tbl);
    return rows;
  }

  function collectBlocks(node, out) {
    for (const child of node.children || []) {
      const n = child.localName;
      if (n === 'p') out.push({ type: 'p', runs: runsOf(child), style: styleOf(child) });
      else if (n === 'tbl') out.push({ type: 'table', rows: tableRows(child) });
      else if (n === 'sdt' || n === 'sdtContent' || n === 'txbxContent') collectBlocks(child, out);
    }
  }

  const escHtml = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function blocksToText(blocks) {
    const lines = [];
    for (const b of blocks) {
      if (b.type === 'table') {
        for (const row of b.rows) lines.push(row.join(' | '));
      } else {
        lines.push(b.runs.map((r) => r.text).join(''));
      }
    }
    return lines.join('\n');
  }

  function blocksToHtml(blocks, title) {
    let body = '';
    for (const b of blocks) {
      if (b.type === 'table') {
        body += '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;margin:12px 0">';
        for (const row of b.rows) {
          body += '<tr>' + row.map((c) => '<td>' + escHtml(c) + '</td>').join('') + '</tr>';
        }
        body += '</table>';
      } else {
        const inner = b.runs
          .map((r) => {
            let t = escHtml(r.text).replace(/\t/g, ' ').replace(/\n/g, '<br>');
            if (r.b) t = '<strong>' + t + '</strong>';
            if (r.i) t = '<em>' + t + '</em>';
            if (r.u) t = '<u>' + t + '</u>';
            return t;
          })
          .join('');
        const st = (b.style || '').toLowerCase();
        const m = /^heading([1-4])$/.exec(st);
        if (m) body += '<h' + m[1] + '>' + (inner || '&nbsp;') + '</h' + m[1] + '>';
        else if (st === 'title') body += '<h1>' + (inner || '&nbsp;') + '</h1>';
        else if (!inner.trim()) body += '<p>&nbsp;</p>';
        else body += '<p>' + inner + '</p>';
      }
    }
    return (
      '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n<meta charset="utf-8">\n' +
      '<title>' + escHtml(title || 'مستند') + '</title>\n' +
      '<style>body{font-family:"Cairo","Segoe UI",Tahoma,sans-serif;line-height:1.9;max-width:820px;margin:32px auto;padding:0 18px;color:#12211f}' +
      'h1,h2,h3{line-height:1.4}table{border-color:#dde6e4}td{padding:6px 10px}</style>\n</head>\n<body>\n' +
      body +
      '\n</body>\n</html>\n'
    );
  }

  async function convertDocx(file, target) {
    const blocks = await docxBlocks(file);
    if (target === 'txt') {
      return [{ name: baseOf(file.name) + '.txt', blob: new Blob([blocksToText(blocks)], { type: 'text/plain;charset=utf-8' }) }];
    }
    return [
      {
        name: baseOf(file.name) + '.html',
        blob: new Blob([blocksToHtml(blocks, baseOf(file.name))], { type: 'text/html;charset=utf-8' })
      }
    ];
  }

  /* ---------------- Excel ---------------- */

  const colIndex = (ref) => {
    const m = /^([A-Z]+)/.exec(ref || '');
    if (!m) return 0;
    let n = 0;
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  function sheetRows(xmlDoc, shared) {
    const rows = [];
    for (const row of xmlDoc.getElementsByTagName('row')) {
      const cells = [];
      for (const c of row.getElementsByTagName('c')) {
        const ci = colIndex(c.getAttribute('r'));
        const t = c.getAttribute('t');
        let val = '';
        if (t === 's') {
          const v = c.getElementsByTagName('v')[0];
          val = v ? shared[+v.textContent] || '' : '';
        } else if (t === 'inlineStr') {
          const is = c.getElementsByTagName('is')[0];
          val = is ? is.textContent : '';
        } else if (t === 'b') {
          const v = c.getElementsByTagName('v')[0];
          val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const v = c.getElementsByTagName('v')[0];
          val = v ? v.textContent : '';
        }
        while (cells.length < ci) cells.push('');
        cells[ci] = val;
      }
      rows.push(cells);
    }
    return rows;
  }

  async function readXlsx(file) {
    if (!window.JSZip) throw new Error('مكتبة ZIP مش محمّلة');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const parse = async (p) => {
      const f = zip.file(p);
      if (!f) return null;
      return new DOMParser().parseFromString(await f.async('string'), 'application/xml');
    };
    const wb = await parse('xl/workbook.xml');
    if (!wb) throw new Error('الملف مش مصنّف Excel صالح (xlsx).');

    const relsDoc = await parse('xl/_rels/workbook.xml.rels');
    const relMap = {};
    if (relsDoc) {
      for (const r of relsDoc.getElementsByTagName('Relationship')) {
        relMap[r.getAttribute('Id')] = r.getAttribute('Target');
      }
    }

    const shared = [];
    const ss = await parse('xl/sharedStrings.xml');
    if (ss) {
      for (const si of ss.getElementsByTagName('si')) {
        let s = '';
        for (const t of si.getElementsByTagName('t')) s += t.textContent;
        shared.push(s);
      }
    }

    const sheets = [];
    for (const sh of wb.getElementsByTagName('sheet')) {
      const name = sh.getAttribute('name') || 'Sheet';
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = relMap[rid] || '';
      if (target && target.charAt(0) === '/') target = target.slice(1);
      else if (target && !target.startsWith('xl/')) target = 'xl/' + target.replace(/^\.\//, '');
      const sx = await parse(target || 'xl/worksheets/sheet1.xml');
      if (!sx) continue;
      sheets.push({ name, rows: sheetRows(sx, shared) });
    }
    if (!sheets.length) throw new Error('مفيش شيتات اتقرأت من الملف.');
    return sheets;
  }

  function toCsv(rows) {
    return rows
      .map((r) =>
        r
          .map((v) => {
            const s = v == null ? '' : String(v);
            return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          })
          .join(',')
      )
      .join('\r\n');
  }

  function parseCsv(text) {
    text = String(text).replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let cell = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else q = false;
        } else cell += ch;
        continue;
      }
      if (ch === '"') q = true;
      else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        /* skip */
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += ch;
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }

  const colName = (i) => {
    let s = '';
    let n = i + 1;
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };

  async function rowsToXlsx(rows, sheetName) {
    if (!window.JSZip) throw new Error('مكتبة ZIP مش محمّلة');
    const zip = new JSZip();
    const esc = (s) =>
      String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    let sheet =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
    rows.forEach((r, ri) => {
      sheet += '<row r="' + (ri + 1) + '">';
      r.forEach((v, ci) => {
        const ref = colName(ci) + (ri + 1);
        const s = v == null ? '' : String(v);
        if (s === '') return;
        const isNum = /^-?\d+(\.\d+)?$/.test(s) && s.length < 15 && !/^-?0\d/.test(s);
        if (isNum) sheet += '<c r="' + ref + '"><v>' + s + '</v></c>';
        else sheet += '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + esc(s) + '</t></is></c>';
      });
      sheet += '</row>';
    });
    sheet += '</sheetData></worksheet>';

    zip.file(
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>'
    );
    zip.file(
      '_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    );
    zip.file(
      'xl/workbook.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="' + esc(sheetName || 'Sheet1') + '" sheetId="1" r:id="rId1"/></sheets></workbook>'
    );
    zip.file(
      'xl/_rels/workbook.xml.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>'
    );
    zip.file('xl/worksheets/sheet1.xml', sheet);
    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      compression: 'DEFLATE'
    });
  }

  async function xlsxToCsvOrJson(file, target) {
    const sheets = await readXlsx(file);
    const out = [];
    if (target === 'csv') {
      for (const s of sheets) {
        const name = sheets.length > 1 ? baseOf(file.name) + '-' + s.name + '.csv' : baseOf(file.name) + '.csv';
        out.push({ name, blob: new Blob(['\uFEFF' + toCsv(s.rows)], { type: 'text/csv;charset=utf-8' }) });
      }
    } else {
      const obj = {};
      for (const s of sheets) {
        const header = s.rows[0] || [];
        obj[s.name] = s.rows.slice(1).map((r) => {
          const o = {};
          header.forEach((h, i) => (o[h || 'عمود' + (i + 1)] = r[i] == null ? '' : r[i]));
          return o;
        });
      }
      out.push({
        name: baseOf(file.name) + '.json',
        blob: new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' })
      });
    }
    return out;
  }

  async function csvToXlsx(file) {
    const text = await file.text();
    const rows = parseCsv(text);
    const blob = await rowsToXlsx(rows, 'Sheet1');
    return [{ name: baseOf(file.name) + '.xlsx', blob }];
  }

  async function csvToJson(file) {
    const rows = parseCsv(await file.text());
    const header = rows[0] || [];
    const list = rows.slice(1).map((r) => {
      const o = {};
      header.forEach((h, i) => (o[h || 'عمود' + (i + 1)] = r[i] == null ? '' : r[i]));
      return o;
    });
    return [
      {
        name: baseOf(file.name) + '.json',
        blob: new Blob([JSON.stringify(list, null, 2)], { type: 'application/json;charset=utf-8' })
      }
    ];
  }

  async function jsonToCsv(file) {
    const data = JSON.parse(await file.text());
    let rows = [];
    if (Array.isArray(data)) {
      if (!data.length) throw new Error('ملف JSON فاضي.');
      if (Array.isArray(data[0])) rows = data;
      else {
        const keys = [...new Set(data.flatMap((o) => Object.keys(o || {})))];
        rows = [keys, ...data.map((o) => keys.map((k) => (o && o[k] != null ? (typeof o[k] === 'object' ? JSON.stringify(o[k]) : o[k]) : '')))];
      }
    } else if (data && typeof data === 'object') {
      const keys = Object.keys(data);
      rows = [['المفتاح', 'القيمة'], ...keys.map((k) => [k, typeof data[k] === 'object' ? JSON.stringify(data[k]) : data[k]])];
    } else throw new Error('ملف JSON لازم يكون قائمة أو كائن.');
    return [
      {
        name: baseOf(file.name) + '.csv',
        blob: new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })
      }
    ];
  }

  /* ---------------- الواجهة العامة ---------------- */

  async function run(files, target, opts) {
    opts = opts || {};
    const g = groupOf(files);
    if (g === 'image') return await convertImages(files, target, opts);
    if (g === 'pdf') {
      if (target === 'png') {
        let out = [];
        for (const f of files) out = out.concat(await pdfToImages(f, 'image/png', opts));
        return out;
      }
      if (target === 'jpg') {
        let out = [];
        for (const f of files) out = out.concat(await pdfToImages(f, 'image/jpeg', opts));
        return out;
      }
      if (target === 'pdf-merge') return await pdfMerge(files);
      if (target === 'pdf-pages') return await pdfExtract(files[0], opts.range);
    }
    if (g === 'docx') return await convertDocx(files[0], target);
    if (g === 'xlsx') return await xlsxToCsvOrJson(files[0], target);
    if (g === 'csv') return target === 'xlsx' ? await csvToXlsx(files[0]) : await csvToJson(files[0]);
    if (g === 'json') return await jsonToCsv(files[0]);
    throw new Error('مش عارف أحوّل الملفات دي. اختار ملفات من نوع واحد.');
  }

  /* ---------------- ضغط الصور ---------------- */

  async function compressImage(file, opts) {
    const src = await toCanvas(file);
    let w = src.width;
    let h = src.height;
    const max = opts.max || 0;
    if (max && (w > max || h > max)) {
      const k = Math.min(max / w, max / h);
      w = Math.round(w * k);
      h = Math.round(h * k);
    }
    let mime = opts.format && opts.format !== 'keep' ? MIME[opts.format] || 'image/jpeg' : '';
    if (!mime) {
      const e = extOf(file.name);
      mime = e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : 'image/jpeg';
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, w, h);
    const blob = await canvasBlob(c, mime, opts.quality);
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    return {
      name: baseOf(file.name) + '-مضغوط.' + ext,
      blob,
      before: file.size,
      after: blob.size,
      width: w,
      height: h
    };
  }

  window.CV = {
    groupOf,
    targetsFor,
    run,
    compressImage,
    download,
    zipFiles,
    fmtSize,
    parseCsv,
    rowsToXlsx,
    toCsv,
    isImage
  };
})();
