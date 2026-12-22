// ictfromabc — Results Analytics & Interactive Sri Lanka Map

const DISTRICT_COORDS = {
  Jaffna: { x: 118, y: 64 },
  Kilinochchi: { x: 168.1, y: 100.5 },
  Mannar: { x: 108, y: 162 },
  Mullaitivu: { x: 216, y: 126 },
  Vavuniya: { x: 181.4, y: 189.3 },
  Trincomalee: { x: 270, y: 215 },
  Anuradhapura: { x: 168.8, y: 249.9 },
  Polonnaruwa: { x: 251.5, y: 301 },
  Puttalam: { x: 100, y: 288 },
  Kurunegala: { x: 163.3, y: 363.5 },
  Matale: { x: 198.4, y: 366.1 },
  Batticaloa: { x: 332, y: 334 },
  Kandy: { x: 199.7, y: 390.5 },
  Ampara: { x: 336, y: 392 },
  Gampaha: { x: 115.9, y: 418.9 },
  Kegalle: { x: 161.1, y: 395.9 },
  'Nuwara Eliya': { x: 220.6, y: 437.4 },
  Badulla: { x: 256.4, y: 431.4 },
  Monaragala: { x: 296.1, y: 448 },
  Colombo: { x: 106, y: 442 },
  Kalutara: { x: 120, y: 487 },
  Ratnapura: { x: 168.2, y: 474.2 },
  Galle: { x: 148, y: 554 },
  Matara: { x: 192, y: 567 },
  Hambantota: { x: 264.9, y: 551.1 },
};

const SKIP_SHEETS = new Set(['top rank', 'toprank', 'settings', 'setting', 'summary', 'instructions', 'info', 'readme']);

const state = {
  summary: null,
  mapMode: 'ab', // 'ab' | 'top_rank' | 'total'
  selectedDistrict: '',
  explorerScope: 'top_rank', // 'top_rank' | 'ab' | 'all'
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
  if (!iso) return '—';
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
      if (!name) {
        name = [get('first_name'), get('last_name')].filter(Boolean).join(' ').trim();
      }
      const nic = get('nic');
      const examIndex = get('exam_index');
      const ictGrade = get('ict_grade');
      const district = get('district');
      const zScore = get('z_score');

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
        district,
        z_score: zScore,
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

  const statusEl = $('#an-upload-status');
  statusEl.hidden = false;
  statusEl.className = 'upload-status info';
  let totalInserted = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    statusEl.textContent = `Parsing ${i + 1}/${files.length}: ${file.name}...`;
    try {
      const parsed = await parseWorkbookFile(file);
      if (parsed.rows.length === 0) {
        statusEl.className = 'upload-status warn';
        statusEl.textContent = `No filled result rows found in "${file.name}" (skipped: ${parsed.sheetsSkipped.join(', ') || 'empty'}).`;
        toast(`No result rows found in ${file.name}`, 'error');
        continue;
      }

      statusEl.textContent = `Uploading ${parsed.rows.length.toLocaleString()} rows from ${file.name} (dropping duplicates)...`;
      const { inserted, dropped } = await uploadParsedRows(parsed, { replaceExisting: true, dropDuplicates: true });
      totalInserted += inserted;

      statusEl.className = 'upload-status success';
      statusEl.textContent = `Saved ${inserted.toLocaleString()} unique rows from ${file.name}` +
        (dropped > 0 ? ` (${dropped.toLocaleString()} duplicates dropped)` : '') +
        (parsed.sheetsUsed.length ? ` | Sheets: ${parsed.sheetsUsed.join(', ')}` : '');
      toast(`Saved ${inserted.toLocaleString()} unique rows (${dropped} duplicates dropped)`, 'success');
    } catch (err) {
      statusEl.className = 'upload-status error';
      statusEl.textContent = err.message;
      toast(err.message, 'error');
    }
  }

  if (totalInserted > 0) {
    await loadSummary();
  }
}

// --- Live OneDrive Sync ---
let autoSyncTimer = null;

