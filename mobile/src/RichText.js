import React, { useEffect, useState } from 'react';
import { Text, View, Image } from 'react-native';
import { WebView } from 'react-native-webview';
import { C } from './theme';
import { imgUrl } from './api';

const page = (txt, size, color, weight) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<style>body{margin:0;font:${weight} ${size}px/1.5 -apple-system,Roboto,sans-serif;color:${color};background:transparent;white-space:pre-wrap}</style></head>
<body><div id="t"></div><script>
var el=document.getElementById('t');el.textContent=${JSON.stringify(txt)};
function done(){window.ReactNativeWebView.postMessage(String(Math.ceil(document.getElementById('t').getBoundingClientRect().height)))}
window.onload=function(){try{renderMathInElement(el,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false})}catch(e){}done();setTimeout(done,400)};
</script></body></html>`;

// Teks biasa -> <Text>. Ada persamaan ($...$) -> KaTeX di WebView.
export function RichText({ text = '', size = 16, color = C.ink, weight = '400', style }) {
  const [h, setH] = useState(size * 2);
  if (!text.includes('$')) return <Text style={[{ fontSize: size, color, fontWeight: weight, lineHeight: size * 1.5 }, style]}>{text}</Text>;
  return (
    <View style={[{ height: h }, style]}>
      <WebView originWhitelist={['*']} source={{ html: page(text, size, color, weight) }} scrollEnabled={false}
        style={{ backgroundColor: 'transparent' }} onMessage={(e) => setH(Math.max(Number(e.nativeEvent.data) + 2, size * 1.5))} />
    </View>
  );
}

// Gambar mengikuti rasio aslinya, latar putih/transparan: menyatu dengan kartu (tanpa bidang biru di sisi gambar)
export function Pic({ uri }) {
  const [ratio, setRatio] = useState(null);
  const url = imgUrl(uri);
  useEffect(() => {
    if (!url) return;
    Image.getSize(url, (w, h) => h > 0 && setRatio(w / h), () => setRatio(1.5));
  }, [url]);
  if (!url) return null;
  return (
    <Image source={{ uri: url }} resizeMode="contain"
      style={{ width: '100%', aspectRatio: ratio || 1.5, maxHeight: 360, marginTop: 12, backgroundColor: 'transparent' }} />
  );
}
