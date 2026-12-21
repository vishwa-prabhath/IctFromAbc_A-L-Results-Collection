// ictfromabc — A/L Results Collection & Verification Portal

const DISTRICTS = [
  'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo',
  'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara',
  'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar',
  'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya',
  'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya',
];

const STREAM_SUBJECTS = {
  Maths: { sub1: ['Maths'], sub2: ['Physics'], auto: true },
  ET: { sub1: ['ET'], sub2: ['SFT'], auto: true },
  BST: { sub1: ['BST'], sub2: ['SFT'], auto: true },
  Commerce: {
    sub1: ['Accounting', 'Economics', 'Business Studies'],
    sub2: ['Accounting', 'Economics', 'Business Studies'],
    auto: false,
  },
  Arts: {
    sub1: ['Economics', 'Geography', 'Logic', 'Political Science', 'Media'],
    sub2: ['Economics', 'Geography', 'Logic', 'Political Science', 'Media'],
    auto: false,
  },
};

const COLUMN_META = {
  source_code: { label: 'Source Code', group: 'Identity & Contact' },
  student_id: { label: 'Student ID', group: 'Identity & Contact' },
  first_name: { label: 'First Name', group: 'Identity & Contact' },
  last_name: { label: 'Last Name', group: 'Identity & Contact' },
  id_number: { label: 'NIC / ID Number', group: 'Identity & Contact' },
  phone_number: { label: 'Phone Number', group: 'Identity & Contact' },
  whatsapp_number: { label: 'WhatsApp Number', group: 'Identity & Contact' },
  telegram_number: { label: 'Telegram Number', group: 'Identity & Contact' },
  district: { label: 'District', group: 'School & Registration' },
  school: { label: 'School', group: 'School & Registration' },
  created_at: { label: 'Registered At', group: 'School & Registration' },
  total_purchases: { label: 'Total Purchases', group: 'Purchase History (Sensitive)' },
  non_free_count: { label: 'Non-Free Count', group: 'Purchase History (Sensitive)' },
  non_free_lesson_count: { label: 'Non-Free Lessons', group: 'Purchase History (Sensitive)' },
  online_count: { label: 'Online Count', group: 'Purchase History (Sensitive)' },
  online_lesson_count: { label: 'Online Lessons', group: 'Purchase History (Sensitive)' },
  bank_transfer_count: { label: 'Bank Transfer Count', group: 'Purchase History (Sensitive)' },
  bank_transfer_lesson_count: { label: 'Bank Transfer Lessons', group: 'Purchase History (Sensitive)' },
  free_count: { label: 'Free Count', group: 'Purchase History (Sensitive)' },
  free_lesson_count: { label: 'Free Lessons', group: 'Purchase History (Sensitive)' },
  institute_count: { label: 'Institute Count', group: 'Purchase History (Sensitive)' },
  institute_lesson_count: { label: 'Institute Lessons', group: 'Purchase History (Sensitive)' },
};

const SOURCE_LABELS = {
  '001': '001 Free Lessons',
  '002': '002 Lesson Purchases',
  '003': '003 Tute Purchases',
};

const state = {
  role: null,
  operator: null,
  loginRole: 'operator',
  visibleColumns: [],
  thresholds: { max_island_rank: 100, max_district_rank: 10, min_maths_z_score: 2.5 },

  // Operator state
  opBatches: [],
  opBatch: '',
  opStatus: '',
  opQuery: '',
  opStudents: [],
  activeRowId: null,
  drawerStream: '',
  drawerIct: '',

  // Admin state
  adminTab: 'overview',
  adminOperators: [],
  adminBatches: [],
  batchSourceFilter: '',
  trStreamFilter: '',
  trQuery: '',
  draftVisibleColumns: [],
};

