-- Jalankan SEKALI di Supabase (SQL Editor): menambah jenis soal baru pada tabel yang sudah ada.
alter table public.questions add column if not exists type       text  not null default 'pg';
alter table public.questions add column if not exists answers    jsonb not null default '[]'::jsonb;  -- PG kompleks: ["A","C"]
alter table public.questions add column if not exists statements jsonb not null default '[]'::jsonb;  -- Benar/Salah: [{"text":"...","value":true}, ...]
alter table public.questions drop constraint if exists questions_answer_check;
alter table public.questions alter column answer set default '';
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check check (type in ('pg', 'pg_kompleks', 'benar_salah'));

-- Dua soal contoh untuk mencoba jenis baru (boleh dihapus lewat editor)
insert into public.questions (id, subject, type, text, options, answer, answers, statements, explanation) values
('mtk-kompleks-1', 'matematika', 'pg_kompleks', 'Manakah yang merupakan bilangan genap? (pilih semua yang benar)',
  '{"A":"12","B":"15","C":"20","D":"27"}', '', '["A","C"]', '[]', 'Bilangan genap habis dibagi 2, yaitu 12 dan 20.'),
('bin-bs-1', 'bahasa-indonesia', 'benar_salah', 'Tentukan benar atau salah pernyataan berikut tentang kata baku!',
  '{"A":"","B":"","C":"","D":""}', '', '[]',
  '[{"text":"Kata apotek adalah kata baku.","value":true},{"text":"Kata analisa adalah kata baku.","value":false},{"text":"Kata kualitas adalah kata baku.","value":true}]',
  'Bentuk baku yang benar adalah apotek, analisis, dan kualitas.')
on conflict (id) do nothing;
