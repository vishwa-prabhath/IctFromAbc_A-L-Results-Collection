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
  explorerScope: 'top_rank',
  explorerStream: '',
  explorerDistrict: '',
  explorerQuery: '',
  explorerGrade: '',
  explorerMaxIr: '',
  explorerMaxDr: '',
  explorerMinZ: '',
  explorerSubject: '',
  explorerSort: 'island_rank',
  trCustom: false,
  trIr: 100,
  trDr: 10,
  trZ: 2.5,
  trUseZ: true,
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

// --- Clean Sri Lanka Outline Silhouette (no dot-matrix) ---
function initSriLankaSilhouette() {
  const coastPathEl = $('#sl-coast-path');
  if (!coastPathEl) return;
  const coastD = 'M ' + SRI_LANKA_COAST.map(([x, y]) => `${x},${y}`).join(' L ') + ' Z';
  coastPathEl.setAttribute('d', coastD);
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

function appendTopRankThresholdParams(params) {
  if (!state.trCustom) return;
  params.set('tr_ir', String(state.trIr));
  params.set('tr_dr', String(state.trDr));
  params.set('tr_use_z', state.trUseZ ? '1' : '0');
  if (state.trUseZ) params.set('tr_z', String(state.trZ));
}

function syncRankDrawerUI() {
  const irRange = $('#an-tr-ir-range');
  const irNum = $('#an-tr-ir-num');
  const drRange = $('#an-tr-dr-range');
  const drNum = $('#an-tr-dr-num');
  const zRange = $('#an-tr-z-range');
  const zNum = $('#an-tr-z-num');
  const useZ = $('#an-tr-use-z');
  const tabPill = $('#an-rank-tab-pill');
  const tabBtn = $('#an-rank-tab');

  if (irRange) irRange.value = String(Math.min(500, Math.max(0, state.trIr)));
  if (irNum) irNum.value = String(state.trIr);
  if (drRange) drRange.value = String(Math.min(100, Math.max(0, state.trDr)));
  if (drNum) drNum.value = String(state.trDr);
  if (zRange) {
    zRange.value = String(Math.min(3.5, Math.max(1, state.trZ)));
    zRange.disabled = !state.trUseZ;
  }
  if (zNum) {
    zNum.value = String(state.trZ);
    zNum.disabled = !state.trUseZ;
  }
  if (useZ) useZ.checked = state.trUseZ;

  if (tabPill) {
    const irTxt = state.trIr > 0 ? String(state.trIr) : 'Off';
    const drTxt = state.trDr > 0 ? String(state.trDr) : 'Off';
    tabPill.textContent = `${irTxt} / ${drTxt}`;
  }
  if (tabBtn) tabBtn.classList.toggle('is-custom', state.trCustom);

  $$('#an-rank-presets .rank-preset-btn').forEach((btn) => {
    const match =
      Number(btn.dataset.ir) === Number(state.trIr) &&
      Number(btn.dataset.dr) === Number(state.trDr) &&
      (btn.dataset.useZ === '1') === Boolean(state.trUseZ);
    btn.classList.toggle('active', match);
  });
}

async function loadSummary() {
  try {
    const params = new URLSearchParams();
    appendTopRankThresholdParams(params);
    const qs = params.toString();
    const data = await api(`/api/admin/analytics/summary${qs ? `?${qs}` : ''}`);
    state.summary = data;

    if (!state.trCustom && data.thresholds) {
      state.trIr = Number(data.thresholds.max_island_rank ?? 100);
      state.trDr = Number(data.thresholds.max_district_rank ?? 10);
      state.trZ = Number(data.thresholds.min_maths_z_score ?? 2.5);
      state.trUseZ = data.thresholds.use_maths_z_score !== false;
    }
    syncRankDrawerUI();
    if ($('#an-tr-live-count')) {
      $('#an-tr-live-count').textContent = (data.kpis?.top_rank_count ?? 0).toLocaleString();
    }

    renderUploads(data.uploads || []);
    renderHeroKPIs(data.kpis, data.thresholds, data.top_rank_rows || []);
    renderSriLankaMap(data.districts || []);
    renderStreamTable(data.streams || []);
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

function animateCounterValue(el, toVal, suffix = '') {
  if (counterRaf) cancelAnimationFrame(counterRaf);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || toVal <= 0) {
    el.textContent = `${toVal.toLocaleString()}${suffix}`;
    return;
  }
  el.textContent = `0${suffix}`;
  const start = performance.now();
  const duration = 950;
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = Math.round(toVal * eased);
    el.textContent = `${current.toLocaleString()}${suffix}`;
    if (t < 1) {
      counterRaf = requestAnimationFrame(tick);
    } else {
      el.textContent = `${toVal.toLocaleString()}${suffix}`;
      counterRaf = null;
    }
  }
  counterRaf = requestAnimationFrame(tick);
}

function updateCounterShowcase() {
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

  // One-shot upward slide-in + gradual 0 -> target count-up on every switch
  numEl.classList.remove('slide-in');
  void numEl.offsetWidth;
  numEl.classList.add('slide-in');
  animateCounterValue(numEl, targetVal, suffix);
  state.lastCounterValue = targetVal;

  const trParts = [];
  if (t.max_island_rank >= 1) trParts.push(`IR <= ${t.max_island_rank}`);
  if (t.max_district_rank >= 1) trParts.push(`DR <= ${t.max_district_rank}`);
  if (t.use_maths_z_score !== false) trParts.push(`Maths Z >= ${t.min_maths_z_score}`);
  subEl.textContent = isAB
    ? `Combined A and B ICT passes (A: ${k.a_count} | B: ${k.b_count} | ${k.ab_pct}% of graded)`
    : `TOP RANK qualifiers (${trParts.length ? trParts.join(' | ') : 'No criteria selected'})`;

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

  // Grade distribution bar (A & B only)
  const abTotal = k.a_count + k.b_count;
  const bar = $('#an-grade-bar');
  const legend = $('#an-grade-legend');
  if (abTotal === 0) {
    bar.innerHTML = '<div class="gb-empty"></div>';
    legend.innerHTML = '<span style="color:var(--text-muted);font-size:13px">Upload or sync result sheets to see A &amp; B breakdown.</span>';
    return;
  }
  const segs = [
    { key: 'A', val: k.a_count, cls: 'gb-a' },
    { key: 'B', val: k.b_count, cls: 'gb-b' },
  ];
  bar.innerHTML = segs
    .filter((s) => s.val > 0)
    .map((s) => `<div class="gb-seg ${s.cls}" style="width:${(s.val / abTotal) * 100}%" title="${s.key}: ${s.val}"></div>`)
    .join('');
  legend.innerHTML = segs
    .map((s) => `<span class="gb-leg"><span class="gb-dot ${s.cls}"></span>${s.key}: <strong class="mono">${s.val}</strong></span>`)
    .join('');
}

// --- Pop-Up Teardrop Pins on Clean Sri Lanka Silhouette (no detailed callout) ---
function renderSriLankaMap(districts) {
  const layer = $('#sl-pins-layer');
  const mode = state.mapMode;
  const isAB = mode === 'ab';
  const valOf = (d) => (isAB ? d.ab : d.top_rank);
  const svgNS = 'http://www.w3.org/2000/svg';
  layer.innerHTML = '';

  // Render inactive dots first, then pop-up pins sorted so smaller counts sit neatly above
  const inactive = districts.filter((d) => valOf(d) <= 0);
  const active = districts.filter((d) => valOf(d) > 0).sort((a, b) => valOf(b) - valOf(a));

  for (const d of inactive) {
    const coord = DISTRICT_COORDS[d.district];
    if (!coord) continue;
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', String(coord.x));
    dot.setAttribute('cy', String(coord.y));
    dot.setAttribute('r', '3.5');
    dot.setAttribute('class', 'ref1-dot-empty');
    layer.appendChild(dot);
  }

  active.forEach((d, idx) => {
    const coord = DISTRICT_COORDS[d.district];
    if (!coord) return;
    const v = valOf(d);

    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('class', `popup-pin ${isAB ? 'ab' : 'top'}`);
    g.setAttribute('transform', `translate(${coord.x}, ${coord.y})`);
    g.setAttribute('aria-label', `${d.district}: ${v}`);

    const inner = document.createElementNS(svgNS, 'g');
    inner.setAttribute('class', 'popup-pin-inner');
    inner.style.animationDelay = `${Math.min(idx * 65, 520)}ms`;

    // Crisp teardrop pin tip anchored at (0, 0)
    const shape = document.createElementNS(svgNS, 'path');
    shape.setAttribute('d', 'M 0 0 C -9 -11 -15 -18 -15 -26 A 15 15 0 1 1 15 -26 C 15 -18 9 -11 0 0 Z');
    shape.setAttribute('class', 'popup-pin-shape');
    inner.appendChild(shape);

    // Count number centered in pin head
    const num = document.createElementNS(svgNS, 'text');
    num.setAttribute('x', '0');
    num.setAttribute('y', '-25.5');
    num.setAttribute('text-anchor', 'middle');
    num.setAttribute('dominant-baseline', 'central');
    num.setAttribute('class', 'popup-pin-num');
    num.textContent = v > 99 ? '99+' : String(v);
    inner.appendChild(num);

    // Small district label tucked cleanly right next to pin head
    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('class', 'popup-pin-label');
    const isLeft = coord.anchor === 'end';
    lbl.setAttribute('x', String(isLeft ? -20 : 20));
    lbl.setAttribute('y', '-25');
    lbl.setAttribute('dominant-baseline', 'central');
    lbl.setAttribute('text-anchor', isLeft ? 'end' : 'start');
    lbl.textContent = d.district;
    inner.appendChild(lbl);

    g.appendChild(inner);
    layer.appendChild(g);
  });
}

function switchShowcaseMode(mode) {
  if (state.mapMode === mode) return;
  state.mapMode = mode;
  const dial = $('#an-chevron-dial');
  if (dial) {
    dial.classList.remove('dial-kick');
    void dial.offsetWidth;
    dial.classList.add('dial-kick');
  }
  updateCounterShowcase(true);
  if (state.summary) renderSriLankaMap(state.summary.districts || []);
}

$('#an-sliding-switch').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-switch]');
  if (!btn) return;
  switchShowcaseMode(btn.dataset.switch);
});

