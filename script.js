'use strict';

// Apps Script Web App (/exec) URL
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby-OIqG-Hj9XxrM8Zkn2QUEeTn1KzQK1qkxirqnj3PLtq2V5-EEpnGYS4HwhmDWWHLbxg/exec';
const $ = id => document.getElementById(id);
const FIELDS = ['UID', 'CLASS_SEC', 'ROLL', 'NAME', 'FATHER_NAME', 'ADDRESS', 'MOBILE_NO', 'PHOTO_URL'];
const OPTS = ['orient', 'qrMode', 'title', 'sub', 'schoolPhone', 'primary', 'accent', 'shape', 'scale', 'offset', 'useBg', 'showAddr'];
const DEFAULTS = Object.fromEntries(
  OPTS.filter(k => $(k)).map(k => [k, $(k).type === 'checkbox' ? $(k).checked : $(k).value])
);

let students = [], photos = [], queue = [], photoData = '', stream = null;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const say = m => { if ($('status')) $('status').textContent = m; };

function toProperCase(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w+/g, w => w.charAt(0).toUpperCase() + w.slice(1));
}

function normalize(r) {
  const u = {};
  for (const k in r) u[k.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')] = r[k];
  const pick = (...keys) => String(keys.map(k => u[k]).find(v => v !== undefined && v !== '') ?? '').trim();
  return {
    UID: pick('UID'),
    CLASS_SEC: pick('CLASS_SEC', 'CLASS'),
    ROLL: pick('ROLL'),
    NAME: pick('NAME'),
    FATHER_NAME: pick('FATHER_NAME', 'FATHERS_NAME'),
    ADDRESS: pick('ADDRESS'),
    MOBILE_NO: pick('MOBILE_NO', 'PHONE_NO'),
    PHOTO_URL: pick('PHOTO_URL')
  };
}

function driveUrl(url) {
  const m = String(url || '').match(/drive\.google\.com\/(?:file\/d\/|(?:open|uc|thumbnail)\?(?:.*&)?id=)([\w-]+)/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w800` : (url || '');
}

const readForm = () => Object.fromEntries(FIELDS.map(k => [k, $(k).value.trim()]));
const current = () => ({ ...readForm(), photoData });

function qrData(s) {
  if ($('qrMode')?.value === 'static' || typeof qrcode !== 'function') return 'Images/qr.png';
  try {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const q = qrcode(0, 'M');
    q.addData(`UID: ${s.UID}\nName: ${s.NAME}\nClass: ${s.CLASS_SEC}\nRoll: ${s.ROLL}\nPhone: ${s.MOBILE_NO}`);
    q.make();
    return q.createDataURL(6, 12);
  } catch (e) {
    say('QR not created: data is too large.');
    return 'Images/qr.png';
  }
}

const img = (src, cls = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="" onerror="this.style.display='none'">` : '';

function buildCard(s, isPreview) {
  const o = $('orient')?.value || 'vertical';
  const title = $('title')?.value || '';
  const sub = $('sub')?.value || '';
  const phone = $('schoolPhone')?.value || '';
  const v = o === 'vertical';
  const fs = Number($('scale')?.value) || 1;

  const fit = (text, width, max) => Math.min(max, width / (Math.max(String(text || '').length, 1) * 0.68)).toFixed(2);
  const titleSize = v
    ? Math.min(4.0, 28 / (Math.max(...title.split(' ').map(x => x.length), 1) * 0.82), 56 / (Math.max(title.length, 1) * 0.85))
    : fit(title, 68, 4.4);

  const classSecText = String(s.CLASS_SEC || '').trim().replace(/[\s_-]+/g, ' / ');
  const fatherText = toProperCase(s.FATHER_NAME);
  const addrText = toProperCase(s.ADDRESS);
  const nameText = String(s.NAME || '').trim().toUpperCase();

  const field = (label, val, cls = '') =>
    `<div class="f ${cls}"><b>${label}</b><b>:</b><span>${esc(val)}</span></div>`;

  const primary = $('primary')?.value || '#0b2a6f';
  const accent = $('accent')?.value || '#14a85a';
  const shape = $('shape')?.value || '1.5mm';
  const offset = $('offset')?.value || '0';
  const useBg = $('useBg')?.checked ?? true;
  const showAddr = $('showAddr')?.checked ?? true;

  return `<div class="card ${o} no-band" style="--p:${primary};--a:${accent};--r:${shape};--s:${fs};--y:${offset}mm">
    ${useBg ? img('Images/bg.png', 'bg') : ''}
    ${img('Images/logo.png', 'logo')}
    <div class="school" style="font-size:${Number(titleSize).toFixed(2)}mm">${esc(title)}</div>
    <div class="qr"${isPreview ? ' id="dynamicQrContainer"' : ''}>${img(qrData(s))}</div>
    <div class="sub" style="font-size:${fit(sub, v ? 70 : 82, 2.7)}mm">${sub ? '📍 ' + esc(sub) : ''}</div>
    <div class="tel">${phone ? '📞 ' + esc(phone) : ''}</div>
    <div class="photo">${img(s.photoData || driveUrl(s.PHOTO_URL))}</div>
    <div class="name" style="font-size:${(fit(nameText, v ? 49 : 53, 3.8) * fs).toFixed(2)}mm">${esc(nameText)}</div>
    <div class="info">
      ${field("Father's Name", fatherText)}
      ${field('Class / Sec', classSecText)}
      ${field('Roll No', s.ROLL)}
      ${field('Contact No', s.MOBILE_NO)}
      ${showAddr ? field('Address', addrText, 'addr') : ''}
    </div>
    <div class="sign">${img('Images/principal.png')}Principal</div>
  </div>`;
}

function render() {
  const old = $('dynamicQrContainer');
  if (old) old.innerHTML = '';
  $('preview').innerHTML = buildCard(current(), true);
}

function fill(s) {
  FIELDS.forEach(k => { $(k).value = s[k] || ''; });
  photoData = '';
  $('fileInput').value = '';
  render();
}

function renderList() {
  const q = $('search').value.toLowerCase();
  const c = $('classFilter').value;
  $('list').innerHTML = students
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => (!c || s.CLASS_SEC === c) && `${s.UID} ${s.NAME} ${s.ROLL}`.toLowerCase().includes(q))
    .map(({ s, i }) => `<li><button data-i="${i}">${s.PHOTO_URL ? '🟢' : '🔴'} ${esc(s.NAME)}<br><small>${esc(s.UID)} | ${esc(s.CLASS_SEC)} | Roll ${esc(s.ROLL)}</small></button></li>`)
    .join('') || 'No students found.';
}

function renderGallery() {
  const q = $('photoSearch').value.toLowerCase();
  $('gallery').innerHTML = photos
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.name.toLowerCase().includes(q))
    .map(({ p, i }) => `<button data-i="${i}" title="${esc(p.name)}">${img(driveUrl(p.url))}<br>${esc(p.name)}</button>`)
    .join('');
}

function endpoint() {
  let u = APPS_SCRIPT_URL || localStorage.getItem('idcard_url');
  if (!u) {
    u = (prompt('Apps Script Web App URL (/exec)') || '').trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) throw new Error('Enter a valid /exec URL');
    localStorage.setItem('idcard_url', u);
  }
  return u;
}