// --- Utilities ---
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
  setTimeout(() => {
    el.remove();
  }, 3200);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
    ...opts,
  });
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json();
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied: ${text}`, 'success');
  } catch {
    toast('Could not copy to clipboard', 'error');
  }
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-LK', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// --- Starfield animation on login ---
function initStarfield() {
  const canvas = $('#starfield');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let stars = [];
  let rafId = null;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    stars = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.8 + 0.5,
      s: Math.random() * 0.35 + 0.12,
      a: Math.random() * 0.65 + 0.25,
    }));
  }

  function frame() {
    if ($('#login-view').hidden) {
      rafId = requestAnimationFrame(frame);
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
    rafId = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    rafId = requestAnimationFrame(frame);
  } else {
    frame();
    cancelAnimationFrame(rafId);
  }
}

// --- Auth & View Switching ---
function showLoginView() {
  $('#login-view').hidden = false;
  $('#app-shell').hidden = true;
  $('#login-error').hidden = true;
  $('#login-code-input').value = '';
  $('#login-code-input').focus();
}

async function enterApp(sessionData) {
  state.role = sessionData.role;
  state.operator = sessionData.operator;
  state.visibleColumns = sessionData.visible_columns || [];
  if (sessionData.thresholds) state.thresholds = sessionData.thresholds;

  $('#login-view').hidden = true;
  $('#app-shell').hidden = false;

  if (state.role === 'admin') {
    $('#topbar-subtitle').textContent = 'Admin Console';
    $('#user-label').textContent = 'Administrator';
    $('#operator-view').hidden = true;
    $('#admin-view').hidden = false;
    await switchAdminTab('overview');
  } else {
    $('#topbar-subtitle').textContent = 'Operator Workspace';
    $('#user-label').textContent = `${state.operator.name} (${state.operator.access_code})`;
    $('#admin-view').hidden = true;
    $('#operator-view').hidden = false;
    await loadOperatorBatches();
  }
}

// Login tab handlers
$('#tab-operator').addEventListener('click', () => {
  state.loginRole = 'operator';
  $('#tab-operator').classList.add('active');
  $('#tab-operator').setAttribute('aria-selected', 'true');
  $('#tab-admin').classList.remove('active');
  $('#tab-admin').setAttribute('aria-selected', 'false');
  $('#login-card-title').textContent = 'Enter Your Access Code';
  $('#login-card-sub').textContent = 'Use the unique code issued by your coordinator to enter A/L marks.';
  $('#login-code-input').placeholder = 'e.g. ABC-1001';
  $('#login-error').hidden = true;
  $('#login-code-input').focus();
});

$('#tab-admin').addEventListener('click', () => {
  state.loginRole = 'admin';
  $('#tab-admin').classList.add('active');
  $('#tab-admin').setAttribute('aria-selected', 'true');
  $('#tab-operator').classList.remove('active');
  $('#tab-operator').setAttribute('aria-selected', 'false');
  $('#login-card-title').textContent = 'Admin Sign-In';
  $('#login-card-sub').textContent = 'Enter your administrator access code to manage data & visibility.';
  $('#login-code-input').placeholder = 'ADMIN-2025';
  $('#login-error').hidden = true;
  $('#login-code-input').focus();
});

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('#login-code-input').value.trim();
  const remember = $('#login-remember').checked;
  const errEl = $('#login-error');
  errEl.hidden = true;

  if (!code) {
    errEl.textContent = 'Please enter your access code.';
    errEl.hidden = false;
    return;
  }

  const btn = $('#login-submit');
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role: state.loginRole, code, remember }),
    });
    await enterApp(data);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In to Portal';
  }
});

$('#btn-logout').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  state.role = null;
  state.operator = null;
  showLoginView();
});

// ============================================================
// OPERATOR WORKSPACE
// ============================================================
async function loadOperatorBatches(preserveSelection = false) {
  const data = await api('/api/operator/batches');
  state.opBatches = data.batches || [];

  const sel = $('#op-batch-select');
  sel.innerHTML = '';

  if (state.opBatches.length === 0) {
    sel.innerHTML = '<option value="">No batches assigned</option>';
    state.opBatch = '';
    updateOpProgress();
    renderOperatorTable();
    return;
  }

  const allOpt = document.createElement('option');
  allOpt.value = 'ALL';
  allOpt.textContent = `All Assigned Batches (${state.opBatches.length})`;
  sel.appendChild(allOpt);

  for (const b of state.opBatches) {
    const opt = document.createElement('option');
    opt.value = b.batch_code;
    opt.textContent = `${b.batch_code}  (${b.completed}/${b.total_students} done)`;
    sel.appendChild(opt);
  }

  if (preserveSelection && state.opBatch && (state.opBatch === 'ALL' || state.opBatches.some((b) => b.batch_code === state.opBatch))) {
    sel.value = state.opBatch;
  } else {
    state.opBatch = state.opBatches[0].batch_code;
    sel.value = state.opBatch;
  }

  updateOpProgress();
  await loadOperatorStudents();
}

function updateOpProgress() {
  let total = 0, completed = 0, pending = 0, unreachable = 0;
  const targets =
    state.opBatch === 'ALL'
      ? state.opBatches
      : state.opBatches.filter((b) => b.batch_code === state.opBatch);

  for (const b of targets) {
    total += Number(b.total_students || 0);
    completed += Number(b.completed || 0);
    pending += Number(b.pending || 0);
    unreachable += Number(b.unreachable || 0);
  }

  const pct = total > 0 ? Math.round(((completed + unreachable) / total) * 100) : 0;
  $('#op-progress-label').textContent = `${completed} / ${total} Results Entered`;
  $('#op-progress-pct').textContent = `${pct}%`;
  $('#op-progress-bar').style.width = `${pct}%`;
  $('#op-stat-pending').textContent = pending;
  $('#op-stat-done').textContent = completed;
  $('#op-stat-unreach').textContent = unreachable;
}

async function loadOperatorStudents() {
  if (!state.opBatch) {
    state.opStudents = [];
    renderOperatorTable();
    return;
  }
  const params = new URLSearchParams({
    batch: state.opBatch,
    limit: '200',
  });
  if (state.opStatus) params.set('status', state.opStatus);
  if (state.opQuery) params.set('q', state.opQuery);

  const data = await api(`/api/operator/students?${params.toString()}`);
  state.visibleColumns = data.visible_columns || [];
  state.thresholds = data.thresholds || state.thresholds;
  state.opStudents = data.students || [];
  renderOperatorTable(data.total);
}

function renderOperatorTable(totalCount = state.opStudents.length) {
  const thead = $('#op-thead');
  const tbody = $('#op-tbody');
  const cols = state.visibleColumns;

  const headCells = ['<th>#</th>'];
  for (const c of cols) {
    headCells.push(`<th>${esc(COLUMN_META[c]?.label || c)}</th>`);
  }
  headCells.push(
    '<th>Stream</th>',
    '<th>Index</th>',
    '<th>ICT</th>',
    '<th class="num">Z-Score</th>',
    '<th>Status</th>',
    '<th class="num">Action</th>'
  );
  thead.innerHTML = `<tr>${headCells.join('')}</tr>`;

  if (state.opStudents.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${cols.length + 7}" style="text-align:center;padding:32px;color:var(--text-muted)">No students match your current filter.</td></tr>`;
    $('#op-table-footer').textContent = '0 students shown';
    return;
  }

  tbody.innerHTML = state.opStudents
    .map((s, idx) => {
      const cells = [`<td class="mono" style="color:var(--text-muted)">${idx + 1}</td>`];
      for (const c of cols) {
        const val = s[c];
        const isMono = c === 'id_number' || c === 'phone_number' || c === 'whatsapp_number' || c === 'telegram_number' || c === 'student_id' || c === 'source_code';
        cells.push(`<td class="${isMono ? 'mono' : ''}">${val !== '' && val !== null && val !== undefined ? esc(val) : '<span style="color:var(--text-muted)">—</span>'}</td>`);
      }

      let statusBadge = '<span class="badge badge-warning">Pending</span>';
      if (s.result_status === 'completed') {
        statusBadge = s.is_top_rank
          ? '<span class="badge badge-gold">&#9733; Top Rank</span>'
          : '<span class="badge badge-success">Completed</span>';
      } else if (s.result_status === 'unreachable') {
        statusBadge = '<span class="badge badge-muted">No Result</span>';
      }

      cells.push(
        `<td>${s.stream ? `<span class="badge badge-brand">${esc(s.stream)}</span>` : '—'}</td>`,
        `<td class="mono">${esc(s.exam_index) || '—'}</td>`,
        `<td><strong>${esc(s.ict_grade) || '—'}</strong></td>`,
        `<td class="num mono">${s.z_score !== null && s.z_score !== undefined ? Number(s.z_score).toFixed(4) : '—'}</td>`,
        `<td>${statusBadge}</td>`,
        `<td class="num"><button type="button" class="btn btn-secondary btn-sm" data-open-row="${s.row_id}">${s.result_status === 'completed' ? 'Edit' : 'Enter'}</button></td>`
      );
      return `<tr class="clickable" data-row-id="${s.row_id}">${cells.join('')}</tr>`;
    })
    .join('');

  $('#op-table-footer').innerHTML = `<span>Showing ${state.opStudents.length} of ${totalCount} students</span><span style="color:var(--text-muted)">Click any row to enter or edit results</span>`;
}

