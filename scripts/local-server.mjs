import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_CODE = (process.env.ADMIN_CODE || 'ADMIN-2025').trim().toUpperCase();
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DB_PATH = path.join(DATA_DIR, 'ictfromabc.db');
const MASTER_CSV_PATH = process.env.MASTER_CSV_PATH || path.resolve(__dirname, '..', 'master_combined.csv');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

const ALLOWED_STREAMS = ['Maths', 'Commerce', 'Arts', 'ET', 'BST'];
const ALLOWED_STATUSES = ['pending', 'completed', 'unreachable'];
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

// Map CSV header names -> DB column names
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

// --- RFC-4180 CSV parser ---
function parseCSV(text) {
  // Strip UTF-8 BOM if present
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

// --- Database setup ---
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS operators (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    access_code TEXT UNIQUE NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS batches (
    batch_code TEXT PRIMARY KEY,
    source_code TEXT NOT NULL,
    row_from INTEGER NOT NULL,
    row_to INTEGER NOT NULL,
    total_students INTEGER NOT NULL,
    assigned_operator_id INTEGER,
    FOREIGN KEY (assigned_operator_id) REFERENCES operators(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    row_id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_code TEXT NOT NULL,
    source_code TEXT NOT NULL,
    student_id TEXT,
    first_name TEXT,
    last_name TEXT,
    id_number TEXT,
    phone_number TEXT,
    whatsapp_number TEXT,
    telegram_number TEXT,
    district TEXT,
    school TEXT,
    created_at TEXT,
    total_purchases INTEGER DEFAULT 0,
    non_free_count INTEGER DEFAULT 0,
    non_free_lesson_count INTEGER DEFAULT 0,
    online_count INTEGER DEFAULT 0,
    online_lesson_count INTEGER DEFAULT 0,
    bank_transfer_count INTEGER DEFAULT 0,
    bank_transfer_lesson_count INTEGER DEFAULT 0,
    free_count INTEGER DEFAULT 0,
    free_lesson_count INTEGER DEFAULT 0,
    institute_count INTEGER DEFAULT 0,
    institute_lesson_count INTEGER DEFAULT 0,
    stream TEXT,
    exam_index TEXT,
    ict_grade TEXT,
    subject_1 TEXT,
    mark_1 TEXT,
    subject_2 TEXT,
    mark_2 TEXT,
    island_rank INTEGER,
    district_rank INTEGER,
    result_district TEXT,
    z_score REAL,
    result_status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    updated_by TEXT,
    updated_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_students_batch ON students(batch_code);
  CREATE INDEX IF NOT EXISTS idx_students_source ON students(source_code);
  CREATE INDEX IF NOT EXISTS idx_students_exam_index ON students(exam_index);
  CREATE INDEX IF NOT EXISTS idx_students_id_number ON students(id_number);
  CREATE INDEX IF NOT EXISTS idx_students_status ON students(result_status);
  CREATE INDEX IF NOT EXISTS idx_students_stream ON students(stream);

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    operator_id INTEGER,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function importStudentsFromCSVText(csvText) {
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

  const activeOps = db.prepare('SELECT id FROM operators WHERE is_active = 1 ORDER BY id ASC').all();
  const operatorIds = activeOps.map((o) => Number(o.id));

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

  const insertBatch = db.prepare(
    'INSERT INTO batches (batch_code, source_code, row_from, row_to, total_students, assigned_operator_id) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insertStudent = db.prepare(`
    INSERT INTO students (
      batch_code, source_code, student_id, first_name, last_name, id_number,
      phone_number, whatsapp_number, telegram_number, district, school, created_at,
      total_purchases, non_free_count, non_free_lesson_count, online_count, online_lesson_count,
      bank_transfer_count, bank_transfer_lesson_count, free_count, free_lesson_count,
      institute_count, institute_lesson_count, result_status
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, 'pending'
    )
  `);

  const sortedSources = Array.from(bySource.keys()).sort();
  let batchCounter = 0;
  let totalInserted = 0;

  db.exec('BEGIN;');
  try {
    for (const src of sortedSources) {
      const rows = bySource.get(src);
      for (let start = 0; start < rows.length; start += 100) {
        const chunk = rows.slice(start, start + 100);
        const rowFrom = start + 1;
        const rowTo = start + chunk.length;
        const batchCode = `${rowFrom}-${rowTo}.${src}`;
        const assignedOpId =
          operatorIds.length > 0 ? operatorIds[batchCounter % operatorIds.length] : null;
        batchCounter++;

        insertBatch.run(batchCode, src, rowFrom, rowTo, chunk.length, assignedOpId);

        for (const r of chunk) {
          insertStudent.run(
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
            getVal(r, 'institute_lesson_count')
          );
          totalInserted++;
        }
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return { imported_students: totalInserted, imported_batches: batchCounter };
}

function seedDatabaseIfNeeded() {
  const now = new Date().toISOString();

  // 1. Always ensure default settings exist
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  insertSetting.run('visible_columns', JSON.stringify(DEFAULT_VISIBLE_COLUMNS));
  insertSetting.run('max_island_rank', '100');
  insertSetting.run('max_district_rank', '10');
  insertSetting.run('min_maths_z_score', '2.5');

  // 2. Always ensure 35 default operators exist on a fresh database
  const existingOps = db.prepare('SELECT COUNT(*) AS cnt FROM operators').get().cnt;
  if (existingOps === 0) {
    const insertOp = db.prepare(
      'INSERT INTO operators (name, access_code, is_active, created_at) VALUES (?, ?, 1, ?)'
    );
    db.exec('BEGIN;');
    try {
      for (let i = 1; i <= 35; i++) {
        const num = String(i).padStart(2, '0');
        insertOp.run(`Operator ${num}`, `ABC-${1000 + i}`, now);
      }
      db.exec('COMMIT;');
      console.log('[DB] Seeded 35 default operators (ABC-1001 .. ABC-1035).');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  // 3. Seed students from local master_combined.csv when present
  const existingStudents = db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;
  if (existingStudents > 0) {
    console.log(`[DB] Loaded existing database with ${existingStudents} students.`);
    return;
  }

  if (!fs.existsSync(MASTER_CSV_PATH)) {
    console.log(
      `[DB] Fresh deploy: 0 students loaded (no CSV at ${MASTER_CSV_PATH}). Import master_combined.csv via Admin → Batches.`
    );
    return;
  }

  console.log(`[DB] Seeding database from ${MASTER_CSV_PATH}...`);
  const t0 = Date.now();
  const csvText = fs.readFileSync(MASTER_CSV_PATH, 'utf8');
  const { imported_students, imported_batches } = importStudentsFromCSVText(csvText);
  console.log(
    `[DB] Seeded ${imported_students} students and ${imported_batches} batches in ${Date.now() - t0}ms.`
  );
}

seedDatabaseIfNeeded();

// --- Settings & Top Rank helpers ---
function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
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

function isTopRankRow(row, settings) {
  if (!row || row.result_status !== 'completed') return false;
  const maxI = settings.max_island_rank;
  const maxD = settings.max_district_rank;
  const minZ = settings.min_maths_z_score;
  const okI =
    row.island_rank !== null &&
    row.island_rank !== undefined &&
    row.island_rank !== '' &&
    Number(row.island_rank) >= 1 &&
    Number(row.island_rank) <= maxI;
  const okD =
    row.district_rank !== null &&
    row.district_rank !== undefined &&
    row.district_rank !== '' &&
    Number(row.district_rank) >= 1 &&
    Number(row.district_rank) <= maxD;
  const okZ =
    row.stream === 'Maths' &&
    row.z_score !== null &&
    row.z_score !== undefined &&
    row.z_score !== '' &&
    Number(row.z_score) >= minZ;
  return Boolean(okI || okD || okZ);
}

function getStudentFullName(row) {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
}

function computeTopRankRows(settings, streamFilter = '', query = '') {
  const candidates = db
    .prepare(
      `SELECT row_id, batch_code, source_code, first_name, last_name, id_number, phone_number,
              district, stream, exam_index, ict_grade, subject_1, mark_1, subject_2, mark_2,
              island_rank, district_rank, result_district, z_score, result_status, updated_by, updated_at
       FROM students
       WHERE result_status = 'completed'
         AND (
           (island_rank IS NOT NULL AND island_rank >= 1 AND island_rank <= ?)
           OR (district_rank IS NOT NULL AND district_rank >= 1 AND district_rank <= ?)
           OR (stream = 'Maths' AND z_score IS NOT NULL AND z_score >= ?)
         )`
    )
    .all(settings.max_island_rank, settings.max_district_rank, settings.min_maths_z_score);

  // Deduplicate by non-empty exam_index (keep best rank/z-score order)
  const streamOrder = { Maths: 1, Commerce: 2, Arts: 3, ET: 4, BST: 5 };
  const cmp = (a, b) => {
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
  };

  candidates.sort(cmp);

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
      row_id: r.row_id,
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

// --- HTTP helpers ---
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

function getSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.ict_session;
  if (!token) return null;
  const sess = db
    .prepare(
      `SELECT s.token, s.role, s.operator_id, s.expires_at,
              o.name AS operator_name, o.access_code AS operator_code, o.is_active AS operator_active
       FROM sessions s
       LEFT JOIN operators o ON o.id = s.operator_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!sess) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  if (sess.role === 'operator' && !sess.operator_active) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return sess;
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
  for (const r of rows) {
    lines.push(r.map(escapeCSV).join(','));
  }
  const body = '\ufeff' + lines.join('\r\n');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readRawBody(req, maxBytes = 20 * 1024 * 1024) {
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
  if (Number.isNaN(n)) return null;
  return n;
}

function sanitizeNullableFloat(v) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = parseFloat(String(v).trim());
  if (Number.isNaN(n)) return null;
  return n;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  // Prevent path traversal
  const safePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    const fallback = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback).pipe(res);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(safePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
  });
  fs.createReadStream(safePath).pipe(res);
}

// --- Filter student row strictly by visible_columns for operators ---
function shapeStudentForOperator(row, settings) {
  const out = {
    row_id: row.row_id,
    batch_code: row.batch_code,
  };
  for (const col of settings.visible_columns) {
    out[col] = row[col] ?? '';
  }
  // Always include result fields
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

// --- Router ---
async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // --- AUTH ---
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBodyJSON(req);
      const role = body.role === 'admin' ? 'admin' : 'operator';
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) {
        return sendJSON(res, 400, { error: 'Please enter your access code.' });
      }

      const now = new Date();
      const expires = new Date(now.getTime() + (body.remember ? 30 : 1) * 24 * 60 * 60 * 1000);
      const token = crypto.randomBytes(24).toString('hex');

      if (role === 'admin') {
        if (code !== ADMIN_CODE) {
          return sendJSON(res, 401, { error: 'Invalid admin access code.' });
        }
        db.prepare(
          'INSERT INTO sessions (token, role, operator_id, created_at, expires_at) VALUES (?, ?, NULL, ?, ?)'
        ).run(token, 'admin', now.toISOString(), expires.toISOString());

        const settings = getSettings();
        return sendJSON(
          res,
          200,
          { role: 'admin', operator: null, settings },
          {
            'Set-Cookie': `ict_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${
              (body.remember ? 30 : 1) * 86400
            }`,
          }
        );
      }

      // Operator login
      const op = db
        .prepare('SELECT id, name, access_code, is_active FROM operators WHERE UPPER(access_code) = ?')
        .get(code);
      if (!op) {
        return sendJSON(res, 401, { error: 'Access code not found. Please check with your admin.' });
      }
      if (!op.is_active) {
        return sendJSON(res, 403, { error: 'This access code has been paused by an admin.' });
      }

      db.prepare('UPDATE operators SET last_login_at = ? WHERE id = ?').run(now.toISOString(), op.id);
      db.prepare(
        'INSERT INTO sessions (token, role, operator_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
      ).run(token, 'operator', op.id, now.toISOString(), expires.toISOString());

      const settings = getSettings();
      return sendJSON(
        res,
        200,
        {
          role: 'operator',
          operator: { id: op.id, name: op.name, access_code: op.access_code },
          visible_columns: settings.visible_columns,
          thresholds: {
            max_island_rank: settings.max_island_rank,
            max_district_rank: settings.max_district_rank,
            min_maths_z_score: settings.min_maths_z_score,
          },
        },
        {
          'Set-Cookie': `ict_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${
            (body.remember ? 30 : 1) * 86400
          }`,
        }
      );
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies.ict_session) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(cookies.ict_session);
      }
      return sendJSON(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': 'ict_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }
      );
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const sess = getSession(req);
      if (!sess) return sendJSON(res, 401, { error: 'Not authenticated' });
      const settings = getSettings();
      return sendJSON(res, 200, {
        role: sess.role,
        operator:
          sess.role === 'operator'
            ? { id: sess.operator_id, name: sess.operator_name, access_code: sess.operator_code }
            : null,
        visible_columns: settings.visible_columns,
        thresholds: {
          max_island_rank: settings.max_island_rank,
          max_district_rank: settings.max_district_rank,
          min_maths_z_score: settings.min_maths_z_score,
        },
      });
    }

    // --- All other /api/* require auth ---
    if (pathname.startsWith('/api/')) {
      const sess = getSession(req);
      if (!sess) return sendJSON(res, 401, { error: 'Authentication required' });

      // Live duplicate index check (operator or admin)
      if (pathname === '/api/check-index' && method === 'GET') {
        const idx = (url.searchParams.get('exam_index') || '').trim();
        const excludeRowId = Number(url.searchParams.get('exclude_row_id') || 0);
        if (!idx) return sendJSON(res, 200, { duplicate: false, matches: [] });
        const matches = db
          .prepare(
            `SELECT row_id, batch_code, first_name, last_name, stream, result_status
             FROM students
             WHERE UPPER(TRIM(exam_index)) = UPPER(?) AND row_id != ?
             LIMIT 5`
          )
          .all(idx, excludeRowId);
        return sendJSON(res, 200, {
          duplicate: matches.length > 0,
          matches: matches.map((m) => ({
            row_id: m.row_id,
            batch_code: m.batch_code,
            name: getStudentFullName(m),
            stream: m.stream || '',
            result_status: m.result_status,
          })),
        });
      }

      // --- OPERATOR ENDPOINTS ---
      if (pathname === '/api/operator/batches' && method === 'GET') {
        const where = sess.role === 'admin' ? '' : 'WHERE b.assigned_operator_id = ?';
        const params = sess.role === 'admin' ? [] : [sess.operator_id];
        const rows = db
          .prepare(
            `SELECT b.batch_code, b.source_code, b.row_from, b.row_to, b.total_students,
                    SUM(CASE WHEN s.result_status = 'completed' THEN 1 ELSE 0 END) AS completed,
                    SUM(CASE WHEN s.result_status = 'pending' THEN 1 ELSE 0 END) AS pending,
                    SUM(CASE WHEN s.result_status = 'unreachable' THEN 1 ELSE 0 END) AS unreachable
             FROM batches b
             LEFT JOIN students s ON s.batch_code = b.batch_code
             ${where}
             GROUP BY b.batch_code
             ORDER BY b.source_code ASC, b.row_from ASC`
          )
          .all(...params);
        return sendJSON(res, 200, { batches: rows });
      }

      if (pathname === '/api/operator/students' && method === 'GET') {
        const settings = getSettings();
        const batch = (url.searchParams.get('batch') || '').trim();
        const status = (url.searchParams.get('status') || '').trim().toLowerCase();
        const q = (url.searchParams.get('q') || '').trim();
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
        const limit = Math.min(200, Math.max(10, parseInt(url.searchParams.get('limit') || '100', 10) || 100));
        const offset = (page - 1) * limit;

        const clauses = [];
        const params = [];

        if (sess.role !== 'admin') {
          clauses.push(
            'batch_code IN (SELECT batch_code FROM batches WHERE assigned_operator_id = ?)'
          );
          params.push(sess.operator_id);
        }

        if (batch && batch !== 'ALL') {
          clauses.push('batch_code = ?');
          params.push(batch);
        }

        if (status === 'pending' || status === 'completed' || status === 'unreachable') {
          clauses.push('result_status = ?');
          params.push(status);
        } else if (status === 'top_rank') {
          clauses.push(
            `(result_status = 'completed' AND (
              (island_rank IS NOT NULL AND island_rank >= 1 AND island_rank <= ?)
              OR (district_rank IS NOT NULL AND district_rank >= 1 AND district_rank <= ?)
              OR (stream = 'Maths' AND z_score IS NOT NULL AND z_score >= ?)
            ))`
          );
          params.push(settings.max_island_rank, settings.max_district_rank, settings.min_maths_z_score);
        }

        if (q) {
          const like = `%${q}%`;
          // Search across allowed visible fields + exam_index so hidden columns cannot be probed
          const searchable = ['exam_index', 'result_district'];
          for (const col of settings.visible_columns) {
            if (ALL_STUDENT_COLUMNS.includes(col)) searchable.push(col);
          }
          const parts = searchable.map((c) => `COALESCE(${c}, '') LIKE ?`);
          clauses.push(`(${parts.join(' OR ')})`);
          for (let i = 0; i < searchable.length; i++) params.push(like);
        }

        const whereSQL = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const total = db
          .prepare(`SELECT COUNT(*) AS cnt FROM students ${whereSQL}`)
          .get(...params).cnt;

        const rows = db
          .prepare(
            `SELECT * FROM students ${whereSQL} ORDER BY source_code ASC, row_id ASC LIMIT ? OFFSET ?`
          )
          .all(...params, limit, offset);

        const shaped = rows.map((r) => shapeStudentForOperator(r, settings));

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
          students: shaped,
        });
      }

      const resultMatch = pathname.match(/^\/api\/operator\/students\/(\d+)\/result$/);
      if (resultMatch && method === 'PUT') {
        const rowId = Number(resultMatch[1]);
        const student = db.prepare('SELECT * FROM students WHERE row_id = ?').get(rowId);
        if (!student) return sendJSON(res, 404, { error: 'Student not found' });

        if (sess.role !== 'admin') {
          const allowed = db
            .prepare('SELECT batch_code FROM batches WHERE batch_code = ? AND assigned_operator_id = ?')
            .get(student.batch_code, sess.operator_id);
          if (!allowed) return sendJSON(res, 403, { error: 'You are not assigned to this batch.' });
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

        if (status === 'completed') {
          if (!ALLOWED_STREAMS.includes(stream)) {
            return sendJSON(res, 400, {
              error: 'Please select a valid stream (Maths, Commerce, Arts, ET, or BST).',
            });
          }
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

        db.prepare(
          `UPDATE students SET
            stream = ?, exam_index = ?, ict_grade = ?,
            subject_1 = ?, mark_1 = ?, subject_2 = ?, mark_2 = ?,
            island_rank = ?, district_rank = ?, result_district = ?,
            z_score = ?, result_status = ?, notes = ?,
            updated_by = ?, updated_at = ?
           WHERE row_id = ?`
        ).run(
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
          rowId
        );

        let dupMatches = [];
        if (examIndex) {
          dupMatches = db
            .prepare(
              `SELECT row_id, batch_code, first_name, last_name, stream
               FROM students
               WHERE UPPER(TRIM(exam_index)) = UPPER(?) AND row_id != ?
               LIMIT 5`
            )
            .all(examIndex, rowId);
        }

        const settings = getSettings();
        const updated = db.prepare('SELECT * FROM students WHERE row_id = ?').get(rowId);

        return sendJSON(res, 200, {
          student: shapeStudentForOperator(updated, settings),
          duplicate_index_warning: dupMatches.length > 0,
          duplicate_matches: dupMatches.map((m) => ({
            row_id: m.row_id,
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
          const settings = getSettings();
          const totals = db
            .prepare(
              `SELECT COUNT(*) AS total_students,
                      SUM(CASE WHEN result_status = 'completed' THEN 1 ELSE 0 END) AS completed,
                      SUM(CASE WHEN result_status = 'pending' THEN 1 ELSE 0 END) AS pending,
                      SUM(CASE WHEN result_status = 'unreachable' THEN 1 ELSE 0 END) AS unreachable
               FROM students`
            )
            .get();

          const topRankRows = computeTopRankRows(settings);
          const topRankByStream = {};
          for (const st of ALLOWED_STREAMS) topRankByStream[st] = 0;
          for (const r of topRankRows) {
            if (topRankByStream[r.stream] !== undefined) topRankByStream[r.stream]++;
          }

          // Duplicate exam_index across all rows
          const dupIndexGroups = db
            .prepare(
              `SELECT UPPER(TRIM(exam_index)) AS idx_key, COUNT(*) AS cnt
               FROM students
               WHERE exam_index IS NOT NULL AND TRIM(exam_index) != ''
               GROUP BY idx_key
               HAVING cnt > 1`
            )
            .all();
          const dupIndexSet = new Set(dupIndexGroups.map((g) => g.idx_key));

          // Duplicate non-empty id_number across rows with entered results OR overall
          const dupNicGroups = db
            .prepare(
              `SELECT UPPER(TRIM(id_number)) AS nic_key, COUNT(*) AS cnt
               FROM students
               WHERE id_number IS NOT NULL AND TRIM(id_number) != ''
               GROUP BY nic_key
               HAVING cnt > 1`
            )
            .all();
          const dupNicSet = new Set(dupNicGroups.map((g) => g.nic_key));

          // Stream QA breakdown matching Excel SETTINGS sheet
          const streamStats = [];
          let sumStudents = 0,
            sumTopRank = 0,
            sumDupIdx = 0,
            sumDupNic = 0,
            sumIncomplete = 0;

          const enteredRows = db
            .prepare(
              `SELECT row_id, batch_code, first_name, last_name, id_number, stream, exam_index,
                      ict_grade, island_rank, district_rank, z_score, result_status
               FROM students
               WHERE result_status = 'completed' OR (stream IS NOT NULL AND TRIM(stream) != '')`
            )
            .all();

          const dupIndexList = [];
          const dupNicList = [];
          const incompleteList = [];

          for (const st of ALLOWED_STREAMS) {
            const sRows = enteredRows.filter((r) => r.stream === st);
            const dupI = sRows.filter(
              (r) => r.exam_index && dupIndexSet.has(r.exam_index.trim().toUpperCase())
            );
            const dupN = sRows.filter(
              (r) => r.id_number && dupNicSet.has(r.id_number.trim().toUpperCase())
            );
            const inc = sRows.filter(
              (r) =>
                !r.id_number?.trim() ||
                !r.exam_index?.trim() ||
                !r.ict_grade?.trim()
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
                  row_id: r.row_id,
                  batch_code: r.batch_code,
                  name: getStudentFullName(r),
                  stream: st,
                  exam_index: r.exam_index,
                  nic: r.id_number || '',
                });
              }
            }
            for (const r of dupN) {
              if (dupNicList.length < 100) {
                dupNicList.push({
                  row_id: r.row_id,
                  batch_code: r.batch_code,
                  name: getStudentFullName(r),
                  stream: st,
                  exam_index: r.exam_index || '',
                  nic: r.id_number,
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
                  row_id: r.row_id,
                  batch_code: r.batch_code,
                  name: getStudentFullName(r),
                  stream: st,
                  missing,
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
          const where = source ? 'WHERE b.source_code = ?' : '';
          const params = source ? [source] : [];
          const rows = db
            .prepare(
              `SELECT b.batch_code, b.source_code, b.row_from, b.row_to, b.total_students,
                      b.assigned_operator_id, o.name AS operator_name, o.access_code AS operator_code,
                      SUM(CASE WHEN s.result_status = 'completed' THEN 1 ELSE 0 END) AS completed,
                      SUM(CASE WHEN s.result_status = 'pending' THEN 1 ELSE 0 END) AS pending,
                      SUM(CASE WHEN s.result_status = 'unreachable' THEN 1 ELSE 0 END) AS unreachable
               FROM batches b
               LEFT JOIN operators o ON o.id = b.assigned_operator_id
               LEFT JOIN students s ON s.batch_code = b.batch_code
               ${where}
               GROUP BY b.batch_code
               ORDER BY b.source_code ASC, b.row_from ASC`
            )
            .all(...params);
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
          const batch = db.prepare('SELECT batch_code FROM batches WHERE batch_code = ?').get(batchCode);
          if (!batch) return sendJSON(res, 404, { error: 'Batch not found' });
          if (opId !== null) {
            const op = db.prepare('SELECT id FROM operators WHERE id = ?').get(opId);
            if (!op) return sendJSON(res, 404, { error: 'Operator not found' });
          }
          db.prepare('UPDATE batches SET assigned_operator_id = ? WHERE batch_code = ?').run(
            opId,
            batchCode
          );
          return sendJSON(res, 200, { ok: true, batch_code: batchCode, assigned_operator_id: opId });
        }

        if (pathname === '/api/admin/import-csv' && method === 'POST') {
          const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;
          if (existingCount > 0) {
            return sendJSON(res, 409, {
              error: `Database already contains ${existingCount} students. Import is only allowed on an empty database to prevent duplicate records.`,
            });
          }
          const raw = await readRawBody(req, 20 * 1024 * 1024);
          let csvText = raw;
          const ct = req.headers['content-type'] || '';
          if (ct.includes('application/json')) {
            const parsed = JSON.parse(raw || '{}');
            csvText = String(parsed.csv || '');
          }
          if (!csvText.trim()) {
            return sendJSON(res, 400, { error: 'CSV content is empty.' });
          }
          const result = importStudentsFromCSVText(csvText);
          return sendJSON(res, 200, result);
        }

        if (pathname === '/api/admin/batches/auto-assign' && method === 'POST') {
          const activeOps = db
            .prepare('SELECT id FROM operators WHERE is_active = 1 ORDER BY id ASC')
            .all();
          if (activeOps.length === 0) {
            return sendJSON(res, 400, { error: 'No active operators available.' });
          }
          const unassigned = db
            .prepare(
              'SELECT batch_code FROM batches WHERE assigned_operator_id IS NULL ORDER BY source_code ASC, row_from ASC'
            )
            .all();
          if (unassigned.length === 0) {
            return sendJSON(res, 200, { assigned_count: 0 });
          }
          // Count current load per active operator
          const loads = new Map(activeOps.map((o) => [o.id, 0]));
          const existing = db
            .prepare(
              'SELECT assigned_operator_id, COUNT(*) AS cnt FROM batches WHERE assigned_operator_id IS NOT NULL GROUP BY assigned_operator_id'
            )
            .all();
          for (const e of existing) {
            if (loads.has(e.assigned_operator_id)) loads.set(e.assigned_operator_id, e.cnt);
          }

          const updateStmt = db.prepare('UPDATE batches SET assigned_operator_id = ? WHERE batch_code = ?');
          db.exec('BEGIN;');
          try {
            for (const b of unassigned) {
              // Pick operator with lowest load
              let bestId = activeOps[0].id;
              let bestLoad = loads.get(bestId);
              for (const o of activeOps) {
                const l = loads.get(o.id);
                if (l < bestLoad) {
                  bestLoad = l;
                  bestId = o.id;
                }
              }
              updateStmt.run(bestId, b.batch_code);
              loads.set(bestId, bestLoad + 1);
            }
            db.exec('COMMIT;');
          } catch (err) {
            db.exec('ROLLBACK;');
            throw err;
          }
          return sendJSON(res, 200, { assigned_count: unassigned.length });
        }

        if (pathname === '/api/admin/settings' && method === 'GET') {
          return sendJSON(res, 200, {
            ...getSettings(),
            all_columns: ALL_STUDENT_COLUMNS,
          });
        }

        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const body = await readBodyJSON(req);
          const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

          if (Array.isArray(body.visible_columns)) {
            const clean = body.visible_columns.filter((c) => ALL_STUDENT_COLUMNS.includes(c));
            upsert.run('visible_columns', JSON.stringify(clean));
          }
          if (body.max_island_rank !== undefined) {
            const v = Math.max(1, parseInt(body.max_island_rank, 10) || 100);
            upsert.run('max_island_rank', String(v));
          }
          if (body.max_district_rank !== undefined) {
            const v = Math.max(1, parseInt(body.max_district_rank, 10) || 10);
            upsert.run('max_district_rank', String(v));
          }
          if (body.min_maths_z_score !== undefined) {
            const v = parseFloat(body.min_maths_z_score);
            upsert.run('min_maths_z_score', String(Number.isNaN(v) ? 2.5 : v));
          }

          return sendJSON(res, 200, {
            ...getSettings(),
            all_columns: ALL_STUDENT_COLUMNS,
          });
        }

        if (pathname === '/api/admin/top-rank' && method === 'GET') {
          const settings = getSettings();
          const stream = (url.searchParams.get('stream') || '').trim();
          const q = (url.searchParams.get('q') || '').trim();
          const rows = computeTopRankRows(settings, stream, q);
          return sendJSON(res, 200, {
            thresholds: {
              max_island_rank: settings.max_island_rank,
              max_district_rank: settings.max_district_rank,
              min_maths_z_score: settings.min_maths_z_score,
            },
            total: rows.length,
            rows,
          });
        }

        if (pathname === '/api/admin/operators' && method === 'GET') {
          const rows = db
            .prepare(
              `SELECT o.id, o.name, o.access_code, o.is_active, o.last_login_at, o.created_at,
                      (SELECT COUNT(*) FROM batches b WHERE b.assigned_operator_id = o.id) AS assigned_batches,
                      (SELECT COUNT(*) FROM students s
                        JOIN batches b2 ON b2.batch_code = s.batch_code
                        WHERE b2.assigned_operator_id = o.id) AS total_students,
                      (SELECT COUNT(*) FROM students s
                        JOIN batches b2 ON b2.batch_code = s.batch_code
                        WHERE b2.assigned_operator_id = o.id AND s.result_status = 'completed') AS completed_students,
                      (SELECT COUNT(*) FROM students s
                        JOIN batches b2 ON b2.batch_code = s.batch_code
                        WHERE b2.assigned_operator_id = o.id AND s.result_status = 'unreachable') AS unreachable_students
               FROM operators o
               ORDER BY o.id ASC`
            )
            .all();
          return sendJSON(res, 200, { operators: rows });
        }

        if (pathname === '/api/admin/operators' && method === 'POST') {
          const body = await readBodyJSON(req);
          const name = String(body.name || '').trim();
          if (!name) return sendJSON(res, 400, { error: 'Operator name is required.' });
          let code = String(body.access_code || '').trim().toUpperCase();
          if (!code) {
            do {
              code = generateAccessCode();
            } while (db.prepare('SELECT id FROM operators WHERE UPPER(access_code) = ?').get(code));
          } else if (db.prepare('SELECT id FROM operators WHERE UPPER(access_code) = ?').get(code)) {
            return sendJSON(res, 409, { error: 'That access code is already in use.' });
          }

          const now = new Date().toISOString();
          const info = db
            .prepare('INSERT INTO operators (name, access_code, is_active, created_at) VALUES (?, ?, 1, ?)')
            .run(name, code, now);
          const op = db.prepare('SELECT * FROM operators WHERE id = ?').get(Number(info.lastInsertRowid));
          return sendJSON(res, 201, { operator: op });
        }

        const opMatch = pathname.match(/^\/api\/admin\/operators\/(\d+)$/);
        if (opMatch && method === 'PUT') {
          const opId = Number(opMatch[1]);
          const op = db.prepare('SELECT * FROM operators WHERE id = ?').get(opId);
          if (!op) return sendJSON(res, 404, { error: 'Operator not found' });
          const body = await readBodyJSON(req);

          const nextName = body.name !== undefined ? String(body.name).trim() || op.name : op.name;
          const nextActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : op.is_active;
          let nextCode = op.access_code;
          if (body.regenerate_code) {
            do {
              nextCode = generateAccessCode();
            } while (db.prepare('SELECT id FROM operators WHERE UPPER(access_code) = ?').get(nextCode));
          } else if (body.access_code) {
            const candidate = String(body.access_code).trim().toUpperCase();
            const existing = db
              .prepare('SELECT id FROM operators WHERE UPPER(access_code) = ? AND id != ?')
              .get(candidate, opId);
            if (existing) return sendJSON(res, 409, { error: 'Access code already in use.' });
            nextCode = candidate;
          }

          db.prepare('UPDATE operators SET name = ?, access_code = ?, is_active = ? WHERE id = ?').run(
            nextName,
            nextCode,
            nextActive,
            opId
          );

          // Revoke sessions if paused or code regenerated
          if (!nextActive || nextCode !== op.access_code) {
            db.prepare('DELETE FROM sessions WHERE operator_id = ?').run(opId);
          }

          const updated = db.prepare('SELECT * FROM operators WHERE id = ?').get(opId);
          return sendJSON(res, 200, { operator: updated });
        }

        if (pathname === '/api/admin/export' && method === 'GET') {
          const type = (url.searchParams.get('type') || 'master').trim();
          const stream = (url.searchParams.get('stream') || '').trim();
          const settings = getSettings();

          if (type === 'top_rank') {
            const rows = computeTopRankRows(settings, stream);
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
            const rows = db
              .prepare(
                `SELECT o.name, o.access_code, o.is_active, o.last_login_at,
                        GROUP_CONCAT(b.batch_code, '; ') AS batches
                 FROM operators o
                 LEFT JOIN batches b ON b.assigned_operator_id = o.id
                 GROUP BY o.id
                 ORDER BY o.id ASC`
              )
              .all();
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
            const rows = db
              .prepare(
                `SELECT row_id, batch_code, first_name, last_name, id_number, phone_number,
                        exam_index, ict_grade, subject_1, mark_1, subject_2, mark_2,
                        island_rank, district_rank, result_district, district, z_score, result_status, updated_by, updated_at
                 FROM students WHERE stream = ? ORDER BY island_rank ASC, district_rank ASC, z_score DESC`
              )
              .all(stream);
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

          // Full master export with results
          const rows = db
            .prepare('SELECT * FROM students ORDER BY source_code ASC, row_id ASC')
            .all();
          const headers = [
            'batch_code', 'source_code', 'id', 'first_name', 'last_name', 'id_number',
            'phone_number', 'whatsapp_number', 'telegram_number', 'district', 'school', 'created_at',
            'total_purchases', 'non_free_count', 'free_count',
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
              r.total_purchases, r.non_free_count, r.free_count,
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
    }

    // --- Static frontend ---
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error('[ERR]', method, pathname, err);
    return sendJSON(res, 500, { error: err.message || 'Internal server error' });
  }
}

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  ictfromabc A/L Results Portal running at:`);
  console.log(`  → http://localhost:${PORT}`);
  console.log(`  → Default Admin Code: ${ADMIN_CODE}`);
  console.log(`  → Sample Operator Codes: ABC-1001 .. ABC-1035\n`);
});
