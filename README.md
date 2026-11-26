# Latihan TKA SD (Expo + Backend + Editor)

## 1. Jalankan backend & editor
    cd backend
    npm install
    ADMIN_KEY=rahasiaku npm start      # tanpa ADMIN_KEY, kuncinya "admin123"
Editor soal: http://localhost:4000/admin  (isi "Kunci admin" di pojok kanan atas)

## 2. Jalankan aplikasi
    cd mobile
    npm install
    npx expo install --fix             # menyesuaikan versi paket dengan SDK Expo terbaru
Edit `mobile/src/config.js` → isi `API_URL` dengan IP komputer (mis. http://192.168.1.10:4000).
    npx expo start                     # scan QR dengan Expo Go

## Catatan
- Soal disimpan di `backend/data/questions.json`, gambar di `backend/uploads/`. Cadangkan kedua folder ini.
- Persamaan ditulis dengan tanda dolar: `$\frac{1}{2} + 3^2$` (dirender KaTeX, perlu internet).
- Aplikasi memakai soal contoh bawaan jika server tidak terhubung.