$('#op-batch-select').addEventListener('change', async (e) => {
  state.opBatch = e.target.value;
  updateOpProgress();
  await loadOperatorStudents();
});

$('#op-status-pills').addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#op-status-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.opStatus = btn.dataset.status;
  await loadOperatorStudents();
});

let searchTimer = null;
$('#op-search').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    state.opQuery = e.target.value.trim();
    await loadOperatorStudents();
  }, 220);
});

$('#op-tbody').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-row-id]');
  if (!tr) return;
  openResultDrawer(Number(tr.dataset.rowId));
});

// ============================================================
// RESULT ENTRY DRAWER
// ============================================================
function initDistrictSelect() {
  const sel = $('#rf-district');
  sel.innerHTML =
    '<option value="">Select district</option>' +
    DISTRICTS.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
}

function populateStreamSubjects(stream, currentSub1 = '', currentSub2 = '') {
  const s1 = $('#rf-sub1');
  const s2 = $('#rf-sub2');
  const cfg = STREAM_SUBJECTS[stream];
  if (!cfg) {
    s1.innerHTML = '<option value="">Select stream first</option>';
    s2.innerHTML = '<option value="">Select stream first</option>';
    s1.disabled = true;
    s2.disabled = true;
    return;
  }
  s1.disabled = false;
  s2.disabled = false;
  s1.innerHTML =
    (cfg.auto ? '' : '<option value="">Select subject 1</option>') +
    cfg.sub1.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
  s2.innerHTML =
    (cfg.auto ? '' : '<option value="">Select subject 2</option>') +
    cfg.sub2.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('');

  if (cfg.auto) {
    s1.value = cfg.sub1[0];
    s2.value = cfg.sub2[0];
  } else {
    s1.value = currentSub1 || '';
    s2.value = currentSub2 || '';
  }
}

function setActiveStreamPill(stream) {
  state.drawerStream = stream;
  $$('#drawer-stream-pills .stream-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.stream === stream);
  });
}

function setActiveIctPill(grade) {
  state.drawerIct = grade;
  $$('#drawer-ict-pills .grade-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.grade === grade);
  });
}

