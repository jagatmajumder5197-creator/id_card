const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFcutPmsywXYfJUhTPkuB4Jz3Vp7wuY-wNjVk70bwAXkhDKvZpg_F0jk7Twk9VM1ca_Q/exec";
let allStudents = [];
let drivePhotos = [];
let batchQueue = [];
let capturedBase64 = "";
let activeStream = null;

// Initialize on load
window.addEventListener("DOMContentLoaded", () => {
  initCameraList();
  updateLivePreview();
  if (APPS_SCRIPT_URL !== "YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE") {
    loadDatabase();
  }
});

// 1. FETCH STUDENTS & DRIVE GALLERY FROM GOOGLE APPS SCRIPT
async function loadDatabase() {
  const statusEl = document.getElementById("syncStatus");
  statusEl.textContent = "Syncing...";
  try {
    const res = await fetch(APPS_SCRIPT_URL);
    const data = await res.json();
    if (data.status === "success") {
      allStudents = data.students || [];
      drivePhotos = data.drivePhotos || [];
      populateClassFilter();
      filterStudents();
      renderDriveGallery();
      statusEl.textContent = `Synced (${allStudents.length})`;
    } else {
      alert("Sync Error: " + data.message);
      statusEl.textContent = "Error";
    }
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Offline";
    alert("Could not connect to Google Apps Script. Check URL and permissions.");
  }
}

function populateClassFilter() {
  const select = document.getElementById("classFilter");
  const classes = [...new Set(allStudents.map(s => s.CLASS_SEC).filter(Boolean))].sort();
  select.innerHTML = `<option value="">All Classes (${allStudents.length})</option>` +
    classes.map(c => `<option value="${c}">${c}</option>`).join("");
}