async function loadOneDriveConfig() {
  try {
    const cfg = await api('/api/admin/analytics/onedrive-config');
    if (cfg.url) $('#an-onedrive-url').value = cfg.url;
    if (cfg.last_synced_at && cfg.synced_rows > 0) {
      $('#an-onedrive-status').textContent = `Live link connected (${cfg.synced_rows.toLocaleString()} rows stored)`;
      $('#an-onedrive-last-sync').textContent = `Last synced: ${fmtDate(cfg.last_synced_at)}`;
    } else if (cfg.url) {
      $('#an-onedrive-status').textContent = 'Link saved. Fetching latest rows...';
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
    $('#an-onedrive-status').textContent = url ? 'Link saved. Click Sync Now to load results.' : 'Link cleared';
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
    if (!silent) toast('Paste your OneDrive share link first.', 'error');
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Syncing...';
  statusEl.textContent = 'Fetching latest workbook from OneDrive...';
  statusEl.style.color = '';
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
    if (parsed.rows.length === 0) {
      throw new Error(`Synced "${filename}", but found 0 filled result rows.`);
    }

    const { inserted, dropped } = await uploadParsedRows(parsed, {
      replaceExisting: true,
      dropDuplicates: true,
      markOneDriveSynced: true,
    });
    statusEl.textContent = `Synced ${inserted.toLocaleString()} unique rows` + (dropped > 0 ? ` (${dropped} duplicates dropped)` : '');
    statusEl.style.color = '#6ee7b7';
    $('#an-onedrive-last-sync').textContent = `Last synced: ${fmtDate(syncedAt)}`;

    uploadStatus.hidden = false;
    uploadStatus.className = 'upload-status success';
    uploadStatus.textContent = `OneDrive synced "${filename}": ${inserted.toLocaleString()} unique rows` +
      (dropped > 0 ? ` (${dropped} duplicates dropped)` : '') +
      (parsed.sheetsUsed.length ? ` | Sheets: ${parsed.sheetsUsed.join(', ')}` : '');

    if (!silent) toast(`Synced ${inserted.toLocaleString()} unique rows from OneDrive`, 'success');
    await loadSummary();
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = '#fca5a5';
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
      toast('Paste and save your OneDrive link before enabling Auto-Sync.', 'error');
      return;
    }
    toast('Auto-Sync enabled (every 5 minutes while this tab is open).', 'success');
    autoSyncTimer = setInterval(() => syncFromOneDrive(true), 5 * 60 * 1000);
  } else {
    toast('Auto-Sync paused.', 'info');
  }
});

// Dropzone wiring
const dz = $('#an-dropzone');
$('#an-btn-browse').addEventListener('click', (e) => {
  e.stopPropagation();
  $('#an-file-input').click();
});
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

// --- Data Loading & Rendering ---
function populateDistrictSelect() {
  const sel = $('#an-district-filter');
  const names = Object.keys(DISTRICT_COORDS).sort();
  sel.innerHTML =
    '<option value="">All Districts</option>' +
    names.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
}