function refreshDrawerTopRankBadge() {
  const ir = parseInt($('#rf-island-rank').value, 10);
  const dr = parseInt($('#rf-district-rank').value, 10);
  const z = parseFloat($('#rf-zscore').value);
  const t = state.thresholds;
  const okI = !Number.isNaN(ir) && ir >= 1 && ir <= t.max_island_rank;
  const okD = !Number.isNaN(dr) && dr >= 1 && dr <= t.max_district_rank;
  const okZ = state.drawerStream === 'Maths' && !Number.isNaN(z) && z >= t.min_maths_z_score;
  $('#drawer-toprank-badge').hidden = !(okI || okD || okZ);
}

function openResultDrawer(rowId) {
  const s = state.opStudents.find((x) => x.row_id === rowId);
  if (!s) return;
  state.activeRowId = rowId;

  const fullName = [s.first_name, s.last_name].filter(Boolean).join(' ').trim() || `Student Row #${s.row_id}`;
  $('#drawer-batch-label').textContent = `BATCH ${s.batch_code}`;
  $('#drawer-title').textContent = fullName;

  // Render only admin-visible info chips
  const chips = [];
  for (const col of state.visibleColumns) {
    if (col === 'first_name' || col === 'last_name') continue;
    const val = s[col];
    if (val === '' || val === null || val === undefined) continue;
    const copyable = col === 'id_number' || col === 'phone_number' || col === 'whatsapp_number' || col === 'telegram_number';
    chips.push(
      `<span class="info-chip"><span>${esc(COLUMN_META[col]?.label || col)}:</span><strong class="${copyable ? 'mono' : ''}">${esc(val)}</strong>${
        copyable ? `<button type="button" class="copy-mini" data-copy="${esc(val)}">Copy</button>` : ''
      }</span>`
    );
  }
  $('#drawer-student-info').innerHTML =
    chips.length > 0 ? chips.join('') : '<span class="info-chip">Limited student info enabled by admin</span>';

  setActiveStreamPill(s.stream || '');
  populateStreamSubjects(s.stream || '', s.subject_1 || '', s.subject_2 || '');
  setActiveIctPill(s.ict_grade || '');

  $('#rf-index').value = s.exam_index || '';
  $('#rf-district').value = s.result_district || (DISTRICTS.includes(s.district) ? s.district : '');
  $('#rf-mark1').value = s.mark_1 || '';
  $('#rf-mark2').value = s.mark_2 || '';
  $('#rf-island-rank').value = s.island_rank ?? '';
  $('#rf-district-rank').value = s.district_rank ?? '';
  $('#rf-zscore').value = s.z_score ?? '';
  $('#rf-notes').value = s.notes || '';
  $('#rf-error').hidden = true;
  $('#rf-index-warning').hidden = true;

  refreshDrawerTopRankBadge();

  const dlg = $('#result-drawer');
  if (!dlg.open) dlg.showModal();
  $('#rf-index').focus();
}

$('#drawer-student-info').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-copy]');
  if (btn) copyText(btn.dataset.copy);
});

$('#drawer-stream-pills').addEventListener('click', (e) => {
  const btn = e.target.closest('.stream-pill');
  if (!btn) return;
  const st = btn.dataset.stream;
  setActiveStreamPill(st);
  populateStreamSubjects(st);
  refreshDrawerTopRankBadge();
});

$('#drawer-ict-pills').addEventListener('click', (e) => {
  const btn = e.target.closest('.grade-pill');
  if (!btn) return;
  setActiveIctPill(state.drawerIct === btn.dataset.grade ? '' : btn.dataset.grade);
});

['#rf-island-rank', '#rf-district-rank', '#rf-zscore'].forEach((id) => {
  $(id).addEventListener('input', refreshDrawerTopRankBadge);
});

let dupCheckTimer = null;
$('#rf-index').addEventListener('input', () => {
  clearTimeout(dupCheckTimer);
  const val = $('#rf-index').value.trim();
  if (!val) {
    $('#rf-index-warning').hidden = true;
    return;
  }
  dupCheckTimer = setTimeout(async () => {
    try {
      const res = await api(
        `/api/check-index?exam_index=${encodeURIComponent(val)}&exclude_row_id=${state.activeRowId}`
      );
      const warn = $('#rf-index-warning');
      if (res.duplicate) {
        const m = res.matches[0];
        warn.textContent = `⚠ Duplicate Index: already used by ${m.name || 'another student'} (${m.batch_code})`;
        warn.hidden = false;
      } else {
        warn.hidden = true;
      }
    } catch {
      // ignore
    }
  }, 260);
});

