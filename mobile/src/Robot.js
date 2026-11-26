import React from 'react';
import { View } from 'react-native';
import { C } from './theme';

// Robot sederhana dari View (tanpa gambar eksternal). size = lebar kepala.
export default function Robot({ size = 120 }) {
  const u = size / 120;
  const eye = (
    <View style={{ width: 38 * u, height: 38 * u, borderRadius: 19 * u, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 4 * u, borderColor: '#8A5A2B' }}>
      <View style={{ width: 16 * u, height: 16 * u, borderRadius: 8 * u, backgroundColor: '#3A2412' }} />
    </View>
  );
  const arm = (r) => <View style={{ width: 16 * u, height: 70 * u, borderRadius: 8 * u, backgroundColor: '#2C7FA6', marginTop: 8 * u, transform: [{ rotate: r }] }} />;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 4 * u, height: 14 * u, backgroundColor: '#8A5A2B' }} />
      <View style={{ width: 10 * u, height: 10 * u, borderRadius: 5 * u, backgroundColor: C.eye, marginTop: -20 * u, marginBottom: 10 * u }} />
      <View style={{ width: 120 * u, height: 100 * u, borderRadius: 26 * u, backgroundColor: '#2C7FA6', borderWidth: 5 * u, borderColor: '#1E6A8D', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
        {eye}{eye}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 * u }}>
        {arm('18deg')}
        <View style={{ width: 84 * u, height: 70 * u, borderRadius: 18 * u, backgroundColor: '#8A6A4B', marginHorizontal: 6 * u, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 34 * u, height: 34 * u, borderRadius: 8 * u, backgroundColor: '#2C7FA6' }} />
        </View>
        {arm('-18deg')}
      </View>
    </View>
  );
}