async function loadSummary() {
  try {
    const data = await api('/api/admin/analytics/summary');
    state.summary = data;
    renderUploads(data.uploads || []);
    renderKPIs(data.kpis, data.thresholds);
    renderSriLankaMap(data.districts || []);
    renderDistrictPanel();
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
          <span class="upload-chip-meta mono">${u.row_count.toLocaleString()} rows &middot; A+B: ${u.ab_count} (A:${u.a_count}, B:${u.b_count}) &middot; ${fmtDate(u.uploaded_at)}</span>
        </div>
        <button type="button" class="upload-chip-del" data-del-upload="${u.id}" title="Remove this upload" aria-label="Remove ${esc(u.filename)}">&times;</button>
      </div>`
    )
    .join('');
}

$('#an-uploads-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-del-upload]');
  if (!btn) return;
  const id = Number(btn.dataset.delUpload);
  try {
    await api(`/api/admin/analytics/uploads/${id}`, { method: 'DELETE' });
    toast('Removed uploaded file.', 'success');
    await loadSummary();
  } catch (err) {
    toast(err.message, 'error');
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
  if (!confirm('Clear all uploaded rank tracker files from Analytics? This will not affect the 9,327 students in the Collection Portal.')) return;
  try {
    await api('/api/admin/analytics/uploads', { method: 'DELETE' });
    toast('All analytics uploads cleared.', 'success');
    state.selectedDistrict = '';
    await loadSummary();
  } catch (err) {
    toast(err.message, 'error');
  }
});

function renderKPIs(k, t) {
  const graded = k.a_count + k.b_count + k.c_count + k.s_count + k.f_count;
  $('#an-kpi-ab').textContent = k.ab_count.toLocaleString();
  $('#an-kpi-ab-pct').textContent = `${k.ab_pct}% of graded`;
  const ctxEl = $('#an-kpi-ab-context');
  if (ctxEl) {
    ctxEl.textContent = graded > 0
      ? `${k.ab_count.toLocaleString()} combined A and B ICT passes out of ${graded.toLocaleString()} graded students.`
      : 'A and B results from uploaded sheets, deduplicated by Exam Index, NIC, and Name.';
  }
  $('#an-kpi-a').textContent = k.a_count.toLocaleString();
  $('#an-kpi-b').textContent = k.b_count.toLocaleString();
  $('#an-kpi-toprank').textContent = k.top_rank_count.toLocaleString();
  $('#an-rule-hint').textContent = `IR <= ${t.max_island_rank} | DR <= ${t.max_district_rank} | Maths Z >= ${t.min_maths_z_score}`;
  $('#an-kpi-unique').textContent = k.total_unique.toLocaleString();
  $('#an-kpi-dups').textContent = `${k.duplicates_merged.toLocaleString()} duplicates merged`;
  $('#an-kpi-districts').textContent = `${k.districts_covered} / 25`;
  const csf = k.c_count + k.s_count + k.f_count;
  $('#an-kpi-csf').textContent = csf.toLocaleString();
  $('#an-kpi-csf-detail').textContent = `C: ${k.c_count} | S: ${k.s_count} | F: ${k.f_count}${k.absent_count ? ` | Absent: ${k.absent_count}` : ''}`;

  // Grade distribution bar
  const bar = $('#an-grade-bar');
  const legend = $('#an-grade-legend');
  if (graded === 0) {
    bar.innerHTML = '<div class="gb-empty"></div>';
    legend.innerHTML = '<span style="color:var(--text-muted);font-size:12px">Upload result sheets to see A / B / C / S / F distribution.</span>';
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

// --- Sri Lanka Inline SVG Map ---
function renderSriLankaMap(districts) {
  const layer = $('#sl-pins-layer');
  const mode = state.mapMode;
  const valOf = (d) => (mode === 'ab' ? d.ab : mode === 'top_rank' ? d.top_rank : d.total);
  const maxVal = Math.max(1, ...districts.map(valOf));

  const svgNS = 'http://www.w3.org/2000/svg';
  layer.innerHTML = '';

  // Sort so smaller pins render on top of larger ones (easier clicking)
  const ordered = [...districts].sort((a, b) => valOf(b) - valOf(a));

  for (const d of ordered) {
    const coord = DISTRICT_COORDS[d.district];
    if (!coord) continue;
    const v = valOf(d);
    const hasData = d.total > 0;
    const isSelected = state.selectedDistrict === d.district;
    const r = v > 0 ? Math.max(7, Math.min(20, 6.5 + Math.sqrt(v / maxVal) * 13.5)) : 4;

    const g = document.createElementNS(svgNS, 'g');
    g.setAttribute('class', `sl-pin${hasData ? ' has-data' : ''}${isSelected ? ' selected' : ''}`);
    g.setAttribute('transform', `translate(${coord.x}, ${coord.y})`);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `${d.district}: ${d.ab} A+B passes, ${d.top_rank} TOP RANK, ${d.total} total`);
    g.dataset.district = d.district;

    // Gold halo if district has TOP RANK qualifiers
    if (d.top_rank > 0) {
      const halo = document.createElementNS(svgNS, 'circle');
      halo.setAttribute('r', String(r + 4.5));
      halo.setAttribute('class', 'sl-pin-halo');
      g.appendChild(halo);
    }

    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('r', String(r));
    if (v > 0) {
      circle.setAttribute('class', mode === 'top_rank' ? 'sl-pin-circle gold' : 'sl-pin-circle brand');
    } else if (hasData) {
      circle.setAttribute('class', 'sl-pin-circle muted-data');
    } else {
      circle.setAttribute('class', 'sl-pin-circle empty');
    }
    g.appendChild(circle);

    if (v > 0) {
      const txt = document.createElementNS(svgNS, 'text');
      txt.setAttribute('class', 'sl-pin-count');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('dominant-baseline', 'central');
      txt.style.fontSize = r >= 13 ? '10px' : '8.5px';
      txt.textContent = v > 999 ? '999+' : String(v);
      g.appendChild(txt);
    }

    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('class', 'sl-pin-label');
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('y', String(r + 11));
    label.textContent = d.district === 'Nuwara Eliya' ? 'N.Eliya' : d.district === 'Anuradhapura' ? 'A’pura' : d.district === 'Polonnaruwa' ? 'P’naruwa' : d.district;
    if (!hasData && !isSelected) label.classList.add('subtle');
    g.appendChild(label);

    g.addEventListener('mouseenter', (ev) => showTooltip(ev, d));
    g.addEventListener('mousemove', (ev) => positionTooltip(ev));
    g.addEventListener('mouseleave', hideTooltip);
    g.addEventListener('click', () => selectDistrict(d.district));
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectDistrict(d.district);
      }
    });

    layer.appendChild(g);
  }
}

function showTooltip(ev, d) {
  const tip = $('#sl-tooltip');
  tip.innerHTML = `
    <div class="tt-title">${esc(d.district)}</div>
    <div class="tt-grid">
      <span>A + B</span><strong class="mono" style="color:#ff8469">${d.ab}</strong>
      <span>A / B</span><strong class="mono">${d.a} / ${d.b}</strong>
      <span>TOP RANK</span><strong class="mono" style="color:var(--gold)">${d.top_rank}</strong>
      <span>Total</span><strong class="mono">${d.total}</strong>
      ${d.best_island_rank ? `<span>Best IR</span><strong class="mono">#${d.best_island_rank}</strong>` : ''}
    </div>
  `;
  tip.hidden = false;
  positionTooltip(ev);
}

function positionTooltip(ev) {
  const tip = $('#sl-tooltip');
  const stage = $('.map-stage').getBoundingClientRect();
  let left = ev.clientX - stage.left + 14;
  let top = ev.clientY - stage.top - 10;
  if (left + 170 > stage.width) left = ev.clientX - stage.left - 175;
  if (top < 6) top = 6;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function hideTooltip() {
  $('#sl-tooltip').hidden = true;
}

$('#an-map-mode-pills').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#an-map-mode-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.mapMode = btn.dataset.mode;
  if (state.summary) renderSriLankaMap(state.summary.districts || []);
});

async function selectDistrict(name) {
  state.selectedDistrict = state.selectedDistrict === name ? '' : name;
  if (state.summary) renderSriLankaMap(state.summary.districts || []);
  await renderDistrictPanel();
}

$('#an-district-clear').addEventListener('click', async () => {
  state.selectedDistrict = '';
  if (state.summary) renderSriLankaMap(state.summary.districts || []);
  await renderDistrictPanel();
});

async function renderDistrictPanel() {
  const districts = state.summary?.districts || [];
  const titleEl = $('#an-district-title');
  const subEl = $('#an-district-sub');
  const clearBtn = $('#an-district-clear');
  const statsEl = $('#an-district-stats');
  const rankEl = $('#an-district-ranking');
  const stuWrap = $('#an-district-students-wrap');

  if (!state.selectedDistrict) {
    titleEl.textContent = 'District Leaderboard';
    subEl.textContent = 'Ranked by A + B passes. Click a district to inspect students.';
    clearBtn.hidden = true;
    statsEl.hidden = true;
    stuWrap.hidden = true;
    rankEl.hidden = false;

    const withData = [...districts].filter((d) => d.total > 0).sort((a, b) => b.ab - a.ab || b.top_rank - a.top_rank || b.total - a.total);
    if (withData.length === 0) {
      rankEl.innerHTML = '<div class="qa-empty" style="padding:28px 16px">No district data yet. Upload your OneDrive rank tracker Excel or CSV file above.</div>';
      return;
    }
    const maxAB = Math.max(1, withData[0].ab, withData[0].total);
    rankEl.innerHTML = withData
      .map(
        (d, i) => `
        <button type="button" class="dist-rank-row" data-pick-district="${esc(d.district)}">
          <span class="dr-idx mono">${i + 1}</span>
          <div class="dr-main">
            <div class="dr-top">
              <strong>${esc(d.district)}</strong>
              <span class="mono" style="font-size:12px">
                <span style="color:#ff8469;font-weight:700">${d.ab} A+B</span>
                ${d.top_rank > 0 ? `<span class="badge badge-gold" style="margin-left:6px;padding:1px 6px">&#9733; ${d.top_rank}</span>` : ''}
              </span>
            </div>
            <div class="progress-track slim" style="width:100%;margin-top:4px">
              <div class="progress-fill" style="width:${Math.max(4, Math.round((d.ab / maxAB) * 100))}%"></div>
            </div>
            <div class="dr-sub mono">A:${d.a} &middot; B:${d.b} &middot; C:${d.c} &middot; Total:${d.total}${d.best_island_rank ? ` &middot; Best IR #${d.best_island_rank}` : ''}</div>
          </div>
        </button>`
      )
      .join('');
    return;
  }

  const d = districts.find((x) => x.district === state.selectedDistrict);
  titleEl.textContent = state.selectedDistrict;
  subEl.textContent = d ? `${d.total} students in uploaded sheets` : 'District details';
  clearBtn.hidden = false;
  rankEl.hidden = true;
  statsEl.hidden = false;
  stuWrap.hidden = false;

  if (d) {
    statsEl.innerHTML = `
      <div class="dm-kpi brand"><span class="dm-lbl">A + B</span><strong class="mono">${d.ab}</strong></div>
      <div class="dm-kpi"><span class="dm-lbl">A / B</span><strong class="mono">${d.a} / ${d.b}</strong></div>
      <div class="dm-kpi gold"><span class="dm-lbl">TOP RANK</span><strong class="mono">${d.top_rank}</strong></div>
      <div class="dm-kpi"><span class="dm-lbl">Best IR</span><strong class="mono">${d.best_island_rank ? '#' + d.best_island_rank : '—'}</strong></div>
    `;
  }

  const tbody = $('#an-district-tbody');
  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">Loading...</td></tr>';
  try {
    const res = await api(`/api/admin/analytics/rows?district=${encodeURIComponent(state.selectedDistrict)}&limit=150`);
    if (res.rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted)">No students uploaded for this district yet.</td></tr>';
      return;
    }
    tbody.innerHTML = res.rows
      .map(
        (r) => `
        <tr>
          <td><strong>${esc(r.name) || '—'}</strong>${r.is_top_rank ? ' <span class="badge badge-gold" style="padding:1px 5px;font-size:10px">&#9733;</span>' : ''}</td>
          <td>${r.stream ? `<span class="badge badge-brand">${esc(r.stream)}</span>` : '—'}</td>
          <td>${renderGradeBadge(r.ict_grade)}</td>
          <td class="num mono">${r.island_rank ?? '—'}</td>
          <td class="num mono">${r.district_rank ?? '—'}</td>
          <td class="num mono">${r.z_score !== null ? Number(r.z_score).toFixed(4) : '—'}</td>
        </tr>`
      )
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:var(--red);padding:16px">${esc(err.message)}</td></tr>`;
  }
}

