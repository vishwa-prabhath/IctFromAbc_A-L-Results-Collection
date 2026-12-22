// ictfromabc - Results Analytics & Dot-Matrix Sri Lanka Map (Reference 1 Design)

const MAP_OFFSET_X = 170;
const MAP_OFFSET_Y = 0;

const SRI_LANKA_COAST = [
  [144.1, 40.8], [130.7, 42.1], [109.2, 47.6], [98.4, 58.7], [109.2, 68.3], [122.6, 73.8],
  [117.2, 83.4], [122.6, 94.5], [123.9, 113.7], [119.9, 135.8], [102.4, 152.3], [89, 159.2],
  [102.4, 167.5], [103.8, 188.1], [97.1, 210.2], [90.3, 229.4], [75.5, 258.4], [76.9, 273.5],
  [87.6, 292.8], [87.6, 320.3], [87.6, 347.9], [90.3, 372.7], [93, 400.2], [95.7, 430.5],
  [93, 440.1], [101.1, 469.1], [110.5, 492.5], [114.5, 513.1], [122.6, 537.9], [137.4, 560],
  [157.6, 571], [192.5, 579.2], [214, 573.7], [238.2, 560], [267.8, 551.7], [292, 537.9],
  [320.3, 518.6], [343.1, 491.1], [359.2, 458.1], [366, 427.8], [364.6, 394.7], [359.2, 364.4],
  [343.1, 331.3], [324.3, 302.4], [308.2, 273.5], [297.4, 246], [285.3, 223.9], [281.3, 211.5],
  [269.2, 185.4], [246.3, 157.8], [224.8, 127.5], [206, 105.5], [181.8, 83.4], [167, 64.2], [154.9, 50.4],
];

const DISTRICT_COORDS = {
  Jaffna: { x: 118, y: 64, dx: 18, dy: 4 },
  Kilinochchi: { x: 168.1, y: 100.5, dx: 18, dy: 4 },
  Mannar: { x: 108, y: 162, dx: -16, dy: 4, anchor: 'end' },
  Mullaitivu: { x: 216, y: 126, dx: 18, dy: 4 },
  Vavuniya: { x: 181.4, y: 189.3, dx: 18, dy: 4 },
  Trincomalee: { x: 270, y: 215, dx: 18, dy: 4 },
  Anuradhapura: { x: 168.8, y: 249.9, dx: 18, dy: 4 },
  Polonnaruwa: { x: 251.5, y: 301, dx: 18, dy: 4 },
  Puttalam: { x: 100, y: 288, dx: -16, dy: 4, anchor: 'end' },
  Kurunegala: { x: 163.3, y: 363.5, dx: 0, dy: -22, anchor: 'middle' },
  Matale: { x: 198.4, y: 366.1, dx: 18, dy: -6 },
  Batticaloa: { x: 332, y: 334, dx: 18, dy: 4 },
  Kandy: { x: 199.7, y: 390.5, dx: 18, dy: 4 },
  Ampara: { x: 336, y: 392, dx: 18, dy: 4 },
  Gampaha: { x: 115.9, y: 418.9, dx: 19, dy: 4 },
  Kegalle: { x: 161.1, y: 395.9, dx: 18, dy: 4 },
  'Nuwara Eliya': { x: 220.6, y: 437.4, dx: 18, dy: 4 },
  Badulla: { x: 256.4, y: 431.4, dx: 18, dy: -6 },
  Monaragala: { x: 296.1, y: 448, dx: 18, dy: 4 },
  Colombo: { x: 106, y: 442, dx: -20, dy: 4, anchor: 'end' },
  Kalutara: { x: 120, y: 487, dx: -18, dy: 4, anchor: 'end' },
  Ratnapura: { x: 168.2, y: 474.2, dx: 18, dy: 4 },
  Galle: { x: 148, y: 554, dx: -18, dy: 4, anchor: 'end' },
  Matara: { x: 192, y: 567, dx: 20, dy: 6 },
  Hambantota: { x: 264.9, y: 551.1, dx: 18, dy: 4 },
};

const SKIP_SHEETS = new Set(['top rank', 'toprank', 'settings', 'setting', 'summary', 'instructions', 'info', 'readme']);

