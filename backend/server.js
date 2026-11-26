// Backend: Express + Supabase (Postgres, Storage, Auth)
require('dotenv').config();
const express = require('express'), cors = require('cors'), multer = require('multer');
const path = require('path'), crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ADMIN_KEY = 'admin123', PORT = 4000 } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('SUPABASE_URL dan SUPABASE_SERVICE_KEY belum diisi di file .env (lihat .env.example).');
  process.exit(1);
}
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const BUCKET = 'soal';
const TYPES = ['pg', 'pg_kompleks', 'benar_salah'], L = ['A', 'B', 'C', 'D'], SUBJECTS = ['matematika', 'bahasa-indonesia'];
const subj = (s) => (SUBJECTS.includes(s) ? s : 'matematika');
const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const byPos = (a, b) => (a.position || 0) - (b.position || 0) || String(a.created_at).localeCompare(String(b.created_at));

// ---------- Pemetaan baris database -> JSON ----------
const toApi = (r, ind = new Map()) => ({ id: r.id, subject: r.subject, setId: r.set_id || '', position: r.position || 0,
  type: r.type || 'pg', access: r.access || 'free', indicatorId: r.indicator_id || '', indicator: ind.get(r.indicator_id) || '',
  text: r.text, image: r.image || '', options: r.options, answer: r.answer || '', answers: r.answers || [], statements: r.statements || [],
  explanation: r.explanation || '', explanationImage: r.explanation_image || '' });
// Soal premium untuk pengguna gratis: isinya TIDAK dikirim sama sekali (bukan sekadar disembunyikan di aplikasi)
const lockedStub = (r) => ({ id: r.id, subject: r.subject, setId: r.set_id || '', position: r.position || 0, type: r.type || 'pg', access: 'premium',
  locked: true, indicator: '', text: '', image: '', options: { A: '', B: '', C: '', D: '' }, answer: '', answers: [], statements: [], explanation: '', explanationImage: '' });
const toSet = (r) => ({ id: r.id, subject: r.subject, title: r.title, position: r.position || 0, access: r.access || 'free', targetCount: r.target_count || 30, published: !!r.published });
const toLesson = (r) => ({ id: r.id, subject: r.subject, title: r.title, position: r.position || 0, indicatorId: r.indicator_id || '', published: !!r.published, blocks: r.blocks || [], updatedAt: r.updated_at || r.created_at });
const toGuided = (r) => ({ id: r.id, subject: r.subject, title: r.title, position: r.position || 0, indicatorId: r.indicator_id || '', published: !!r.published,
  problemText: r.problem_text || '', problemImage: r.problem_image || '', steps: r.steps || [], kind: r.kind || 'terpandu',
  explanation: r.explanation || '', explanationImage: r.explanation_image || '', maxAttempts: r.max_attempts || 2, updatedAt: r.updated_at || r.created_at });
const toTryout = (r, n = 0) => ({ id: r.id, subject: r.subject, title: r.title, position: r.position || 0, durationMinutes: r.duration_minutes || 60,
  published: !!r.published, questionIds: r.question_ids || [], sessionCount: n, updatedAt: r.updated_at || r.created_at });
const toInd = (r) => ({ id: r.id, subject: r.subject, name: r.name });

const clean = (b) => {
  const type = TYPES.includes(b.type) ? b.type : 'pg', o = b.options || {};
  return {
    subject: subj(b.subject), type, access: b.access === 'premium' ? 'premium' : 'free',
    set_id: b.setId ? String(b.setId) : null, position: Math.max(0, int(b.position, 0)), indicator_id: b.indicatorId ? String(b.indicatorId) : null,
    text: String(b.text || ''), image: b.image || '',
    options: type === 'benar_salah' ? { A: '', B: '', C: '', D: '' } : { A: o.A || '', B: o.B || '', C: o.C || '', D: o.D || '' },
    answer: type === 'pg' ? (L.includes(b.answer) ? b.answer : 'A') : '',
    answers: type === 'pg_kompleks' ? L.filter((k) => (b.answers || []).includes(k)) : [],
    statements: type === 'benar_salah' ? (b.statements || []).slice(0, 3).map((s) => ({ text: String(s.text || ''), value: s.value === true })) : [],
    explanation: String(b.explanation || ''), explanation_image: b.explanationImage || '',
  };
};
const check = (r) => {
  if (!r.set_id) return 'Pilih set untuk soal ini (buat dulu di tab Set kalau belum ada)';
  if (!r.text.trim()) return 'Teks soal wajib diisi';
  if (r.type !== 'benar_salah' && L.some((k) => !r.options[k].trim())) return 'Pilihan A, B, C, dan D semuanya harus diisi';
  if (r.type === 'pg_kompleks' && r.answers.length < 2) return 'Soal PG kompleks harus punya minimal 2 jawaban benar';
  if (r.type === 'benar_salah' && (r.statements.length !== 3 || r.statements.some((s) => !s.text.trim()))) return 'Soal benar/salah harus punya 3 pernyataan yang terisi';
  return null;
};
async function validateRefs(row) {
  const { data: s } = await sb.from('question_sets').select('id, subject').eq('id', row.set_id).maybeSingle();
  if (!s) return 'Set tidak ditemukan. Buat dulu di tab Set.';
  if (s.subject !== row.subject) return 'Set tidak cocok dengan mata pelajaran soal.';
  if (row.indicator_id) {
    const { data: i } = await sb.from('indicators').select('id, subject').eq('id', row.indicator_id).maybeSingle();
    if (!i) return 'Indikator tidak ditemukan.';
    if (i.subject !== row.subject) return 'Indikator tidak cocok dengan mata pelajaran soal.';
  }
  return null;
}
const indMap = async () => {
  const { data, error } = await sb.from('indicators').select('id, name'); if (error) throw error;
  return new Map(data.map((i) => [i.id, i.name]));
};

