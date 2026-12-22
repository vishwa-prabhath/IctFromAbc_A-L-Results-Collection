import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

const ADMIN_CODE = (process.env.ADMIN_CODE || 'ADMIN-2025').trim().toUpperCase();

const ALLOWED_STREAMS = ['Maths', 'Commerce', 'Arts', 'ET', 'BST'];
const ALLOWED_STATUSES = ['pending', 'completed', 'unreachable'];
const CANONICAL_DISTRICTS = [
  'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo',
  'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara',
  'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar',
  'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya',
  'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya',
];

const DISTRICT_ALIAS_MAP = new Map([
  ['ampara', 'Ampara'],
  ['anuradhapura', 'Anuradhapura'], ['anuradapura', 'Anuradhapura'],
  ['badulla', 'Badulla'],
  ['batticaloa', 'Batticaloa'], ['batikaloa', 'Batticaloa'], ['batticalo', 'Batticaloa'], ['batti', 'Batticaloa'],
  ['colombo', 'Colombo'], ['cmb', 'Colombo'],
  ['galle', 'Galle'], ['gale', 'Galle'],
  ['gampaha', 'Gampaha'],
  ['hambantota', 'Hambantota'], ['hambanthota', 'Hambantota'],
  ['jaffna', 'Jaffna'], ['yapanaya', 'Jaffna'],
  ['kalutara', 'Kalutara'], ['kaluthara', 'Kalutara'],
  ['kandy', 'Kandy'], ['mahanuwara', 'Kandy'],
  ['kegalle', 'Kegalle'], ['kegalla', 'Kegalle'],
  ['kilinochchi', 'Kilinochchi'], ['kilinochi', 'Kilinochchi'],
  ['kurunegala', 'Kurunegala'], ['kurunagala', 'Kurunegala'],
  ['mannar', 'Mannar'],
  ['matale', 'Matale'], ['mathale', 'Matale'],
  ['matara', 'Matara'], ['mathara', 'Matara'],
  ['monaragala', 'Monaragala'], ['moneragala', 'Monaragala'],
  ['mullaitivu', 'Mullaitivu'], ['mullathivu', 'Mullaitivu'], ['mulathivu', 'Mullaitivu'], ['mullaithivu', 'Mullaitivu'],
  ['nuwaraeliya', 'Nuwara Eliya'], ['nuwara', 'Nuwara Eliya'], ['neliya', 'Nuwara Eliya'],
  ['polonnaruwa', 'Polonnaruwa'], ['polonaruwa', 'Polonnaruwa'],
  ['puttalam', 'Puttalam'], ['puttalama', 'Puttalam'], ['puththalam', 'Puttalam'],
  ['ratnapura', 'Ratnapura'], ['rathnapura', 'Ratnapura'],
  ['trincomalee', 'Trincomalee'], ['trinco', 'Trincomalee'], ['thrikunamalaya', 'Trincomalee'],
  ['vavuniya', 'Vavuniya'], ['vavnia', 'Vavuniya'],
]);

function normalizeDistrict(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const key = s.toLowerCase().replace(/[^a-z]/g, '');
  if (DISTRICT_ALIAS_MAP.has(key)) return DISTRICT_ALIAS_MAP.get(key);
  for (const d of CANONICAL_DISTRICTS) {
    const dk = d.toLowerCase().replace(/[^a-z]/g, '');
    if (key.includes(dk) || (key.length >= 5 && dk.startsWith(key))) return d;
  }
  return s;
}

function normalizeStream(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const k = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (k === 'maths' || k === 'math' || k.includes('combinedmath') || k === 'physical' || k === 'physicalscience') return 'Maths';
  if (k === 'commerce' || k === 'com' || k.includes('commerce')) return 'Commerce';
  if (k === 'arts' || k === 'art' || k.includes('arts')) return 'Arts';
  if (k === 'et' || k.includes('engineeringtech') || k === 'engtech') return 'ET';
  if (k === 'bst' || k.includes('biosystem') || k === 'biotech') return 'BST';
  return s;
}

function normalizeGrade(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (s === 'AB' || s === 'ABS' || s === 'ABSENT' || s === 'A/B') return 'Absent';
  if (['A', 'B', 'C', 'S', 'F'].includes(s)) return s;
  if (s.startsWith('AB')) return 'Absent';
  return s;
}

function isAnalyticsTopRank(row, settings) {
  if (!row) return false;
  const maxIr = Number(settings.max_island_rank);
  const maxDr = Number(settings.max_district_rank);
  const useZ = settings.use_maths_z_score !== false;
  const okI =
    maxIr >= 1 &&
    row.island_rank !== null &&
    row.island_rank !== undefined &&
    row.island_rank !== '' &&
    Number(row.island_rank) >= 1 &&
    Number(row.island_rank) <= maxIr;
  const okD =
    maxDr >= 1 &&
    row.district_rank !== null &&
    row.district_rank !== undefined &&
    row.district_rank !== '' &&
    Number(row.district_rank) >= 1 &&
    Number(row.district_rank) <= maxDr;
  const okZ =
    useZ &&
    row.stream === 'Maths' &&
    row.z_score !== null &&
    row.z_score !== undefined &&
    row.z_score !== '' &&
    Number(row.z_score) >= settings.min_maths_z_score;
  return Boolean(okI || okD || okZ);
}

function resolveAnalyticsThresholds(baseSettings, searchParams) {
  const out = { ...baseSettings, use_maths_z_score: true };
  const rawIr = (searchParams.get('tr_ir') || '').trim();
  if (rawIr !== '') {
    const v = parseInt(rawIr, 10);
    if (!Number.isNaN(v) && v >= 0) out.max_island_rank = v;
  }
  const rawDr = (searchParams.get('tr_dr') || '').trim();
  if (rawDr !== '') {
    const v = parseInt(rawDr, 10);
    if (!Number.isNaN(v) && v >= 0) out.max_district_rank = v;
  }
  const rawUseZ = (searchParams.get('tr_use_z') || '').trim();
  if (rawUseZ === '0' || rawUseZ === 'false') {
    out.use_maths_z_score = false;
  }
  const rawZ = (searchParams.get('tr_z') || '').trim();
  if (rawZ !== '') {
    const v = parseFloat(rawZ);
    if (!Number.isNaN(v)) out.min_maths_z_score = v;
  }
  return out;
}

function analyticsCompletenessScore(r) {
  let score = 0;
  for (const k of [
    'stream', 'name', 'nic', 'ict_grade', 'subject_1', 'mark_1',
    'subject_2', 'mark_2', 'island_rank', 'district_rank', 'district', 'z_score',
  ]) {
    if (r[k] !== null && r[k] !== undefined && String(r[k]).trim() !== '') score++;
  }
  return score;
}

function analyticsDedupKey(r) {
  const idx = String(r.exam_index || '').trim().toUpperCase();
  if (idx) return `IDX:${idx}`;
  const nic = String(r.nic || '').trim().toUpperCase();
  if (nic) return `NIC:${nic}`;
  const name = String(r.name || '').trim().toLowerCase();
  if (name) {
    const st = String(r.stream || '').trim().toLowerCase();
    const dist = String(r.district || '').trim().toLowerCase();
    return `NSD:${name}|${st}|${dist}`;
  }
  return null;
}

function deduplicateAnalyticsRowObjects(rows) {
  const byKey = new Map();
  const unkeyed = [];
  const droppedIds = [];
  let droppedCount = 0;

  for (const r of rows) {
    const key = analyticsDedupKey(r);
    if (!key) {
      unkeyed.push(r);
      continue;
    }
    if (!byKey.has(key)) {
      byKey.set(key, r);
      continue;
    }
    droppedCount++;
    const prev = byKey.get(key);
    if (analyticsCompletenessScore(r) >= analyticsCompletenessScore(prev)) {
      if (prev.id !== undefined && prev.id !== null) droppedIds.push(Number(prev.id));
      byKey.set(key, r);
    } else {
      if (r.id !== undefined && r.id !== null) droppedIds.push(Number(r.id));
    }
  }

  return { unique: [...byKey.values(), ...unkeyed], droppedIds, droppedCount };
}

function isSafeExternalUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('169.254.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return null;
  }
  return u;
}

