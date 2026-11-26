import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { supabase } from './supabase';
import Robot from './Robot';

// Terjemahan pesan galat Supabase ke Bahasa Indonesia
const tr = (m = '') => {
  let x;
  if (/invalid login/i.test(m)) return 'Email atau kata sandi salah.';
  if (/already registered|already been registered/i.test(m)) return 'Email sudah terdaftar. Silakan masuk.';
  if (/not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Cek kotak masuk email Anda.';
  if ((x = m.match(/after (\d+) seconds?/i))) return `Tunggu ${x[1]} detik sebelum meminta kode lagi.`;
  if (/expired|invalid.*(token|otp|code)|otp/i.test(m)) return 'Kode salah atau sudah kedaluwarsa. Minta kode baru.';
  if (/different from the old/i.test(m)) return 'Kata sandi baru harus berbeda dari yang lama.';
  if (/password.*(least|short)/i.test(m)) return 'Kata sandi minimal 6 karakter.';
  if (/valid email|invalid.*email/i.test(m)) return 'Format email tidak valid.';
  if (/not authorized/i.test(m)) return 'Email ini belum bisa dikirimi pesan. Layanan email Supabase masih mode uji: aktifkan SMTP kustom.';
  if (/sending.*email|smtp/i.test(m)) return 'Gagal mengirim email. Periksa pengaturan SMTP di Supabase.';
  if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
  if (/network|fetch/i.test(m)) return 'Tidak ada koneksi internet.';
  return m || 'Terjadi kesalahan. Coba lagi.';
};

const TITLE = {
  login: ['Masuk', 'Masuk untuk melanjutkan belajar.'],
  register: ['Buat akun', 'Simpan progres belajar dan buka lebih banyak soal.'],
  forgot: ['Lupa kata sandi', 'Masukkan email akun Anda. Kami kirim kode untuk membuat kata sandi baru.'],
  reset: ['Kata sandi baru', 'Masukkan kode dari email, lalu buat kata sandi baru.'],
};

export default function AuthScreen({ onDone }) {
  const { top, bottom } = useSafeAreaInsets();
  const [mode, setMode] = useState('login'); // login | register | forgot | reset
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [pass, setPass] = useState(''), [pass2, setPass2] = useState(''), [code, setCode] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [info, setInfo] = useState('');
  const [wait, setWait] = useState(0), [verified, setVerified] = useState(false);
  const reg = mode === 'register';

  // hitung mundur sebelum boleh meminta kode lagi
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const go = (m) => { setMode(m); setErr(''); setInfo(''); };

  const submit = async () => {
    setErr(''); setInfo('');
    const em = email.trim();
    if (!em || !pass) return setErr('Isi email dan kata sandi.');
    if (reg && !name.trim()) return setErr('Isi nama panggilan.');
    if (reg && pass.length < 6) return setErr('Kata sandi minimal 6 karakter.');
    setBusy(true);
    try {
      if (reg) {
        const { data, error } = await supabase.auth.signUp({ email: em, password: pass, options: { data: { name: name.trim() } } });
        if (error) throw error;
        if (data.session) return onDone();
        setMode('login'); setPass(''); setInfo('Pendaftaran berhasil. Cek email Anda untuk konfirmasi, lalu masuk.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password: pass });
        if (error) throw error;
        onDone();
      }
    } catch (e) { setErr(tr(e.message)); }
    finally { setBusy(false); }
  };

  // Lupa kata sandi, langkah 1: kirim kode ke email
  const sendCode = async () => {
    setErr(''); setInfo('');
    const em = email.trim();
    if (!em) return setErr('Isi email Anda.');
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(em);
      if (error) throw error;
      setMode('reset'); setCode(''); setPass(''); setPass2(''); setVerified(false); setWait(60);
      setInfo('Jika email terdaftar, kode sudah dikirim. Cek kotak masuk dan folder spam.');
    } catch (e) { setErr(tr(e.message)); }
    finally { setBusy(false); }
  };

  // Langkah 2: cocokkan kode, lalu simpan kata sandi baru
  const doReset = async () => {
    setErr(''); setInfo('');
    const c = code.replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(c)) return setErr('Masukkan kode angka dari email.');
    if (pass.length < 6) return setErr('Kata sandi baru minimal 6 karakter.');
    if (pass !== pass2) return setErr('Konfirmasi kata sandi tidak sama.');
    setBusy(true);
    try {
      if (!verified) { // kode hanya bisa dipakai sekali, jadi jangan diverifikasi ulang saat mencoba lagi
        const v = await supabase.auth.verifyOtp({ email: email.trim(), token: c, type: 'recovery' });
        if (v.error) throw v.error;
        setVerified(true);
      }
      const u = await supabase.auth.updateUser({ password: pass });
      if (u.error) throw u.error;
      onDone();
    } catch (e) { setErr(tr(e.message)); }
    finally { setBusy(false); }
  };

  const Btn = ({ label, onPress }) => (
    <Pressable style={[s.btn, busy && { opacity: 0.6 }]} disabled={busy} onPress={onPress}>
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnT}>{label}</Text>}
    </Pressable>
  );
  const Link = ({ label, onPress, disabled }) => (
    <Pressable onPress={onPress} disabled={disabled} style={{ padding: 12, opacity: disabled ? 0.5 : 1 }}><Text style={s.link}>{label}</Text></Pressable>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.lav }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, paddingTop: top + 20, paddingBottom: bottom + 24 }}>
        <View style={{ alignItems: 'center', marginBottom: 8 }}><Robot size={70} /></View>
        <Text style={s.h}>{TITLE[mode][0]}</Text>
        <Text style={s.sub}>{mode === 'reset' ? `Kode dikirim ke ${email.trim()}. Masukkan kode itu dan kata sandi baru.` : TITLE[mode][1]}</Text>

        <View style={s.card}>
          {mode === 'register' && <TextInput style={s.input} placeholder="Nama panggilan" value={name} onChangeText={setName} autoCapitalize="words" />}
          {(mode === 'login' || mode === 'register' || mode === 'forgot') &&
            <TextInput style={s.input} placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />}
          {(mode === 'login' || mode === 'register') &&
            <TextInput style={s.input} placeholder="Kata sandi (min. 6 karakter)" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" />}
          {mode === 'reset' && <>
            <TextInput style={s.input} placeholder="Kode dari email" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={10} />
            <TextInput style={s.input} placeholder="Kata sandi baru (min. 6 karakter)" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" />
            <TextInput style={s.input} placeholder="Ulangi kata sandi baru" value={pass2} onChangeText={setPass2} secureTextEntry autoCapitalize="none" />
          </>}
          {!!err && <Text style={s.err}>{err}</Text>}
          {!!info && <Text style={s.info}>{info}</Text>}
          {mode === 'login' && <Pressable onPress={() => go('forgot')}><Text style={s.forgot}>Lupa kata sandi?</Text></Pressable>}
          {(mode === 'login' || mode === 'register') && <Btn label={reg ? 'Daftar' : 'Masuk'} onPress={submit} />}
          {mode === 'forgot' && <Btn label="Kirim kode" onPress={sendCode} />}
          {mode === 'reset' && <Btn label="Simpan kata sandi baru" onPress={doReset} />}
        </View>

        {(mode === 'login' || mode === 'register') && <>
          <Link label={reg ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'} onPress={() => go(reg ? 'login' : 'register')} />
          <Pressable onPress={onDone} style={s.guest}><Text style={s.guestT}>Lanjut tanpa akun</Text></Pressable>
          <Text style={s.note}>Tanpa akun, hanya soal gratis yang terbuka dan progres tidak tersimpan.</Text>
        </>}
        {mode === 'forgot' && <Link label="Kembali ke masuk" onPress={() => go('login')} />}
        {mode === 'reset' && <>
          <Link label={wait > 0 ? `Kirim ulang kode (${wait} dtk)` : 'Kirim ulang kode'} disabled={wait > 0 || busy} onPress={sendCode} />
          <Link label="Kembali ke masuk" onPress={() => go('login')} />
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  h: { fontSize: 30, fontWeight: '800', color: C.ink, textAlign: 'center' }, sub: { color: C.sub, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, gap: 12 },
  input: { backgroundColor: C.bg, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: C.ink },
  btn: { backgroundColor: C.dark, borderRadius: 22, paddingVertical: 16, alignItems: 'center' }, btnT: { color: '#fff', fontWeight: '800', fontSize: 16 },
  err: { color: C.bad, fontWeight: '600' }, info: { color: C.ok, fontWeight: '600' },
  forgot: { color: C.pri, fontWeight: '700', textAlign: 'right' },
  link: { color: C.pri, fontWeight: '700', textAlign: 'center' },
  guest: { borderWidth: 1.5, borderColor: C.line, backgroundColor: '#fff', borderRadius: 22, paddingVertical: 14, alignItems: 'center' }, guestT: { fontWeight: '700', color: C.ink },
  note: { color: C.sub, fontSize: 12, textAlign: 'center', marginTop: 10 },
});