const state = {
  summary: null,
  mapMode: 'ab', // 'ab' | 'top_rank'
  lastCounterValue: 0,
  calloutDistrict: '', // focused district shown in floating callout card
  selectedDistrict: '', // district opened in detail panel
  explorerScope: 'top_rank',
  explorerStream: '',
  explorerDistrict: '',
  explorerQuery: '',
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, type = 'info') {
  const wrap = $('#toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-LK', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// --- Starfield for login gate ---
function initStarfield() {
  const canvas = $('#an-starfield');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let stars = [];
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.6 + 0.5,
      s: Math.random() * 0.3 + 0.1,
      a: Math.random() * 0.6 + 0.25,
    }));
  }
  function frame() {
    if ($('#an-login-view').hidden) {
      requestAnimationFrame(frame);
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const st of stars) {
      st.y += st.s;
      if (st.y > canvas.height + 4) {
        st.y = -4;
        st.x = Math.random() * canvas.width;
      }
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${st.a})`;
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  resize();
  window.addEventListener('resize', resize);
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    requestAnimationFrame(frame);
  }
}

// --- Generate Dot-Matrix Sri Lanka SVG Once ---
function initSriLankaDotMatrix() {
  const coastPathEl = $('#sl-coast-path');
  const dotsPathEl = $('#sl-dots-path');
  if (!coastPathEl || !dotsPathEl) return;

  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = SRI_LANKA_COAST.length - 1; i < SRI_LANKA_COAST.length; j = i++) {
      const [xi, yi] = SRI_LANKA_COAST[i];
      const [xj, yj] = SRI_LANKA_COAST[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };

  const coastD =
    'M ' + SRI_LANKA_COAST.map(([x, y]) => `${x + MAP_OFFSET_X},${y + MAP_OFFSET_Y}`).join(' L ') + ' Z';
  coastPathEl.setAttribute('d', coastD);

  let dotsD = '';
  const step = 12;
  const r = 2.7;
  for (let y = 46; y <= 578; y += step) {
    for (let x = 76; x <= 366; x += step) {
      if (inside(x, y)) {
        const px = x + MAP_OFFSET_X;
        const py = y + MAP_OFFSET_Y;
        dotsD += `M ${px - r},${py} A ${r},${r} 0 1,0 ${px + r},${py} A ${r},${r} 0 1,0 ${px - r},${py} Z `;
      }
    }
  }
  dotsPathEl.setAttribute('d', dotsD);
}

// --- Auth Gate ---
function showLogin() {
  $('#an-login-view').hidden = false;
  $('#an-app-shell').hidden = true;
  $('#an-login-error').hidden = true;
  $('#an-login-code').focus();
}

async function ensureXlsxLoaded() {
  if (typeof window.XLSX !== 'undefined') return;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Spreadsheet parser failed to load. Please check your connection and refresh.'));
    document.head.appendChild(script);
  });
}

async function enterAnalytics() {
  $('#an-login-view').hidden = true;
  $('#an-app-shell').hidden = false;
  populateDistrictSelect();
  const [cfg] = await Promise.all([loadOneDriveConfig(), loadSummary()]);
  if (cfg?.url && (!state.summary || state.summary.kpis.total_unique === 0)) {
    await syncFromOneDrive(true);
  }
}

$('#an-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('#an-login-error');
  errEl.hidden = true;
  const code = $('#an-login-code').value.trim();
  if (!code) {
    errEl.textContent = 'Please enter your administrator access code.';
    errEl.hidden = false;
    return;
  }
  const btn = $('#an-login-submit');
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  try {
    await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role: 'admin', code, remember: $('#an-login-remember').checked }),
    });
    await enterAnalytics();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Open Analytics & Map';
  }
});

$('#an-btn-logout').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  showLogin();
});

// --- Toggle Sync / Upload Drawer ---
$('#an-btn-toggle-link').addEventListener('click', () => {
  const drawer = $('#an-sync-drawer');
  drawer.hidden = !drawer.hidden;
});

// --- Smart Spreadsheet Parsing (SheetJS) ---
function cleanHeader(h) {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isFormulaError(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return /^#(REF|DIV\/0|VALUE|NAME|N\/A|NUM|NULL)!?$/i.test(s) || /^Err:\d+$/i.test(s);
}

function cellStr(val) {
  if (val === null || val === undefined || isFormulaError(val)) return '';
  return String(val).trim();
}

function matchColumnKey(rawHeader) {
  const h = cleanHeader(rawHeader);
  if (!h) return null;
  if (h === 'count' || h === 'no' || h === 'sr no' || h === '#') return null;
  if (h === 'stream' || h.includes('subject stream')) return 'stream';
  if (h === 'name' || h.includes('student name') || h === 'full name') return 'name';
  if (h === 'first name') return 'first_name';
  if (h === 'last name') return 'last_name';
  if (h === 'nic' || h.includes('id number') || h.includes('identity')) return 'nic';
  if (h === 'index' || h.includes('exam index') || h.includes('index no') || h.includes('index number')) return 'exam_index';
  if (h === 'ict' || h.includes('ict grade') || h.includes('ict mark') || h.includes('ict result')) return 'ict_grade';
  if (h === 'subject 1' || h === 'sub 1' || h === 'subject1') return 'subject_1';
  if (h === 'mark 1' || h === 'grade 1' || h === 'mark1' || h === 'result 1') return 'mark_1';
  if (h === 'subject 2' || h === 'sub 2' || h === 'subject2') return 'subject_2';
  if (h === 'mark 2' || h === 'grade 2' || h === 'mark2' || h === 'result 2') return 'mark_2';
  if (h.includes('island rank') || h === 'ir' || h === 'island') return 'island_rank';
  if (h.includes('district rank') || h === 'dr' || h === 'dist rank') return 'district_rank';
  if (h === 'district' || h.includes('exam district')) return 'district';
  if (h.includes('z score') || h === 'zscore' || h === 'z') return 'z_score';
  return null;
}

function detectStreamFromSheet(sheetName, filename) {
  const combined = `${sheetName} ${filename}`.toLowerCase();
  if (/\bmaths\b|combined\s*math/.test(sheetName.toLowerCase())) return 'Maths';
  if (/\bcommerce\b/.test(sheetName.toLowerCase())) return 'Commerce';
  if (/\barts\b/.test(sheetName.toLowerCase())) return 'Arts';
  if (/\bbst\b|bio\s*system/.test(sheetName.toLowerCase())) return 'BST';
  if (/\bet\b|engineering\s*tech/.test(sheetName.toLowerCase())) return 'ET';
  if (/\bmaths\b/.test(combined)) return 'Maths';
  if (/\bcommerce\b/.test(combined)) return 'Commerce';
  if (/\barts\b/.test(combined)) return 'Arts';
  if (/\bbst\b/.test(combined)) return 'BST';
  if (/\bet\b/.test(combined)) return 'ET';
  return '';
}

function parseArrayBufferWorkbook(arrayBuffer, filename) {
  if (typeof window.XLSX === 'undefined') {
    throw new Error('Spreadsheet parser failed to load. Please refresh the page.');
  }
  const data = new Uint8Array(arrayBuffer);
  const wb = window.XLSX.read(data, { type: 'array', cellDates: false });
  const extracted = [];
  const sheetsUsed = [];
  const sheetsSkipped = [];

  for (const sheetName of wb.SheetNames) {
    const normName = sheetName.trim().toLowerCase();
    if (SKIP_SHEETS.has(normName)) {
      sheetsSkipped.push(sheetName);
      continue;
    }
    const ws = wb.Sheets[sheetName];
    const aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    if (!aoa || aoa.length < 2) continue;

    let headerRowIdx = -1;
    let colMap = {};
    for (let r = 0; r < Math.min(10, aoa.length); r++) {
      const candidate = {};
      let matches = 0;
      const row = aoa[r] || [];
      for (let c = 0; c < row.length; c++) {
        const key = matchColumnKey(row[c]);
        if (key && !(key in candidate)) {
          candidate[key] = c;
          matches++;
        }
      }
      if (matches >= 3 && ('name' in candidate || 'exam_index' in candidate || 'ict_grade' in candidate || 'nic' in candidate)) {
        headerRowIdx = r;
        colMap = candidate;
        break;
      }
    }

    if (headerRowIdx === -1) {
      sheetsSkipped.push(sheetName);
      continue;
    }

    const fallbackStream = detectStreamFromSheet(sheetName, filename);
    let sheetRows = 0;
    for (let r = headerRowIdx + 1; r < aoa.length; r++) {
      const arr = aoa[r] || [];
      const get = (k) => (k in colMap ? cellStr(arr[colMap[k]]) : '');
      let name = get('name');
      if (!name) name = [get('first_name'), get('last_name')].filter(Boolean).join(' ').trim();
      const nic = get('nic');
      const examIndex = get('exam_index');
      const ictGrade = get('ict_grade');
      if (!name && !nic && !examIndex && !ictGrade) continue;

      extracted.push({
        sheet_name: sheetName,
        stream: get('stream') || fallbackStream,
        name,
        nic,
        exam_index: examIndex,
        ict_grade: ictGrade,
        subject_1: get('subject_1'),
        mark_1: get('mark_1'),
        subject_2: get('subject_2'),
        mark_2: get('mark_2'),
        island_rank: get('island_rank'),
        district_rank: get('district_rank'),
        district: get('district'),
        z_score: get('z_score'),
      });
      sheetRows++;
    }
    if (sheetRows > 0) sheetsUsed.push(`${sheetName} (${sheetRows})`);
  }

  return { filename, rows: extracted, sheetsUsed, sheetsSkipped };
}

function parseWorkbookFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        resolve(parseArrayBufferWorkbook(ev.target.result, file.name));
      } catch (err) {
        reject(new Error(`Could not parse "${file.name}": ${err.message}`));
      }
    };
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}"`));
    reader.readAsArrayBuffer(file);
  });
}

