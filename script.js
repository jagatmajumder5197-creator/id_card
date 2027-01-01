const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFcutPmsywXYfJUhTPkuB4Jz3Vp7wuY-wNjVk70bwAXkhDKvZpg_F0jk7Twk9VM1ca_Q/exec";

let students = [];
let drivePhotos = [];
let printQueue = [];
let webcamStream = null;
let capturedDataUrl = "";

function normalizeStudent(raw) {
  return {
    UID: String(raw.UID || raw.uid || "").trim(),
    CLASS_SEC: String(raw.CLASS_SEC || raw.class_sec || raw.CLASS || "").trim(),
    ROLL: String(raw.ROLL || raw.roll || "").trim(),
    NAME: String(raw.NAME || raw.name || "").trim(),
    FATHER_NAME: String(raw.FATHER_NAME || raw.father_name || raw.FATHERS_NAME || "").trim(),
    ADDRESS: String(raw.ADDRESS || raw.address || "").trim(),
    MOBILE_NO: String(raw.MOBILE_NO || raw.PHONE_NO || raw.phone_no || raw.mobile_no || "").trim(),
    PHOTO_URL: String(raw.PHOTO_URL || raw.photo_url || "").trim()
  };
}

async function loadDatabase() {
  const statusEl = document.getElementById("syncStatus");
  statusEl.textContent = "SYNCING...";
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?action=getAll`, { cache: "no-store" });
    const data = await res.json();
    if (data.status !== "success") throw new Error(data.message || "Sync failed");

    students = (data.students || []).map(normalizeStudent).filter(s => s.UID || s.NAME);
    drivePhotos = data.drivePhotos || [];

    populateClassFilter();
    renderStudentList(students);
    renderDriveGallery();
    statusEl.textContent = `Synced (${students.length})`;

    if (students.length > 0) selectStudent(students[0]);
  } catch (err) {
    console.error(err);
    statusEl.textContent = "ERROR";
    alert("Sync failed: " + err.message);
  }
}

function populateClassFilter() {
  const select = document.getElementById("classFilter");
  const classes = [...new Set(students.map(s => s.CLASS_SEC).filter(Boolean))].sort();
  select.innerHTML = `<option value="">ALL CLASSES (${students.length})</option>` +
    classes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
}

function renderStudentList(list) {
  const container = document.getElementById("studentList");
  if (!list.length) {
    container.innerHTML = `<div class="empty-state">No matching students</div>`;
    return;
  }
  container.innerHTML = list.map(s => `
    <div class="student-item" onclick='selectStudentByUid(${JSON.stringify(s.UID)})'>
      <div><strong>${escapeHtml(s.NAME)}</strong> ${s.PHOTO_URL ? "📷" : "⚠️"}</div>
      <small>UID: ${escapeHtml(s.UID)} • ${escapeHtml(s.CLASS_SEC)} • Roll: ${escapeHtml(s.ROLL)}</small>
    </div>
  `).join("");
}

function selectStudentByUid(uid) {
  const s = students.find(x => x.UID === uid);
  if (s) selectStudent(s);
}

function filterStudents() {
  const q = document.getElementById("searchInput").value.toLowerCase().trim();
  const cls = document.getElementById("classFilter").value;
  const filtered = students.filter(s => {
    const matchClass = !cls || s.CLASS_SEC === cls;
    const matchText = !q ||
      s.UID.toLowerCase().includes(q) ||
      s.NAME.toLowerCase().includes(q) ||
      s.ROLL.toLowerCase().includes(q);
    return matchClass && matchText;
  });
  renderStudentList(filtered);
}

function selectStudent(s) {
  const st = normalizeStudent(s);
  document.getElementById("f_UID").value = st.UID;
  document.getElementById("f_CLASS_SEC").value = st.CLASS_SEC;
  document.getElementById("f_ROLL").value = st.ROLL;
  document.getElementById("f_MOBILE_NO").value = st.MOBILE_NO;
  document.getElementById("f_NAME").value = st.NAME;
  document.getElementById("f_FATHER_NAME").value = st.FATHER_NAME;
  document.getElementById("f_ADDRESS").value = st.ADDRESS;
  document.getElementById("f_PHOTO_URL").value = st.PHOTO_URL;
  capturedDataUrl = "";
  updateLivePreview();
}

function createNewStudent() {
  document.getElementById("studentForm").reset();
  capturedDataUrl = "";
  updateLivePreview();
}

function updateLivePreview() {
  const uid = document.getElementById("f_UID").value.trim();
  const cls = document.getElementById("f_CLASS_SEC").value.trim();
  const roll = document.getElementById("f_ROLL").value.trim();
  const phone = document.getElementById("f_MOBILE_NO").value.trim();
  const name = document.getElementById("f_NAME").value.trim();
  const father = document.getElementById("f_FATHER_NAME").value.trim();
  const addr = document.getElementById("f_ADDRESS").value.trim();
  const photoUrl = document.getElementById("f_PHOTO_URL").value.trim();

  document.getElementById("pName").textContent = name || "STUDENT NAME";
  document.getElementById("pFather").textContent = father || "FATHER NAME";
  document.getElementById("pClassSec").textContent = cls || "-";
  document.getElementById("pRoll").textContent = roll || "-";
  document.getElementById("pMobile").textContent = phone || "-";
  document.getElementById("pAddress").textContent = addr || "-";
  document.getElementById("pUidSmall").textContent = `UID: ${uid || "-"}`;

  document.getElementById("rowAddress").style.display =
    document.getElementById("cfgShowAddress").checked ? "" : "none";

  const photoImg = document.getElementById("pStudentPhoto");
  if (capturedDataUrl) {
    photoImg.src = capturedDataUrl;
  } else if (photoUrl) {
    photoImg.src = photoUrl;
  } else {
    photoImg.src = "https://via.placeholder.com/150x180?text=PHOTO";
  }

  // QR RENDER (ALWAYS CLEAR OLD QR FIRST)
  const qrMode = document.getElementById("cfgQrMode").value;
  const dynBox = document.getElementById("dynamicQrContainer");
  const statImg = document.getElementById("staticQrImg");

  if (qrMode === "static") {
    dynBox.style.display = "none";
    statImg.style.display = "block";
  } else {
    statImg.style.display = "none";
    dynBox.style.display = "block";
    dynBox.innerHTML = "";
    const qrPayload = `${uid || "NO_UID"}|${name || ""}|${cls || ""}|${roll || ""}`;
    if (window.QRCode) {
      new QRCode(dynBox, {
        text: qrPayload,
        width: 120,
        height: 120,
        correctLevel: QRCode.CorrectLevel.M
      });
    }
  }
}

function applyDesignSettings() {
  const card = document.getElementById("idCardPreview");
  const orient = document.getElementById("cfgOrientation").value;
  card.className = `id-card ${orient}`;

  const primary = document.getElementById("cfgPrimaryColor").value;
  const accent = document.getElementById("cfgAccentColor").value;
  const radius = document.getElementById("cfgPhotoShape").value;
  const scale = (Number(document.getElementById("cfgFontScale").value) || 100) / 100;
  const offsetY = Number(document.getElementById("cfgPhotoOffset").value) || 0;

  document.documentElement.style.setProperty("--primary", primary);
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--photo-radius", radius);
  document.documentElement.style.setProperty("--font-scale", String(scale));
  document.documentElement.style.setProperty("--photo-offset-y", `${offsetY}px`);

  document.getElementById("pSchoolName").textContent = document.getElementById("cfgSchoolName").value;
  document.getElementById("pSubHeader").textContent = document.getElementById("cfgSubHeader").value;

  const bgImg = document.getElementById("cardBgImg");
  const showBg = document.getElementById("cfgShowBg").checked;
  bgImg.style.display = showBg ? "block" : "none";
}

function resetDesignSettings() {
  document.getElementById("cfgOrientation").value = "vertical";
  document.getElementById("cfgSchoolName").value = "SHRIPUR KINDERGARTEN SCHOOL";
  document.getElementById("cfgSubHeader").value = "Shripur, PO: Jharbari, PS: Goalpokher, U/D • 9593211171";
  document.getElementById("cfgPrimaryColor").value = "#0f3d7a";
  document.getElementById("cfgAccentColor").value = "#c81e51";
  document.getElementById("cfgPhotoShape").value = "6px";
  document.getElementById("cfgFontScale").value = "105";
  document.getElementById("cfgPhotoOffset").value = "0";
  document.getElementById("cfgQrMode").value = "dynamic";
  document.getElementById("cfgShowBg").checked = true;
  document.getElementById("cfgShowAddress").checked = true;
  applyDesignSettings();
  updateLivePreview();
}

function switchPhotoTab(tab) {
  document.querySelectorAll(".tab-btn").forEach((b, i) => {
    const names = ["webcam", "drive", "upload"];
    b.classList.toggle("active", names[i] === tab);
  });
  document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");
}

async function startWebcam() {
  try {
    if (webcamStream) webcamStream.getTracks().forEach(t => t.stop());
    const deviceId = document.getElementById("cameraSelect").value;
    const constraints = { video: deviceId ? { deviceId: { exact: deviceId } } : true };
    webcamStream = await navigator.mediaDevices.getUserMedia(constraints);
    document.getElementById("webcamVideo").srcObject = webcamStream;

    const devices = await navigator.mediaDevices.enumerateDevices();
    const cams = devices.filter(d => d.kind === "videoinput");
    const sel = document.getElementById("cameraSelect");
    if (cams.length && !sel.options.length) {
      sel.innerHTML = cams.map((c, i) => `<option value="${c.deviceId}">${c.label || "Camera " + (i + 1)}</option>`).join("");
    }
  } catch (err) {
    alert("Camera error: " + err.message);
  }
}

function captureSnapshot() {
  const video = document.getElementById("webcamVideo");
  const canvas = document.getElementById("captureCanvas");
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  capturedDataUrl = canvas.toDataURL("image/jpeg", 0.9);
  updateLivePreview();
}

function handleLocalPhoto(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    capturedDataUrl = reader.result;
    updateLivePreview();
  };
  reader.readAsDataURL(file);
}

function loadPhotoFromUrl() {
  capturedDataUrl = "";
  updateLivePreview();
}

function renderDriveGallery() {
  const q = (document.getElementById("driveSearch")?.value || "").toLowerCase();
  const box = document.getElementById("driveGallery");
  const list = drivePhotos.filter(p => !q || (p.name || "").toLowerCase().includes(q));
  box.innerHTML = list.map(p => `
    <img src="${escapeHtml(p.url)}" title="${escapeHtml(p.name)}" onclick="pickDrivePhoto('${escapeHtml(p.url)}')" />
  `).join("");
}

function pickDrivePhoto(url) {
  document.getElementById("f_PHOTO_URL").value = url;
  capturedDataUrl = "";
  updateLivePreview();
}

async function saveStudentRecord(e) {
  e.preventDefault();
  const statusEl = document.getElementById("syncStatus");
  statusEl.textContent = "SAVING...";

  const payload = {
    action: "saveStudent",
    pin: document.getElementById("apiPin").value,
    student: {
      UID: document.getElementById("f_UID").value.trim(),
      CLASS_SEC: document.getElementById("f_CLASS_SEC").value.trim(),
      ROLL: document.getElementById("f_ROLL").value.trim(),
      MOBILE_NO: document.getElementById("f_MOBILE_NO").value.trim(),
      NAME: document.getElementById("f_NAME").value.trim(),
      FATHER_NAME: document.getElementById("f_FATHER_NAME").value.trim(),
      ADDRESS: document.getElementById("f_ADDRESS").value.trim(),
      PHOTO_URL: document.getElementById("f_PHOTO_URL").value.trim()
    },
    photoBase64: capturedDataUrl || ""
  };

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.status !== "success") throw new Error(data.message || "Save failed");
    statusEl.textContent = "SAVED";
    await loadDatabase();
  } catch (err) {
    statusEl.textContent = "ERROR";
    alert("Save failed: " + err.message);
  }
}

function addToPrintQueue() {
  const uid = document.getElementById("f_UID").value.trim();
  const name = document.getElementById("f_NAME").value.trim();
  if (!uid && !name) return;
  printQueue.push({
    UID: uid,
    CLASS_SEC: document.getElementById("f_CLASS_SEC").value.trim(),
    ROLL: document.getElementById("f_ROLL").value.trim(),
    MOBILE_NO: document.getElementById("f_MOBILE_NO").value.trim(),
    NAME: name,
    FATHER_NAME: document.getElementById("f_FATHER_NAME").value.trim(),
    ADDRESS: document.getElementById("f_ADDRESS").value.trim(),
    PHOTO_URL: capturedDataUrl || document.getElementById("f_PHOTO_URL").value.trim()
  });
  document.getElementById("queueCount").textContent = String(printQueue.length);
}

function openBatchModal() {
  const box = document.getElementById("batchList");
  box.innerHTML = printQueue.length
    ? printQueue.map((s, i) => `<div>${i + 1}. <strong>${escapeHtml(s.NAME)}</strong> (${escapeHtml(s.UID)})</div>`).join("")
    : `<div class="empty-state">Queue is empty</div>`;
  document.getElementById("batchModal").style.display = "flex";
}
function closeBatchModal() { document.getElementById("batchModal").style.display = "none"; }
function clearBatchQueue() { printQueue = []; document.getElementById("queueCount").textContent = "0"; openBatchModal(); }

function printSingleCard() {
  const printArea = document.getElementById("printArea");
  const card = document.getElementById("idCardPreview").cloneNode(true);
  printArea.innerHTML = "";
  printArea.appendChild(card);
  window.print();
}

function printBatchCards() {
  if (!printQueue.length) return;
  const printArea = document.getElementById("printArea");
  const template = document.getElementById("idCardPreview");
  printArea.innerHTML = "";

  printQueue.forEach(s => {
    selectStudent(s);
    printArea.appendChild(template.cloneNode(true));
  });
  closeBatchModal();
  window.print();
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

window.addEventListener("DOMContentLoaded", () => {
  applyDesignSettings();
  updateLivePreview();
});