async function api(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Server error');
  return data;
}

async function sync() {
  try {
    say('Syncing…');
    const d = await api(`${endpoint()}?action=getAll&pin=${encodeURIComponent($('pin').value)}`);
    students = d.students.map(normalize);
    photos = d.drivePhotos || [];
    const classes = [...new Set(students.map(s => s.CLASS_SEC).filter(Boolean))].sort();
    $('classFilter').innerHTML = '<option value="">All Class/Sec</option>' + classes.map(c => `<option>${esc(c)}</option>`).join('');
    renderList();
    renderGallery();
    say(`${students.length} students, ${photos.length} photos loaded.`);
  } catch (e) {
    say('Sync failed: ' + e.message);
  }
}

async function save() {
  const rec = readForm(), sent = photoData;
  if (!rec.UID || !rec.NAME) return say('Enter UID and Name.');
  $('saveBtn').disabled = true;
  try {
    say('Saving…');
    const d = await api(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'saveStudent', pin: $('pin').value, student: rec, photoBase64: sent })
    });
    const saved = normalize(d.student);
    const i = students.findIndex(s => s.UID === saved.UID);
    if (i < 0) students.push(saved); else students[i] = saved;
    if ($('UID').value.trim() === saved.UID) { $('PHOTO_URL').value = saved.PHOTO_URL; render(); }
    renderList();
    say('Saved: ' + saved.NAME + (d.warning ? ' — ' + d.warning : ''));
  } catch (e) {
    say('Save failed: ' + e.message);
  } finally {
    $('saveBtn').disabled = false;
  }
}