async function uploadParsedRows(parsed, { replaceExisting = true, dropDuplicates = true, markOneDriveSynced = false } = {}) {
  const CHUNK_SIZE = 1200;
  let inserted = 0;
  let dropped = 0;
  if (parsed.rows.length <= CHUNK_SIZE) {
    const res = await api('/api/admin/analytics/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: parsed.filename,
        rows: parsed.rows,
        replace_existing: replaceExisting,
        drop_duplicates: dropDuplicates,
        mark_onedrive_synced: markOneDriveSynced,
      }),
    });
    inserted += res.inserted_rows;
    dropped += res.dropped_duplicates || 0;
  } else {
    const parts = Math.ceil(parsed.rows.length / CHUNK_SIZE);
    for (let p = 0; p < parts; p++) {
      const slice = parsed.rows.slice(p * CHUNK_SIZE, (p + 1) * CHUNK_SIZE);
      const res = await api('/api/admin/analytics/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: `${parsed.filename} (part ${p + 1}/${parts})`,
          rows: slice,
          replace_existing: replaceExisting,
          drop_duplicates: dropDuplicates,
          mark_onedrive_synced: markOneDriveSynced && p === parts - 1,
        }),
      });
      inserted += res.inserted_rows;
      dropped += res.dropped_duplicates || 0;
    }
  }
  return { inserted, dropped };
}

async function handleFilesUpload(fileList) {
  const files = Array.from(fileList || []).filter((f) => /\.(xlsx|xls|csv)$/i.test(f.name));
  if (files.length === 0) {
    toast('Please choose .xlsx, .xls, or .csv files.', 'error');
    return;
  }
  $('#an-sync-drawer').hidden = false;
  const statusEl = $('#an-upload-status');
  statusEl.hidden = false;
  statusEl.className = 'upload-status info';
  let totalInserted = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    statusEl.textContent = `Parsing ${i + 1}/${files.length}: ${file.name}...`;
    try {
      await ensureXlsxLoaded();
      const parsed = await parseWorkbookFile(file);
      if (parsed.rows.length === 0) {
        statusEl.className = 'upload-status warn';
        statusEl.textContent = `No filled result rows found in "${file.name}".`;
        toast(`No result rows found in ${file.name}`, 'error');
        continue;
      }

      statusEl.textContent = `Uploading ${parsed.rows.length.toLocaleString()} rows from ${file.name}...`;
      const { inserted, dropped } = await uploadParsedRows(parsed, { replaceExisting: true, dropDuplicates: true });
      totalInserted += inserted;
      statusEl.className = 'upload-status success';
      statusEl.textContent =
        `Saved ${inserted.toLocaleString()} unique rows from ${file.name}` +
        (dropped > 0 ? ` (${dropped.toLocaleString()} duplicates dropped)` : '') +
        (parsed.sheetsUsed.length ? ` | Sheets: ${parsed.sheetsUsed.join(', ')}` : '');
      toast(`Saved ${inserted.toLocaleString()} unique rows (${dropped} duplicates dropped)`, 'success');
    } catch (err) {
      statusEl.className = 'upload-status error';
      statusEl.textContent = err.message;
      toast(err.message, 'error');
    }
  }
  if (totalInserted > 0) await loadSummary();
}

