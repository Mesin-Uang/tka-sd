// Cadangan jika backend belum bisa dihubungi
export const DUMMY = [
  { id: 'mtk-1', subject: 'matematika', text: 'Hasil dari $\\frac{1}{2} + \\frac{1}{4}$ adalah ...', image: '',
    options: { A: '$\\frac{2}{6}$', B: '$\\frac{2}{4}$', C: '$\\frac{3}{4}$', D: '$\\frac{1}{8}$' }, answer: 'C',
    explanation: 'Samakan penyebutnya dulu. $\\frac{1}{2} = \\frac{2}{4}$, sehingga $\\frac{2}{4} + \\frac{1}{4} = \\frac{3}{4}$.', explanationImage: '' },
  { id: 'bin-1', subject: 'bahasa-indonesia', text: 'Kata baku dari kata "apotik" yang benar adalah ...', image: '',
    options: { A: 'apotek', B: 'apotik', C: 'afotek', D: 'apoteck' }, answer: 'A',
    explanation: 'Menurut KBBI, bentuk bakunya adalah "apotek". Kata "apotik" adalah bentuk tidak baku.', explanationImage: '' },
];