async function saveDrawer(statusOverride, openNext) {
  const errEl = $('#rf-error');
  errEl.hidden = true;
  const payload = {
    result_status: statusOverride,
    stream: state.drawerStream,
    exam_index: $('#rf-index').value.trim(),
    result_district: $('#rf-district').value,
    ict_grade: state.drawerIct,
    subject_1: $('#rf-sub1').value,
    mark_1: $('#rf-mark1').value,
    subject_2: $('#rf-sub2').value,
    mark_2: $('#rf-mark2').value,
    island_rank: $('#rf-island-rank').value,
    district_rank: $('#rf-district-rank').value,
    z_score: $('#rf-zscore').value,
    notes: $('#rf-notes').value.trim(),
  };

  try {
    const res = await api(`/api/operator/students/${state.activeRowId}/result`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });

    if (res.duplicate_index_warning) {
      toast('Saved with duplicate Index warning — flagged for Admin QA.', 'info');
    } else {
      toast(
        statusOverride === 'unreachable'
          ? 'Marked as No Result / Unreachable.'
          : res.student.is_top_rank
          ? 'Saved! Student qualifies for TOP RANK ★'
          : 'Result saved successfully.',
        'success'
      );
    }

    const currentIdx = state.opStudents.findIndex((x) => x.row_id === state.activeRowId);
    const nextRow = openNext && currentIdx >= 0 && currentIdx + 1 < state.opStudents.length
      ? state.opStudents[currentIdx + 1].row_id
      : null;

    await loadOperatorBatches(true);

    if (openNext && nextRow && state.opStudents.some((x) => x.row_id === nextRow)) {
      openResultDrawer(nextRow);
    } else {
      $('#result-drawer').close();
    }
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
}

$('#btn-save-only').addEventListener('click', () => saveDrawer('completed', false));
$('#btn-save-next').addEventListener('click', () => saveDrawer('completed', true));
$('#btn-mark-unreachable').addEventListener('click', () => saveDrawer('unreachable', true));
$('#drawer-close').addEventListener('click', () => $('#result-drawer').close());

// Light dismiss on backdrop click
$('#result-drawer').addEventListener('click', (e) => {
  if (e.target === $('#result-drawer')) $('#result-drawer').close();
});

// Keyboard shortcut: Ctrl/Cmd + Enter => Save & Next
$('#result-form').addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    saveDrawer('completed', true);
  }
});

// ============================================================
// ADMIN DASHBOARD
// ============================================================
$$('.sidebar-nav .nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchAdminTab(btn.dataset.tab));
});

async function switchAdminTab(tab) {
  state.adminTab = tab;
  $$('.sidebar-nav .nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.admin-tab').forEach((s) => (s.hidden = s.id !== `admin-tab-${tab}`));

  if (tab === 'overview') await loadAdminOverview();
  if (tab === 'batches') await loadAdminBatches();
  if (tab === 'columns') await loadAdminColumns();
  if (tab === 'top-rank') await loadAdminTopRank();
  if (tab === 'operators') await loadAdminOperatorsAndSettings();
}