$('#an-chevron-dial').addEventListener('click', () => {
  switchShowcaseMode(state.mapMode === 'ab' ? 'top_rank' : 'ab');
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
const SORT_LABELS = {
  island_rank: 'Island Rank',
  district_rank: 'District Rank',
  z_score: 'Z-Score',
  ict_grade: 'ICT Grade',
  name: 'Name (A-Z)',
};

function buildExplorerParams(includeLimit = true) {
  const params = new URLSearchParams();
  if (includeLimit) params.set('limit', '300');
  if (state.explorerScope === 'top_rank') params.set('top_rank', '1');
  if (state.explorerGrade) {
    params.set('grade', state.explorerGrade);
  } else if (state.explorerScope === 'ab') {
    params.set('grade', 'AB');
  }
  if (state.explorerStream) params.set('stream', state.explorerStream);
  if (state.explorerDistrict) params.set('district', state.explorerDistrict);
  if (state.explorerQuery) params.set('q', state.explorerQuery);
  if (state.explorerMaxIr) params.set('max_ir', state.explorerMaxIr);
  if (state.explorerMaxDr) params.set('max_dr', state.explorerMaxDr);
  if (state.explorerMinZ) params.set('min_z', state.explorerMinZ);
  if (state.explorerSubject) params.set('subject', state.explorerSubject);
  if (state.explorerSort && state.explorerSort !== 'island_rank') params.set('sort', state.explorerSort);
  appendTopRankThresholdParams(params);
  return params;
}

function updateActiveFilterUI() {
  const chips = [];
  let advCount = 0;

  if (state.explorerStream) chips.push({ key: 'stream', label: `Stream: ${state.explorerStream}` });
  if (state.explorerDistrict) chips.push({ key: 'district', label: `District: ${state.explorerDistrict}` });
  if (state.explorerGrade) {
    advCount++;
    const gLabel = state.explorerGrade === 'AB' ? 'A & B' : state.explorerGrade === 'ABSENT' ? 'Absent' : state.explorerGrade;
    chips.push({ key: 'grade', label: `ICT: ${gLabel}` });
  }
  if (state.explorerMaxIr) {
    advCount++;
    chips.push({ key: 'max_ir', label: `IR <= ${state.explorerMaxIr}` });
  }
  if (state.explorerMaxDr) {
    advCount++;
    chips.push({ key: 'max_dr', label: `DR <= ${state.explorerMaxDr}` });
  }
  if (state.explorerMinZ) {
    advCount++;
    chips.push({ key: 'min_z', label: `Z >= ${state.explorerMinZ}` });
  }
  if (state.explorerSubject) {
    advCount++;
    chips.push({ key: 'subject', label: `Subject: ${state.explorerSubject}` });
  }
  if (state.explorerSort && state.explorerSort !== 'island_rank') {
    advCount++;
    chips.push({ key: 'sort', label: `Sort: ${SORT_LABELS[state.explorerSort] || state.explorerSort}` });
  }
  if (state.explorerQuery) chips.push({ key: 'q', label: `Search: "${state.explorerQuery}"` });

  const badge = $('#an-filter-badge');
  const toggleBtn = $('#an-btn-toggle-filters');
  if (badge && toggleBtn) {
    badge.textContent = String(advCount);
    badge.hidden = advCount === 0;
    toggleBtn.classList.toggle('has-active', advCount > 0);
  }

  const bar = $('#an-active-filters');
  if (!bar) return;
  if (chips.length === 0) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  bar.hidden = false;
  bar.innerHTML =
    chips
      .map(
        (c) =>
          `<span class="active-filter-chip">${esc(c.label)}<button type="button" class="active-filter-remove" data-clear-filter="${esc(c.key)}" aria-label="Remove ${esc(c.label)}">&times;</button></span>`
      )
      .join('') +
    '<button type="button" class="active-filter-clear-all" id="an-chip-clear-all">Clear all</button>';
}

function syncFilterInputsFromState() {
  $$('#an-explorer-scope-pills .pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.scope === state.explorerScope);
  });
  $$('#an-stream-pills .pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.stream === state.explorerStream);
  });
  if ($('#an-district-filter')) $('#an-district-filter').value = state.explorerDistrict;
  if ($('#an-search')) $('#an-search').value = state.explorerQuery;
  if ($('#an-grade-filter')) $('#an-grade-filter').value = state.explorerGrade;
  if ($('#an-max-ir-filter')) $('#an-max-ir-filter').value = state.explorerMaxIr;
  if ($('#an-max-dr-filter')) $('#an-max-dr-filter').value = state.explorerMaxDr;
  if ($('#an-min-z-filter')) $('#an-min-z-filter').value = state.explorerMinZ;
  if ($('#an-subject-filter')) $('#an-subject-filter').value = state.explorerSubject;
  if ($('#an-sort-filter')) $('#an-sort-filter').value = state.explorerSort;
}

