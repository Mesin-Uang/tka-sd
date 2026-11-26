import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { fetchReport } from './api';

const NAMES = { matematika: 'Matematika', 'bahasa-indonesia': 'Bahasa Indonesia' };
// Ketepatan >= 80% kuat, 60-79% cukup, di bawah 60% perlu latihan
const level = (p) => (p >= 0.8 ? { t: 'Kuat', c: C.ok, bg: C.okBg } : p >= 0.6 ? { t: 'Cukup', c: '#8A5A00', bg: C.sunBg } : { t: 'Perlu latihan', c: C.bad, bg: C.badBg });

export default function ReportScreen({ onBack }) {
  const { top, bottom } = useSafeAreaInsets();
  const [data, setData] = useState(undefined); // undefined = memuat, null = gagal
  useEffect(() => { fetchReport().then(setData); }, []);

  const Head = (
    <View style={[s.head, { paddingTop: top + 10 }]}>
      <Pressable onPress={onBack} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
      <Text style={s.title}>Laporan Belajar</Text>
      <View style={{ width: 40 }} />
    </View>
  );
  if (data === undefined) return <View style={s.root}>{Head}<ActivityIndicator color={C.pri} style={{ marginTop: 60 }} /></View>;
  if (data === null) return <View style={s.root}>{Head}<Text style={s.empty}>Laporan tidak bisa dimuat. Pastikan server menyala dan internet tersambung.</Text></View>;
  const items = data.items || [];
  if (!items.length) return <View style={s.root}>{Head}<Text style={s.empty}>Belum ada data. Kerjakan beberapa soal dulu, nanti kelemahanmu muncul di sini.</Text></View>;

  const weak = items.filter((x) => x.correct / x.total < 0.6).slice(0, 3);
  return (
    <View style={s.root}>
      {Head}
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottom + 40 }}>
        <View style={[s.card, { backgroundColor: weak.length ? C.badBg : C.okBg }]}>
          <Text style={[s.sumT, { color: weak.length ? C.bad : C.ok }]}>{weak.length ? 'Prioritas latihan' : 'Hebat! Tidak ada materi yang lemah.'}</Text>
          {weak.map((x) => <Text key={x.subject + x.indicator} style={s.sumRow}>• {x.indicator}</Text>)}
        </View>

        {['matematika', 'bahasa-indonesia'].map((sub) => {
          const rows = items.filter((x) => x.subject === sub);
          if (!rows.length) return null;
          return (
            <View key={sub}>
              <Text style={s.section}>{NAMES[sub]}</Text>
              {rows.map((x) => {
                const p = x.correct / x.total, lv = level(p);
                return (
                  <View key={x.indicator} style={s.card}>
                    <View style={s.rowTop}>
                      <Text style={s.ind}>{x.indicator}</Text>
                      <Text style={[s.chip, { color: lv.c, backgroundColor: lv.bg }]}>{lv.t}</Text>
                    </View>
                    <View style={s.bar}><View style={[s.fill, { width: `${Math.max(p * 100, 4)}%`, backgroundColor: lv.c }]} /></View>
                    <Text style={s.sub}>Benar {x.correct} dari {x.total} soal ({Math.round(p * 100)}%)</Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { fontSize: 17, fontWeight: '700', color: C.ink },
  empty: { textAlign: 'center', color: C.sub, marginTop: 60, paddingHorizontal: 30, lineHeight: 22 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16, marginBottom: 12, ...shadow },
  sumT: { fontSize: 17, fontWeight: '800' }, sumRow: { marginTop: 6, fontSize: 15, color: C.ink },
  section: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 14, marginBottom: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, ind: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  chip: { fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', marginTop: 12 }, fill: { height: 8, borderRadius: 4 },
  sub: { marginTop: 8, color: C.sub, fontSize: 13 },
});