async function loadAdminOverview() {
  const data = await api('/api/admin/overview');
  const k = data.kpis;
  $('#admin-kpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Total Students</div><div class="kpi-val">${k.total_students.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Results Entered</div><div class="kpi-val green">${k.completed.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Pending</div><div class="kpi-val amber">${k.pending.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">TOP RANK Qualifiers</div><div class="kpi-val gold">${k.top_rank_count.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-label">Duplicate Index</div><div class="kpi-val ${k.duplicate_index_count > 0 ? 'red' : ''}">${k.duplicate_index_count}</div></div>
    <div class="kpi-card"><div class="kpi-label">Incomplete Rows</div><div class="kpi-val ${k.incomplete_count > 0 ? 'amber' : ''}">${k.incomplete_count}</div></div>
  `;

  const rowsHtml = data.stream_stats.map(
    (s) => `
      <tr>
        <td><strong>${esc(s.stream)}</strong></td>
        <td class="num mono">${s.students}</td>
        <td class="num mono">${s.top_rank > 0 ? `<span class="badge badge-gold">${s.top_rank}</span>` : 0}</td>
        <td class="num mono">${s.duplicate_index > 0 ? `<span class="badge badge-danger">${s.duplicate_index}</span>` : 0}</td>
        <td class="num mono">${s.duplicate_nic > 0 ? `<span class="badge badge-warning">${s.duplicate_nic}</span>` : 0}</td>
        <td class="num mono">${s.incomplete > 0 ? `<span class="badge badge-warning">${s.incomplete}</span>` : 0}</td>
        <td class="num"><a class="btn btn-ghost btn-sm" href="/api/admin/export?type=stream&stream=${encodeURIComponent(s.stream)}">CSV</a></td>
      </tr>`
  );
  const t = data.stream_total;
  rowsHtml.push(`
    <tr class="total-row">
      <td>Total</td>
      <td class="num mono">${t.students}</td>
      <td class="num mono">${t.top_rank}</td>
      <td class="num mono">${t.duplicate_index}</td>
      <td class="num mono">${t.duplicate_nic}</td>
      <td class="num mono">${t.incomplete}</td>
      <td></td>
    </tr>
  `);
  $('#admin-stream-tbody').innerHTML = rowsHtml.join('');

  // QA flags
  const f = data.qa_flags;
  $('#qa-dup-idx-count').textContent = f.duplicate_indexes.length;
  $('#qa-dup-idx-list').innerHTML =
    f.duplicate_indexes.length === 0
      ? '<div class="qa-empty">No duplicate index numbers detected.</div>'
      : f.duplicate_indexes
          .map(
            (x) =>
              `<div class="qa-item"><div><strong>${esc(x.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${esc(x.batch_code)} &middot; ${esc(x.stream)}</div></div><span class="badge badge-danger mono">${esc(x.exam_index)}</span></div>`
          )
          .join('');

  $('#qa-dup-nic-count').textContent = f.duplicate_nics.length;
  $('#qa-dup-nic-list').innerHTML =
    f.duplicate_nics.length === 0
      ? '<div class="qa-empty">No duplicate NICs among entered results.</div>'
      : f.duplicate_nics
          .map(
            (x) =>
              `<div class="qa-item"><div><strong>${esc(x.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${esc(x.batch_code)} &middot; ${esc(x.stream)}</div></div><span class="badge badge-warning mono">${esc(x.nic)}</span></div>`
          )
          .join('');

  $('#qa-inc-count').textContent = f.incomplete.length;
  $('#qa-inc-list').innerHTML =
    f.incomplete.length === 0
      ? '<div class="qa-empty">All entered rows have NIC, Index, and ICT Grade.</div>'
      : f.incomplete
          .map(
            (x) =>
              `<div class="qa-item"><div><strong>${esc(x.name)}</strong><div style="font-size:11px;color:var(--text-muted)">${esc(x.batch_code)}</div></div><span class="badge badge-warning">Missing: ${esc(x.missing.join(', '))}</span></div>`
          )
          .join('');
}

$('#btn-refresh-overview').addEventListener('click', loadAdminOverview);

// --- Batches tab ---
async function loadAdminBatches() {
  const [opsRes, batchRes] = await Promise.all([
    api('/api/admin/operators'),
    api(`/api/admin/batches${state.batchSourceFilter ? `?source=${state.batchSourceFilter}` : ''}`),
  ]);
  state.adminOperators = opsRes.operators || [];
  state.adminBatches = batchRes.batches || [];

  const opOptions = (selectedId) =>
    `<option value="">— Unassigned —</option>` +
    state.adminOperators
      .map(
        (o) =>
          `<option value="${o.id}" ${Number(selectedId) === Number(o.id) ? 'selected' : ''}>${esc(o.name)} (${esc(o.access_code)})${o.is_active ? '' : ' [Paused]'}</option>`
      )
      .join('');

  $('#admin-batches-tbody').innerHTML = state.adminBatches
    .map((b) => {
      const done = Number(b.completed || 0);
      const pct = b.total_students ? Math.round((done / b.total_students) * 100) : 0;
      return `
        <tr>
          <td class="mono"><strong>${esc(b.batch_code)}</strong></td>
          <td><span class="badge badge-muted">${esc(SOURCE_LABELS[b.source_code] || b.source_code)}</span></td>
          <td class="num mono">${b.row_from}–${b.row_to} (${b.total_students})</td>
          <td class="num">
            <span class="progress-track slim"><span class="progress-fill" style="width:${pct}%"></span></span>
            <span class="mono">${done}/${b.total_students}</span>
          </td>
          <td class="num mono" style="color:var(--amber)">${b.pending || 0}</td>
          <td class="num mono" style="color:var(--text-muted)">${b.unreachable || 0}</td>
          <td>
            <select class="select-input" style="min-width:210px;padding:5px 8px;min-height:32px;font-size:12.5px" data-assign-batch="${esc(b.batch_code)}">
              ${opOptions(b.assigned_operator_id)}
            </select>
          </td>
        </tr>`;
    })
    .join('');
}

$('#batch-source-pills').addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#batch-source-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.batchSourceFilter = btn.dataset.source;
  await loadAdminBatches();
});

$('#admin-batches-tbody').addEventListener('change', async (e) => {
  const sel = e.target.closest('select[data-assign-batch]');
  if (!sel) return;
  const batchCode = sel.dataset.assignBatch;
  const opId = sel.value === '' ? null : Number(sel.value);
  try {
    await api(`/api/admin/batches/${encodeURIComponent(batchCode)}/assign`, {
      method: 'PUT',
      body: JSON.stringify({ operator_id: opId }),
    });
    toast(`Updated assignment for ${batchCode}`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('#btn-import-csv').addEventListener('click', () => {
  $('#csv-import-input').click();
});

$('#csv-import-input').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const res = await fetch('/api/admin/import-csv', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'text/csv; charset=utf-8' },
      body: text,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Import failed');
    toast(
      `Imported ${data.imported_students.toLocaleString()} students across ${data.imported_batches} batches!`,
      'success'
    );
    await loadAdminBatches();
    await loadAdminOverview();
  } catch (err) {
    toast(err.message, 'error');
  }
});

$('#btn-auto-assign').addEventListener('click', async () => {
  try {
    const res = await api('/api/admin/batches/auto-assign', { method: 'POST' });
    toast(
      res.assigned_count > 0
        ? `Auto-assigned ${res.assigned_count} unassigned batch(es).`
        : 'All batches are already assigned!',
      'success'
    );
    await loadAdminBatches();
  } catch (err) {
    toast(err.message, 'error');
  }
});

// --- Column Visibility tab ---
async function loadAdminColumns() {
  const data = await api('/api/admin/settings');
  state.visibleColumns = data.visible_columns || [];
  state.draftVisibleColumns = [...state.visibleColumns];
  renderColumnToggles(data.all_columns || Object.keys(COLUMN_META));
}

function renderColumnPreview() {
  $('#cols-enabled-count').textContent = `${state.draftVisibleColumns.length} student columns visible`;
  const chips = state.draftVisibleColumns.map(
    (c) => `<span class="preview-chip">${esc(COLUMN_META[c]?.label || c)}</span>`
  );
  chips.push(
    '<span class="preview-chip locked">Stream (Always)</span>',
    '<span class="preview-chip locked">Index (Always)</span>',
    '<span class="preview-chip locked">ICT (Always)</span>',
    '<span class="preview-chip locked">Z-Score (Always)</span>',
    '<span class="preview-chip locked">Status (Always)</span>'
  );
  $('#cols-preview-strip').innerHTML = chips.join('');
}

function renderColumnToggles(allCols) {
  const groups = {};
  for (const col of allCols) {
    const g = COLUMN_META[col]?.group || 'Other';
    if (!groups[g]) groups[g] = [];
    groups[g].push(col);
  }

  $('#cols-groups-container').innerHTML = Object.entries(groups)
    .map(
      ([gName, cols]) => `
        <div class="panel-card">
          <div class="panel-head"><h3>${esc(gName)}</h3></div>
          ${cols
            .map((c) => {
              const checked = state.draftVisibleColumns.includes(c) ? 'checked' : '';
              return `
                <div class="toggle-row">
                  <div class="toggle-meta">
                    <span class="toggle-title">${esc(COLUMN_META[c]?.label || c)}</span>
                    <span class="toggle-code">${esc(c)}</span>
                  </div>
                  <label class="switch">
                    <input type="checkbox" data-col-toggle="${esc(c)}" ${checked} />
                    <span class="switch-slider"></span>
                  </label>
                </div>`;
            })
            .join('')}
        </div>`
    )
    .join('');

  renderColumnPreview();
}

$('#cols-groups-container').addEventListener('change', (e) => {
  const input = e.target.closest('input[data-col-toggle]');
  if (!input) return;
  const col = input.dataset.colToggle;
  if (input.checked) {
    if (!state.draftVisibleColumns.includes(col)) state.draftVisibleColumns.push(col);
  } else {
    state.draftVisibleColumns = state.draftVisibleColumns.filter((c) => c !== col);
  }
  renderColumnPreview();
});

$('#btn-cols-preset-min').addEventListener('click', () => {
  state.draftVisibleColumns = ['first_name', 'last_name', 'phone_number'];
  renderColumnToggles(Object.keys(COLUMN_META));
});

$('#btn-cols-preset-default').addEventListener('click', () => {
  state.draftVisibleColumns = [
    'first_name', 'last_name', 'id_number', 'phone_number', 'whatsapp_number', 'district', 'school',
  ];
  renderColumnToggles(Object.keys(COLUMN_META));
});

$('#btn-save-columns').addEventListener('click', async () => {
  try {
    const res = await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ visible_columns: state.draftVisibleColumns }),
    });
    state.visibleColumns = res.visible_columns;
    toast(`Saved! Operators now see ${res.visible_columns.length} student columns.`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
});

// --- TOP RANK tab ---
async function loadAdminTopRank() {
  const params = new URLSearchParams();
  if (state.trStreamFilter) params.set('stream', state.trStreamFilter);
  if (state.trQuery) params.set('q', state.trQuery);
  const data = await api(`/api/admin/top-rank?${params.toString()}`);
  const t = data.thresholds;
  $('#top-rank-rule-text').textContent =
    `Island Rank ≤ ${t.max_island_rank}  OR  District Rank ≤ ${t.max_district_rank}  OR  Maths Z-Score ≥ ${t.min_maths_z_score}`;

  const tbody = $('#tr-tbody');
  if (data.rows.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-muted)">No qualifying students yet.</td></tr>';
    return;
  }

  tbody.innerHTML = data.rows
    .map(
      (r) => `
        <tr>
          <td class="num mono">${r.count}</td>
          <td><strong>${esc(r.name)}</strong></td>
          <td><span class="badge badge-brand">${esc(r.stream)}</span></td>
          <td class="mono">${esc(r.nic) || '—'}</td>
          <td class="mono">${esc(r.exam_index) || '—'}</td>
          <td><strong>${esc(r.ict_grade) || '—'}</strong></td>
          <td class="num mono">${r.island_rank ?? '—'}</td>
          <td class="num mono">${r.district_rank ?? '—'}</td>
          <td>${esc(r.district) || '—'}</td>
          <td class="num mono">${r.z_score !== null && r.z_score !== undefined ? Number(r.z_score).toFixed(4) : '—'}</td>
        </tr>`
    )
    .join('');
}

$('#tr-stream-pills').addEventListener('click', async (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  $$('#tr-stream-pills .pill').forEach((p) => p.classList.remove('active'));
  btn.classList.add('active');
  state.trStreamFilter = btn.dataset.stream;
  await loadAdminTopRank();
});

let trTimer = null;
$('#tr-search').addEventListener('input', (e) => {
  clearTimeout(trTimer);
  trTimer = setTimeout(async () => {
    state.trQuery = e.target.value.trim();
    await loadAdminTopRank();
  }, 220);
});

// --- Operators & Settings tab ---
async function loadAdminOperatorsAndSettings() {
  const [opsRes, cfgRes] = await Promise.all([
    api('/api/admin/operators'),
    api('/api/admin/settings'),
  ]);
  state.adminOperators = opsRes.operators || [];
  $('#cfg-max-island').value = cfgRes.max_island_rank;
  $('#cfg-max-district').value = cfgRes.max_district_rank;
  $('#cfg-min-z').value = cfgRes.min_maths_z_score;

  $('#admin-operators-tbody').innerHTML = state.adminOperators
    .map((o) => {
      const pct = o.total_students ? Math.round((o.completed_students / o.total_students) * 100) : 0;
      return `
        <tr>
          <td><strong>${esc(o.name)}</strong></td>
          <td>
            <span class="code-chip">
              ${esc(o.access_code)}
              <button type="button" class="copy-mini" data-copy="${esc(o.access_code)}">Copy</button>
            </span>
          </td>
          <td>${o.is_active ? '<span class="badge badge-success">Active</span>' : '<span class="badge badge-danger">Paused</span>'}</td>
          <td class="num mono">${o.assigned_batches}</td>
          <td class="num">
            <span class="progress-track slim"><span class="progress-fill" style="width:${pct}%"></span></span>
            <span class="mono">${o.completed_students}/${o.total_students}</span>
          </td>
          <td style="color:var(--text-secondary)">${fmtDate(o.last_login_at)}</td>
          <td class="num" style="display:flex;justify-content:flex-end;gap:6px">
            <button type="button" class="btn btn-ghost btn-sm" data-regen-op="${o.id}">Regen Code</button>
            <button type="button" class="btn btn-secondary btn-sm" data-toggle-op="${o.id}" data-next-active="${o.is_active ? 0 : 1}">
              ${o.is_active ? 'Pause' : 'Resume'}
            </button>
          </td>
        </tr>`;
    })
    .join('');
}

$('#admin-operators-tbody').addEventListener('click', async (e) => {
  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) return copyText(copyBtn.dataset.copy);

  const toggleBtn = e.target.closest('[data-toggle-op]');
  if (toggleBtn) {
    const id = Number(toggleBtn.dataset.toggleOp);
    const nextActive = toggleBtn.dataset.nextActive === '1';
    try {
      await api(`/api/admin/operators/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: nextActive }),
      });
      toast(nextActive ? 'Operator resumed.' : 'Operator paused & signed out.', 'success');
      await loadAdminOperatorsAndSettings();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  const regenBtn = e.target.closest('[data-regen-op]');
  if (regenBtn) {
    const id = Number(regenBtn.dataset.regenOp);
    try {
      const res = await api(`/api/admin/operators/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ regenerate_code: true }),
      });
      toast(`New code generated: ${res.operator.access_code}`, 'success');
      await loadAdminOperatorsAndSettings();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

$('#thresholds-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        max_island_rank: $('#cfg-max-island').value,
        max_district_rank: $('#cfg-max-district').value,
        min_maths_z_score: $('#cfg-min-z').value,
      }),
    });
    toast('TOP RANK thresholds updated.', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
});

// Add operator modal
$('#btn-add-operator').addEventListener('click', () => {
  $('#new-op-name').value = '';
  $('#new-op-code').value = '';
  $('#add-op-error').hidden = true;
  $('#add-op-modal').showModal();
  $('#new-op-name').focus();
});

$('#add-op-close').addEventListener('click', () => $('#add-op-modal').close());
$('#add-op-cancel').addEventListener('click', () => $('#add-op-modal').close());
$('#add-op-modal').addEventListener('click', (e) => {
  if (e.target === $('#add-op-modal')) $('#add-op-modal').close();
});

$('#add-op-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('#add-op-error');
  errEl.hidden = true;
  try {
    const res = await api('/api/admin/operators', {
      method: 'POST',
      body: JSON.stringify({
        name: $('#new-op-name').value.trim(),
        access_code: $('#new-op-code').value.trim(),
      }),
    });
    $('#add-op-modal').close();
    toast(`Created ${res.operator.name} (${res.operator.access_code})`, 'success');
    await loadAdminOperatorsAndSettings();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
});

// Export buttons
$('#btn-export-master').addEventListener('click', () => {
  window.location.href = '/api/admin/export?type=master';
});
$('#btn-export-toprank').addEventListener('click', () => {
  window.location.href = `/api/admin/export?type=top_rank${state.trStreamFilter ? `&stream=${encodeURIComponent(state.trStreamFilter)}` : ''}`;
});
$('#btn-export-toprank-side').addEventListener('click', () => {
  window.location.href = '/api/admin/export?type=top_rank';
});
$('#btn-export-codes').addEventListener('click', () => {
  window.location.href = '/api/admin/export?type=operators';
});

// --- Boot ---
initDistrictSelect();
initStarfield();

(async function boot() {
  try {
    const me = await api('/api/auth/me');
    await enterApp(me);
  } catch {
    showLoginView();
  }
})();