function toJpeg(source, w, h) {
  const ratio = 5 / 6, cw = Math.min(w, h * ratio), ch = cw / ratio;
  const c = document.createElement('canvas');
  c.width = 540;
  c.height = 648;
  c.getContext('2d').drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, 540, 648);
  return c.toDataURL('image/jpeg', 0.9);
}

function stopCam() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  $('video').srcObject = null;
}

async function startCam() {
  try {
    const id = $('camSelect').value;
    stopCam();
    stream = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : { facingMode: 'environment' } });
    $('video').srcObject = stream;
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const active = stream.getVideoTracks()[0].getSettings().deviceId;
    $('camSelect').innerHTML = cams.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Camera ' + (i + 1))}</option>`).join('');
    $('camSelect').value = active;
  } catch (e) {
    say('Camera could not start: ' + e.message);
  }
}

async function printCards(list) {
  if (!list.length) return say('Print queue is empty.');
  const v = $('orient').value === 'vertical';
  $('pageStyle').textContent = `@page{size:${v ? '54mm 85.6mm' : '85.6mm 54mm'};margin:0}`;
  $('printArea').innerHTML = list.map(s => buildCard(s, false)).join('');
  say('Loading images for print…');
  const loads = [...$('printArea').querySelectorAll('img')].map(im =>
    im.complete ? 1 : new Promise(r => { im.addEventListener('load', r); im.addEventListener('error', r); })
  );
  await document.fonts.ready;
  await Promise.race([Promise.all(loads), new Promise(r => setTimeout(r, 15000))]);
  const missing = [...$('printArea').querySelectorAll('.photo')].filter(p => {
    const i = p.querySelector('img');
    return !i || !i.naturalWidth;
  }).length;
  say(missing ? `${missing} card(s) have no photo. Check before printing.` : 'Print ready.');
  window.print();
}

$('syncBtn').onclick = sync;
$('saveBtn').onclick = save;
$('search').oninput = $('classFilter').onchange = renderList;
$('photoSearch').oninput = renderGallery;
$('list').onclick = e => { const b = e.target.closest('button'); if (b) fill(students[b.dataset.i]); };
$('gallery').onclick = e => { const b = e.target.closest('button'); if (b) { $('PHOTO_URL').value = photos[b.dataset.i].url; photoData = ''; render(); } };
FIELDS.forEach(k => $(k).addEventListener('input', () => { if (k === 'PHOTO_URL') photoData = ''; render(); }));
OPTS.forEach(k => { if ($(k)) $(k).addEventListener('input', render); });
$('resetBtn').onclick = () => {
  OPTS.forEach(k => {
    if (!$(k)) return;
    $(k).type === 'checkbox' ? $(k).checked = DEFAULTS[k] : $(k).value = DEFAULTS[k];
  });
  render();
};
$('newBtn').onclick = () => fill({});
document.querySelector('.tabs').onclick = e => {
  const t = e.target.dataset.tab;
  if (!t) return;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b === e.target));
  document.querySelectorAll('.pane').forEach(p => { p.hidden = p.id !== t; });
  if (t !== 'cam') stopCam();
};
$('startCam').onclick = $('camSelect').onchange = startCam;
$('stopCam').onclick = stopCam;
$('capture').onclick = () => {
  const v = $('video');
  if (!v.videoWidth) return say('Start the camera first.');
  photoData = toJpeg(v, v.videoWidth, v.videoHeight);
  render();
  say('Captured. Now click Save.');
};
$('fileInput').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => { photoData = toJpeg(im, im.width, im.height); URL.revokeObjectURL(url); render(); };
  im.onerror = () => say('Could not read this image.');
  im.src = url;
};
const count = () => { $('printQueueBtn').textContent = `Print Queue (${queue.length})`; };
$('queueBtn').onclick = () => {
  const s = current();
  if (!s.UID) return say('Enter UID.');
  queue = queue.filter(q => q.UID !== s.UID).concat(s);
  count();
  say(s.NAME + ' added to the queue.');
};
$('clearQueueBtn').onclick = () => { queue = []; count(); };
$('printBtn').onclick = () => printCards([current()]);
$('printQueueBtn').onclick = () => printCards(queue);
render();
