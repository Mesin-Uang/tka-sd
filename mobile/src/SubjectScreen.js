import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { fetchSets, fetchGuidedList, fetchTryouts } from './api';
import Robot from './Robot';

export default function SubjectScreen({ subject, onBack, onStart, onGuided, onIsian, onTryout, loggedIn }) {
  const { top, bottom } = useSafeAreaInsets();
  const [guided, setGuided] = useState([]), [isian, setIsian] = useState([]), [tryouts, setTryouts] = useState([]), [sets, setSets] = useState(undefined), [offline, setOffline] = useState(false), [note, setNote] = useState('');
  useEffect(() => { fetchGuidedList(subject.id).then(setGuided); fetchGuidedList(subject.id, 'isian').then(setIsian); fetchTryouts(subject.id).then(setTryouts); fetchSets(subject.id).then(({ items, offline }) => { setSets(items); setOffline(offline); }); }, []);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[s.hero, { paddingTop: top + 10 }]}>
        <Pressable onPress={onBack} style={s.circle}><Text style={s.chev}>‹</Text></Pressable>
        <View style={{ alignItems: 'center', marginTop: 0 }}><Robot size={80} /></View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottom + 30 }}>
        <Text style={s.tag}>TKA SD/MI</Text>
        <Text style={s.name}>{subject.name}</Text>
        <Text style={s.desc}>Pilih set latihan. Jawab dulu, pembahasan muncul setelah kamu memeriksa jawaban.</Text>
        {offline && <Text style={s.offline}>Server tidak terhubung — memakai soal contoh.</Text>}
        {!!note && <Text style={s.note}>{note}</Text>}

        {guided.length > 0 && (
          <>
            <Text style={s.section}>Latihan Terpandu</Text>
            {guided.map((g) => (
              <Pressable key={g.id} onPress={() => onGuided && onGuided(g)} style={({ pressed }) => [s.set, pressed && { opacity: 0.85 }]}>
                <View style={[s.no, { backgroundColor: C.sunBg }]}><Text style={s.noT}>🪜</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.setT}>{g.title}</Text>
                  <Text style={s.setD}>{g.stepCount} langkah • diisi dengan papan tombol</Text>
                </View>
                <Text style={s.go}>Mulai</Text>
              </Pressable>
            ))}
          </>
        )}
        {isian.length > 0 && (
          <>
            <Text style={s.section}>Soal Isian</Text>
            {isian.map((g, i) => (
              <Pressable key={g.id} onPress={() => onIsian && onIsian(isian, i)} style={({ pressed }) => [s.set, pressed && { opacity: 0.85 }]}>
                <View style={[s.no, { backgroundColor: C.okBg }]}><Text style={s.noT}>✏️</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.setT}>{g.title}</Text>
                  <Text style={s.setD}>Isi jawabanmu sendiri</Text>
                </View>
                <Text style={s.go}>Mulai</Text>
              </Pressable>
            ))}
          </>
        )}
        {tryouts.length > 0 && (
          <>
            <Text style={s.section}>Tryout</Text>
            {tryouts.map((t) => {
              const done = t.status === 'submitted' || t.status === 'ended';
              return (
                <Pressable key={t.id} onPress={() => onTryout && onTryout(t)} style={({ pressed }) => [s.set, pressed && { opacity: 0.85 }]}>
                  <View style={[s.no, { backgroundColor: C.badBg }]}><Text style={s.noT}>⏱️</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.setT}>{t.title}</Text>
                    <Text style={s.setD}>{t.questionCount} soal • {t.durationMinutes} menit • sekali jalan{!loggedIn ? ' • masuk untuk mengerjakan' : ''}</Text>
                  </View>
                  <Text style={s.go}>{done ? (t.score != null ? `Skor ${t.score}` : 'Hasil') : t.status === 'in_progress' ? 'Lanjutkan' : 'Mulai'}</Text>
                </Pressable>
              );
            })}
          </>
        )}
        {(guided.length > 0 || isian.length > 0 || tryouts.length > 0) && <Text style={s.section}>Latihan Soal TKA</Text>}
        {sets === undefined && <ActivityIndicator color={C.pri} style={{ marginTop: 30 }} />}
        {sets && sets.length === 0 && <Text style={s.empty}>Belum ada set soal yang terbit.</Text>}
        {sets && sets.map((x, idx) => {
          const done = x.answered || 0, pct = x.count ? Math.min(100, (done / x.count) * 100) : 0;
          return (
            <Pressable key={x.id} onPress={() => (x.locked ? setNote('Set ini khusus Premium. Paket Premium akan segera hadir.') : (setNote(''), onStart(x)))}
              style={({ pressed }) => [s.set, x.locked && s.setLocked, pressed && { opacity: 0.85 }]}>
              <View style={[s.no, x.locked && { backgroundColor: '#E4E4E4' }]}><Text style={s.noT}>{x.locked ? '🔒' : idx + 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.setT}>{x.title}</Text>
                <Text style={s.setD}>{x.count} soal{x.locked ? ' • Premium' : ''}</Text>
                {!x.locked && done > 0 && (
                  <>
                    <View style={s.bar}><View style={[s.fill, { width: `${pct}%` }]} /></View>
                    <Text style={s.prog}>{done}/{x.count} dijawab • {x.correct || 0} benar</Text>
                  </>
                )}
              </View>
              <Text style={[s.go, x.locked && { color: C.sub, backgroundColor: '#E4E4E4' }]}>{x.locked ? 'Terkunci' : done > 0 ? 'Lanjut' : 'Mulai'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: C.lav, paddingHorizontal: 16, paddingBottom: 18, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  circle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, chev: { fontSize: 28, marginTop: -3 },
  section: { fontSize: 17, fontWeight: '800', color: C.ink, marginTop: 8, marginBottom: 10 },
  tag: { color: C.pri, fontWeight: '700', fontSize: 13 }, name: { fontSize: 28, fontWeight: '800', marginTop: 2, color: C.ink },
  desc: { color: C.sub, marginTop: 6, lineHeight: 21, marginBottom: 14 },
  offline: { backgroundColor: C.sunBg, color: '#8A5A00', padding: 10, borderRadius: 12, marginBottom: 12, fontSize: 13 },
  note: { backgroundColor: C.sunBg, color: '#8A5A00', padding: 12, borderRadius: 12, marginBottom: 12, fontWeight: '600' },
  empty: { textAlign: 'center', color: C.sub, marginTop: 40 },
  set: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 22, padding: 14, marginBottom: 12, ...shadow },
  setLocked: { backgroundColor: '#F4F4F4' },
  no: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.lav, alignItems: 'center', justifyContent: 'center' }, noT: { fontWeight: '800', color: C.pri, fontSize: 18 },
  setT: { fontSize: 17, fontWeight: '700', color: C.ink }, setD: { fontSize: 13, color: C.sub, marginTop: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden', marginTop: 8 }, fill: { height: 6, borderRadius: 3, backgroundColor: C.pri },
  prog: { fontSize: 12, color: C.sub, marginTop: 4 },
  go: { color: '#fff', backgroundColor: C.dark, fontWeight: '700', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, overflow: 'hidden' },
});