function filterStudents() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const cls = document.getElementById("classFilter").value;
  const listEl = document.getElementById("studentList");

  const filtered = allStudents.filter(s => {
    const matchClass = !cls || s.CLASS_SEC === cls;
    const matchText = !q ||
      (s.UID && s.UID.toLowerCase().includes(q)) ||
      (s.NAME && s.NAME.toLowerCase().includes(q)) ||
      (s.ROLL && s.ROLL.toLowerCase().includes(q));
    return matchClass && matchText;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">No matching students found.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => `
    <div class="st-item" onclick='selectStudent(${JSON.stringify(s).replace(/'/g, "&#39;")})'>
      <div>
        <strong>${s.NAME || "Unnamed"}</strong>
        <small>UID: ${s.UID} &bull; ${s.CLASS_SEC} &bull; Roll: ${s.ROLL}</small>
      </div>
      <span>${s.PHOTO_URL ? "📷" : "⚠️"}</span>
    </div>
  `).join("");
}

function selectStudent(st) {
  capturedBase64 = "";
  document.getElementById("f_UID").value = st.UID || "";
  document.getElementById("f_CLASS_SEC").value = st.CLASS_SEC || "";
  document.getElementById("f_ROLL").value = st.ROLL || "";
  document.getElementById("f_NAME").value = st.NAME || "";
  document.getElementById("f_FATHER_NAME").value = st.FATHER_NAME || "";
  document.getElementById("f_ADDRESS").value = st.ADDRESS || "";
  document.getElementById("f_MOBILE_NO").value = st.MOBILE_NO || "";
  document.getElementById("f_PHOTO_URL").value = st.PHOTO_URL || "";

  if (st.PHOTO_URL) {
    document.getElementById("pStudentPhoto").src = st.PHOTO_URL;
  } else {
    document.getElementById("pStudentPhoto").src = "https://via.placeholder.com/150x180?text=NO+PHOTO";
  }
  updateLivePreview();
}

function createNewStudent() {
  capturedBase64 = "";
  document.getElementById("studentForm").reset();
  document.getElementById("f_UID").value = "UID" + Date.now().toString().slice(-6);
  document.getElementById("pStudentPhoto").src = "https://via.placeholder.com/150x180?text=NEW+PHOTO";
  updateLivePreview();
}

// 2. WEBCAM LIVE CAPTURE & COMPRESSION
async function initCameraList() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(d => d.kind === "videoinput");
    const camSelect = document.getElementById("cameraSelect");
    camSelect.innerHTML = videoDevices.map((d, i) =>
      `<option value="${d.deviceId}">${d.label || "Camera " + (i + 1)}</option>`
    ).join("");
  } catch (e) {
    console.warn("Camera enumeration requires permission first.");
  }
}

async function startWebcam() {
  if (activeStream) {
    activeStream.getTracks().forEach(t => t.stop());
  }
  const deviceId = document.getElementById("cameraSelect").value;
  try {
    activeStream = await navigator.mediaDevices.getUserMedia({
      video: deviceId ? { deviceId: { exact: deviceId } } : { width: 640, height: 480 }
    });
    document.getElementById("webcamVideo").srcObject = activeStream;
    initCameraList();
  } catch (err) {
    alert("Webcam access denied or not connected: " + err.message);
  }
}

function captureSnapshot() {
  const video = document.getElementById("webcamVideo");
  if (!video.srcObject) {
    alert("Please click 'Start Camera' first.");
    return;
  }
  const canvas = document.getElementById("captureCanvas");
  const ctx = canvas.getContext("2d");

  // Center-crop to 5:6 passport aspect ratio (300x360)
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const targetRatio = 300 / 360;
  let sx = 0, sy = 0, sWidth = vw, sHeight = vh;

  if (vw / vh > targetRatio) {
    sWidth = vh * targetRatio;
    sx = (vw - sWidth) / 2;
  } else {
    sHeight = vw / targetRatio;
    sy = (vh - sHeight) / 2;
  }

  ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, 300, 360);
  capturedBase64 = canvas.toDataURL("image/jpeg", 0.85);
  document.getElementById("pStudentPhoto").src = capturedBase64;
  document.getElementById("syncStatus").textContent = "Photo Captured (Unsaved)";
}

function handleLocalPhoto(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.getElementById("captureCanvas");
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 300, 360);
      capturedBase64 = canvas.toDataURL("image/jpeg", 0.85);
      document.getElementById("pStudentPhoto").src = capturedBase64;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function loadPhotoFromUrl() {
  const url = document.getElementById("f_PHOTO_URL").value.trim();
  if (url) {
    capturedBase64 = "";
    document.getElementById("pStudentPhoto").src = url;
  }
}

// 3. GOOGLE DRIVE (ID_PHOTO) GALLERY REUSE
function switchPhotoTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
  event.target.classList.add("active");
  document.getElementById("tab-" + tabName).classList.add("active");
}

function renderDriveGallery() {
  const q = document.getElementById("driveSearch").value.toLowerCase();
  const gallery = document.getElementById("driveGallery");
  const filtered = drivePhotos.filter(p => !q || p.name.toLowerCase().includes(q));

  if (filtered.length === 0) {
    gallery.innerHTML = `<div class="empty-state" style="grid-column:span 4;">No saved photos in ID_PHOTO folder.</div>`;
    return;
  }

  gallery.innerHTML = filtered.map(p => `
    <div class="drive-thumb" onclick="selectDrivePhoto('${p.url}')">
      <img src="${p.url}" loading="lazy" alt="${p.name}" />
      <span title="${p.name}">${p.name}</span>
    </div>
  `).join("");
}

function selectDrivePhoto(url) {
  capturedBase64 = "";
  document.getElementById("f_PHOTO_URL").value = url;
  document.getElementById("pStudentPhoto").src = url;
}

// 4. SAVE RECORD + UPLOAD PHOTO TO GOOGLE DRIVE
async function saveStudentRecord(e) {
  e.preventDefault();
  const statusEl = document.getElementById("syncStatus");
  statusEl.textContent = "Saving to Drive & Sheet...";

  const payload = {
    pin: document.getElementById("apiPin").value,
    UID: document.getElementById("f_UID").value.trim(),
    CLASS_SEC: document.getElementById("f_CLASS_SEC").value.trim(),
    ROLL: document.getElementById("f_ROLL").value.trim(),
    NAME: document.getElementById("f_NAME").value.trim(),
    FATHER_NAME: document.getElementById("f_FATHER_NAME").value.trim(),
    ADDRESS: document.getElementById("f_ADDRESS").value.trim(),
    MOBILE_NO: document.getElementById("f_MOBILE_NO").value.trim(),
    PHOTO_URL: document.getElementById("f_PHOTO_URL").value.trim(),
    imageBase64: capturedBase64
  };

  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (result.status === "success") {
      capturedBase64 = "";
      if (result.photoUrl) {
        document.getElementById("f_PHOTO_URL").value = result.photoUrl;
        document.getElementById("pStudentPhoto").src = result.photoUrl;
      }
      statusEl.textContent = "Saved!";
      await loadDatabase();
    } else {
      alert("Save Failed: " + result.message);
      statusEl.textContent = "Save Error";
    }
  } catch (err) {
    alert("Network Error while saving: " + err.message);
    statusEl.textContent = "Error";
  }
}

// 5. LIVE CARD PREVIEW & DESIGN CUSTOMIZER
function updateLivePreview() {
  const uid = document.getElementById("f_UID").value || "SKS2027001";
  document.getElementById("pName").textContent = document.getElementById("f_NAME").value || "STUDENT NAME";
  document.getElementById("pUidBadge").textContent = "UID: " + uid;
  document.getElementById("pClassSec").textContent = document.getElementById("f_CLASS_SEC").value || "-";
  document.getElementById("pRoll").textContent = document.getElementById("f_ROLL").value || "-";
  document.getElementById("pFather").textContent = document.getElementById("f_FATHER_NAME").value || "-";
  document.getElementById("pMobile").textContent = document.getElementById("f_MOBILE_NO").value || "-";
  document.getElementById("pAddress").textContent = document.getElementById("f_ADDRESS").value || "-";

  document.getElementById("pUidBadge").style.display = document.getElementById("cfgShowUid").checked ? "inline-block" : "none";
  document.getElementById("rowAddress").style.display = document.getElementById("cfgShowAddress").checked ? "table-row" : "none";

  // QR Code Handling
  const qrMode = document.getElementById("cfgQrMode").value;
  const qrContainer = document.getElementById("dynamicQrContainer");
  const staticQr = document.getElementById("staticQrImg");

  if (qrMode === "dynamic") {
    staticQr.style.display = "none";
    qrContainer.style.display = "block";
    qrContainer.innerHTML = "";
    new QRCode(qrContainer, {
      text: `UID:${uid}|NAME:${document.getElementById("f_NAME").value}|MOB:${document.getElementById("f_MOBILE_NO").value}`,
      width: 64,
      height: 64,
      correctLevel: QRCode.CorrectLevel.M
    });
  } else {
    qrContainer.style.display = "none";
    staticQr.style.display = "block";
  }
}

function applyDesignSettings() {
  const card = document.getElementById("idCardPreview");
  const orient = document.getElementById("cfgOrientation").value;
  card.className = "id-card " + orient;

  document.getElementById("pSchoolName").textContent = document.getElementById("cfgSchoolName").value;
  document.getElementById("pSubHeader").textContent = document.getElementById("cfgSubHeader").value;

  document.documentElement.style.setProperty("--primary", document.getElementById("cfgPrimaryColor").value);
  document.documentElement.style.setProperty("--accent", document.getElementById("cfgAccentColor").value);
  document.documentElement.style.setProperty("--photo-radius", document.getElementById("cfgPhotoShape").value);
  document.documentElement.style.setProperty("--font-scale", document.getElementById("cfgFontScale").value / 100);
  document.documentElement.style.setProperty("--photo-offset", document.getElementById("cfgPhotoOffset").value + "px");

  document.getElementById("cardBgImg").style.display = document.getElementById("cfgShowBg").checked ? "block" : "none";
}

function resetDesignSettings() {
  document.getElementById("cfgOrientation").value = "vertical";
  document.getElementById("cfgPrimaryColor").value = "#0f3d7a";
  document.getElementById("cfgAccentColor").value = "#c81e51";
  document.getElementById("cfgPhotoShape").value = "6px";
  document.getElementById("cfgFontScale").value = 100;
  document.getElementById("cfgPhotoOffset").value = 0;
  applyDesignSettings();
}

// 6. SINGLE & BATCH CR80 PVC PRINTING
function printSingleCard() {
  const printArea = document.getElementById("printArea");
  const cardClone = document.getElementById("idCardPreview").cloneNode(true);
  printArea.innerHTML = "";
  printArea.appendChild(cardClone);
  window.print();
}

function addToPrintQueue() {
  const cardClone = document.getElementById("idCardPreview").cloneNode(true);
  const name = document.getElementById("f_NAME").value || "Unnamed";
  const uid = document.getElementById("f_UID").value || "N/A";
  batchQueue.push({ uid, name, html: cardClone.outerHTML });
  document.getElementById("queueCount").textContent = batchQueue.length;
}

function openBatchModal() {
  const list = document.getElementById("batchList");
  list.innerHTML = batchQueue.length === 0
    ? "<p>Queue is empty. Add cards using '+ Add to Batch Queue'.</p>"
    : batchQueue.map((item, idx) => `<div>${idx + 1}. <strong>${item.name}</strong> (${item.uid})</div>`).join("");
  document.getElementById("batchModal").style.display = "flex";
}

function closeBatchModal() {
  document.getElementById("batchModal").style.display = "none";
}

function clearBatchQueue() {
  batchQueue = [];
  document.getElementById("queueCount").textContent = "0";
  openBatchModal();
}

function printBatchCards() {
  if (batchQueue.length === 0) return;
  closeBatchModal();
  const printArea = document.getElementById("printArea");
  printArea.innerHTML = batchQueue.map(item => item.html).join("");
  window.print();
}