// ---------- Materi: pembersihan blok ----------
const mediaUrlOk = (u) => typeof u === 'string' && u.length < 1000 && u.startsWith(SUPABASE_URL.replace(/\/$/, '') + '/storage/');
function videoEmbed(u) { // tautan YouTube/Vimeo -> alamat embed yang aman; selain itu null
  try {
    const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return null;
    const h = x.hostname.replace(/^(www|m)\./, ''); let id = null, m;
    if (h === 'youtube.com' || h === 'youtube-nocookie.com') { if (x.pathname === '/watch') id = x.searchParams.get('v'); else if ((m = x.pathname.match(/^\/(embed|shorts|live)\/([\w-]{6,20})/))) id = m[2]; }
    else if (h === 'youtu.be') id = x.pathname.slice(1);
    else if (h === 'vimeo.com' || h === 'player.vimeo.com') { m = x.pathname.match(/\/(?:video\/)?(\d{6,12})/); return m ? 'https://player.vimeo.com/video/' + m[1] : null; }
    return id && /^[\w-]{6,20}$/.test(id) ? 'https://www.youtube-nocookie.com/embed/' + id : null;
  } catch { return null; }
}
function cleanBlocks(arr) {
  if (!Array.isArray(arr)) return { error: 'Isi materi tidak valid' };
  if (arr.length > 100) return { error: 'Maksimal 100 blok per materi' };
  const out = [], cap = (v, n) => String(v || '').slice(0, n);
  for (let n = 0; n < arr.length; n++) {
    const b = arr[n] || {}, t = String(b.type || '');
    if (t === 'text') { const text = cap(b.text, 20000); if (text.trim()) out.push({ type: 'text', text }); }
    else if (t === 'image') { if (!mediaUrlOk(b.url)) return { error: `Blok ${n + 1} (Gambar): gambar belum diunggah` }; out.push({ type: 'image', url: b.url, caption: cap(b.caption, 300) }); }
    else if (t === 'animation') {
      if (!mediaUrlOk(b.url)) return { error: `Blok ${n + 1} (Animasi): file belum diunggah` };
      out.push({ type: 'animation', url: b.url, kind: ['lottie', 'video', 'image'].includes(b.kind) ? b.kind : 'image', caption: cap(b.caption, 300), loop: b.loop !== false });
    } else if (t === 'video') {
      const embed = videoEmbed(String(b.url || '')); if (!embed) return { error: `Blok ${n + 1} (Video): tautan harus dari YouTube atau Vimeo` };
      out.push({ type: 'video', url: cap(b.url, 500), embed, caption: cap(b.caption, 300) });
    } else if (t === 'explainer') {
      const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 30).map((s) => ({ text: cap(s && s.text, 2000), image: s && mediaUrlOk(s.image) ? s.image : '' })).filter((s) => s.text.trim() || s.image);
      if (!steps.length) return { error: `Blok ${n + 1} (Animasi langkah): isi minimal satu langkah` };
      out.push({ type: 'explainer', title: cap(b.title, 200), steps });
    } else return { error: `Blok ${n + 1}: jenis blok tidak dikenal` };
  }
  return { blocks: out };
}

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); res.status(500).json({ error: e.message || 'Kesalahan server' }); });
const auth = (req, res, next) => (req.headers['x-admin-key'] === ADMIN_KEY ? next() : res.status(401).json({ error: 'Kunci admin salah' }));
// Jenis file yang boleh diunggah: [jenis, ekstensi, batas MB]
const MEDIA = { 'image/png': ['image', '.png', 5], 'image/jpeg': ['image', '.jpg', 5], 'image/gif': ['image', '.gif', 5], 'image/webp': ['image', '.webp', 5],
  'video/mp4': ['video', '.mp4', 25], 'video/webm': ['video', '.webm', 25], 'application/json': ['lottie', '.json', 5] };
const mediaKey = (f) => (MEDIA[f.mimetype] ? f.mimetype : /\.json$/i.test(f.originalname || '') && ['', 'text/plain', 'text/json', 'application/octet-stream'].includes(f.mimetype) ? 'application/json' : null);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, fileFilter: (_, f, cb) => cb(null, !!mediaKey(f)) });

// ---------- Pengguna: token login (JWT Supabase) dikirim aplikasi lewat "Authorization: Bearer ..." ----------
async function getUser(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  const { data, error } = await sb.auth.getUser(h.slice(7));
  return error || !data?.user ? null : data.user;
}
async function isPremium(user) {
  if (!user) return false;
  const { data } = await sb.from('profiles').select('plan, plan_expires_at').eq('id', user.id).maybeSingle();
  if (!data || data.plan !== 'premium') return false;
  return !data.plan_expires_at || new Date(data.plan_expires_at) > new Date();
}
function wrap2(fn) { return (req, res, next) => fn(req, res, next).catch((e) => { console.error(e); res.status(500).json({ error: e.message || 'Kesalahan server' }); }); }
const needUser = wrap2(async (req, res, next) => {
  const u = await getUser(req);
  if (!u) return res.status(401).json({ error: 'Silakan masuk dulu' });
  req.user = u; next();
});
async function latestAttempts(userId) { // jawaban TERAKHIR per soal
  const { data, error } = await sb.from('attempts').select('question_id, is_correct, created_at').eq('user_id', userId).order('created_at', { ascending: true }).limit(5000);
  if (error) throw error;
  const map = new Map(); data.forEach((a) => map.set(a.question_id, a.is_correct));
  return { map, rows: data };
}

const app = express();
app.use(cors(), express.json({ limit: '1mb' }));
app.use('/admin', express.static(path.join(__dirname, 'public')));

// ---------- Publik (aplikasi siswa) ----------
// Daftar set yang sudah terbit. Pengguna login juga mendapat progres per set.
app.get('/api/sets', wrap(async (req, res) => {
  const user = await getUser(req), premium = await isPremium(user);
  let sq = sb.from('question_sets').select('*').eq('published', true);
  if (req.query.subject) sq = sq.eq('subject', req.query.subject);
  const { data: sets, error } = await sq; if (error) throw error;
  const { data: qs, error: e2 } = await sb.from('questions').select('id, set_id'); if (e2) throw e2;
  const latest = user ? (await latestAttempts(user.id)).map : new Map();
  res.json(sets.sort(byPos).map((s) => {
    const ids = qs.filter((q) => q.set_id === s.id).map((q) => q.id), locked = s.access === 'premium' && !premium;
    return { id: s.id, subject: s.subject, title: s.title, position: s.position, access: s.access, locked, count: ids.length,
      answered: locked ? 0 : ids.filter((id) => latest.has(id)).length, correct: locked ? 0 : ids.filter((id) => latest.get(id) === true).length };
  }).filter((s) => s.count > 0));
}));
// Soal dalam satu set. Set premium untuk pengguna gratis ditolak (403); soal premium tunggal di set gratis dikirim terkunci.
app.get('/api/questions', wrap(async (req, res) => {
  const setId = String(req.query.set || '');
  if (!setId) return res.status(400).json({ error: 'Parameter set wajib' });
  const { data: set, error: e0 } = await sb.from('question_sets').select('*').eq('id', setId).maybeSingle(); if (e0) throw e0;
  if (!set || !set.published) return res.status(404).json({ error: 'Set tidak ditemukan' });
  const premium = await isPremium(await getUser(req));
  if (set.access === 'premium' && !premium) return res.status(403).json({ error: 'Set ini khusus Premium', locked: true });
  const { data, error } = await sb.from('questions').select('*').eq('set_id', setId); if (error) throw error;
  const ind = await indMap();
  res.json(data.sort(byPos).map((r) => (r.access === 'premium' && !premium ? lockedStub(r) : toApi(r, ind))));
}));

