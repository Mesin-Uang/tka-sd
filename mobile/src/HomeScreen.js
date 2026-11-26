import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';

export const SUBJECTS = [
  { id: 'matematika', name: 'Matematika', icon: '∑', desc: 'Pecahan, bangun datar, hitungan', tint: C.lav2 },
  { id: 'bahasa-indonesia', name: 'Bahasa Indonesia', icon: 'Aa', desc: 'Kata baku, bacaan, ide pokok', tint: C.sunBg },
];
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export default function HomeScreen({ stats, onOpen, me, onLogout, onLogin }) {
  const { top } = useSafeAreaInsets();
  const acc = stats.answered ? Math.round((stats.correct / stats.answered) * 100) : 0;
  const today = new Date().getDay();
  const bars = stats.week.map((v, d) => (d === today ? stats.todayCount : v));
  const max = Math.max(...bars, 5);
  const badges = [
    { n: 'Pemula', e: '🌱', on: stats.answered >= 1, bg: C.sunBg },
    { n: 'Jawaban Tepat', e: '🎯', on: stats.correct >= 1, bg: C.lav2 },
    { n: 'Tuntas', e: '🏆', on: stats.finished >= 1, bg: '#FFD9E0' },
  ];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, paddingTop: top + 16, paddingBottom: 40 }}>
      <View style={s.top}>
        <View style={{ flex: 1 }}>
          <Text style={s.hello}>Halo, {me ? me.name : 'Tamu'}</Text>
          <Text style={[s.plan, me && me.premium && s.planPrem]}>{me ? (me.premium ? 'Paket Premium' : 'Paket Gratis') : 'Belum masuk • progres tidak tersimpan'}</Text>
        </View>
        <Pressable onPress={me ? onLogout : onLogin} style={s.logout}><Text style={s.logoutT}>{me ? 'Keluar' : 'Masuk'}</Text></Pressable>
      </View>
      <Text style={s.title}>Progres Saya</Text>
      <View style={s.row}>
        <View style={[s.stat, { backgroundColor: C.lav }]}><Text style={s.statL}>Akurasi</Text><Text style={s.statV}>{acc}<Text style={{ fontSize: 18 }}>%</Text></Text></View>
        <View style={[s.stat, { backgroundColor: C.lav2 }]}><Text style={s.statL}>Soal dijawab</Text><Text style={s.statV}>{stats.answered}</Text></View>
      </View>

      <Text style={s.section}>Mata pelajaran</Text>
      {SUBJECTS.map((x) => (
        <Pressable key={x.id} onPress={() => onOpen(x)} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
          <View style={[s.icon, { backgroundColor: x.tint }]}><Text style={s.iconT}>{x.icon}</Text></View>
          <View style={{ flex: 1 }}><Text style={s.cardT}>{x.name}</Text><Text style={s.cardD}>{x.desc}</Text></View>
          <Text style={{ fontSize: 22, color: C.sub }}>›</Text>
        </Pressable>
      ))}

      <View style={s.secRow}><Text style={s.section}>Lencana</Text><Text style={s.count}>{badges.filter((b) => b.on).length}</Text></View>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        {badges.map((b) => (
          <View key={b.n} style={{ alignItems: 'center', flex: 1, opacity: b.on ? 1 : 0.35 }}>
            <View style={[s.badge, { backgroundColor: b.bg }]}><Text style={{ fontSize: 32 }}>{b.e}</Text></View>
            <Text style={s.badgeT}>{b.n}</Text>
          </View>
        ))}
      </View>

      <View style={s.act}>
        <Text style={{ color: '#fff', fontSize: 13 }}>Aktivitas minggu ini</Text>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '700', marginTop: 2 }}>{bars.reduce((a, b) => a + b, 0)} <Text style={{ fontSize: 14, fontWeight: '400' }}>soal</Text></Text>
        <View style={s.bars}>
          {bars.map((v, d) => (
            <View key={d} style={{ alignItems: 'center', flex: 1 }}>
              <View style={{ height: 110, justifyContent: 'flex-end' }}>
                <View style={{ width: 28, height: Math.max(12, (v / max) * 100), borderRadius: 8, backgroundColor: d === today ? '#5FB4DC' : '#3A3A3A' }} />
              </View>
              <Text style={{ color: '#9A9A9A', fontSize: 11, marginTop: 8 }}>{DAYS[d]}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 12 },
  hello: { fontSize: 15, fontWeight: '700', color: C.ink }, plan: { fontSize: 12, color: C.sub, marginTop: 2 }, planPrem: { color: '#8A5A00', fontWeight: '700' },
  logout: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 18, borderWidth: 1.5, borderColor: C.line }, logoutT: { fontWeight: '700', color: C.ink },
  title: { fontSize: 28, fontWeight: '800', color: C.ink, marginBottom: 16 }, row: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, borderRadius: 22, padding: 18, height: 110, justifyContent: 'space-between' }, statL: { fontSize: 13, fontWeight: '600', color: C.ink }, statV: { fontSize: 36, fontWeight: '500', color: C.ink },
  section: { fontSize: 19, fontWeight: '700', color: C.ink, marginTop: 24, marginBottom: 12 }, secRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { backgroundColor: C.pri, color: '#fff', fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden', marginTop: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 22, padding: 14, marginBottom: 10, ...shadow },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, iconT: { fontSize: 20, fontWeight: '800', color: C.pri },
  cardT: { fontSize: 16, fontWeight: '700', color: C.ink }, cardD: { fontSize: 13, color: C.sub, marginTop: 2 },
  badge: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.8)' }, badgeT: { fontSize: 12, fontWeight: '600', marginTop: 8, textAlign: 'center', color: C.ink },
  act: { backgroundColor: C.dark, borderRadius: 26, padding: 20, marginTop: 26 }, bars: { flexDirection: 'row', marginTop: 18 },
});