function buildSpreadsheetDownloadCandidates(rawUrl) {
  const u = isSafeExternalUrl(rawUrl);
  if (!u) return [];
  const host = u.hostname.toLowerCase();
  const candidates = [];

  // Google Sheets
  if (host === 'docs.google.com') {
    const m = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (m) {
      candidates.push(`https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`);
    }
  }

  // Personal OneDrive (1drv.ms / onedrive.live.com)
  if (host === '1drv.ms' || host.endsWith('.1drv.ms') || host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com')) {
    const eParam = u.searchParams.get('e');
    const eSuffix = eParam ? `&e=${encodeURIComponent(eParam)}` : '';

    // SharePoint-migrated personal OneDrive short link: 1drv.ms/x/c/<CID>/<SHARE_ID>
    const shortMatch = u.pathname.match(/^\/[a-z]+\/c\/([a-f0-9]+)\/([^/?#]+)/i);
    if (shortMatch) {
      candidates.push(
        `https://onedrive.live.com/personal/${shortMatch[1].toUpperCase()}/_layouts/15/download.aspx?share=${shortMatch[2]}${eSuffix}`
      );
    }

    // Already-resolved personal OneDrive URL: onedrive.live.com/:x:/g/personal/<CID>/<SHARE_ID>
    const resolvedMatch = u.pathname.match(/\/personal\/([a-f0-9]+)\/([^/?#]+)/i);
    if (resolvedMatch) {
      candidates.push(
        `https://onedrive.live.com/personal/${resolvedMatch[1].toUpperCase()}/_layouts/15/download.aspx?share=${resolvedMatch[2]}${eSuffix}`
      );
    }

    const b64url = Buffer.from(rawUrl, 'utf8')
      .toString('base64')
      .replace(/=+$/g, '')
      .replace(/\//g, '_')
      .replace(/\+/g, '-');
    candidates.push(`https://api.onedrive.com/v1.0/shares/u!${b64url}/root/content`);

    const dl = new URL(rawUrl);
    dl.searchParams.set('download', '1');
    candidates.push(dl.toString());
  }

  // SharePoint / Work or School OneDrive
  if (host.endsWith('.sharepoint.com')) {
    const eParam = u.searchParams.get('e');
    const eSuffix = eParam ? `&e=${encodeURIComponent(eParam)}` : '';
    const spMatch = u.pathname.match(/\/personal\/([^/]+)\/([^/?#]+)/i);
    if (spMatch) {
      candidates.push(
        `${u.origin}/personal/${spMatch[1]}/_layouts/15/download.aspx?share=${spMatch[2]}${eSuffix}`
      );
    }
    const dl = new URL(rawUrl);
    dl.searchParams.set('download', '1');
    candidates.push(dl.toString());
  }

  if (!candidates.includes(rawUrl)) candidates.push(rawUrl);
  return candidates;
}

function detectSpreadsheetKind(buf, contentType) {
  if (!buf || buf.length < 4) return null;
  // ZIP magic (XLSX)
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return 'xlsx';
  // OLE2 Compound Document magic (XLS)
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return 'xls';
  const head = buf.slice(0, 512).toString('utf8').trimStart().toLowerCase();
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html') || head.startsWith('<!doctype html') || head.startsWith('<html') || head.includes('<head>')) {
    return 'html';
  }
  if (ct.includes('text/csv') || ct.includes('text/plain') || head.includes(',')) {
    return 'csv';
  }
  return null;
}

async function loadDeduplicatedAnalyticsRows(pool, settings) {
  const { rows } = await pool.query(
    `SELECT id, upload_id, sheet_name, stream, name, nic, exam_index, ict_grade,
            subject_1, mark_1, subject_2, mark_2, island_rank, district_rank,
            district, z_score, created_at
     FROM public.analytics_rows
     ORDER BY upload_id ASC, id ASC`
  );

  const normalized = rows.map((r) => {
    const clean = {
      id: Number(r.id),
      upload_id: Number(r.upload_id),
      sheet_name: r.sheet_name || '',
      stream: r.stream || '',
      name: r.name || '',
      nic: r.nic || '',
      exam_index: r.exam_index || '',
      ict_grade: r.ict_grade || '',
      subject_1: r.subject_1 || '',
      mark_1: r.mark_1 || '',
      subject_2: r.subject_2 || '',
      mark_2: r.mark_2 || '',
      island_rank: r.island_rank === null ? null : Number(r.island_rank),
      district_rank: r.district_rank === null ? null : Number(r.district_rank),
      district: r.district || '',
      z_score: r.z_score === null ? null : Number(r.z_score),
      created_at: r.created_at,
    };
    clean.is_top_rank = isAnalyticsTopRank(clean, settings);
    return clean;
  });

  const { unique, droppedCount } = deduplicateAnalyticsRowObjects(normalized);

  return {
    rawCount: rows.length,
    uniqueRows: unique,
    duplicatesMerged: droppedCount,
  };
}
const ALL_STUDENT_COLUMNS = [
  'source_code',
  'student_id',
  'first_name',
  'last_name',
  'id_number',
  'phone_number',
  'whatsapp_number',
  'telegram_number',
  'district',
  'school',
  'created_at',
  'total_purchases',
  'non_free_count',
  'non_free_lesson_count',
  'online_count',
  'online_lesson_count',
  'bank_transfer_count',
  'bank_transfer_lesson_count',
  'free_count',
  'free_lesson_count',
  'institute_count',
  'institute_lesson_count',
];

const DEFAULT_VISIBLE_COLUMNS = [
  'first_name',
  'last_name',
  'id_number',
  'phone_number',
  'whatsapp_number',
  'district',
  'school',
];

const CSV_TO_DB_COL = {
  source_code: 'source_code',
  id: 'student_id',
  first_name: 'first_name',
  last_name: 'last_name',
  id_number: 'id_number',
  phone_number: 'phone_number',
  whatsapp_number: 'whatsapp_number',
  telegram_number: 'telegram_number',
  district: 'district',
  school: 'school',
  created_at: 'created_at',
  total_purchases: 'total_purchases',
  non_free_count: 'non_free_count',
  non_free_lesson_count: 'non_free_lesson_count',
  online_count: 'online_count',
  online_lesson_count: 'online_lesson_count',
  bank_transfer_count: 'bank_transfer_count',
  bank_transfer_lesson_count: 'bank_transfer_lesson_count',
  free_count: 'free_count',
  free_lesson_count: 'free_lesson_count',
  institute_count: 'institute_count',
  institute_lesson_count: 'institute_lesson_count',
};

const INT_COLUMNS = new Set([
  'total_purchases',
  'non_free_count',
  'non_free_lesson_count',
  'online_count',
  'online_lesson_count',
  'bank_transfer_count',
  'bank_transfer_lesson_count',
  'free_count',
  'free_lesson_count',
  'institute_count',
  'institute_lesson_count',
]);

function getPool() {
  const connStr = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connStr) return null;
  if (!globalThis.__ictPgPool) {
    const isLocal = connStr.includes('localhost') || connStr.includes('127.0.0.1');
    globalThis.__ictPgPool = new Pool({
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return globalThis.__ictPgPool;
}

// --- RFC-4180 CSV parser ---
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (i + 1 < len && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  return rows;
}

function escapeCSV(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

// --- Helpers ---
function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function cookieFlags(req, maxAge) {
  const proto = req.headers['x-forwarded-proto'] || '';
  const secure = proto === 'https' || Boolean(process.env.VERCEL);
  return `HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function sendJSON(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendCSV(res, filename, headers, rows) {
  const lines = [headers.map(escapeCSV).join(',')];
  for (const r of rows) lines.push(r.map(escapeCSV).join(','));
  const body = '\ufeff' + lines.join('\r\n');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readRawBody(req, maxBytes = 10 * 1024 * 1024) {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readBodyJSON(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = await readRawBody(req, 2 * 1024 * 1024);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON body');
  }
}

function generateAccessCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i++) suffix += chars[bytes[i] % chars.length];
  return `ABC-${suffix}`;
}

function sanitizeNullableInt(v) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = parseInt(String(v).trim(), 10);
  return Number.isNaN(n) ? null : n;
}

function sanitizeNullableFloat(v) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = parseFloat(String(v).trim());
  return Number.isNaN(n) ? null : n;
}

function getStudentFullName(row) {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
}

function isTopRankRow(row, settings) {
  if (!row || row.result_status !== 'completed') return false;
  const okI =
    row.island_rank !== null &&
    row.island_rank !== undefined &&
    row.island_rank !== '' &&
    Number(row.island_rank) >= 1 &&
    Number(row.island_rank) <= settings.max_island_rank;
  const okD =
    row.district_rank !== null &&
    row.district_rank !== undefined &&
    row.district_rank !== '' &&
    Number(row.district_rank) >= 1 &&
    Number(row.district_rank) <= settings.max_district_rank;
  const okZ =
    row.stream === 'Maths' &&
    row.z_score !== null &&
    row.z_score !== undefined &&
    row.z_score !== '' &&
    Number(row.z_score) >= settings.min_maths_z_score;
  return Boolean(okI || okD || okZ);
}

function shapeStudentForOperator(row, settings) {
  const out = {
    row_id: Number(row.row_id),
    batch_code: row.batch_code,
  };
  for (const col of settings.visible_columns) {
    out[col] = row[col] ?? '';
  }
  out.stream = row.stream || '';
  out.exam_index = row.exam_index || '';
  out.ict_grade = row.ict_grade || '';
  out.subject_1 = row.subject_1 || '';
  out.mark_1 = row.mark_1 || '';
  out.subject_2 = row.subject_2 || '';
  out.mark_2 = row.mark_2 || '';
  out.island_rank = row.island_rank;
  out.district_rank = row.district_rank;
  out.result_district = row.result_district || '';
  out.z_score = row.z_score;
  out.result_status = row.result_status || 'pending';
  out.notes = row.notes || '';
  out.updated_by = row.updated_by || '';
  out.updated_at = row.updated_at || '';
  out.is_top_rank = isTopRankRow(row, settings);
  return out;
}

async function getSettings(pool) {
  const { rows } = await pool.query('SELECT key, value FROM public.settings');
  const map = {};
  for (const r of rows) map[r.key] = r.value;

  let visibleColumns = DEFAULT_VISIBLE_COLUMNS;
  try {
    const parsed = JSON.parse(map.visible_columns || '[]');
    if (Array.isArray(parsed)) {
      visibleColumns = parsed.filter((c) => ALL_STUDENT_COLUMNS.includes(c));
    }
  } catch {
    visibleColumns = DEFAULT_VISIBLE_COLUMNS;
  }

  return {
    visible_columns: visibleColumns,
    max_island_rank: Number(map.max_island_rank ?? 100),
    max_district_rank: Number(map.max_district_rank ?? 10),
    min_maths_z_score: Number(map.min_maths_z_score ?? 2.5),
  };
}

async function getSession(pool, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.ict_session;
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT s.token, s.role, s.operator_id, s.expires_at,
            o.name AS operator_name, o.access_code AS operator_code, o.is_active AS operator_active
     FROM public.sessions s
     LEFT JOIN public.operators o ON o.id = s.operator_id
     WHERE s.token = $1`,
    [token]
  );
  const sess = rows[0];
  if (!sess) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) {
    await pool.query('DELETE FROM public.sessions WHERE token = $1', [token]);
    return null;
  }
  if (sess.role === 'operator' && !sess.operator_active) {
    await pool.query('DELETE FROM public.sessions WHERE token = $1', [token]);
    return null;
  }
  return sess;
}

async function computeTopRankRows(pool, settings, streamFilter = '', query = '') {
  const { rows: candidates } = await pool.query(
    `SELECT row_id, batch_code, source_code, first_name, last_name, id_number, phone_number,
            district, stream, exam_index, ict_grade, subject_1, mark_1, subject_2, mark_2,
            island_rank, district_rank, result_district, z_score, result_status, updated_by, updated_at
     FROM public.students
     WHERE result_status = 'completed'
       AND (
         (island_rank IS NOT NULL AND island_rank >= 1 AND island_rank <= $1)
         OR (district_rank IS NOT NULL AND district_rank >= 1 AND district_rank <= $2)
         OR (stream = 'Maths' AND z_score IS NOT NULL AND z_score >= $3)
       )`,
    [settings.max_island_rank, settings.max_district_rank, settings.min_maths_z_score]
  );

  const streamOrder = { Maths: 1, Commerce: 2, Arts: 3, ET: 4, BST: 5 };
  candidates.sort((a, b) => {
    const sa = streamOrder[a.stream] ?? 99;
    const sb = streamOrder[b.stream] ?? 99;
    if (sa !== sb) return sa - sb;
    const ia = a.island_rank ?? 1e9;
    const ib = b.island_rank ?? 1e9;
    if (ia !== ib) return ia - ib;
    const da = a.district_rank ?? 1e9;
    const db2 = b.district_rank ?? 1e9;
    if (da !== db2) return da - db2;
    const za = a.z_score ?? -1e9;
    const zb = b.z_score ?? -1e9;
    return zb - za;
  });

  const seenIndex = new Set();
  const deduped = [];
  for (const r of candidates) {
    const idxKey = (r.exam_index || '').trim().toUpperCase();
    if (idxKey) {
      if (seenIndex.has(idxKey)) continue;
      seenIndex.add(idxKey);
    }
    const name = getStudentFullName(r);
    if (streamFilter && r.stream !== streamFilter) continue;
    if (query) {
      const q = query.toLowerCase();
      const hay = [name, r.id_number, r.exam_index, r.result_district, r.district, r.stream]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }
    deduped.push({
      count: deduped.length + 1,
      row_id: Number(r.row_id),
      batch_code: r.batch_code,
      name,
      stream: r.stream || '',
      nic: r.id_number || '',
      exam_index: r.exam_index || '',
      ict_grade: r.ict_grade || '',
      subject_1: r.subject_1 || '',
      mark_1: r.mark_1 || '',
      subject_2: r.subject_2 || '',
      mark_2: r.mark_2 || '',
      island_rank: r.island_rank,
      district_rank: r.district_rank,
      district: r.result_district || r.district || '',
      z_score: r.z_score,
      updated_by: r.updated_by || '',
      updated_at: r.updated_at || '',
    });
  }
  return deduped;
}

async function importStudentsFromCSVText(pool, csvText) {
  const parsed = parseCSV(csvText);
  if (parsed.length < 2) {
    throw new Error('CSV file appears empty or missing data rows.');
  }
  const header = parsed[0].map((h) => h.trim());
  const dataRows = parsed.slice(1);
  const srcIdx = header.indexOf('source_code');
  if (srcIdx === -1) {
    throw new Error('Missing required "source_code" column in CSV header.');
  }

  const bySource = new Map();
  for (const row of dataRows) {
    const src = (row[srcIdx] || '').trim();
    if (!src) continue;
    if (!bySource.has(src)) bySource.set(src, []);
    bySource.get(src).push(row);
  }
  if (bySource.size === 0) {
    throw new Error('No valid rows found with a source_code value.');
  }

  const colIndexMap = {};
  for (const [csvName, dbName] of Object.entries(CSV_TO_DB_COL)) {
    colIndexMap[dbName] = header.indexOf(csvName);
  }
  const getVal = (row, dbName) => {
    const idx = colIndexMap[dbName];
    if (idx === -1 || idx >= row.length) return INT_COLUMNS.has(dbName) ? 0 : '';
    const raw = (row[idx] ?? '').trim();
    if (INT_COLUMNS.has(dbName)) {
      const n = parseInt(raw, 10);
      return Number.isNaN(n) ? 0 : n;
    }
    return raw;
  };

  const batchRecords = [];
  const studentRecords = [];
  const sortedSources = Array.from(bySource.keys()).sort();

  for (const src of sortedSources) {
    const rows = bySource.get(src);
    for (let start = 0; start < rows.length; start += 100) {
      const chunk = rows.slice(start, start + 100);
      const rowFrom = start + 1;
      const rowTo = start + chunk.length;
      const batchCode = `${rowFrom}-${rowTo}.${src}`;
      // Leave all imported batches unassigned so admins assign them manually as operators finish
      batchRecords.push([batchCode, src, rowFrom, rowTo, chunk.length, null]);

      for (const r of chunk) {
        studentRecords.push([
          batchCode,
          src,
          getVal(r, 'student_id'),
          getVal(r, 'first_name'),
          getVal(r, 'last_name'),
          getVal(r, 'id_number'),
          getVal(r, 'phone_number'),
          getVal(r, 'whatsapp_number'),
          getVal(r, 'telegram_number'),
          getVal(r, 'district'),
          getVal(r, 'school'),
          getVal(r, 'created_at'),
          getVal(r, 'total_purchases'),
          getVal(r, 'non_free_count'),
          getVal(r, 'non_free_lesson_count'),
          getVal(r, 'online_count'),
          getVal(r, 'online_lesson_count'),
          getVal(r, 'bank_transfer_count'),
          getVal(r, 'bank_transfer_lesson_count'),
          getVal(r, 'free_count'),
          getVal(r, 'free_lesson_count'),
          getVal(r, 'institute_count'),
          getVal(r, 'institute_lesson_count'),
        ]);
      }
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Insert batches in one multi-row query
    if (batchRecords.length > 0) {
      const vals = [];
      const placeholders = batchRecords.map((b, idx) => {
        const base = idx * 6;
        vals.push(...b);
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6})`;
      });
      await client.query(
        `INSERT INTO public.batches (batch_code, source_code, row_from, row_to, total_students, assigned_operator_id)
         VALUES ${placeholders.join(',')}`,
        vals
      );
    }

    // Insert students in chunks of 400 rows (400 * 23 = 9,200 params << 65,535 PG limit)
    const CHUNK = 400;
    for (let i = 0; i < studentRecords.length; i += CHUNK) {
      const slice = studentRecords.slice(i, i + CHUNK);
      const vals = [];
      const placeholders = slice.map((s, idx) => {
        const base = idx * 23;
        vals.push(...s);
        const ph = [];
        for (let k = 1; k <= 23; k++) ph.push(`$${base + k}`);
        return `(${ph.join(',')},'pending')`;
      });
      await client.query(
        `INSERT INTO public.students (
          batch_code, source_code, student_id, first_name, last_name, id_number,
          phone_number, whatsapp_number, telegram_number, district, school, created_at,
          total_purchases, non_free_count, non_free_lesson_count, online_count, online_lesson_count,
          bank_transfer_count, bank_transfer_lesson_count, free_count, free_lesson_count,
          institute_count, institute_lesson_count, result_status
        ) VALUES ${placeholders.join(',')}`,
        vals
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return { imported_students: studentRecords.length, imported_batches: batchRecords.length };
}

export default async function handleApiRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    const hasDb = Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
    return sendJSON(res, 200, {
      ok: true,
      has_database_url: hasDb,
      has_custom_admin_code: Boolean(process.env.ADMIN_CODE),
    });
  }

  const pool = getPool();
  if (!pool) {
    return sendJSON(res, 503, {
      error:
        'Database is not configured yet. Please add DATABASE_URL (from Supabase Connect → Transaction Pooler) in Vercel Project Settings → Environment Variables and redeploy.',
    });
  }

  try {
    // --- AUTH ---
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBodyJSON(req);
      const role = body.role === 'admin' ? 'admin' : 'operator';
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) return sendJSON(res, 400, { error: 'Please enter your access code.' });

      const now = new Date();
      const maxAge = (body.remember ? 30 : 1) * 86400;
      const expires = new Date(now.getTime() + maxAge * 1000);
      const token = crypto.randomBytes(24).toString('hex');

      if (role === 'admin') {
        if (code !== ADMIN_CODE) {
          return sendJSON(res, 401, { error: 'Invalid admin access code.' });
        }
        await pool.query(
          'INSERT INTO public.sessions (token, role, operator_id, created_at, expires_at) VALUES ($1, $2, NULL, $3, $4)',
          [token, 'admin', now.toISOString(), expires.toISOString()]
        );
        const settings = await getSettings(pool);
        return sendJSON(
          res,
          200,
          { role: 'admin', operator: null, settings },
          { 'Set-Cookie': `ict_session=${encodeURIComponent(token)}; ${cookieFlags(req, maxAge)}` }
        );
      }

      const { rows } = await pool.query(
        'SELECT id, name, access_code, is_active FROM public.operators WHERE UPPER(access_code) = $1',
        [code]
      );
      const op = rows[0];
      if (!op) {
        return sendJSON(res, 401, { error: 'Access code not found. Please check with your admin.' });
      }
      if (!op.is_active) {
        return sendJSON(res, 403, { error: 'This access code has been paused by an admin.' });
      }

      await pool.query('UPDATE public.operators SET last_login_at = $1 WHERE id = $2', [
        now.toISOString(),
        op.id,
      ]);
      await pool.query(
        'INSERT INTO public.sessions (token, role, operator_id, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)',
        [token, 'operator', op.id, now.toISOString(), expires.toISOString()]
      );

      const settings = await getSettings(pool);
      return sendJSON(
        res,
        200,
        {
          role: 'operator',
          operator: { id: Number(op.id), name: op.name, access_code: op.access_code },
          visible_columns: settings.visible_columns,
          thresholds: {
            max_island_rank: settings.max_island_rank,
            max_district_rank: settings.max_district_rank,
            min_maths_z_score: settings.min_maths_z_score,
            use_maths_z_score: settings.use_maths_z_score !== false,
          },
          saved_thresholds: {
            max_island_rank: baseSettings.max_island_rank,
            max_district_rank: baseSettings.max_district_rank,
            min_maths_z_score: baseSettings.min_maths_z_score,
          },
        },
        { 'Set-Cookie': `ict_session=${encodeURIComponent(token)}; ${cookieFlags(req, maxAge)}` }
      );
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies.ict_session) {
        await pool.query('DELETE FROM public.sessions WHERE token = $1', [cookies.ict_session]);
      }
      return sendJSON(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': `ict_session=; ${cookieFlags(req, 0)}` }
      );
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const sess = await getSession(pool, req);
      if (!sess) return sendJSON(res, 401, { error: 'Not authenticated' });
      const settings = await getSettings(pool);
      return sendJSON(res, 200, {
        role: sess.role,
        operator:
          sess.role === 'operator'
            ? { id: Number(sess.operator_id), name: sess.operator_name, access_code: sess.operator_code }
            : null,
        visible_columns: settings.visible_columns,
        thresholds: {
          max_island_rank: settings.max_island_rank,
          max_district_rank: settings.max_district_rank,
          min_maths_z_score: settings.min_maths_z_score,
        },
      });
    }

    // All remaining endpoints require auth
    const sess = await getSession(pool, req);
    if (!sess) return sendJSON(res, 401, { error: 'Authentication required' });

    if (pathname === '/api/check-index' && method === 'GET') {
      const idx = (url.searchParams.get('exam_index') || '').trim();
      const excludeRowId = Number(url.searchParams.get('exclude_row_id') || 0);
      if (!idx) return sendJSON(res, 200, { duplicate: false, matches: [] });
      const { rows: matches } = await pool.query(
        `SELECT row_id, batch_code, first_name, last_name, stream, result_status
         FROM public.students
         WHERE UPPER(BTRIM(exam_index)) = UPPER($1) AND row_id <> $2
         LIMIT 5`,
        [idx, excludeRowId]
      );
      return sendJSON(res, 200, {
        duplicate: matches.length > 0,
        matches: matches.map((m) => ({
          row_id: Number(m.row_id),
          batch_code: m.batch_code,
          name: getStudentFullName(m),
          stream: m.stream || '',
          result_status: m.result_status,
        })),
      });
    }

    // --- OPERATOR ENDPOINTS ---
    if (pathname === '/api/operator/batches' && method === 'GET') {
      const where = sess.role === 'admin' ? '' : 'WHERE b.assigned_operator_id = $1';
      const params = sess.role === 'admin' ? [] : [sess.operator_id];
      const { rows } = await pool.query(
        `SELECT b.batch_code, b.source_code, b.row_from, b.row_to, b.total_students,
                COALESCE(SUM(CASE WHEN s.result_status = 'completed' THEN 1 ELSE 0 END), 0)::INT AS completed,
                COALESCE(SUM(CASE WHEN s.result_status = 'pending' THEN 1 ELSE 0 END), 0)::INT AS pending,
                COALESCE(SUM(CASE WHEN s.result_status = 'unreachable' THEN 1 ELSE 0 END), 0)::INT AS unreachable
         FROM public.batches b
         LEFT JOIN public.students s ON s.batch_code = b.batch_code
         ${where}
         GROUP BY b.batch_code
         ORDER BY b.source_code ASC, b.row_from ASC`,
        params
      );
      return sendJSON(res, 200, { batches: rows });
    }

    if (pathname === '/api/operator/students' && method === 'GET') {
      const settings = await getSettings(pool);
      const batch = (url.searchParams.get('batch') || '').trim();
      const status = (url.searchParams.get('status') || '').trim().toLowerCase();
      const q = (url.searchParams.get('q') || '').trim();
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const limit = Math.min(200, Math.max(10, parseInt(url.searchParams.get('limit') || '100', 10) || 100));
      const offset = (page - 1) * limit;

      const clauses = [];
      const params = [];
      const addParam = (v) => {
        params.push(v);
        return `$${params.length}`;
      };

      if (sess.role !== 'admin') {
        clauses.push(
          `batch_code IN (SELECT batch_code FROM public.batches WHERE assigned_operator_id = ${addParam(sess.operator_id)})`
        );
      }

      if (batch && batch !== 'ALL') {
        clauses.push(`batch_code = ${addParam(batch)}`);
      }

      if (status === 'pending' || status === 'completed' || status === 'unreachable') {
        clauses.push(`result_status = ${addParam(status)}`);
      } else if (status === 'top_rank') {
        const p1 = addParam(settings.max_island_rank);
        const p2 = addParam(settings.max_district_rank);
        const p3 = addParam(settings.min_maths_z_score);
        clauses.push(
          `(result_status = 'completed' AND (
            (island_rank IS NOT NULL AND island_rank >= 1 AND island_rank <= ${p1})
            OR (district_rank IS NOT NULL AND district_rank >= 1 AND district_rank <= ${p2})
            OR (stream = 'Maths' AND z_score IS NOT NULL AND z_score >= ${p3})
          ))`
        );
      }

      if (q) {
        const likeRef = addParam(`%${q}%`);
        const searchable = ['exam_index', 'result_district'];
        for (const col of settings.visible_columns) {
          if (ALL_STUDENT_COLUMNS.includes(col)) searchable.push(col);
        }
        const parts = searchable.map((c) => `COALESCE(${c}::TEXT, '') ILIKE ${likeRef}`);
        clauses.push(`(${parts.join(' OR ')})`);
      }

      const whereSQL = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const countRes = await pool.query(`SELECT COUNT(*)::INT AS cnt FROM public.students ${whereSQL}`, params);
      const total = countRes.rows[0].cnt;

      const pLimit = addParam(limit);
      const pOffset = addParam(offset);
      const { rows } = await pool.query(
        `SELECT * FROM public.students ${whereSQL} ORDER BY source_code ASC, row_id ASC LIMIT ${pLimit} OFFSET ${pOffset}`,
        params
      );

      return sendJSON(res, 200, {
        visible_columns: settings.visible_columns,
        thresholds: {
          max_island_rank: settings.max_island_rank,
          max_district_rank: settings.max_district_rank,
          min_maths_z_score: settings.min_maths_z_score,
        },
        total,
        page,
        limit,
        students: rows.map((r) => shapeStudentForOperator(r, settings)),
      });
    }

    const resultMatch = pathname.match(/^\/api\/operator\/students\/(\d+)\/result$/);
    if (resultMatch && method === 'PUT') {
      const rowId = Number(resultMatch[1]);
      const { rows: sRows } = await pool.query('SELECT * FROM public.students WHERE row_id = $1', [rowId]);
      const student = sRows[0];
      if (!student) return sendJSON(res, 404, { error: 'Student not found' });

      if (sess.role !== 'admin') {
        const { rows: allowed } = await pool.query(
          'SELECT batch_code FROM public.batches WHERE batch_code = $1 AND assigned_operator_id = $2',
          [student.batch_code, sess.operator_id]
        );
        if (allowed.length === 0) {
          return sendJSON(res, 403, { error: 'You are not assigned to this batch.' });
        }
      }

      const body = await readBodyJSON(req);
      const status = ALLOWED_STATUSES.includes(body.result_status) ? body.result_status : 'pending';
      const stream = String(body.stream || '').trim();
      const examIndex = String(body.exam_index || '').trim();
      const ictGrade = String(body.ict_grade || '').trim();
      const subject1 = String(body.subject_1 || '').trim();
      const mark1 = String(body.mark_1 || '').trim();
      const subject2 = String(body.subject_2 || '').trim();
      const mark2 = String(body.mark_2 || '').trim();
      const islandRank = sanitizeNullableInt(body.island_rank);
      const districtRank = sanitizeNullableInt(body.district_rank);
      const resultDistrict = String(body.result_district || '').trim();
      const zScore = sanitizeNullableFloat(body.z_score);
      const notes = String(body.notes || '').trim();

      if (status === 'completed' && !ALLOWED_STREAMS.includes(stream)) {
        return sendJSON(res, 400, {
          error: 'Please select a valid stream (Maths, Commerce, Arts, ET, or BST).',
        });
      }
      if (islandRank !== null && islandRank < 1) {
        return sendJSON(res, 400, { error: 'Island Rank must be a positive number.' });
      }
      if (districtRank !== null && districtRank < 1) {
        return sendJSON(res, 400, { error: 'District Rank must be a positive number.' });
      }

      const updatedBy =
        sess.role === 'admin' ? 'Admin' : `${sess.operator_name} (${sess.operator_code})`;
      const updatedAt = new Date().toISOString();

      const { rows: updatedRows } = await pool.query(
        `UPDATE public.students SET
          stream = $1, exam_index = $2, ict_grade = $3,
          subject_1 = $4, mark_1 = $5, subject_2 = $6, mark_2 = $7,
          island_rank = $8, district_rank = $9, result_district = $10,
          z_score = $11, result_status = $12, notes = $13,
          updated_by = $14, updated_at = $15
         WHERE row_id = $16
         RETURNING *`,
        [
          stream || null,
          examIndex || null,
          ictGrade || null,
          subject1 || null,
          mark1 || null,
          subject2 || null,
          mark2 || null,
          islandRank,
          districtRank,
          resultDistrict || null,
          zScore,
          status,
          notes || null,
          updatedBy,
          updatedAt,
          rowId,
        ]
      );

      let dupMatches = [];
      if (examIndex) {
        const dupRes = await pool.query(
          `SELECT row_id, batch_code, first_name, last_name, stream
           FROM public.students
           WHERE UPPER(BTRIM(exam_index)) = UPPER($1) AND row_id <> $2
           LIMIT 5`,
          [examIndex, rowId]
        );
        dupMatches = dupRes.rows;
      }

      const settings = await getSettings(pool);
      return sendJSON(res, 200, {
        student: shapeStudentForOperator(updatedRows[0], settings),
        duplicate_index_warning: dupMatches.length > 0,
        duplicate_matches: dupMatches.map((m) => ({
          row_id: Number(m.row_id),
          batch_code: m.batch_code,
          name: getStudentFullName(m),
          stream: m.stream || '',
        })),
      });
    }

    // --- ADMIN ENDPOINTS ---
    if (pathname.startsWith('/api/admin/')) {
      if (sess.role !== 'admin') {
        return sendJSON(res, 403, { error: 'Admin access required' });
      }

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const settings = await getSettings(pool);
        const totalsRes = await pool.query(
          `SELECT COUNT(*)::INT AS total_students,
                  COALESCE(SUM(CASE WHEN result_status = 'completed' THEN 1 ELSE 0 END), 0)::INT AS completed,
                  COALESCE(SUM(CASE WHEN result_status = 'pending' THEN 1 ELSE 0 END), 0)::INT AS pending,
                  COALESCE(SUM(CASE WHEN result_status = 'unreachable' THEN 1 ELSE 0 END), 0)::INT AS unreachable
           FROM public.students`
        );
        const totals = totalsRes.rows[0];

        const topRankRows = await computeTopRankRows(pool, settings);
        const topRankByStream = {};
        for (const st of ALLOWED_STREAMS) topRankByStream[st] = 0;
        for (const r of topRankRows) {
          if (topRankByStream[r.stream] !== undefined) topRankByStream[r.stream]++;
        }

        const dupIdxRes = await pool.query(
          `SELECT UPPER(BTRIM(exam_index)) AS idx_key
           FROM public.students
           WHERE exam_index IS NOT NULL AND BTRIM(exam_index) <> ''
           GROUP BY UPPER(BTRIM(exam_index))
           HAVING COUNT(*) > 1`
        );
        const dupIndexSet = new Set(dupIdxRes.rows.map((g) => g.idx_key));

        const dupNicRes = await pool.query(
          `SELECT UPPER(BTRIM(id_number)) AS nic_key
           FROM public.students
           WHERE id_number IS NOT NULL AND BTRIM(id_number) <> ''
           GROUP BY UPPER(BTRIM(id_number))
           HAVING COUNT(*) > 1`
        );
        const dupNicSet = new Set(dupNicRes.rows.map((g) => g.nic_key));

        const enteredRes = await pool.query(
          `SELECT row_id, batch_code, first_name, last_name, id_number, stream, exam_index,
                  ict_grade, island_rank, district_rank, z_score, result_status
           FROM public.students
           WHERE result_status = 'completed' OR (stream IS NOT NULL AND BTRIM(stream) <> '')`
        );
        const enteredRows = enteredRes.rows;

        const streamStats = [];
        let sumStudents = 0, sumTopRank = 0, sumDupIdx = 0, sumDupNic = 0, sumIncomplete = 0;
        const dupIndexList = [], dupNicList = [], incompleteList = [];

        for (const st of ALLOWED_STREAMS) {
          const sRows = enteredRows.filter((r) => r.stream === st);
          const dupI = sRows.filter(
            (r) => r.exam_index && dupIndexSet.has(r.exam_index.trim().toUpperCase())
          );
          const dupN = sRows.filter(
            (r) => r.id_number && dupNicSet.has(r.id_number.trim().toUpperCase())
          );
          const inc = sRows.filter(
            (r) => !r.id_number?.trim() || !r.exam_index?.trim() || !r.ict_grade?.trim()
          );

          streamStats.push({
            stream: st,
            students: sRows.length,
            top_rank: topRankByStream[st] || 0,
            duplicate_index: dupI.length,
            duplicate_nic: dupN.length,
            incomplete: inc.length,
          });
          sumStudents += sRows.length;
          sumTopRank += topRankByStream[st] || 0;
          sumDupIdx += dupI.length;
          sumDupNic += dupN.length;
          sumIncomplete += inc.length;

          for (const r of dupI) {
            if (dupIndexList.length < 100) {
              dupIndexList.push({
                row_id: Number(r.row_id), batch_code: r.batch_code, name: getStudentFullName(r),
                stream: st, exam_index: r.exam_index, nic: r.id_number || '',
              });
            }
          }
          for (const r of dupN) {
            if (dupNicList.length < 100) {
              dupNicList.push({
                row_id: Number(r.row_id), batch_code: r.batch_code, name: getStudentFullName(r),
                stream: st, exam_index: r.exam_index || '', nic: r.id_number,
              });
            }
          }
          for (const r of inc) {
            if (incompleteList.length < 100) {
              const missing = [];
              if (!r.id_number?.trim()) missing.push('NIC');
              if (!r.exam_index?.trim()) missing.push('Index');
              if (!r.ict_grade?.trim()) missing.push('ICT Grade');
              incompleteList.push({
                row_id: Number(r.row_id), batch_code: r.batch_code, name: getStudentFullName(r),
                stream: st, missing,
              });
            }
          }
        }

        return sendJSON(res, 200, {
          kpis: {
            total_students: totals.total_students || 0,
            completed: totals.completed || 0,
            pending: totals.pending || 0,
            unreachable: totals.unreachable || 0,
            top_rank_count: topRankRows.length,
            duplicate_index_count: sumDupIdx,
            duplicate_nic_count: sumDupNic,
            incomplete_count: sumIncomplete,
          },
          stream_stats: streamStats,
          stream_total: {
            stream: 'Total',
            students: sumStudents,
            top_rank: sumTopRank,
            duplicate_index: sumDupIdx,
            duplicate_nic: sumDupNic,
            incomplete: sumIncomplete,
          },
          qa_flags: {
            duplicate_indexes: dupIndexList,
            duplicate_nics: dupNicList,
            incomplete: incompleteList,
          },
        });
      }

      if (pathname === '/api/admin/batches' && method === 'GET') {
        const source = (url.searchParams.get('source') || '').trim();
        const unassignedOnly = url.searchParams.get('unassigned') === '1';
        const clauses = [];
        const params = [];
        if (source) {
          params.push(source);
          clauses.push(`b.source_code = $${params.length}`);
        }
        if (unassignedOnly) {
          clauses.push('b.assigned_operator_id IS NULL');
        }
        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const { rows } = await pool.query(
          `SELECT b.batch_code, b.source_code, b.row_from, b.row_to, b.total_students,
                  b.assigned_operator_id, o.name AS operator_name, o.access_code AS operator_code,
                  COALESCE(SUM(CASE WHEN s.result_status = 'completed' THEN 1 ELSE 0 END), 0)::INT AS completed,
                  COALESCE(SUM(CASE WHEN s.result_status = 'pending' THEN 1 ELSE 0 END), 0)::INT AS pending,
                  COALESCE(SUM(CASE WHEN s.result_status = 'unreachable' THEN 1 ELSE 0 END), 0)::INT AS unreachable
           FROM public.batches b
           LEFT JOIN public.operators o ON o.id = b.assigned_operator_id
           LEFT JOIN public.students s ON s.batch_code = b.batch_code
           ${where}
           GROUP BY b.batch_code, o.name, o.access_code
           ORDER BY b.source_code ASC, b.row_from ASC`,
          params
        );
        return sendJSON(res, 200, { batches: rows });
      }

      const assignMatch = pathname.match(/^\/api\/admin\/batches\/([^/]+)\/assign$/);
      if (assignMatch && method === 'PUT') {
        const batchCode = decodeURIComponent(assignMatch[1]);
        const body = await readBodyJSON(req);
        const opId =
          body.operator_id === null || body.operator_id === '' || body.operator_id === undefined
            ? null
            : Number(body.operator_id);
        const bRes = await pool.query('SELECT batch_code FROM public.batches WHERE batch_code = $1', [
          batchCode,
        ]);
        if (bRes.rows.length === 0) return sendJSON(res, 404, { error: 'Batch not found' });
        if (opId !== null) {
          const oRes = await pool.query('SELECT id FROM public.operators WHERE id = $1', [opId]);
          if (oRes.rows.length === 0) return sendJSON(res, 404, { error: 'Operator not found' });
        }
        await pool.query('UPDATE public.batches SET assigned_operator_id = $1 WHERE batch_code = $2', [
          opId,
          batchCode,
        ]);
        return sendJSON(res, 200, { ok: true, batch_code: batchCode, assigned_operator_id: opId });
      }

      if (pathname === '/api/admin/import-csv' && method === 'POST') {
        const countRes = await pool.query('SELECT COUNT(*)::INT AS cnt FROM public.students');
        if (countRes.rows[0].cnt > 0) {
          return sendJSON(res, 409, {
            error: `Database already contains ${countRes.rows[0].cnt} students. Import is only allowed on an empty database to prevent duplicates.`,
          });
        }
        const raw = await readRawBody(req, 10 * 1024 * 1024);
        let csvText = raw;
        const ct = req.headers['content-type'] || '';
        if (ct.includes('application/json')) {
          const parsed = JSON.parse(raw || '{}');
          csvText = String(parsed.csv || '');
        }
        if (!csvText.trim()) return sendJSON(res, 400, { error: 'CSV content is empty.' });
        const result = await importStudentsFromCSVText(pool, csvText);
        return sendJSON(res, 200, result);
      }

      if (pathname === '/api/admin/batches/auto-assign' && method === 'POST') {
        const { rows: activeOps } = await pool.query(
          'SELECT id FROM public.operators WHERE is_active = TRUE ORDER BY id ASC'
        );
        if (activeOps.length === 0) {
          return sendJSON(res, 400, { error: 'No active operators available.' });
        }
        const { rows: unassigned } = await pool.query(
          'SELECT batch_code FROM public.batches WHERE assigned_operator_id IS NULL ORDER BY source_code ASC, row_from ASC'
        );
        if (unassigned.length === 0) return sendJSON(res, 200, { assigned_count: 0 });

        const loads = new Map(activeOps.map((o) => [Number(o.id), 0]));
        const { rows: existing } = await pool.query(
          'SELECT assigned_operator_id, COUNT(*)::INT AS cnt FROM public.batches WHERE assigned_operator_id IS NOT NULL GROUP BY assigned_operator_id'
        );
        for (const e of existing) {
          const id = Number(e.assigned_operator_id);
          if (loads.has(id)) loads.set(id, e.cnt);
        }

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          for (const b of unassigned) {
            let bestId = Number(activeOps[0].id);
            let bestLoad = loads.get(bestId);
            for (const o of activeOps) {
              const id = Number(o.id);
              const l = loads.get(id);
              if (l < bestLoad) {
                bestLoad = l;
                bestId = id;
              }
            }
            await client.query(
              'UPDATE public.batches SET assigned_operator_id = $1 WHERE batch_code = $2',
              [bestId, b.batch_code]
            );
            loads.set(bestId, bestLoad + 1);
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
        return sendJSON(res, 200, { assigned_count: unassigned.length });
      }

      if (pathname === '/api/admin/settings' && method === 'GET') {
        return sendJSON(res, 200, {
          ...(await getSettings(pool)),
          all_columns: ALL_STUDENT_COLUMNS,
        });
      }

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const body = await readBodyJSON(req);
        const upsert = async (k, v) =>
          pool.query(
            'INSERT INTO public.settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
            [k, v]
          );

        if (Array.isArray(body.visible_columns)) {
          const clean = body.visible_columns.filter((c) => ALL_STUDENT_COLUMNS.includes(c));
          await upsert('visible_columns', JSON.stringify(clean));
        }
        if (body.max_island_rank !== undefined) {
          await upsert('max_island_rank', String(Math.max(1, parseInt(body.max_island_rank, 10) || 100)));
        }
        if (body.max_district_rank !== undefined) {
          await upsert('max_district_rank', String(Math.max(1, parseInt(body.max_district_rank, 10) || 10)));
        }
        if (body.min_maths_z_score !== undefined) {
          const v = parseFloat(body.min_maths_z_score);
          await upsert('min_maths_z_score', String(Number.isNaN(v) ? 2.5 : v));
        }

        return sendJSON(res, 200, {
          ...(await getSettings(pool)),
          all_columns: ALL_STUDENT_COLUMNS,
        });
      }

      if (pathname === '/api/admin/top-rank' && method === 'GET') {
        const settings = await getSettings(pool);
        const stream = (url.searchParams.get('stream') || '').trim();
        const q = (url.searchParams.get('q') || '').trim();
        const rows = await computeTopRankRows(pool, settings, stream, q);
        return sendJSON(res, 200, {
          thresholds: {
            max_island_rank: settings.max_island_rank,
            max_district_rank: settings.max_district_rank,
            min_maths_z_score: settings.min_maths_z_score,
            use_maths_z_score: settings.use_maths_z_score !== false,
          },
          saved_thresholds: {
            max_island_rank: baseSettings.max_island_rank,
            max_district_rank: baseSettings.max_district_rank,
            min_maths_z_score: baseSettings.min_maths_z_score,
          },
          total: rows.length,
          rows,
        });
      }

      if (pathname === '/api/admin/operators' && method === 'GET') {
        const { rows } = await pool.query(
          `SELECT o.id, o.name, o.access_code, o.is_active, o.last_login_at, o.created_at,
                  (SELECT COUNT(*)::INT FROM public.batches b WHERE b.assigned_operator_id = o.id) AS assigned_batches,
                  (SELECT COUNT(*)::INT FROM public.students s
                    JOIN public.batches b2 ON b2.batch_code = s.batch_code
                    WHERE b2.assigned_operator_id = o.id) AS total_students,
                  (SELECT COUNT(*)::INT FROM public.students s
                    JOIN public.batches b2 ON b2.batch_code = s.batch_code
                    WHERE b2.assigned_operator_id = o.id AND s.result_status = 'completed') AS completed_students,
                  (SELECT COUNT(*)::INT FROM public.students s
                    JOIN public.batches b2 ON b2.batch_code = s.batch_code
                    WHERE b2.assigned_operator_id = o.id AND s.result_status = 'unreachable') AS unreachable_students
           FROM public.operators o
           ORDER BY o.id ASC`
        );
        return sendJSON(res, 200, { operators: rows });
      }

      if (pathname === '/api/admin/operators' && method === 'POST') {
        const body = await readBodyJSON(req);
        const name = String(body.name || '').trim();
        if (!name) return sendJSON(res, 400, { error: 'Operator name is required.' });
        let code = String(body.access_code || '').trim().toUpperCase();
        if (!code) {
          for (let tries = 0; tries < 20; tries++) {
            code = generateAccessCode();
            const exists = await pool.query(
              'SELECT id FROM public.operators WHERE UPPER(access_code) = $1',
              [code]
            );
            if (exists.rows.length === 0) break;
          }
        } else {
          const exists = await pool.query(
            'SELECT id FROM public.operators WHERE UPPER(access_code) = $1',
            [code]
          );
          if (exists.rows.length > 0) {
            return sendJSON(res, 409, { error: 'That access code is already in use.' });
          }
        }

        const { rows } = await pool.query(
          'INSERT INTO public.operators (name, access_code, is_active) VALUES ($1, $2, TRUE) RETURNING *',
          [name, code]
        );
        return sendJSON(res, 201, { operator: rows[0] });
      }

      const opMatch = pathname.match(/^\/api\/admin\/operators\/(\d+)$/);
      if (opMatch && method === 'PUT') {
        const opId = Number(opMatch[1]);
        const { rows: opRows } = await pool.query('SELECT * FROM public.operators WHERE id = $1', [opId]);
        const op = opRows[0];
        if (!op) return sendJSON(res, 404, { error: 'Operator not found' });
        const body = await readBodyJSON(req);

        const nextName = body.name !== undefined ? String(body.name).trim() || op.name : op.name;
        const nextActive = body.is_active !== undefined ? Boolean(body.is_active) : op.is_active;
        let nextCode = op.access_code;

        if (body.regenerate_code) {
          for (let tries = 0; tries < 20; tries++) {
            nextCode = generateAccessCode();
            const exists = await pool.query(
              'SELECT id FROM public.operators WHERE UPPER(access_code) = $1',
              [nextCode]
            );
            if (exists.rows.length === 0) break;
          }
        } else if (body.access_code) {
          const candidate = String(body.access_code).trim().toUpperCase();
          const exists = await pool.query(
            'SELECT id FROM public.operators WHERE UPPER(access_code) = $1 AND id <> $2',
            [candidate, opId]
          );
          if (exists.rows.length > 0) {
            return sendJSON(res, 409, { error: 'Access code already in use.' });
          }
          nextCode = candidate;
        }

        const { rows: updated } = await pool.query(
          'UPDATE public.operators SET name = $1, access_code = $2, is_active = $3 WHERE id = $4 RETURNING *',
          [nextName, nextCode, nextActive, opId]
        );
        if (!nextActive || nextCode !== op.access_code) {
          await pool.query('DELETE FROM public.sessions WHERE operator_id = $1', [opId]);
        }
        return sendJSON(res, 200, { operator: updated[0] });
      }

      // --- ANALYTICS ENDPOINTS (Uploaded Rank Trackers) ---
      if (pathname === '/api/admin/analytics/upload' && method === 'POST') {
        let body;
        if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
          body = req.body;
        } else {
          const raw = await readRawBody(req, 4 * 1024 * 1024);
          body = raw ? JSON.parse(raw) : {};
        }

        const filename = String(body.filename || 'uploaded_results.xlsx').trim().slice(0, 255);
        const replaceExisting = body.replace_existing !== false;
        const dropDuplicates = body.drop_duplicates !== false;
        const markOneDriveSynced = Boolean(body.mark_onedrive_synced);
        const inputRows = Array.isArray(body.rows) ? body.rows : [];
        if (inputRows.length === 0) {
          return sendJSON(res, 400, { error: 'No result rows found in the uploaded file.' });
        }

        const normalizedIncoming = [];
        for (const r of inputRows) {
          if (!r || typeof r !== 'object') continue;
          const sheet_name = String(r.sheet_name || '').trim().slice(0, 120) || null;
          const stream = normalizeStream(r.stream || sheet_name || '') || null;
          const name = String(r.name || '').trim().slice(0, 200) || null;
          const nic = String(r.nic || '').trim().slice(0, 60) || null;
          const exam_index = String(r.exam_index || '').trim().slice(0, 60) || null;
          const ict_grade = normalizeGrade(r.ict_grade) || null;
          const subject_1 = String(r.subject_1 || '').trim().slice(0, 100) || null;
          const mark_1 = normalizeGrade(r.mark_1) || null;
          const subject_2 = String(r.subject_2 || '').trim().slice(0, 100) || null;
          const mark_2 = normalizeGrade(r.mark_2) || null;
          const island_rank = sanitizeNullableInt(r.island_rank);
          const district_rank = sanitizeNullableInt(r.district_rank);
          const district = normalizeDistrict(r.district) || null;
          const z_score = sanitizeNullableFloat(r.z_score);

          if (!name && !nic && !exam_index && !ict_grade) continue;
          normalizedIncoming.push({
            sheet_name, stream, name, nic, exam_index, ict_grade,
            subject_1, mark_1, subject_2, mark_2,
            island_rank, district_rank, district, z_score,
          });
        }

        if (normalizedIncoming.length === 0) {
          return sendJSON(res, 400, { error: 'No valid student result rows remained after parsing.' });
        }

        let rowsToInsert = normalizedIncoming;
        let droppedDuplicates = 0;
        if (dropDuplicates) {
          const deduped = deduplicateAnalyticsRowObjects(normalizedIncoming);
          rowsToInsert = deduped.unique;
          droppedDuplicates += deduped.droppedCount;
        }

        const client = await pool.connect();
        let uploadRecord;
        let replacedPrevious = false;
        try {
          await client.query('BEGIN');

          if (replaceExisting) {
            const delPrev = await client.query(
              'DELETE FROM public.analytics_uploads WHERE LOWER(filename) = LOWER($1) RETURNING id',
              [filename]
            );
            replacedPrevious = delPrev.rows.length > 0;
          }

          if (dropDuplicates) {
            const existingRes = await client.query(
              `SELECT id, upload_id, stream, name, nic, exam_index, ict_grade,
                      subject_1, mark_1, subject_2, mark_2,
                      island_rank, district_rank, district, z_score
               FROM public.analytics_rows`
            );
            const existingByKey = new Map();
            for (const er of existingRes.rows) {
              const key = analyticsDedupKey(er);
              if (key) existingByKey.set(key, er);
            }

            const existingIdsToDelete = [];
            const keptIncoming = [];
            for (const r of rowsToInsert) {
              const key = analyticsDedupKey(r);
              if (key && existingByKey.has(key)) {
                droppedDuplicates++;
                const prev = existingByKey.get(key);
                if (analyticsCompletenessScore(r) >= analyticsCompletenessScore(prev)) {
                  existingIdsToDelete.push(Number(prev.id));
                  keptIncoming.push(r);
                }
              } else {
                keptIncoming.push(r);
              }
            }
            rowsToInsert = keptIncoming;

            if (existingIdsToDelete.length > 0) {
              await client.query(
                'DELETE FROM public.analytics_rows WHERE id = ANY($1::BIGINT[])',
                [existingIdsToDelete]
              );
              await client.query(
                `UPDATE public.analytics_uploads u
                 SET row_count = (SELECT COUNT(*)::INT FROM public.analytics_rows ar WHERE ar.upload_id = u.id)`
              );
            }
          }

          const uRes = await client.query(
            'INSERT INTO public.analytics_uploads (filename, row_count) VALUES ($1, $2) RETURNING id, filename, row_count, uploaded_at',
            [filename, rowsToInsert.length]
          );
          uploadRecord = {
            id: Number(uRes.rows[0].id),
            filename: uRes.rows[0].filename,
            row_count: Number(uRes.rows[0].row_count),
            uploaded_at: uRes.rows[0].uploaded_at,
          };

          const CHUNK = 400;
          for (let i = 0; i < rowsToInsert.length; i += CHUNK) {
            const slice = rowsToInsert.slice(i, i + CHUNK);
            const vals = [];
            const placeholders = slice.map((r, idx) => {
              const base = idx * 15;
              vals.push(
                uploadRecord.id,
                r.sheet_name, r.stream, r.name, r.nic, r.exam_index, r.ict_grade,
                r.subject_1, r.mark_1, r.subject_2, r.mark_2,
                r.island_rank, r.district_rank, r.district, r.z_score
              );
              const ph = [];
              for (let k = 1; k <= 15; k++) ph.push(`$${base + k}`);
              return `(${ph.join(',')})`;
            });
            await client.query(
              `INSERT INTO public.analytics_rows (
                upload_id, sheet_name, stream, name, nic, exam_index, ict_grade,
                subject_1, mark_1, subject_2, mark_2,
                island_rank, district_rank, district, z_score
              ) VALUES ${placeholders.join(',')}`,
              vals
            );
          }

          if (markOneDriveSynced) {
            await client.query(
              "INSERT INTO public.settings (key, value) VALUES ('onedrive_last_synced_at', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
              [new Date().toISOString()]
            );
          }

          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }

        return sendJSON(res, 201, {
          upload: uploadRecord,
          inserted_rows: rowsToInsert.length,
          dropped_duplicates: droppedDuplicates,
          replaced_previous_upload: replacedPrevious,
        });
      }

      if (pathname === '/api/admin/analytics/deduplicate' && method === 'POST') {
        const client = await pool.connect();
        let droppedCount = 0;
        let remainingRows = 0;
        try {
          await client.query('BEGIN');
          const { rows } = await client.query(
            `SELECT id, upload_id, stream, name, nic, exam_index, ict_grade,
                    subject_1, mark_1, subject_2, mark_2,
                    island_rank, district_rank, district, z_score
             FROM public.analytics_rows
             ORDER BY upload_id ASC, id ASC`
          );
          const { unique, droppedIds } = deduplicateAnalyticsRowObjects(rows);
          droppedCount = droppedIds.length;
          remainingRows = unique.length;

          if (droppedIds.length > 0) {
            await client.query(
              'DELETE FROM public.analytics_rows WHERE id = ANY($1::BIGINT[])',
              [droppedIds]
            );
            await client.query(
              `UPDATE public.analytics_uploads u
               SET row_count = (SELECT COUNT(*)::INT FROM public.analytics_rows ar WHERE ar.upload_id = u.id)`
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
        return sendJSON(res, 200, {
          ok: true,
          dropped_duplicates: droppedCount,
          remaining_rows: remainingRows,
        });
      }

      if (pathname === '/api/admin/analytics/onedrive-config' && method === 'GET') {
        const [{ rows }, countRes] = await Promise.all([
          pool.query("SELECT key, value FROM public.settings WHERE key IN ('onedrive_sync_url', 'onedrive_last_synced_at')"),
          pool.query('SELECT COUNT(*)::INT AS cnt FROM public.analytics_rows'),
        ]);
        const map = {};
        for (const r of rows) map[r.key] = r.value;
        const syncedRows = countRes.rows[0].cnt;
        return sendJSON(res, 200, {
          url: map.onedrive_sync_url || '',
          last_synced_at: syncedRows > 0 ? map.onedrive_last_synced_at || null : null,
          synced_rows: syncedRows,
        });
      }

      if (pathname === '/api/admin/analytics/onedrive-config' && method === 'PUT') {
        const body = await readBodyJSON(req);
        const rawUrl = String(body.url || '').trim();
        if (rawUrl && !isSafeExternalUrl(rawUrl)) {
          return sendJSON(res, 400, { error: 'Please provide a valid public https:// OneDrive, SharePoint, or Google Sheets link.' });
        }
        await pool.query(
          "INSERT INTO public.settings (key, value) VALUES ('onedrive_sync_url', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
          [rawUrl]
        );
        if (!rawUrl) {
          await pool.query("DELETE FROM public.settings WHERE key = 'onedrive_last_synced_at'");
        }
        return sendJSON(res, 200, { ok: true, url: rawUrl });
      }

      if (pathname === '/api/admin/analytics/fetch-onedrive' && method === 'POST') {
        const body = await readBodyJSON(req);
        let rawUrl = String(body.url || '').trim();
        if (!rawUrl) {
          const sRes = await pool.query("SELECT value FROM public.settings WHERE key = 'onedrive_sync_url'");
          rawUrl = (sRes.rows[0]?.value || '').trim();
        }
        if (!rawUrl) {
          return sendJSON(res, 400, { error: 'Please paste your OneDrive / SharePoint share link first.' });
        }
        if (!isSafeExternalUrl(rawUrl)) {
          return sendJSON(res, 400, { error: 'Invalid or restricted URL. Please use a public https:// OneDrive, SharePoint, or Google Sheets share link.' });
        }

        const candidates = buildSpreadsheetDownloadCandidates(rawUrl);
        let foundBuf = null;
        let foundName = 'OneDrive Live Sync.xlsx';
        let sawHtml = false;
        let lastErr = '';

        for (const target of candidates) {
          try {
            const upstream = await fetch(target, {
              redirect: 'follow',
              signal: AbortSignal.timeout(20000),
              headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
                Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,*/*',
              },
            });
            if (!upstream.ok) {
              lastErr = `HTTP ${upstream.status}`;
              continue;
            }
            const ct = upstream.headers.get('content-type') || '';
            const buf = Buffer.from(await upstream.arrayBuffer());
            const kind = detectSpreadsheetKind(buf, ct);
            if (kind === 'html') {
              sawHtml = true;
              continue;
            }
            if (kind === 'xlsx' || kind === 'xls' || kind === 'csv') {
              foundBuf = buf;
              const cd = upstream.headers.get('content-disposition') || '';
              const fnUtf8 = cd.match(/filename\*=UTF-8''([^;]+)/i);
              const fnBasic = cd.match(/filename="?([^";]+)"?/i);
              if (fnUtf8) foundName = decodeURIComponent(fnUtf8[1].trim());
              else if (fnBasic) foundName = fnBasic[1].trim();
              else if (kind === 'csv') foundName = 'OneDrive Live Sync.csv';
              else if (kind === 'xls') foundName = 'OneDrive Live Sync.xls';
              break;
            }
            lastErr = `Unsupported content type (${ct || 'unknown'})`;
          } catch (err) {
            lastErr = err.message;
          }
        }

        if (!foundBuf) {
          const msg = sawHtml
            ? 'OneDrive returned a sign-in/preview webpage instead of the Excel file. In OneDrive, click Share → "Anyone with the link" (Can view), copy that link, and try again. (Or if your organization blocks public links, use Power Automate or download & drag-drop.)'
            : `Could not download spreadsheet from that link (${lastErr || 'no downloadable file found'}). Make sure the link is shared as "Anyone with the link — Can view".`;
          return sendJSON(res, 400, { error: msg });
        }

        const syncedAt = new Date().toISOString();
        await pool.query(
          "INSERT INTO public.settings (key, value) VALUES ('onedrive_sync_url', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
          [rawUrl]
        );

        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Synced-Filename': encodeURIComponent(foundName),
          'X-Synced-At': syncedAt,
        });
        return res.end(foundBuf);
      }

      if (pathname === '/api/admin/analytics/summary' && method === 'GET') {
        const baseSettings = await getSettings(pool);
        const settings = resolveAnalyticsThresholds(baseSettings, url.searchParams);
        const [uploadsRes, data] = await Promise.all([
          pool.query(
            `SELECT u.id, u.filename, u.row_count, u.uploaded_at,
                    COALESCE(SUM(CASE WHEN ar.ict_grade = 'A' THEN 1 ELSE 0 END), 0)::INT AS a_count,
                    COALESCE(SUM(CASE WHEN ar.ict_grade = 'B' THEN 1 ELSE 0 END), 0)::INT AS b_count,
                    COALESCE(SUM(CASE WHEN ar.ict_grade IN ('A', 'B') THEN 1 ELSE 0 END), 0)::INT AS ab_count
             FROM public.analytics_uploads u
             LEFT JOIN public.analytics_rows ar ON ar.upload_id = u.id
             GROUP BY u.id
             ORDER BY u.uploaded_at DESC, u.id DESC`
          ),
          loadDeduplicatedAnalyticsRows(pool, settings),
        ]);

        const { rawCount, uniqueRows, duplicatesMerged } = data;

        let aCount = 0, bCount = 0, cCount = 0, sCount = 0, fCount = 0, absentCount = 0, otherCount = 0, topRankCount = 0;
        const districtMap = new Map();
        for (const d of CANONICAL_DISTRICTS) {
          districtMap.set(d, {
            district: d, total: 0, a: 0, b: 0, ab: 0, c: 0, s: 0, f: 0, absent: 0,
            top_rank: 0, best_island_rank: null, best_district_rank: null,
          });
        }

        const streamOrder = ['Maths', 'Commerce', 'Arts', 'ET', 'BST'];
        const streamMap = new Map();
        for (const st of streamOrder) {
          streamMap.set(st, {
            stream: st, total: 0, a: 0, b: 0, ab: 0, ab_pct: 0, c: 0, s: 0, f: 0, absent: 0,
            top_rank: 0, best_island_rank: null, best_z_score: null,
          });
        }

        const topRankRows = [];

        for (const r of uniqueRows) {
          const g = r.ict_grade;
          if (g === 'A') aCount++;
          else if (g === 'B') bCount++;
          else if (g === 'C') cCount++;
          else if (g === 'S') sCount++;
          else if (g === 'F') fCount++;
          else if (g === 'Absent') absentCount++;
          else otherCount++;

          if (r.is_top_rank) {
            topRankCount++;
            topRankRows.push(r);
          }

          if (r.district && districtMap.has(r.district)) {
            const dm = districtMap.get(r.district);
            dm.total++;
            if (g === 'A') { dm.a++; dm.ab++; }
            else if (g === 'B') { dm.b++; dm.ab++; }
            else if (g === 'C') dm.c++;
            else if (g === 'S') dm.s++;
            else if (g === 'F') dm.f++;
            else if (g === 'Absent') dm.absent++;
            if (r.is_top_rank) dm.top_rank++;
            if (r.island_rank !== null && r.island_rank >= 1) {
              if (dm.best_island_rank === null || r.island_rank < dm.best_island_rank) {
                dm.best_island_rank = r.island_rank;
              }
            }
            if (r.district_rank !== null && r.district_rank >= 1) {
              if (dm.best_district_rank === null || r.district_rank < dm.best_district_rank) {
                dm.best_district_rank = r.district_rank;
              }
            }
          }

          const sKey = streamMap.has(r.stream) ? r.stream : 'Other';
          if (sKey === 'Other' && !streamMap.has('Other')) {
            streamMap.set('Other', {
              stream: 'Other', total: 0, a: 0, b: 0, ab: 0, ab_pct: 0, c: 0, s: 0, f: 0, absent: 0,
              top_rank: 0, best_island_rank: null, best_z_score: null,
            });
          }
          const sm = streamMap.get(sKey);
          sm.total++;
          if (g === 'A') { sm.a++; sm.ab++; }
          else if (g === 'B') { sm.b++; sm.ab++; }
          else if (g === 'C') sm.c++;
          else if (g === 'S') sm.s++;
          else if (g === 'F') sm.f++;
          else if (g === 'Absent') sm.absent++;
          if (r.is_top_rank) sm.top_rank++;
          if (r.island_rank !== null && r.island_rank >= 1) {
            if (sm.best_island_rank === null || r.island_rank < sm.best_island_rank) {
              sm.best_island_rank = r.island_rank;
            }
          }
          if (r.z_score !== null && !Number.isNaN(r.z_score)) {
            if (sm.best_z_score === null || r.z_score > sm.best_z_score) {
              sm.best_z_score = r.z_score;
            }
          }
        }

        const abCount = aCount + bCount;
        const gradedTotal = aCount + bCount + cCount + sCount + fCount;
        const abPct = gradedTotal > 0 ? Number(((abCount / gradedTotal) * 100).toFixed(1)) : 0;

        for (const sm of streamMap.values()) {
          const sg = sm.a + sm.b + sm.c + sm.s + sm.f;
          sm.ab_pct = sg > 0 ? Number(((sm.ab / sg) * 100).toFixed(1)) : 0;
        }

        topRankRows.sort((a, b) => {
          const ia = a.island_rank ?? 1e9;
          const ib = b.island_rank ?? 1e9;
          if (ia !== ib) return ia - ib;
          const da = a.district_rank ?? 1e9;
          const db2 = b.district_rank ?? 1e9;
          if (da !== db2) return da - db2;
          return (b.z_score ?? -1e9) - (a.z_score ?? -1e9);
        });

        const districts = Array.from(districtMap.values());
        const districtsCovered = districts.filter((d) => d.total > 0).length;

        return sendJSON(res, 200, {
          uploads: uploadsRes.rows.map((u) => ({
            id: Number(u.id),
            filename: u.filename,
            row_count: Number(u.row_count),
            uploaded_at: u.uploaded_at,
            a_count: u.a_count,
            b_count: u.b_count,
            ab_count: u.ab_count,
          })),
          kpis: {
            total_raw_rows: rawCount,
            total_unique: uniqueRows.length,
            duplicates_merged: duplicatesMerged,
            a_count: aCount,
            b_count: bCount,
            ab_count: abCount,
            ab_pct: abPct,
            c_count: cCount,
            s_count: sCount,
            f_count: fCount,
            absent_count: absentCount,
            other_count: otherCount,
            top_rank_count: topRankCount,
            districts_covered: districtsCovered,
          },
          districts,
          streams: Array.from(streamMap.values()),
          top_rank_rows: topRankRows,
          thresholds: {
            max_island_rank: settings.max_island_rank,
            max_district_rank: settings.max_district_rank,
            min_maths_z_score: settings.min_maths_z_score,
            use_maths_z_score: settings.use_maths_z_score !== false,
          },
          saved_thresholds: {
            max_island_rank: baseSettings.max_island_rank,
            max_district_rank: baseSettings.max_district_rank,
            min_maths_z_score: baseSettings.min_maths_z_score,
          },
        });
      }

      function filterAndSortAnalyticsRows(uniqueRows, searchParams, overrides = {}) {
        const districtFilter = normalizeDistrict(overrides.district ?? (searchParams.get('district') || ''));
        const streamFilter = (overrides.stream ?? (searchParams.get('stream') || '')).trim();
        const gradeFilter = (overrides.grade ?? (searchParams.get('grade') || '')).trim().toUpperCase();
        const topOnly = overrides.top_rank !== undefined ? overrides.top_rank : searchParams.get('top_rank') === '1';
        const q = (overrides.q ?? (searchParams.get('q') || '')).trim().toLowerCase();
        const subjectFilter = (overrides.subject ?? (searchParams.get('subject') || '')).trim().toLowerCase();

        const rawMaxIr = overrides.max_ir ?? (searchParams.get('max_ir') || '').trim();
        const maxIr = rawMaxIr !== '' ? Number(rawMaxIr) : null;
        const rawMaxDr = overrides.max_dr ?? (searchParams.get('max_dr') || '').trim();
        const maxDr = rawMaxDr !== '' ? Number(rawMaxDr) : null;
        const rawMinZ = overrides.min_z ?? (searchParams.get('min_z') || '').trim();
        const minZ = rawMinZ !== '' ? Number(rawMinZ) : null;
        const sortBy = (overrides.sort ?? (searchParams.get('sort') || 'island_rank')).trim();

        const filtered = uniqueRows.filter((r) => {
          if (districtFilter && r.district !== districtFilter) return false;
          if (streamFilter && r.stream !== streamFilter) return false;
          if (gradeFilter) {
            if (gradeFilter === 'AB') {
              if (r.ict_grade !== 'A' && r.ict_grade !== 'B') return false;
            } else if (gradeFilter === 'ABSENT') {
              if (r.ict_grade !== 'Absent') return false;
            } else if (r.ict_grade !== gradeFilter) {
              return false;
            }
          }
          if (topOnly && !r.is_top_rank) return false;
          if (maxIr !== null && !Number.isNaN(maxIr) && maxIr >= 1) {
            if (r.island_rank === null || r.island_rank < 1 || r.island_rank > maxIr) return false;
          }
          if (maxDr !== null && !Number.isNaN(maxDr) && maxDr >= 1) {
            if (r.district_rank === null || r.district_rank < 1 || r.district_rank > maxDr) return false;
          }
          if (minZ !== null && !Number.isNaN(minZ)) {
            if (r.z_score === null || Number.isNaN(r.z_score) || r.z_score < minZ) return false;
          }
          if (subjectFilter) {
            const subHay = [r.subject_1, r.subject_2].filter(Boolean).join(' ').toLowerCase();
            if (!subHay.includes(subjectFilter)) return false;
          }
          if (q) {
            const hay = [r.name, r.nic, r.exam_index, r.district, r.stream, r.ict_grade, r.subject_1, r.subject_2]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const gradeOrder = { A: 1, B: 2, C: 3, S: 4, F: 5, Absent: 6 };
        filtered.sort((a, b) => {
          if (sortBy === 'district_rank') {
            const da = a.district_rank ?? 1e9;
            const db2 = b.district_rank ?? 1e9;
            if (da !== db2) return da - db2;
            const ia = a.island_rank ?? 1e9;
            const ib = b.island_rank ?? 1e9;
            if (ia !== ib) return ia - ib;
            return (b.z_score ?? -1e9) - (a.z_score ?? -1e9);
          }
          if (sortBy === 'z_score') {
            const za = a.z_score ?? -1e9;
            const zb = b.z_score ?? -1e9;
            if (za !== zb) return zb - za;
            return (a.island_rank ?? 1e9) - (b.island_rank ?? 1e9);
          }
          if (sortBy === 'name') {
            return String(a.name || '').localeCompare(String(b.name || ''));
          }
          if (sortBy === 'ict_grade') {
            const ga = gradeOrder[a.ict_grade] ?? 99;
            const gb = gradeOrder[b.ict_grade] ?? 99;
            if (ga !== gb) return ga - gb;
            return (a.island_rank ?? 1e9) - (b.island_rank ?? 1e9);
          }
          const ia = a.island_rank ?? 1e9;
          const ib = b.island_rank ?? 1e9;
          if (ia !== ib) return ia - ib;
          const da = a.district_rank ?? 1e9;
          const db2 = b.district_rank ?? 1e9;
          if (da !== db2) return da - db2;
          return (b.z_score ?? -1e9) - (a.z_score ?? -1e9);
        });

        return filtered;
      }

      if (pathname === '/api/admin/analytics/rows' && method === 'GET') {
        const baseSettings = await getSettings(pool);
        const settings = resolveAnalyticsThresholds(baseSettings, url.searchParams);
        const limit = Math.min(1000, Math.max(10, parseInt(url.searchParams.get('limit') || '200', 10) || 200));

        const { uniqueRows } = await loadDeduplicatedAnalyticsRows(pool, settings);
        const filtered = filterAndSortAnalyticsRows(uniqueRows, url.searchParams);

        return sendJSON(res, 200, {
          total: filtered.length,
          rows: filtered.slice(0, limit),
        });
      }

      if (pathname === '/api/admin/analytics/uploads' && method === 'DELETE') {
        await pool.query('DELETE FROM public.analytics_uploads');
        return sendJSON(res, 200, { ok: true });
      }

      const delUploadMatch = pathname.match(/^\/api\/admin\/analytics\/uploads\/(\d+)$/);
      if (delUploadMatch && method === 'DELETE') {
        const upId = Number(delUploadMatch[1]);
        const r = await pool.query('DELETE FROM public.analytics_uploads WHERE id = $1 RETURNING id', [upId]);
        if (r.rows.length === 0) return sendJSON(res, 404, { error: 'Upload not found' });
        return sendJSON(res, 200, { ok: true, deleted_id: upId });
      }

      if (pathname === '/api/admin/analytics/export' && method === 'GET') {
        const type = (url.searchParams.get('type') || 'ab').trim();
        const baseSettings = await getSettings(pool);
        const settings = resolveAnalyticsThresholds(baseSettings, url.searchParams);
        const { uniqueRows } = await loadDeduplicatedAnalyticsRows(pool, settings);

        let targetRows;
        let filename = 'ictfromabc_analytics_all.csv';
        if (type === 'filtered') {
          targetRows = filterAndSortAnalyticsRows(uniqueRows, url.searchParams);
          filename = 'ictfromabc_analytics_filtered.csv';
        } else if (type === 'ab') {
          targetRows = filterAndSortAnalyticsRows(uniqueRows, new URLSearchParams(), { grade: 'AB' });
          filename = 'ictfromabc_analytics_AB_results.csv';
        } else if (type === 'top_rank') {
          targetRows = filterAndSortAnalyticsRows(uniqueRows, new URLSearchParams(), { top_rank: true });
          filename = 'ictfromabc_analytics_top_rank.csv';
        } else {
          targetRows = filterAndSortAnalyticsRows(uniqueRows, new URLSearchParams());
        }

        return sendCSV(
          res,
          filename,
          ['Count', 'Name', 'Stream', 'NIC', 'Index', 'ICT Grade', 'Subject 1', 'Mark 1', 'Subject 2', 'Mark 2', 'Island Rank', 'District Rank', 'District', 'Z-Score', 'TOP RANK', 'Sheet'],
          targetRows.map((r, i) => [
            i + 1, r.name, r.stream, r.nic, r.exam_index, r.ict_grade,
            r.subject_1, r.mark_1, r.subject_2, r.mark_2,
            r.island_rank ?? '', r.district_rank ?? '', r.district, r.z_score ?? '',
            r.is_top_rank ? 'YES' : 'NO', r.sheet_name,
          ])
        );
      }

      if (pathname === '/api/admin/export' && method === 'GET') {
        const type = (url.searchParams.get('type') || 'master').trim();
        const stream = (url.searchParams.get('stream') || '').trim();
        const settings = await getSettings(pool);

        if (type === 'top_rank') {
          const rows = await computeTopRankRows(pool, settings, stream);
          return sendCSV(
            res,
            `ictfromabc_top_rank${stream ? '_' + stream : ''}.csv`,
            ['Count', 'Name', 'Stream', 'NIC', 'Index', 'ICT', 'Island Rank', 'District Rank', 'District', 'Z-Score', 'Subject 1', 'Mark 1', 'Subject 2', 'Mark 2'],
            rows.map((r) => [
              r.count, r.name, r.stream, r.nic, r.exam_index, r.ict_grade,
              r.island_rank ?? '', r.district_rank ?? '', r.district, r.z_score ?? '',
              r.subject_1, r.mark_1, r.subject_2, r.mark_2,
            ])
          );
        }

        if (type === 'operators') {
          const { rows } = await pool.query(
            `SELECT o.name, o.access_code, o.is_active, o.last_login_at,
                    STRING_AGG(b.batch_code, '; ' ORDER BY b.source_code, b.row_from) AS batches
             FROM public.operators o
             LEFT JOIN public.batches b ON b.assigned_operator_id = o.id
             GROUP BY o.id
             ORDER BY o.id ASC`
          );
          return sendCSV(
            res,
            'ictfromabc_operator_codes.csv',
            ['Operator Name', 'Access Code', 'Status', 'Last Login', 'Assigned Batches'],
            rows.map((r) => [
              r.name, r.access_code, r.is_active ? 'Active' : 'Paused', r.last_login_at || '', r.batches || '',
            ])
          );
        }

        if (type === 'stream' && ALLOWED_STREAMS.includes(stream)) {
          const { rows } = await pool.query(
            `SELECT row_id, batch_code, first_name, last_name, id_number, phone_number,
                    exam_index, ict_grade, subject_1, mark_1, subject_2, mark_2,
                    island_rank, district_rank, result_district, district, z_score, result_status, updated_by, updated_at
             FROM public.students
             WHERE stream = $1
             ORDER BY island_rank ASC NULLS LAST, district_rank ASC NULLS LAST, z_score DESC NULLS LAST`,
            [stream]
          );
          return sendCSV(
            res,
            `ictfromabc_results_${stream}.csv`,
            ['Count', 'Batch', 'Name', 'NIC', 'Phone', 'Index', 'ICT', 'Subject 1', 'Mark 1', 'Subject 2', 'Mark 2', 'Island Rank', 'District Rank', 'District', 'Z-Score', 'Status', 'Updated By', 'Updated At'],
            rows.map((r, i) => [
              i + 1, r.batch_code, getStudentFullName(r), r.id_number, r.phone_number,
              r.exam_index, r.ict_grade, r.subject_1, r.mark_1, r.subject_2, r.mark_2,
              r.island_rank ?? '', r.district_rank ?? '', r.result_district || r.district || '',
              r.z_score ?? '', r.result_status, r.updated_by || '', r.updated_at || '',
            ])
          );
        }

        const { rows } = await pool.query(
          'SELECT * FROM public.students ORDER BY source_code ASC, row_id ASC'
        );
        const headers = [
          'batch_code', 'source_code', 'id', 'first_name', 'last_name', 'id_number',
          'phone_number', 'whatsapp_number', 'telegram_number', 'district', 'school', 'created_at',
          'total_purchases', 'non_free_count', 'non_free_lesson_count',
          'online_count', 'online_lesson_count', 'bank_transfer_count', 'bank_transfer_lesson_count',
          'free_count', 'free_lesson_count', 'institute_count', 'institute_lesson_count',
          'result_status', 'stream', 'exam_index', 'ict_grade',
          'subject_1', 'mark_1', 'subject_2', 'mark_2',
          'island_rank', 'district_rank', 'result_district', 'z_score',
          'is_top_rank', 'notes', 'updated_by', 'updated_at',
        ];
        return sendCSV(
          res,
          'ictfromabc_master_with_results.csv',
          headers,
          rows.map((r) => [
            r.batch_code, r.source_code, r.student_id, r.first_name, r.last_name, r.id_number,
            r.phone_number, r.whatsapp_number, r.telegram_number, r.district, r.school, r.created_at,
            r.total_purchases, r.non_free_count, r.non_free_lesson_count,
            r.online_count, r.online_lesson_count, r.bank_transfer_count, r.bank_transfer_lesson_count,
            r.free_count, r.free_lesson_count, r.institute_count, r.institute_lesson_count,
            r.result_status, r.stream || '', r.exam_index || '', r.ict_grade || '',
            r.subject_1 || '', r.mark_1 || '', r.subject_2 || '', r.mark_2 || '',
            r.island_rank ?? '', r.district_rank ?? '', r.result_district || '', r.z_score ?? '',
            isTopRankRow(r, settings) ? 'YES' : 'NO', r.notes || '', r.updated_by || '', r.updated_at || '',
          ])
        );
      }

      return sendJSON(res, 404, { error: 'Admin endpoint not found' });
    }

    return sendJSON(res, 404, { error: 'API endpoint not found' });
  } catch (err) {
    console.error('[API ERR]', method, pathname, err);
    return sendJSON(res, 500, { error: err.message || 'Internal server error' });
  }
}
