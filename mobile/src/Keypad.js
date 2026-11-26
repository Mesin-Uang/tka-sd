import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { keypadRows, PAD_HINT, OPS } from './guided';

// Papan tombol khusus: hanya tombol yang diizinkan untuk kotak yang sedang diisi.
export default function Keypad({ pad, onKey, onClose }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingBottom: bottom + 10 }]}>
      <View style={s.bar}>
        <Text style={s.hint}>{PAD_HINT[pad] || ''}</Text>
        <Pressable onPress={onClose} style={s.close}><Text style={s.closeT}>Tutup</Text></Pressable>
      </View>
      {keypadRows(pad).map((r, i) => (
        <View key={i} style={s.row}>
          {r.map((k, j) => (k === ''
            ? <View key={j} style={s.spacer} />
            : (
              <Pressable key={j} onPress={() => onKey(k)} style={({ pressed }) => [s.key, OPS.includes(k) && s.keyOp, k === '⌫' && s.keyDel, pressed && { opacity: 0.6 }]}>
                <Text style={[s.keyT, OPS.includes(k) && { color: C.pri }]}>{k}</Text>
              </Pressable>
            )))}
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 12, paddingTop: 10, ...shadow, shadowOffset: { width: 0, height: -4 } },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, paddingBottom: 8 },
  hint: { color: C.sub, fontWeight: '600' }, close: { backgroundColor: C.lav, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 12 }, closeT: { color: C.pri, fontWeight: '800' },
  row: { flexDirection: 'row' },
  key: { flex: 1, height: 54, margin: 4, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }, keyOp: { backgroundColor: C.lav }, keyDel: { backgroundColor: C.badBg },
  spacer: { flex: 1, margin: 4 }, keyT: { fontSize: 24, fontWeight: '800', color: C.ink },
});