$('#an-district-ranking').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-district]');
  if (btn) selectDistrict(btn.dataset.pickDistrict);
});

function renderGradeBadge(g) {
  if (!g) return '—';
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
        <td class="num mono" style="color:#ff8469">${s.b}</td>
        <td class="num mono"><strong>${s.ab}</strong></td>
        <td class="num mono">${s.ab_pct}%</td>
        <td class="num mono">${s.c}</td>
        <td class="num mono">${s.s}</td>
        <td class="num mono">${s.f}</td>
        <td class="num mono">${s.top_rank > 0 ? `<span class="badge badge-gold">${s.top_rank}</span>` : 0}</td>
        <td class="num mono">${s.best_island_rank ? '#' + s.best_island_rank : '—'}</td>
        <td class="num mono">${s.best_z_score !== null ? Number(s.best_z_score).toFixed(4) : '—'}</td>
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
      <td class="num">—</td>
      <td class="num">—</td>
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
        <td><strong>${esc(r.name) || '—'}</strong>${r.is_top_rank ? ' <span class="badge badge-gold" style="padding:1px 6px;font-size:10px">&#9733; TOP</span>' : ''}</td>
        <td>${r.stream ? `<span class="badge badge-brand">${esc(r.stream)}</span>` : '—'}</td>
        <td>${renderGradeBadge(r.ict_grade)}</td>
        <td style="font-size:12.5px;color:var(--text-secondary)">${esc([r.subject_1 ? `${r.subject_1}:${r.mark_1 || '-'}` : '', r.subject_2 ? `${r.subject_2}:${r.mark_2 || '-'}` : ''].filter(Boolean).join(' · ')) || '—'}</td>
        <td class="num mono">${r.island_rank ?? '—'}</td>
        <td class="num mono">${r.district_rank ?? '—'}</td>
        <td>${esc(r.district) || '—'}</td>
        <td class="num mono">${r.z_score !== null ? Number(r.z_score).toFixed(4) : '—'}</td>
        <td class="mono">${esc(r.exam_index) || '—'}</td>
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
