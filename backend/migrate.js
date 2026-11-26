// Memindahkan soal lama (data/questions.json) + gambar (uploads/) ke Supabase. Aman dijalankan ulang.
require('dotenv').config();
const fs = require('fs'), path = require('path');
const { createClient } = require('@supabase/supabase-js');
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
const BUCKET = 'soal', MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

async function moveImage(u) {
  if (!u || !u.startsWith('/uploads/')) return u || '';
  const file = path.join(__dirname, 'uploads', path.basename(u));
  if (!fs.existsSync(file)) { console.warn('  gambar tidak ditemukan, dilewati:', u); return ''; }
  const name = path.basename(u);
  const { error } = await sb.storage.from(BUCKET).upload(name, fs.readFileSync(file), { contentType: MIME[path.extname(name).toLowerCase()] || 'image/png', upsert: true });
  if (error) throw error;
  return sb.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
}
(async () => {
  await sb.storage.createBucket(BUCKET, { public: true }); // abaikan jika sudah ada
  const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'questions.json'), 'utf8'));
  for (const q of list) {
    const row = { id: q.id, subject: q.subject, text: q.text, image: await moveImage(q.image), options: q.options, answer: q.answer || '', type: q.type || 'pg', answers: q.answers || [], statements: q.statements || [],
      explanation: q.explanation || '', explanation_image: await moveImage(q.explanationImage) };
    const { error } = await sb.from('questions').upsert(row);
    if (error) throw error;
    console.log('OK  ', q.id);
  }
  console.log(`Selesai: ${list.length} soal dipindahkan ke Supabase.`);
})().catch((e) => { console.error('GAGAL:', e.message); process.exit(1); });