// ---------- Akun & progres (wajib login) ----------
app.get('/api/me', needUser, wrap(async (req, res) => {
  const u = req.user;
  res.json({ id: u.id, email: u.email, name: u.user_metadata?.name || '', premium: await isPremium(u) });
}));
app.post('/api/attempts', needUser, wrap(async (req, res) => {
  const { question_id, is_correct, sel } = req.body || {};
  const { data: q, error: e1 } = await sb.from('questions').select('id, subject, access, set_id').eq('id', String(question_id || '')).maybeSingle();
  if (e1) throw e1;
  if (!q) return res.status(404).json({ error: 'Soal tidak ditemukan' });
  const { data: set } = await sb.from('question_sets').select('access').eq('id', q.set_id || '').maybeSingle();
  if ((q.access === 'premium' || set?.access === 'premium') && !(await isPremium(req.user))) return res.status(403).json({ error: 'Soal ini khusus Premium' });
  const { error } = await sb.from('attempts').insert({ user_id: req.user.id, question_id: q.id, subject: q.subject, is_correct: is_correct === true, sel: sel ?? null });
  if (error) throw error; res.json({ ok: true });
}));
app.get('/api/me/progress', needUser, wrap(async (req, res) => {
  const { map: latest, rows } = await latestAttempts(req.user.id);
  const answered = latest.size, correct = [...latest.values()].filter(Boolean).length;
  const weekAgo = Date.now() - 7 * 864e5;
  const recent = rows.filter((a) => new Date(a.created_at).getTime() >= weekAgo).map((a) => a.created_at).slice(-500);
  const premium = await isPremium(req.user);
  const { data: sets, error: e1 } = await sb.from('question_sets').select('id, access, published'); if (e1) throw e1;
  const { data: qs, error: e2 } = await sb.from('questions').select('id, set_id, access'); if (e2) throw e2;
  let finished = 0; // jumlah SET yang seluruh soalnya (yang bisa dibuka pengguna) sudah dijawab
  sets.filter((s) => s.published && (premium || s.access !== 'premium')).forEach((s) => {
    const ids = qs.filter((q) => q.set_id === s.id && (premium || q.access !== 'premium')).map((q) => q.id);
    if (ids.length && ids.every((id) => latest.has(id))) finished++;
  });
  res.json({ answered, correct, finished, recent });
}));
// Laporan kelemahan: ketepatan jawaban terakhir per soal, dikelompokkan per indikator kompetensi
app.get('/api/me/report', needUser, wrap(async (req, res) => {
  const { map: latest } = await latestAttempts(req.user.id);
  const { data: qrows, error } = await sb.from('questions').select('id, subject, indicator_id'); if (error) throw error;
  const ind = await indMap(), groups = new Map();
  qrows.forEach((q) => {
    const name = ind.get(q.indicator_id);
    if (!latest.has(q.id) || !name) return; // belum dijawab / tanpa indikator: tidak masuk laporan
    const k = q.subject + '|' + q.indicator_id, g = groups.get(k) || { subject: q.subject, indicator: name, total: 0, correct: 0 };
    g.total++; if (latest.get(q.id)) g.correct++; groups.set(k, g);
  });
  res.json({ items: [...groups.values()].sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total) });
}));

// ---------- Admin (editor) ----------
app.get('/api/admin/data', auth, wrap(async (_, res) => {
  const [q, s, i, l, g, tr, ss] = await Promise.all([sb.from('questions').select('*'), sb.from('question_sets').select('*'), sb.from('indicators').select('*'), sb.from('lessons').select('*'), sb.from('guided_exercises').select('*'), sb.from('tryouts').select('*'), sb.from('tryout_sessions').select('tryout_id')]);
  for (const r of [q, s, i]) if (r.error) throw r.error;
  const m = new Map(i.data.map((x) => [x.id, x.name]));
  res.json({ questions: q.data.sort(byPos).map((r) => toApi(r, m)), sets: s.data.sort(byPos).map(toSet), indicators: i.data.map(toInd),
    lessons: l.error ? [] : l.data.sort((x, y) => x.subject.localeCompare(y.subject) || byPos(x, y)).map(toLesson), lessonsMissing: !!l.error,
    guided: g.error ? [] : g.data.sort((x, y) => x.subject.localeCompare(y.subject) || byPos(x, y)).map(toGuided), guidedMissing: !!g.error,
    tryouts: tr.error ? [] : tr.data.sort((x, y) => x.subject.localeCompare(y.subject) || byPos(x, y)).map((r) => toTryout(r, ss.error ? 0 : ss.data.filter((x) => x.tryout_id === r.id).length)), tryoutsMissing: !!tr.error });
}));
app.post('/api/upload', auth, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File harus berupa gambar (png/jpg/gif/webp), video (mp4/webm), atau animasi Lottie (.json)' });
  const [kind, ext, maxMb] = MEDIA[mediaKey(req.file)];
  if (req.file.size > maxMb * 1024 * 1024) return res.status(400).json({ error: `Ukuran file ${kind === 'lottie' ? 'animasi Lottie' : kind === 'video' ? 'video' : 'gambar'} maksimal ${maxMb} MB` });
  if (kind === 'lottie') {
    let ok = false;
    try { const j = JSON.parse(req.file.buffer.toString('utf8')); ok = !!j && typeof j === 'object' && 'v' in j && Array.isArray(j.layers); } catch { /* bukan JSON */ }
    if (!ok) return res.status(400).json({ error: 'File JSON ini bukan animasi Lottie yang valid' });
  }
  const name = crypto.randomBytes(8).toString('hex') + ext;
  const { error } = await sb.storage.from(BUCKET).upload(name, req.file.buffer, { contentType: mediaKey(req.file) });
  if (error) throw error;
  res.json({ url: sb.storage.from(BUCKET).getPublicUrl(name).data.publicUrl, kind });
}));