const dz = $('#an-dropzone');
$('#an-btn-browse').addEventListener('click', () => $('#an-file-input').click());
dz.addEventListener('click', () => $('#an-file-input').click());
dz.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('#an-file-input').click();
  }
});
$('#an-file-input').addEventListener('change', async (e) => {
  await handleFilesUpload(e.target.files);
  e.target.value = '';
});
['dragenter', 'dragover'].forEach((evt) => {
  dz.addEventListener(evt, (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
});
['dragleave', 'drop'].forEach((evt) => {
  dz.addEventListener(evt, (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
  });
});
dz.addEventListener('drop', async (e) => {
  await handleFilesUpload(e.dataTransfer?.files);
});

// --- Live OneDrive Sync ---
let autoSyncTimer = null;

async function loadOneDriveConfig() {
  try {
    const cfg = await api('/api/admin/analytics/onedrive-config');
    if (cfg.url) $('#an-onedrive-url').value = cfg.url;
    if (cfg.last_synced_at && cfg.synced_rows > 0) {
      $('#an-od-dot').className = 'od-status-dot live';
      $('#an-onedrive-status').textContent = `OneDrive Connected (${cfg.synced_rows.toLocaleString()} rows)`;
      $('#an-onedrive-last-sync').textContent = `Synced ${fmtDate(cfg.last_synced_at)}`;
    } else if (cfg.url) {
      $('#an-od-dot').className = 'od-status-dot pending';
      $('#an-onedrive-status').textContent = 'OneDrive link saved. Syncing...';
    } else {
      $('#an-od-dot').className = 'od-status-dot';
      $('#an-onedrive-status').textContent = 'No OneDrive link saved yet';
    }
    return cfg;
  } catch {
    return null;
  }
}

$('#an-btn-save-link').addEventListener('click', async () => {
  const url = $('#an-onedrive-url').value.trim();
  try {
    await api('/api/admin/analytics/onedrive-config', {
      method: 'PUT',
      body: JSON.stringify({ url }),
    });
    $('#an-onedrive-status').textContent = url ? 'Link saved. Click Sync Now.' : 'Link cleared';
    if (!url) $('#an-onedrive-last-sync').textContent = '';
    toast(url ? 'OneDrive link saved.' : 'OneDrive link cleared.', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
});

async function syncFromOneDrive(silent = false) {
  const url = $('#an-onedrive-url').value.trim();
  const btn = $('#an-btn-sync-now');
  const statusEl = $('#an-onedrive-status');
  const uploadStatus = $('#an-upload-status');
  if (!url) {
    if (!silent) {
      $('#an-sync-drawer').hidden = false;
      toast('Paste your OneDrive share link first.', 'error');
    }
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Syncing...';
  statusEl.textContent = 'Fetching latest workbook...';
  try {
    await ensureXlsxLoaded();
    const res = await fetch('/api/admin/analytics/fetch-onedrive', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `Sync failed (${res.status})`);
    }
    const rawName = res.headers.get('X-Synced-Filename');
    const filename = rawName ? decodeURIComponent(rawName) : 'OneDrive Live Sync.xlsx';
    const syncedAt = res.headers.get('X-Synced-At') || new Date().toISOString();
    const arrayBuffer = await res.arrayBuffer();

    const parsed = parseArrayBufferWorkbook(arrayBuffer, filename);
    if (parsed.rows.length === 0) throw new Error(`Synced "${filename}", but found 0 filled result rows.`);

    const { inserted, dropped } = await uploadParsedRows(parsed, {
      replaceExisting: true,
      dropDuplicates: true,
      markOneDriveSynced: true,
    });
    $('#an-od-dot').className = 'od-status-dot live';
    statusEl.textContent = `OneDrive Connected: ${filename} (${inserted.toLocaleString()} unique)`;
    $('#an-onedrive-last-sync').textContent = `Synced ${fmtDate(syncedAt)}`;

    uploadStatus.hidden = false;
    uploadStatus.className = 'upload-status success';
    uploadStatus.textContent =
      `Synced "${filename}": ${inserted.toLocaleString()} unique rows` +
      (dropped > 0 ? ` (${dropped} duplicates dropped)` : '');

    if (!silent) toast(`Synced ${inserted.toLocaleString()} unique rows from OneDrive`, 'success');
    await loadSummary();
  } catch (err) {
    $('#an-od-dot').className = 'od-status-dot err';
    statusEl.textContent = err.message;
    if (!silent) toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sync Now';
  }
}

$('#an-btn-sync-now').addEventListener('click', () => syncFromOneDrive(false));

$('#an-autosync-toggle').addEventListener('change', (e) => {
  if (autoSyncTimer) {
    clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }
  if (e.target.checked) {
    if (!$('#an-onedrive-url').value.trim()) {
      e.target.checked = false;
      toast('Paste and save your OneDrive link first.', 'error');
      return;
    }
    toast('Auto-Sync enabled (every 5 minutes while this tab is open).', 'success');
    autoSyncTimer = setInterval(() => syncFromOneDrive(true), 5 * 60 * 1000);
  } else {
    toast('Auto-Sync paused.', 'info');
  }
});

$('#an-btn-drop-dups').addEventListener('click', async () => {
  try {
    const res = await api('/api/admin/analytics/deduplicate', { method: 'POST' });
    toast(
      res.dropped_duplicates > 0
        ? `Dropped ${res.dropped_duplicates.toLocaleString()} duplicate rows (${res.remaining_rows.toLocaleString()} unique remain).`
        : `No duplicates found. All ${res.remaining_rows.toLocaleString()} rows are unique.`,
      'success'
    );
    await loadSummary();
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('#an-btn-clear-all').addEventListener('click', async () => {
  if (!confirm('Clear all uploaded rank tracker files from Analytics? This will not affect the Collection Portal students.')) return;
  try {
    await api('/api/admin/analytics/uploads', { method: 'DELETE' });
    toast('All analytics uploads cleared.', 'success');
    state.selectedDistrict = '';
    state.calloutDistrict = '';
    $('#an-district-panel').hidden = true;
    await loadSummary();
  } catch (err) {
    toast(err.message, 'error');
  }
});

// --- Data Loading & Rendering ---
function populateDistrictSelect() {
  const names = Object.keys(DISTRICT_COORDS).sort();
  $('#an-district-filter').innerHTML =
    '<option value="">All Districts</option>' +
    names.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
}

function populateHeroDistrictSelect(districts) {
  const sel = $('#an-hero-district-select');
  const active = [...districts].filter((d) => d.total > 0).sort((a, b) => b.ab - a.ab || b.total - a.total);
  const empty = [...districts].filter((d) => d.total === 0).sort((a, b) => a.district.localeCompare(b.district));
  const opts = [
    ...active.map((d) => `<option value="${esc(d.district)}">${esc(d.district)} (${d.ab} A+B)</option>`),
    ...empty.map((d) => `<option value="${esc(d.district)}">${esc(d.district)} (0)</option>`),
  ];
  sel.innerHTML = opts.join('') || '<option value="">No districts yet</option>';
  if (state.calloutDistrict && districts.some((d) => d.district === state.calloutDistrict)) {
    sel.value = state.calloutDistrict;
  }
}

async function loadSummary() {
  try {
    const data = await api('/api/admin/analytics/summary');
    state.summary = data;

    // Default callout district to #1 district by A+B (or total)
    const active = [...(data.districts || [])].filter((d) => d.total > 0).sort((a, b) => b.ab - a.ab || b.top_rank - a.top_rank || b.total - a.total);
    if (!state.calloutDistrict || !data.districts.some((d) => d.district === state.calloutDistrict && d.total > 0)) {
      state.calloutDistrict = active[0]?.district || '';
    }

    renderUploads(data.uploads || []);
    populateHeroDistrictSelect(data.districts || []);
    renderHeroKPIs(data.kpis, data.thresholds, data.top_rank_rows || [], data.uploads || []);
    renderSriLankaMap(data.districts || [], data.top_rank_rows || []);
    renderStreamTable(data.streams || []);
    if (state.selectedDistrict) await openDistrictPanel(state.selectedDistrict, false);
    await loadExplorerRows();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderUploads(uploads) {
  const wrap = $('#an-uploads-wrap');
  if (uploads.length === 0) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  $('#an-uploads-count').textContent = uploads.length;
  $('#an-uploads-list').innerHTML = uploads
    .map(
      (u) => `
      <div class="upload-chip">
        <div class="upload-chip-info">
          <strong class="upload-chip-name">${esc(u.filename)}</strong>
          <span class="upload-chip-meta mono">${u.row_count.toLocaleString()} rows | A+B: ${u.ab_count} (A:${u.a_count}, B:${u.b_count}) | ${fmtDate(u.uploaded_at)}</span>
        </div>
        <button type="button" class="upload-chip-del" data-del-upload="${u.id}" title="Remove this upload" aria-label="Remove ${esc(u.filename)}">&times;</button>
      </div>`
    )
    .join('');

  if (uploads.length > 0 && $('#an-od-dot').className === 'od-status-dot') {
    $('#an-onedrive-status').textContent = `${uploads[0].filename} (${uploads[0].row_count.toLocaleString()} rows)`;
  }
}

$('#an-uploads-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-del-upload]');
  if (!btn) return;
  try {
    await api(`/api/admin/analytics/uploads/${Number(btn.dataset.delUpload)}`, { method: 'DELETE' });
    toast('Removed uploaded file.', 'success');
    await loadSummary();
  } catch (err) {
    toast(err.message, 'error');
  }
});

let counterRaf = null;

function animateCounterValue(el, fromVal, toVal, suffix = '') {
  if (counterRaf) cancelAnimationFrame(counterRaf);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || fromVal === toVal) {
    el.textContent = `${toVal.toLocaleString()}${suffix}`;
    return;
  }
  const start = performance.now();
  const duration = 650;
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = Math.round(fromVal + (toVal - fromVal) * eased);
    el.textContent = `${current.toLocaleString()}${suffix}`;
    if (t < 1) {
      counterRaf = requestAnimationFrame(tick);
    } else {
      counterRaf = null;
    }
  }
  counterRaf = requestAnimationFrame(tick);
}

function updateCounterShowcase(animateFromCurrent = true) {
  if (!state.summary) return;
  const k = state.summary.kpis;
  const t = state.summary.thresholds;
  const topRows = state.summary.top_rank_rows || [];
  const isAB = state.mapMode === 'ab';
  const col = $('#an-counter-col');
  const numEl = $('#an-hero-counter');
  const subEl = $('#an-hero-counter-sub');
  const secVal = $('#an-kpi-secondary');
  const secLbl = $('#an-kpi-secondary-lbl');

  col.dataset.mode = isAB ? 'ab' : 'top_rank';
  $$('#an-sliding-switch .an-switch-opt').forEach((btn) => {
    const active = btn.dataset.switch === col.dataset.mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const targetVal = isAB ? k.ab_count : k.top_rank_count;
  const suffix = isAB && targetVal > 0 ? '+' : '';
  const startVal = animateFromCurrent ? state.lastCounterValue : 0;

  // One-shot upward slide animation on counter change
  numEl.classList.remove('slide-in');
  void numEl.offsetWidth;
  numEl.classList.add('slide-in');
  animateCounterValue(numEl, startVal, targetVal, suffix);
  state.lastCounterValue = targetVal;

  subEl.textContent = isAB
    ? `Combined A and B ICT passes (A: ${k.a_count} | B: ${k.b_count} | ${k.ab_pct}% of graded)`
    : `TOP RANK qualifiers (IR <= ${t.max_island_rank} | DR <= ${t.max_district_rank} | Maths Z >= ${t.min_maths_z_score})`;

  $('#an-kpi-districts').textContent = `${k.districts_covered} / 25`;
  const bestRow = [...topRows].find((r) => r.island_rank !== null && r.island_rank >= 1);
  $('#an-kpi-best-ir').textContent = bestRow ? `#${bestRow.island_rank}` : '-';

  if (isAB) {
    secVal.textContent = k.top_rank_count.toLocaleString();
    secVal.className = 'an-mm-val gold';
    secLbl.textContent = 'TOP RANK';
  } else {
    secVal.textContent = k.ab_count > 0 ? `${k.ab_count.toLocaleString()}+` : '0';
    secVal.className = 'an-mm-val coral';
    secLbl.textContent = 'A + B Passes';
  }
}

function renderHeroKPIs(k, t, topRows) {
  updateCounterShowcase(state.lastCounterValue > 0);

  // Grade distribution bar
  const graded = k.a_count + k.b_count + k.c_count + k.s_count + k.f_count;
  const bar = $('#an-grade-bar');
  const legend = $('#an-grade-legend');
  if (graded === 0) {
    bar.innerHTML = '<div class="gb-empty"></div>';
    legend.innerHTML = '<span style="color:var(--text-muted);font-size:13px">Upload or sync result sheets to see grade breakdown.</span>';
    return;
  }
  const segs = [
    { key: 'A', val: k.a_count, cls: 'gb-a' },
    { key: 'B', val: k.b_count, cls: 'gb-b' },
    { key: 'C', val: k.c_count, cls: 'gb-c' },
    { key: 'S', val: k.s_count, cls: 'gb-s' },
    { key: 'F', val: k.f_count, cls: 'gb-f' },
  ];
  bar.innerHTML = segs
    .filter((s) => s.val > 0)
    .map((s) => `<div class="gb-seg ${s.cls}" style="width:${(s.val / graded) * 100}%" title="${s.key}: ${s.val}"></div>`)
    .join('');
  legend.innerHTML = segs
    .map((s) => `<span class="gb-leg"><span class="gb-dot ${s.cls}"></span>${s.key}: <strong class="mono">${s.val}</strong></span>`)
    .join('');
}

// --- Reference 1 Circular Pins + Floating Callout Card ---
function renderSriLankaMap(districts, topRows) {
  const layer = $('#sl-pins-layer');
  const mode = state.mapMode;
  const valOf = (d) => (mode === 'ab' ? d.ab : mode === 'top_rank' ? d.top_rank : d.total);
  const svgNS = 'http://www.w3.org/2000/svg';
  layer.innerHTML = '';

  const ordered = [...districts].sort((a, b) => (a.district === state.calloutDistrict ? 1 : b.district === state.calloutDistrict ? -1 : a.total - b.total));

  for (const d of ordered) {
    const coord = DISTRICT_COORDS[d.district];
    if (!coord) continue;
    const cx = coord.x + MAP_OFFSET_X;
    const cy = coord.y + MAP_OFFSET_Y;
    const v = valOf(d);
    const hasData = d.total > 0;
    const isFocused = state.calloutDistrict === d.district;

    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('class', `ref1-pin${hasData ? ' active' : ''}${isFocused ? ' focused' : ''}`);
    g.setAttribute('transform', `translate(${cx}, ${cy})`);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `${d.district}: ${d.ab} A+B passes, ${d.top_rank} TOP RANK, ${d.total} total`);

    if (!hasData) {
      const dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('r', '4');
      dot.setAttribute('class', 'ref1-dot-empty');
      g.appendChild(dot);
    } else {
      const outer = document.createElementNS(svgNS, 'circle');
      outer.setAttribute('r', isFocused ? '18' : '14');
      outer.setAttribute('class', isFocused || d.top_rank > 0 ? 'ref1-halo-gold' : 'ref1-halo-brand');
      g.appendChild(outer);

      const core = document.createElementNS(svgNS, 'circle');
      core.setAttribute('r', isFocused ? '9' : '7.5');
      core.setAttribute('class', 'ref1-core');
      g.appendChild(core);

      const center = document.createElementNS(svgNS, 'circle');
      center.setAttribute('r', '2.4');
      center.setAttribute('class', 'ref1-center');
      g.appendChild(center);

      if (!isFocused) {
        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('class', 'ref1-label');
        lbl.setAttribute('x', String(coord.dx ?? 18));
        lbl.setAttribute('y', String(coord.dy ?? 4));
        if (coord.anchor) lbl.setAttribute('text-anchor', coord.anchor);
        lbl.textContent = `${d.district} (${v})`;
        g.appendChild(lbl);
      }
    }

    g.addEventListener('mouseenter', () => {
      if (!hasData) return;
      state.calloutDistrict = d.district;
      $('#an-hero-district-select').value = d.district;
      updateCalloutCard(d, topRows);
      highlightFocusedPin(d.district);
    });
    g.addEventListener('click', () => {
      state.calloutDistrict = d.district;
      $('#an-hero-district-select').value = d.district;
      renderSriLankaMap(districts, topRows);
      openDistrictPanel(d.district, true);
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        state.calloutDistrict = d.district;
        $('#an-hero-district-select').value = d.district;
        renderSriLankaMap(districts, topRows);
        openDistrictPanel(d.district, true);
      }
    });

    layer.appendChild(g);
  }

  const focused = districts.find((x) => x.district === state.calloutDistrict);
  updateCalloutCard(focused, topRows);
}

function highlightFocusedPin(districtName) {
  $$('#sl-pins-layer .ref1-pin').forEach((el) => {
    const label = el.getAttribute('aria-label') || '';
    el.classList.toggle('focused', label.startsWith(`${districtName}:`));
  });
}

function updateCalloutCard(d, topRows) {
  const card = $('#sl-callout-card');
  const line = $('#sl-callout-line');
  if (!d || !DISTRICT_COORDS[d.district]) {
    card.hidden = true;
    line.setAttribute('hidden', 'true');
    return;
  }
  const coord = DISTRICT_COORDS[d.district];
  const px = coord.x + MAP_OFFSET_X;
  const py = coord.y + MAP_OFFSET_Y;

  const distBest = (topRows || []).find((r) => r.district === d.district && r.island_rank !== null);

  $('#sl-callout-district').textContent = d.district.toUpperCase();
  $('#sl-callout-main').textContent = `${d.ab} A+B Passes | ${d.top_rank} TOP RANK`;
  $('#sl-callout-sub').textContent = distBest
    ? `Best Island Rank #${distBest.island_rank} (${distBest.name}, ${distBest.stream})`
    : d.total > 0
    ? `${d.total} total results (A:${d.a}, B:${d.b})`
    : 'No results uploaded for this district yet.';

  // Place callout on the left for west-side districts, right for east-side districts
  const onLeft = coord.x < 210;
  const cardX = onLeft ? 10 : 510;
  const cardY = Math.max(24, Math.min(440, py - 95));
  card.style.left = `${(cardX / 760) * 100}%`;
  card.style.top = `${(cardY / 590) * 100}%`;
  card.hidden = false;

  // Dashed connector line inside SVG coords
  line.setAttribute('x1', String(onLeft ? cardX + 215 : cardX + 5));
  line.setAttribute('y1', String(cardY + 56));
  line.setAttribute('x2', String(px + (onLeft ? -16 : 16)));
  line.setAttribute('y2', String(py));
  line.removeAttribute('hidden');
}

function switchShowcaseMode(mode) {
  if (state.mapMode === mode) return;
  state.mapMode = mode;
  // One-shot pulse lift on the triple-chevron dial
  const dial = $('#an-chevron-dial');
  if (dial) {
    dial.classList.remove('dial-kick');
    void dial.offsetWidth;
    dial.classList.add('dial-kick');
  }
  updateCounterShowcase(true);
  if (state.summary) renderSriLankaMap(state.summary.districts || [], state.summary.top_rank_rows || []);
}

$('#an-sliding-switch').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-switch]');
  if (!btn) return;
  switchShowcaseMode(btn.dataset.switch);
});

$('#an-chevron-dial').addEventListener('click', () => {
  switchShowcaseMode(state.mapMode === 'ab' ? 'top_rank' : 'ab');
});

$('#an-hero-district-select').addEventListener('change', (e) => {
  const dist = e.target.value;
  if (!dist || !state.summary) return;
  state.calloutDistrict = dist;
  renderSriLankaMap(state.summary.districts || [], state.summary.top_rank_rows || []);
});

$('#an-btn-inspect-district').addEventListener('click', () => {
  const dist = $('#an-hero-district-select').value || state.calloutDistrict;
  if (!dist) return;
  state.calloutDistrict = dist;
  openDistrictPanel(dist, true);
});

async function openDistrictPanel(name, shouldScroll = true) {
  state.selectedDistrict = name;
  const panel = $('#an-district-panel');
  panel.hidden = false;
  const d = (state.summary?.districts || []).find((x) => x.district === name);

  $('#an-district-title').textContent = name;
  $('#an-district-sub').textContent = d ? `${d.total} students in uploaded sheets` : 'District details';

  if (d) {
    $('#an-district-stats').innerHTML = `
      <div class="dm-kpi brand"><span class="dm-lbl">A + B</span><strong class="mono">${d.ab}</strong></div>
      <div class="dm-kpi"><span class="dm-lbl">A / B</span><strong class="mono">${d.a} / ${d.b}</strong></div>
      <div class="dm-kpi gold"><span class="dm-lbl">TOP RANK</span><strong class="mono">${d.top_rank}</strong></div>
      <div class="dm-kpi"><span class="dm-lbl">Best IR</span><strong class="mono">${d.best_island_rank ? '#' + d.best_island_rank : '-'}</strong></div>
    `;
  }

  const tbody = $('#an-district-tbody');
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-muted)">Loading...</td></tr>';
  if (shouldScroll) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  try {
    const res = await api(`/api/admin/analytics/rows?district=${encodeURIComponent(name)}&limit=150`);
    if (res.rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">No students uploaded for this district yet.</td></tr>';
      return;
    }
    tbody.innerHTML = res.rows
      .map(
        (r) => `
        <tr>
          <td><strong>${esc(r.name) || '-'}</strong>${r.is_top_rank ? ' <span class="badge badge-gold" style="padding:2px 6px;font-size:12px">TOP</span>' : ''}</td>
          <td>${r.stream ? `<span class="badge badge-brand">${esc(r.stream)}</span>` : '-'}</td>
          <td>${renderGradeBadge(r.ict_grade)}</td>
          <td class="num mono">${r.island_rank ?? '-'}</td>
          <td class="num mono">${r.district_rank ?? '-'}</td>
          <td class="num mono">${r.z_score !== null ? Number(r.z_score).toFixed(4) : '-'}</td>
          <td class="mono">${esc(r.exam_index) || '-'}</td>
        </tr>`
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:var(--red);padding:16px">${esc(err.message)}</td></tr>`;
  }
}

$('#an-district-clear').addEventListener('click', () => {
  state.selectedDistrict = '';
  $('#an-district-panel').hidden = true;
});

function renderGradeBadge(g) {
  if (!g) return '-';
  if (g === 'A') return '<span class="badge badge-success mono">A</span>';
  if (g === 'B') return '<span class="badge badge-brand mono">B</span>';
  if (g === 'C') return '<span class="badge badge-warning mono">C</span>';
  if (g === 'S' || g === 'F') return `<span class="badge badge-muted mono">${esc(g)}</span>`;
  return `<span class="badge badge-danger">${esc(g)}</span>`;
}

// --- Stream Breakdown Table ---
function renderStreamTable(streams) {
  const tbody = $('#an-stream-tbody');
  let tTot = 0, tA = 0, tB = 0, tAB = 0, tC = 0, tS = 0, tF = 0, tTR = 0;
  const rows = streams.map((s) => {
    tTot += s.total; tA += s.a; tB += s.b; tAB += s.ab; tC += s.c; tS += s.s; tF += s.f; tTR += s.top_rank;
    return `
      <tr>
        <td><strong>${esc(s.stream)}</strong></td>
        <td class="num mono">${s.total}</td>
        <td class="num mono" style="color:var(--green)">${s.a}</td>
        <td class="num mono" style="color:var(--brand-text)">${s.b}</td>
        <td class="num mono"><strong>${s.ab}</strong></td>
        <td class="num mono">${s.ab_pct}%</td>
        <td class="num mono">${s.c}</td>
        <td class="num mono">${s.s}</td>
        <td class="num mono">${s.f}</td>
        <td class="num mono">${s.top_rank > 0 ? `<span class="badge badge-gold">${s.top_rank}</span>` : 0}</td>
        <td class="num mono">${s.best_island_rank ? '#' + s.best_island_rank : '-'}</td>
        <td class="num mono">${s.best_z_score !== null ? Number(s.best_z_score).toFixed(4) : '-'}</td>
      </tr>`;
  });
  const graded = tA + tB + tC + tS + tF;
  const totalPct = graded > 0 ? ((tAB / graded) * 100).toFixed(1) : '0.0';
  rows.push(`
    <tr class="total-row">
      <td>Total</td>
      <td class="num mono">${tTot}</td>
      <td class="num mono">${tA}</td>
      <td class="num mono">${tB}</td>
      <td class="num mono">${tAB}</td>
      <td class="num mono">${totalPct}%</td>
      <td class="num mono">${tC}</td>
      <td class="num mono">${tS}</td>
      <td class="num mono">${tF}</td>
      <td class="num mono">${tTR}</td>
      <td class="num">-</td>
      <td class="num">-</td>
    </tr>
  `);
  tbody.innerHTML = rows.join('');
}

// --- Explorer Table ---
async function loadExplorerRows() {
  const params = new URLSearchParams({ limit: '300' });
  if (state.explorerScope === 'top_rank') params.set('top_rank', '1');
  if (state.explorerScope === 'ab') params.set('grade', 'AB');
  if (state.explorerStream) params.set('stream', state.explorerStream);
  if (state.explorerDistrict) params.set('district', state.explorerDistrict);
  if (state.explorerQuery) params.set('q', state.explorerQuery);

  const label = state.explorerScope === 'top_rank' ? 'TOP RANK qualifiers' : state.explorerScope === 'ab' ? 'A & B grade passes' : 'all deduplicated results';
  $('#an-explorer-meta').textContent = `Showing ${label}${state.explorerStream ? ` in ${state.explorerStream}` : ''}${state.explorerDistrict ? `, ${state.explorerDistrict}` : ''}`;

  const data = await api(`/api/admin/analytics/rows?${params.toString()}`);
  const tbody = $('#an-explorer-tbody');
  if (data.rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-muted)">No matching students found.</td></tr>';
    $('#an-explorer-footer').textContent = '0 rows';
    return;
  }

  tbody.innerHTML = data.rows
    .map(
      (r, i) => `
      <tr>
        <td class="num mono" style="color:var(--text-muted)">${i + 1}</td>
        <td><strong>${esc(r.name) || '-'}</strong>${r.is_top_rank ? ' <span class="badge badge-gold" style="padding:2px 6px;font-size:12px">TOP</span>' : ''}</td>
        <td>${r.stream ? `<span class="badge badge-brand">${esc(r.stream)}</span>` : '-'}</td>
        <td>${renderGradeBadge(r.ict_grade)}</td>
        <td style="font-size:13px;color:var(--text-secondary)">${esc([r.subject_1 ? `${r.subject_1}:${r.mark_1 || '-'}` : '', r.subject_2 ? `${r.subject_2}:${r.mark_2 || '-'}` : ''].filter(Boolean).join(' | ')) || '-'}</td>
        <td class="num mono">${r.island_rank ?? '-'}</td>
        <td class="num mono">${r.district_rank ?? '-'}</td>
        <td>${esc(r.district) || '-'}</td>
        <td class="num mono">${r.z_score !== null ? Number(r.z_score).toFixed(4) : '-'}</td>
        <td class="mono">${esc(r.exam_index) || '-'}</td>
      </tr>`
    )
    .join('');
  $('#an-explorer-footer').innerHTML = `<span>Showing ${data.rows.length} of ${data.total} matching students</span>`;
}

$('#an-explorer-scope-pills').addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#an-explorer-scope-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.explorerScope = btn.dataset.scope;
  await loadExplorerRows();
});

$('#an-stream-pills').addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#an-stream-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.explorerStream = btn.dataset.stream;
  await loadExplorerRows();
});

$('#an-district-filter').addEventListener('change', async (e) => {
  state.explorerDistrict = e.target.value;
  await loadExplorerRows();
});

let qTimer = null;
$('#an-search').addEventListener('input', (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(async () => {
    state.explorerQuery = e.target.value.trim();
    await loadExplorerRows();
  }, 220);
});

// Exports
$('#an-btn-export-ab').addEventListener('click', () => {
  window.location.href = '/api/admin/analytics/export?type=ab';
});
$('#an-btn-export-toprank').addEventListener('click', () => {
  window.location.href = '/api/admin/analytics/export?type=top_rank';
});
$('#an-btn-export-all').addEventListener('click', () => {
  window.location.href = '/api/admin/analytics/export?type=all';
});

// --- Boot ---
initStarfield();
initSriLankaDotMatrix();

(async function boot() {
  try {
    const me = await api('/api/auth/me');
    if (me.role !== 'admin') {
      showLogin();
      return;
    }
    await enterAnalytics();
  } catch {
    showLogin();
  }
})();