async function resetAllExplorerFilters() {
  state.explorerStream = '';
  state.explorerDistrict = '';
  state.explorerQuery = '';
  state.explorerGrade = '';
  state.explorerMaxIr = '';
  state.explorerMaxDr = '';
  state.explorerMinZ = '';
  state.explorerSubject = '';
  state.explorerSort = 'island_rank';
  syncFilterInputsFromState();
  await loadExplorerRows();
}

async function loadExplorerRows() {
  const params = buildExplorerParams(true);
  updateActiveFilterUI();

  const label = state.explorerScope === 'top_rank' ? 'TOP RANK qualifiers' : state.explorerScope === 'ab' ? 'A & B grade passes' : 'all deduplicated results';
  const extras = [];
  if (state.explorerStream) extras.push(state.explorerStream);
  if (state.explorerDistrict) extras.push(state.explorerDistrict);
  if (state.explorerGrade) extras.push(`ICT ${state.explorerGrade === 'AB' ? 'A & B' : state.explorerGrade}`);
  if (state.explorerMaxIr) extras.push(`IR <= ${state.explorerMaxIr}`);
  if (state.explorerMaxDr) extras.push(`DR <= ${state.explorerMaxDr}`);
  if (state.explorerMinZ) extras.push(`Z >= ${state.explorerMinZ}`);
  if (state.explorerSubject) extras.push(`Subject: ${state.explorerSubject}`);
  $('#an-explorer-meta').textContent = `Showing ${label}${extras.length ? ` (${extras.join(' | ')})` : ''}`;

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
  if (state.explorerScope === 'ab' && state.explorerGrade && !['A', 'B', 'AB'].includes(state.explorerGrade)) {
    state.explorerGrade = '';
    if ($('#an-grade-filter')) $('#an-grade-filter').value = '';
  }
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

$('#an-btn-toggle-filters').addEventListener('click', () => {
  const panel = $('#an-advanced-filters');
  const btn = $('#an-btn-toggle-filters');
  const nextHidden = !panel.hidden;
  panel.hidden = nextHidden;
  btn.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
  btn.classList.toggle('active', !nextHidden);
});

$('#an-grade-filter').addEventListener('change', async (e) => {
  state.explorerGrade = e.target.value;
  if (state.explorerGrade && !['A', 'B', 'AB'].includes(state.explorerGrade) && state.explorerScope === 'ab') {
    state.explorerScope = 'all';
    syncFilterInputsFromState();
  }
  await loadExplorerRows();
});

let advTimer = null;
function scheduleAdvFilterLoad(fn) {
  clearTimeout(advTimer);
  advTimer = setTimeout(async () => {
    fn();
    await loadExplorerRows();
  }, 250);
}

$('#an-max-ir-filter').addEventListener('input', (e) => {
  scheduleAdvFilterLoad(() => {
    state.explorerMaxIr = e.target.value.trim();
  });
});

$('#an-max-dr-filter').addEventListener('input', (e) => {
  scheduleAdvFilterLoad(() => {
    state.explorerMaxDr = e.target.value.trim();
  });
});

$('#an-min-z-filter').addEventListener('input', (e) => {
  scheduleAdvFilterLoad(() => {
    state.explorerMinZ = e.target.value.trim();
  });
});

$('#an-subject-filter').addEventListener('input', (e) => {
  scheduleAdvFilterLoad(() => {
    state.explorerSubject = e.target.value.trim();
  });
});

$('#an-sort-filter').addEventListener('change', async (e) => {
  state.explorerSort = e.target.value;
  await loadExplorerRows();
});

$('#an-btn-reset-filters').addEventListener('click', resetAllExplorerFilters);

$('#an-btn-export-filtered').addEventListener('click', () => {
  const params = buildExplorerParams(false);
  params.set('type', 'filtered');
  window.location.href = `/api/admin/analytics/export?${params.toString()}`;
});

$('#an-active-filters').addEventListener('click', async (e) => {
  if (e.target.closest('#an-chip-clear-all')) {
    await resetAllExplorerFilters();
    return;
  }
  const rm = e.target.closest('[data-clear-filter]');
  if (!rm) return;
  const key = rm.dataset.clearFilter;
  if (key === 'stream') state.explorerStream = '';
  else if (key === 'district') state.explorerDistrict = '';
  else if (key === 'grade') state.explorerGrade = '';
  else if (key === 'max_ir') state.explorerMaxIr = '';
  else if (key === 'max_dr') state.explorerMaxDr = '';
  else if (key === 'min_z') state.explorerMinZ = '';
  else if (key === 'subject') state.explorerSubject = '';
  else if (key === 'sort') state.explorerSort = 'island_rank';
  else if (key === 'q') state.explorerQuery = '';
  syncFilterInputsFromState();
  await loadExplorerRows();
});

// Exports
$('#an-btn-export-ab').addEventListener('click', () => {
  window.location.href = '/api/admin/analytics/export?type=ab';
});
$('#an-btn-export-toprank').addEventListener('click', () => {
  const params = new URLSearchParams({ type: 'top_rank' });
  appendTopRankThresholdParams(params);
  window.location.href = `/api/admin/analytics/export?${params.toString()}`;
});
$('#an-btn-export-all').addEventListener('click', () => {
  window.location.href = '/api/admin/analytics/export?type=all';
});

// --- Side TOP RANK Constraints Drawer ---
function setRankDrawerOpen(open) {
  const drawer = $('#an-rank-drawer');
  const tab = $('#an-rank-tab');
  if (!drawer || !tab) return;
  drawer.hidden = !open;
  tab.setAttribute('aria-expanded', open ? 'true' : 'false');
  tab.classList.toggle('open', open);
}

$('#an-rank-tab').addEventListener('click', () => {
  const drawer = $('#an-rank-drawer');
  setRankDrawerOpen(drawer.hidden);
});

$('#an-rank-drawer-close').addEventListener('click', () => setRankDrawerOpen(false));

let rankReloadTimer = null;
function applyCustomRankThresholds(immediate = false) {
  state.trCustom = true;
  syncRankDrawerUI();
  clearTimeout(rankReloadTimer);
  if (immediate) {
    loadSummary();
  } else {
    rankReloadTimer = setTimeout(() => loadSummary(), 200);
  }
}

$('#an-rank-presets').addEventListener('click', (e) => {
  const btn = e.target.closest('.rank-preset-btn');
  if (!btn) return;
  state.trIr = Number(btn.dataset.ir);
  state.trDr = Number(btn.dataset.dr);
  state.trUseZ = btn.dataset.useZ === '1';
  if (state.mapMode !== 'top_rank') switchShowcaseMode('top_rank');
  applyCustomRankThresholds(true);
});

$('#an-tr-ir-range').addEventListener('input', (e) => {
  state.trIr = Math.max(0, parseInt(e.target.value, 10) || 0);
  applyCustomRankThresholds(false);
});
$('#an-tr-ir-num').addEventListener('input', (e) => {
  const v = parseInt(e.target.value, 10);
  state.trIr = Number.isNaN(v) ? 0 : Math.max(0, v);
  applyCustomRankThresholds(false);
});

$('#an-tr-dr-range').addEventListener('input', (e) => {
  state.trDr = Math.max(0, parseInt(e.target.value, 10) || 0);
  applyCustomRankThresholds(false);
});
$('#an-tr-dr-num').addEventListener('input', (e) => {
  const v = parseInt(e.target.value, 10);
  state.trDr = Number.isNaN(v) ? 0 : Math.max(0, v);
  applyCustomRankThresholds(false);
});

$('#an-tr-use-z').addEventListener('change', (e) => {
  state.trUseZ = e.target.checked;
  applyCustomRankThresholds(true);
});

$('#an-tr-z-range').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  if (!Number.isNaN(v)) {
    state.trZ = v;
    applyCustomRankThresholds(false);
  }
});
$('#an-tr-z-num').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  if (!Number.isNaN(v)) {
    state.trZ = v;
    applyCustomRankThresholds(false);
  }
});

$('#an-tr-reset').addEventListener('click', async () => {
  state.trCustom = false;
  await loadSummary();
  toast('Reset to saved TOP RANK defaults.', 'info');
});

$('#an-tr-save').addEventListener('click', async () => {
  const btn = $('#an-tr-save');
  btn.disabled = true;
  try {
    await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        max_island_rank: Math.max(1, state.trIr || 1),
        max_district_rank: Math.max(1, state.trDr || 1),
        min_maths_z_score: state.trZ,
      }),
    });
    state.trCustom = !state.trUseZ;
    await loadSummary();
    toast('Saved TOP RANK defaults.', 'success');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
});

// --- Boot ---
initStarfield();
initSriLankaSilhouette();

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