app.post('/api/questions', auth, wrap(async (req, res) => {
  const row = clean(req.body), bad = check(row) || await validateRefs(row); if (bad) return res.status(400).json({ error: bad });
  if (!row.position) { // nomor urut otomatis: setelah soal terakhir di set
    const { data } = await sb.from('questions').select('position').eq('set_id', row.set_id);
    row.position = Math.max(0, ...(data || []).map((x) => x.position || 0)) + 1;
  }
  const { data, error } = await sb.from('questions').insert(row).select().single();
  if (error) throw error; res.json(toApi(data, await indMap()));
}));
app.put('/api/questions/:id', auth, wrap(async (req, res) => {
  const row = clean(req.body), bad = check(row) || await validateRefs(row); if (bad) return res.status(400).json({ error: bad });
  if (!row.position) delete row.position; // kosong = nomor urut tidak diubah
  const { data, error } = await sb.from('questions').update(row).eq('id', req.params.id).select();
  if (error) throw error;
  if (!data.length) return res.status(404).json({ error: 'Soal tidak ditemukan' });
  res.json(toApi(data[0], await indMap()));
}));
app.delete('/api/questions/:id', auth, wrap(async (req, res) => {
  const { error } = await sb.from('questions').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));

const countQ = async (col, id) => { const { count, error } = await sb.from('questions').select('*', { count: 'exact', head: true }).eq(col, id); if (error) throw error; return count || 0; };
const cleanSet = (b) => ({ subject: subj(b.subject), title: String(b.title || '').trim().slice(0, 100), access: b.access === 'premium' ? 'premium' : 'free',
  target_count: Math.min(500, Math.max(1, int(b.targetCount, 30))), published: b.published === true });
app.post('/api/admin/sets', auth, wrap(async (req, res) => {
  const row = cleanSet(req.body); if (!row.title) return res.status(400).json({ error: 'Judul set wajib diisi (mis. Set 1)' });
  row.position = int(req.body.position, 0);
  if (!row.position) { const { data } = await sb.from('question_sets').select('position').eq('subject', row.subject); row.position = Math.max(0, ...(data || []).map((x) => x.position || 0)) + 1; }
  const { data, error } = await sb.from('question_sets').insert(row).select().single();
  if (error) throw error; res.json(toSet(data));
}));
app.put('/api/admin/sets/:id', auth, wrap(async (req, res) => {
  const { data: old } = await sb.from('question_sets').select('*').eq('id', req.params.id).maybeSingle();
  if (!old) return res.status(404).json({ error: 'Set tidak ditemukan' });
  const row = cleanSet(req.body); if (!row.title) return res.status(400).json({ error: 'Judul set wajib diisi' });
  if (row.subject !== old.subject && (await countQ('set_id', old.id)) > 0) return res.status(400).json({ error: 'Set ini sudah berisi soal, mata pelajarannya tidak bisa diubah.' });
  row.position = int(req.body.position, 0) || old.position;
  const { data, error } = await sb.from('question_sets').update(row).eq('id', old.id).select();
  if (error) throw error; res.json(toSet(data[0]));
}));
app.delete('/api/admin/sets/:id', auth, wrap(async (req, res) => {
  const n = await countQ('set_id', req.params.id);
  if (n > 0) return res.status(400).json({ error: `Set ini masih berisi ${n} soal. Pindahkan atau hapus soalnya dulu.` });
  const { error } = await sb.from('question_sets').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));

const indName = (b) => String(b.name || '').trim().slice(0, 300);
async function indExists(subject, name, exceptId) {
  const { data, error } = await sb.from('indicators').select('id, name').eq('subject', subject); if (error) throw error;
  return data.some((i) => i.id !== exceptId && i.name.trim().toLowerCase() === name.toLowerCase());
}
app.post('/api/admin/indicators', auth, wrap(async (req, res) => {
  const subject = subj(req.body.subject), name = indName(req.body); if (!name) return res.status(400).json({ error: 'Nama indikator wajib diisi' });
  if (await indExists(subject, name)) return res.status(400).json({ error: 'Indikator itu sudah ada di mata pelajaran ini' });
  const { data, error } = await sb.from('indicators').insert({ subject, name }).select().single();
  if (error) throw error; res.json(toInd(data));
}));
app.put('/api/admin/indicators/:id', auth, wrap(async (req, res) => {
  const name = indName(req.body); if (!name) return res.status(400).json({ error: 'Nama indikator wajib diisi' });
  const { data: old } = await sb.from('indicators').select('*').eq('id', req.params.id).maybeSingle();
  if (!old) return res.status(404).json({ error: 'Indikator tidak ditemukan' });
  if (await indExists(old.subject, name, old.id)) return res.status(400).json({ error: 'Indikator itu sudah ada di mata pelajaran ini' });
  const { data, error } = await sb.from('indicators').update({ name }).eq('id', old.id).select();
  if (error) throw error; res.json(toInd(data[0]));
}));
app.delete('/api/admin/indicators/:id', auth, wrap(async (req, res) => {
  const n = await countQ('indicator_id', req.params.id);
  if (n > 0) return res.status(400).json({ error: `Indikator ini dipakai ${n} soal. Ganti indikator soal-soal itu dulu.` });
  const { error } = await sb.from('indicators').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));

const cleanLesson = (b) => ({ subject: subj(b.subject), title: String(b.title || '').trim().slice(0, 200), indicator_id: b.indicatorId ? String(b.indicatorId) : null, published: b.published === true });
async function lessonCheck(row, body) {
  if (!row.title) return 'Judul materi wajib diisi';
  if (row.indicator_id) {
    const { data: i } = await sb.from('indicators').select('id, subject').eq('id', row.indicator_id).maybeSingle();
    if (!i) return 'Indikator tidak ditemukan.';
    if (i.subject !== row.subject) return 'Indikator tidak cocok dengan mata pelajaran materi.';
  }
  const cb = cleanBlocks(body.blocks); if (cb.error) return cb.error;
  row.blocks = cb.blocks; return null;
}
app.post('/api/admin/lessons', auth, wrap(async (req, res) => {
  const row = cleanLesson(req.body), bad = await lessonCheck(row, req.body); if (bad) return res.status(400).json({ error: bad });
  row.position = int(req.body.position, 0);
  if (!row.position) { const { data } = await sb.from('lessons').select('position').eq('subject', row.subject); row.position = Math.max(0, ...(data || []).map((x) => x.position || 0)) + 1; }
  const { data, error } = await sb.from('lessons').insert(row).select().single();
  if (error) throw error; res.json(toLesson(data));
}));
app.put('/api/admin/lessons/:id', auth, wrap(async (req, res) => {
  const { data: old } = await sb.from('lessons').select('*').eq('id', req.params.id).maybeSingle();
  if (!old) return res.status(404).json({ error: 'Materi tidak ditemukan' });
  const row = cleanLesson(req.body), bad = await lessonCheck(row, req.body); if (bad) return res.status(400).json({ error: bad });
  row.position = int(req.body.position, 0) || old.position; row.updated_at = new Date().toISOString();
  const { data, error } = await sb.from('lessons').update(row).eq('id', old.id).select();
  if (error) throw error; res.json(toLesson(data[0]));
}));
app.delete('/api/admin/lessons/:id', auth, wrap(async (req, res) => {
  const { error } = await sb.from('lessons').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));


// ---------- Latihan terpandu ----------
// Tiap langkah berisi satu baris ekspresi: angka, operator, teks, pecahan, pecahan campuran, dan KOTAK ISIAN.
const OPS = ['+', '−', '×', '÷', '=', '<', '>'], PADS = ['num', 'dec', 'expr', 'op', 'text'];
const cap = (v, n) => String(v == null ? '' : v).slice(0, n);
const normChars = (s) => String(s == null ? '' : s).replace(/\s+/g, '').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\./g, ',');
function cleanAnswer(pad, a) { // jawaban harus bisa diketik dengan papan tombol yang dipilih
  if (pad === 'text') { const v = String(a == null ? '' : a).replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim(); return v && v.length <= 40 ? v : null; }
  const s = normChars(a);
  if (pad === 'num') return /^\d{1,12}$/.test(s) ? s : null;
  if (pad === 'dec') return /^\d{1,9}(,\d{1,6})?$/.test(s) ? s : null;
  if (pad === 'expr') return /^[0-9,+×÷−]{1,20}$/.test(s) ? s : null;
  return OPS.includes(s) ? s : null;
}
function cleanCell(c, top, ctx) {
  c = c || {};
  switch (c.t) {
    case 'num': { const v = cap(c.v, 30).trim().replace('.', ','); return /^\d{1,12}(,\d{1,9})?$/.test(v) ? { cell: { t: 'num', v } } : { error: 'Angka tetap hanya boleh berisi digit dan koma (mis. 0,25)' }; }
    case 'op': { const v = normChars(c.v); return OPS.includes(v) ? { cell: { t: 'op', v } } : { error: 'Operator tidak valid' }; }
    case 'text': { const v = cap(c.v, 30).replace(/[\u0000-\u001f]/g, '').trim(); return v ? { cell: { t: 'text', v } } : { error: 'Teks tetap tidak boleh kosong' }; }
    case 'blank': {
      const pad = PADS.includes(c.pad) ? c.pad : 'num';
      if (pad === 'text' && !ctx.allowText) return { error: 'Kotak kata (keyboard biasa) hanya boleh dipakai di Soal Isian' };
      const raw = (Array.isArray(c.ans) ? c.ans : []).map((a) => String(a)).filter((a) => a.trim() !== '');
      if (!raw.length) return { error: 'Ada kotak isian yang belum punya jawaban benar' };
      const ans = [];
      for (const a of raw) {
        const v = cleanAnswer(pad, a);
        if (v === null) return { error: `Jawaban "${cap(a, 20)}" tidak cocok dengan jenis papan tombol yang dipilih` };
        if (!ans.some((x) => (pad === 'text' ? x.toLowerCase() === v.toLowerCase() : x === v))) ans.push(v);
      }
      const longest = Math.max(...ans.map((x) => x.length)), max = Math.min(pad === 'text' ? 40 : 20, Math.max(longest, int(c.max, 0) || longest));
      const msgs = (Array.isArray(c.msgs) ? c.msgs : []).slice(0, 8).map((m) => ({ v: pad === 'text' ? cap(m && m.v, 40).trim() : normChars(m && m.v), m: cap(m && m.m, 200) })).filter((m) => m.v && m.m.trim());
      let id = /^b\d{1,3}$/.test(String(c.id || '')) && !ctx.ids.has(c.id) ? c.id : null;
      if (!id) { let n = 1; while (ctx.ids.has('b' + n)) n++; id = 'b' + n; }
      ctx.ids.add(id); ctx.blanks++;
      return { cell: { t: 'blank', id, pad, ans, max, msgs } };
    }
    case 'frac': case 'mixed': {
      if (!top) return { error: 'Pecahan tidak bisa diletakkan di dalam pecahan' };
      const cell = { t: c.t };
      for (const p of c.t === 'mixed' ? ['w', 'n', 'd'] : ['n', 'd']) { const r = cleanList(c[p], false, ctx, 1); if (r.error) return { error: r.error }; cell[p] = r.list; }
      return { cell };
    }
  }
  return { error: 'Jenis bagian ekspresi tidak dikenal' };
}
function cleanList(arr, top, ctx, min) {
  if (!Array.isArray(arr) || arr.length < min) return { error: 'Ada bagian ekspresi yang masih kosong' };
  if (arr.length > 30) return { error: 'Terlalu banyak bagian dalam satu baris (maksimal 30)' };
  const list = [];
  for (const c of arr) { const r = cleanCell(c, top, ctx); if (r.error) return { error: r.error }; list.push(r.cell); }
  return { list };
}
function cleanSteps(arr, opts = {}) {
  if (!Array.isArray(arr) || !arr.length) return { error: opts.single ? 'Susun baris jawaban dulu' : 'Tambahkan minimal satu langkah' };
  if (opts.single && arr.length !== 1) return { error: 'Soal Isian hanya punya satu baris jawaban' };
  if (arr.length > 20) return { error: 'Maksimal 20 langkah' };
  const out = [];
  for (let n = 0; n < arr.length; n++) {
    const s = arr[n] || {}, ctx = { ids: new Set(), blanks: 0, allowText: !!opts.allowText }, r = cleanList(s.expr, true, ctx, 1);
    const lbl = opts.single ? 'Jawaban' : `Langkah ${n + 1}`;
    if (r.error) return { error: `${lbl}: ${r.error}` };
    if (!ctx.blanks) return { error: `${lbl}: tambahkan minimal satu kotak isian` };
    out.push({ instruction: cap(s.instruction, 1000), expr: r.list, hint: cap(s.hint, 300), okMsg: cap(s.okMsg, 300) });
  }
  return { steps: out };
}
async function guidedRow(b) {
  const kind = b.kind === 'isian' ? 'isian' : 'terpandu';
  const row = { subject: subj(b.subject), title: cap(b.title, 200).trim(), indicator_id: b.indicatorId ? String(b.indicatorId) : null, published: b.published === true,
    problem_text: cap(b.problemText, 5000), problem_image: b.problemImage || '', kind,
    explanation: cap(b.explanation, 5000), explanation_image: b.explanationImage || '', max_attempts: Math.min(5, Math.max(1, int(b.maxAttempts, 2))) };
  if (row.explanation_image && !mediaUrlOk(row.explanation_image)) return { error: 'Gambar pembahasan harus diunggah lewat editor' };
  if (!row.title) return { error: 'Judul latihan wajib diisi' };
  if (row.problem_image && !mediaUrlOk(row.problem_image)) return { error: 'Gambar soal harus diunggah lewat editor' };
  if (row.indicator_id) {
    const { data: i } = await sb.from('indicators').select('id, subject').eq('id', row.indicator_id).maybeSingle();
    if (!i) return { error: 'Indikator tidak ditemukan.' };
    if (i.subject !== row.subject) return { error: 'Indikator tidak cocok dengan mata pelajaran latihan.' };
  }
  const cs = cleanSteps(b.steps, kind === 'isian' ? { allowText: true, single: true } : {}); if (cs.error) return { error: cs.error };
  row.steps = cs.steps; return { row };
}
app.post('/api/admin/guided', auth, wrap(async (req, res) => {
  const { row, error: bad } = await guidedRow(req.body); if (bad) return res.status(400).json({ error: bad });
  row.position = int(req.body.position, 0);
  if (!row.position) { const { data } = await sb.from('guided_exercises').select('position').eq('subject', row.subject); row.position = Math.max(0, ...(data || []).map((x) => x.position || 0)) + 1; }
  const { data, error } = await sb.from('guided_exercises').insert(row).select().single();
  if (error) throw error; res.json(toGuided(data));
}));
app.put('/api/admin/guided/:id', auth, wrap(async (req, res) => {
  const { data: old } = await sb.from('guided_exercises').select('*').eq('id', req.params.id).maybeSingle();
  if (!old) return res.status(404).json({ error: 'Latihan tidak ditemukan' });
  const { row, error: bad } = await guidedRow({ ...req.body, kind: old.kind || 'terpandu' }); if (bad) return res.status(400).json({ error: bad });
  row.position = int(req.body.position, 0) || old.position; row.updated_at = new Date().toISOString();
  const { data, error } = await sb.from('guided_exercises').update(row).eq('id', old.id).select();
  if (error) throw error; res.json(toGuided(data[0]));
}));
app.delete('/api/admin/guided/:id', auth, wrap(async (req, res) => {
  const { error } = await sb.from('guided_exercises').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));
// Siswa: daftar latihan yang terbit, isi satu latihan, dan pencatatan hasil per langkah
app.get('/api/guided', wrap(async (req, res) => {
  const kind = req.query.kind === 'isian' ? 'isian' : 'terpandu';
  const run = (withKind) => { let q = sb.from('guided_exercises').select('*').eq('published', true); if (req.query.subject) q = q.eq('subject', req.query.subject); return withKind ? q.eq('kind', kind) : q; };
  let { data, error } = await run(true);
  if (error && kind === 'terpandu') ({ data, error } = await run(false)); // basis data lama (belum migration-8)
  if (error) throw error;
  res.json(data.sort(byPos).map((r) => ({ id: r.id, subject: r.subject, title: r.title, position: r.position || 0, kind: r.kind || 'terpandu', stepCount: (r.steps || []).length })));
}));
app.get('/api/guided/:id', wrap(async (req, res) => {
  const { data: r, error } = await sb.from('guided_exercises').select('*').eq('id', req.params.id).maybeSingle(); if (error) throw error;
  if (!r || !r.published) return res.status(404).json({ error: 'Latihan tidak ditemukan' });
  const ind = await indMap();
  res.json({ ...toGuided(r), indicator: ind.get(r.indicator_id) || '' });
}));
app.post('/api/guided/attempts', needUser, wrap(async (req, res) => {
  const b = req.body || {};
  const { data: r } = await sb.from('guided_exercises').select('id, steps, published').eq('id', String(b.exerciseId || '')).maybeSingle();
  if (!r || !r.published) return res.status(404).json({ error: 'Latihan tidak ditemukan' });
  const idx = int(b.stepIndex, -1);
  if (idx < 0 || idx >= (r.steps || []).length) return res.status(400).json({ error: 'Nomor langkah tidak valid' });
  const { error } = await sb.from('guided_attempts').insert({ user_id: req.user.id, exercise_id: r.id, step_index: idx, first_try: b.firstTry === true,
    attempts: Math.min(50, Math.max(1, int(b.attempts, 1))), revealed: b.revealed === true });
  if (error) throw error; res.json({ ok: true });
}));


// ---------- Tryout: sekali jalan, waktu dan penilaian di SERVER ----------
const GRACE_MS = 5000; // toleransi keterlambatan jaringan saat menyimpan di detik terakhir
// Soal untuk siswa: TANPA kunci jawaban dan pembahasan
const examQuestion = (r) => ({ id: r.id, type: r.type || 'pg', text: r.text, image: r.image || '', options: r.options,
  statements: (r.statements || []).map((x) => ({ text: x.text })) });
function gradeQuestion(q, sel) {
  const type = q.type || 'pg';
  if (type === 'pg') { const answered = typeof sel === 'string' && sel !== ''; return { answered, correct: answered && sel === q.answer, detail: null }; }
  if (type === 'pg_kompleks') {
    const sl = Array.isArray(sel) ? sel : [], a = q.answers || [], right = sl.filter((x) => a.includes(x)).length, wrong = sl.length - right, missed = a.length - right;
    return { answered: sl.length > 0, correct: sl.length > 0 && wrong === 0 && missed === 0, detail: { right, wrong, missed } };
  }
  const st = q.statements || [], sl = Array.isArray(sel) ? sel : [], rightParts = st.filter((x, i) => sl[i] === x.value).length;
  const answered = sl.some((v) => v === true || v === false);
  return { answered, correct: answered && rightParts === st.length, detail: { parts: st.length, rightParts } };
}
function cleanSel(q, sel) { // buang isi yang tidak sah
  const type = q.type || 'pg';
  if (type === 'pg') return L.includes(sel) ? sel : null;
  if (type === 'pg_kompleks') return Array.isArray(sel) ? L.filter((k) => sel.includes(k)) : [];
  return Array.from({ length: (q.statements || []).length }, (_, i) => (Array.isArray(sel) && (sel[i] === true || sel[i] === false) ? sel[i] : null));
}
const userLabel = (u) => cap(`${(u.user_metadata && u.user_metadata.name) || ''} ${u.email ? '(' + u.email + ')' : ''}`.trim() || 'Siswa', 120);
async function loadSession(id) { const { data, error } = await sb.from('tryout_sessions').select('*').eq('id', id).maybeSingle(); if (error) throw error; return data; }
async function finalizeSession(sess, status) { // menilai & mengunci hasil (hanya sekali)
  const { data: t } = await sb.from('tryouts').select('*').eq('id', sess.tryout_id).maybeSingle();
  const ids = (t && t.question_ids) || [];
  const { data: qs, error: e1 } = await sb.from('questions').select('*'); if (e1) throw e1;
  const byQ = new Map(qs.map((q) => [q.id, q]));
  const { data: rows, error: e2 } = await sb.from('tryout_answers').select('*').eq('session_id', sess.id); if (e2) throw e2;
  const have = new Map(rows.map((r) => [r.question_id, r]));
  let correct = 0, total = 0;
  for (const id of ids) {
    const q = byQ.get(id); if (!q) continue;
    total++;
    const row = have.get(id), g = gradeQuestion(q, row ? row.sel : null); if (g.correct) correct++;
    const patch = { answered: g.answered, is_correct: g.correct, detail: g.detail };
    const r = row ? await sb.from('tryout_answers').update(patch).eq('session_id', sess.id).eq('question_id', id)
      : await sb.from('tryout_answers').insert({ session_id: sess.id, question_id: id, sel: null, doubt: false, ...patch });
    if (r.error) throw r.error;
  }
  const submittedAt = status === 'expired' ? sess.ends_at : new Date().toISOString();
  const { data, error } = await sb.from('tryout_sessions').update({ status, submitted_at: submittedAt, correct_count: correct, total_count: total }).eq('id', sess.id).select();
  if (error) throw error; return data[0];
}
async function buildResult(sess) {
  const { data: t } = await sb.from('tryouts').select('*').eq('id', sess.tryout_id).maybeSingle();
  const ids = (t && t.question_ids) || [];
  const { data: qs } = await sb.from('questions').select('*'); const byQ = new Map(qs.map((q) => [q.id, q]));
  const { data: rows } = await sb.from('tryout_answers').select('*').eq('session_id', sess.id); const have = new Map(rows.map((r) => [r.question_id, r]));
  const ind = await indMap();
  const review = [], groups = new Map();
  let correct = 0, unanswered = 0, doubtCorrect = 0;
  for (const id of ids) {
    const q = byQ.get(id); if (!q) continue;
    const r = have.get(id) || {}, isCorrect = r.is_correct === true, answered = r.answered === true, doubt = r.doubt === true;
    if (isCorrect) correct++; else if (!answered) unanswered++;
    if (isCorrect && doubt) doubtCorrect++;
    review.push({ ...toApi(q, ind), sel: r.sel == null ? null : r.sel, doubt, answered, correct: isCorrect, detail: r.detail || null });
    const name = ind.get(q.indicator_id) || '';
    const k = name ? q.indicator_id : '_none', g = groups.get(k) || { indicatorId: name ? q.indicator_id : '', name: name || 'Tanpa indikator', total: 0, correct: 0, unanswered: 0, doubtCorrect: 0 };
    g.total++; if (isCorrect) g.correct++; else if (!answered) g.unanswered++; if (isCorrect && doubt) g.doubtCorrect++;
    groups.set(k, g);
  }
  const total = review.length, wrong = total - correct - unanswered;
  const { data: res } = await sb.from('guided_exercises').select('id, title, kind, indicator_id, published');
  const indicators = [...groups.values()].map((g) => ({ ...g, wrong: g.total - g.correct - g.unanswered, few: g.total < 3,
    resources: g.indicatorId ? (res || []).filter((x) => x.published && x.indicator_id === g.indicatorId).map((x) => ({ id: x.id, title: x.title, kind: x.kind || 'terpandu' })) : [] }))
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total);
  const spent = Math.max(0, Math.round((Date.parse(sess.submitted_at) - Date.parse(sess.started_at)) / 1000));
  return { sessionId: sess.id, tryoutId: sess.tryout_id, title: t ? t.title : '', subject: t ? t.subject : '', timedOut: sess.status === 'expired', total, correct, wrong, unanswered, doubtCorrect,
    score: total ? Math.round((correct / total) * 100) : 0, spentSeconds: spent, durationMinutes: t ? t.duration_minutes : 0, indicators, review };
}

app.get('/api/tryouts', wrap(async (req, res) => {
  const user = await getUser(req);
  let q = sb.from('tryouts').select('*').eq('published', true); if (req.query.subject) q = q.eq('subject', req.query.subject);
  const { data, error } = await q; if (error) throw error;
  let mine = new Map();
  if (user) { const { data: ss, error: e2 } = await sb.from('tryout_sessions').select('*').eq('user_id', user.id); if (e2) throw e2; mine = new Map(ss.map((x) => [x.tryout_id, x])); }
  const now = Date.now();
  res.json(data.sort(byPos).map((t) => {
    const s = mine.get(t.id);
    let status = 'new'; if (s) status = s.status !== 'in_progress' ? 'submitted' : Date.parse(s.ends_at) <= now ? 'ended' : 'in_progress';
    const score = s && s.status !== 'in_progress' && s.total_count ? Math.round((s.correct_count / s.total_count) * 100) : null;
    return { id: t.id, subject: t.subject, title: t.title, position: t.position || 0, durationMinutes: t.duration_minutes, questionCount: (t.question_ids || []).length, status, score, sessionId: s ? s.id : '' };
  }));
}));
app.post('/api/tryouts/:id/start', needUser, wrap(async (req, res) => {
  const { data: t, error } = await sb.from('tryouts').select('*').eq('id', req.params.id).maybeSingle(); if (error) throw error;
  if (!t || !t.published) return res.status(404).json({ error: 'Tryout tidak ditemukan' });
  const { data: found } = await sb.from('tryout_sessions').select('*').eq('tryout_id', t.id).eq('user_id', req.user.id);
  let sess = found && found[0];
  if (sess && sess.status !== 'in_progress') return res.status(409).json({ error: 'Tryout ini sudah kamu kerjakan.', submitted: true, sessionId: sess.id });
  if (sess && Date.parse(sess.ends_at) + GRACE_MS < Date.now()) { sess = await finalizeSession(sess, 'expired'); return res.status(409).json({ error: 'Waktu tryout sudah habis.', submitted: true, sessionId: sess.id }); }
  if (!sess) {
    const ends = new Date(Date.now() + t.duration_minutes * 60000).toISOString();
    const r = await sb.from('tryout_sessions').insert({ tryout_id: t.id, user_id: req.user.id, user_label: userLabel(req.user), started_at: new Date().toISOString(), ends_at: ends, status: 'in_progress' }).select().single();
    if (r.error) throw r.error; sess = r.data;
  }
  const { data: qs } = await sb.from('questions').select('*'); const byQ = new Map(qs.map((q) => [q.id, q]));
  const { data: rows } = await sb.from('tryout_answers').select('*').eq('session_id', sess.id);
  res.json({ sessionId: sess.id, title: t.title, subject: t.subject, durationMinutes: t.duration_minutes, startedAt: sess.started_at, endsAt: sess.ends_at, serverNow: new Date().toISOString(),
    questions: (t.question_ids || []).map((id) => byQ.get(id)).filter(Boolean).map(examQuestion),
    answers: rows.filter((r) => r.sel != null || r.doubt).map((r) => ({ questionId: r.question_id, sel: r.sel, doubt: r.doubt === true })) });
}));
app.put('/api/tryouts/sessions/:sid/answers', needUser, wrap(async (req, res) => {
  let sess = await loadSession(req.params.sid);
  if (!sess || sess.user_id !== req.user.id) return res.status(404).json({ error: 'Sesi tidak ditemukan' });
  if (sess.status !== 'in_progress') return res.status(409).json({ error: 'Tryout sudah dikumpulkan.', submitted: true });
  if (Date.parse(sess.ends_at) + GRACE_MS < Date.now()) { await finalizeSession(sess, 'expired'); return res.status(409).json({ error: 'Waktu tryout sudah habis.', expired: true }); }
  const { data: t } = await sb.from('tryouts').select('question_ids').eq('id', sess.tryout_id).maybeSingle();
  const allowed = new Set((t && t.question_ids) || []);
  const { data: qs } = await sb.from('questions').select('*'); const byQ = new Map(qs.map((q) => [q.id, q]));
  const { data: rows } = await sb.from('tryout_answers').select('question_id').eq('session_id', sess.id); const have = new Set(rows.map((r) => r.question_id));
  const list = (Array.isArray(req.body && req.body.answers) ? req.body.answers : []).slice(0, 200);
  let saved = 0;
  for (const a of list) {
    const id = String(a && a.questionId || ''), q = byQ.get(id); if (!q || !allowed.has(id)) continue;
    const row = { sel: cleanSel(q, a.sel), doubt: a.doubt === true, updated_at: new Date().toISOString() };
    const r = have.has(id) ? await sb.from('tryout_answers').update(row).eq('session_id', sess.id).eq('question_id', id) : await sb.from('tryout_answers').insert({ session_id: sess.id, question_id: id, ...row });
    if (r.error) throw r.error; have.add(id); saved++;
  }
  res.json({ ok: true, saved, serverNow: new Date().toISOString() });
}));
app.post('/api/tryouts/sessions/:sid/submit', needUser, wrap(async (req, res) => {
  let sess = await loadSession(req.params.sid);
  if (!sess || sess.user_id !== req.user.id) return res.status(404).json({ error: 'Sesi tidak ditemukan' });
  if (sess.status === 'in_progress') sess = await finalizeSession(sess, Date.parse(sess.ends_at) + GRACE_MS < Date.now() ? 'expired' : 'submitted');
  res.json(await buildResult(sess));
}));
app.get('/api/tryouts/sessions/:sid/result', needUser, wrap(async (req, res) => {
  let sess = await loadSession(req.params.sid);
  if (!sess || sess.user_id !== req.user.id) return res.status(404).json({ error: 'Sesi tidak ditemukan' });
  if (sess.status === 'in_progress') {
    if (Date.parse(sess.ends_at) + GRACE_MS < Date.now()) sess = await finalizeSession(sess, 'expired');
    else return res.status(403).json({ error: 'Hasil baru bisa dilihat setelah tryout dikumpulkan.' });
  }
  res.json(await buildResult(sess));
}));

// Admin: paket tryout, daftar hasil siswa, buka ulang / hapus sesi
async function tryoutRow(b) {
  const row = { subject: subj(b.subject), title: cap(b.title, 200).trim(), published: b.published === true, duration_minutes: Math.min(300, Math.max(1, int(b.durationMinutes, 60))) };
  if (!row.title) return { error: 'Judul tryout wajib diisi' };
  const ids = [...new Set((Array.isArray(b.questionIds) ? b.questionIds : []).map(String))];
  if (!ids.length) return { error: 'Pilih minimal satu soal' };
  if (ids.length > 100) return { error: 'Maksimal 100 soal per tryout' };
  const { data: qs, error } = await sb.from('questions').select('id, subject'); if (error) throw error;
  const by = new Map(qs.map((q) => [q.id, q]));
  for (const id of ids) {
    const q = by.get(id);
    if (!q) return { error: 'Ada soal yang tidak ditemukan (mungkin sudah dihapus)' };
    if (q.subject !== row.subject) return { error: 'Semua soal harus bermata pelajaran yang sama dengan tryout' };
  }
  row.question_ids = ids; return { row };
}
app.post('/api/admin/tryouts', auth, wrap(async (req, res) => {
  const { row, error: bad } = await tryoutRow(req.body); if (bad) return res.status(400).json({ error: bad });
  row.position = int(req.body.position, 0);
  if (!row.position) { const { data } = await sb.from('tryouts').select('position').eq('subject', row.subject); row.position = Math.max(0, ...(data || []).map((x) => x.position || 0)) + 1; }
  const { data, error } = await sb.from('tryouts').insert(row).select().single();
  if (error) throw error; res.json(toTryout(data, 0));
}));
app.put('/api/admin/tryouts/:id', auth, wrap(async (req, res) => {
  const { data: old } = await sb.from('tryouts').select('*').eq('id', req.params.id).maybeSingle();
  if (!old) return res.status(404).json({ error: 'Tryout tidak ditemukan' });
  const { row, error: bad } = await tryoutRow(req.body); if (bad) return res.status(400).json({ error: bad });
  const { count } = await sb.from('tryout_sessions').select('*', { count: 'exact', head: true }).eq('tryout_id', old.id);
  if (count > 0 && (JSON.stringify(row.question_ids) !== JSON.stringify(old.question_ids) || row.subject !== old.subject))
    return res.status(400).json({ error: `Tryout ini sudah dikerjakan ${count} siswa. Daftar soal dan mata pelajarannya tidak bisa diubah lagi.` });
  row.position = int(req.body.position, 0) || old.position; row.updated_at = new Date().toISOString();
  const { data, error } = await sb.from('tryouts').update(row).eq('id', old.id).select();
  if (error) throw error; res.json(toTryout(data[0], count || 0));
}));
app.delete('/api/admin/tryouts/:id', auth, wrap(async (req, res) => {
  const { error } = await sb.from('tryouts').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));
app.get('/api/admin/tryouts/:id/sessions', auth, wrap(async (req, res) => {
  const { data, error } = await sb.from('tryout_sessions').select('*').eq('tryout_id', req.params.id); if (error) throw error;
  res.json(data.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at))).map((s) => ({ id: s.id, userLabel: s.user_label, status: s.status, startedAt: s.started_at, endsAt: s.ends_at,
    submittedAt: s.submitted_at, correct: s.correct_count, total: s.total_count, score: s.total_count ? Math.round((s.correct_count / s.total_count) * 100) : null })));
}));
app.post('/api/admin/tryout-sessions/:id/reopen', auth, wrap(async (req, res) => { // gangguan teknis: lanjutkan dengan jawaban yang sudah tersimpan
  const s = await loadSession(req.params.id); if (!s) return res.status(404).json({ error: 'Sesi tidak ditemukan' });
  const minutes = Math.min(120, Math.max(1, int(req.body && req.body.minutes, 15)));
  const { data, error } = await sb.from('tryout_sessions').update({ status: 'in_progress', submitted_at: null, correct_count: null, total_count: null, ends_at: new Date(Date.now() + minutes * 60000).toISOString() }).eq('id', s.id).select();
  if (error) throw error; res.json({ ok: true, endsAt: data[0].ends_at, minutes });
}));
app.delete('/api/admin/tryout-sessions/:id', auth, wrap(async (req, res) => { // hapus sesi: siswa boleh mengerjakan dari awal
  const { error } = await sb.from('tryout_sessions').delete().eq('id', req.params.id);
  if (error) throw error; res.json({ ok: true });
}));

// Galat umum (file terlalu besar, JSON rusak, dll.) selalu dijawab dalam bentuk JSON
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File terlalu besar (maksimal 25 MB)' });
  if (err && err.type === 'entity.too.large') return res.status(400).json({ error: 'Data terlalu besar' });
  console.error(err); res.status(err && err.status ? err.status : 500).json({ error: (err && err.message) || 'Kesalahan server' });
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log(`API: http://localhost:${PORT}  |  Editor: http://localhost:${PORT}/admin`);
  const b = await sb.storage.createBucket(BUCKET, { public: true });
  if (b.error && !/exist|duplicate/i.test(b.error.message)) console.warn('Bucket gambar:', b.error.message);
  const t = await sb.from('questions').select('id, set_id, indicator_id').limit(1);
  if (t.error) console.error('Tidak bisa membaca tabel "questions":', t.error.message, '\n-> Sudah menjalankan migration-5.sql di Supabase? Cek juga SUPABASE_URL & SUPABASE_SERVICE_KEY.');
  else console.log('Terhubung ke Supabase.');
});
