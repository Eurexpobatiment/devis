/* Devis réserves – Eurexpo · import de prix hors BPU (devis d'un prestataire).
 * Lit un PDF (texte, pas un scan), un Excel ou un CSV et en tire, pour chaque n° de réserve, un prix unitaire et une quantité.
 * Format attendu : une ligne par réserve, n° de réserve en premier, puis la désignation, le PU HT et la quantité
 * (comme les devis Axial). Une colonne de total en plus est reconnue (PU × Qté = total) et ignorée. */

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let charge = null;
function pdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return charge = charge || new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => { charge = null; ko(new Error('Impossible de charger le lecteur PDF (connexion ?)')); };
    document.head.appendChild(s);
  });
}

const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const RE_NUM = /^\d{1,6}$/;
const RE_MONTANT = /^-?\d[\d\s  ]*([.,]\d+)?\s*€?$/;
const estVide = t => /^[-–—]$/.test(String(t).trim());
const nombre = t => {
  const n = Number(String(t).replace(/[\s  €]/g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
};
const proche = (a, b) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.002);

/* Une ligne (liste de cellules / morceaux de texte, de gauche à droite) → {num, pu, qte, des} ou null */
export function lireLigne(cellules) {
  const t = cellules.map(c => String(c == null ? '' : c).trim()).filter(Boolean);
  if (t.length < 2 || !RE_NUM.test(t[0])) return null;
  // valeurs chiffrées en fin de ligne (ou « - » = sans prix)
  let i = t.length;
  while (i > 1 && (RE_MONTANT.test(t[i - 1]) || estVide(t[i - 1]))) i--;
  let fin = t.slice(i).map(x => estVide(x) ? null : nombre(x));
  const des = t.slice(1, i).join(' ');
  // PU · Qté · Total : on garde PU et Qté si PU × Qté = Total
  if (fin.length >= 3) {
    const [a, b, c] = fin.slice(-3);
    if (a !== null && b !== null && c !== null && proche(a * b, c)) fin = [a, b];
    else if (fin.slice(-3).every(x => x === null)) fin = [null];
    else fin = fin.slice(-2);
  }
  if (!fin.length) return des ? { num: t[0], pu: null, qte: null, des } : null;
  if (fin.length === 1) return { num: t[0], pu: fin[0], qte: null, des };
  return { num: t[0], pu: fin[0], qte: fin[1], des };
}

// Dédoublonne par n° (la dernière occurrence avec un prix l'emporte)
function unique(lignes) {
  const m = new Map();
  lignes.forEach(l => { if (l && (!m.has(l.num) || l.pu !== null)) m.set(l.num, l); });
  return [...m.values()];
}

async function lirePdf(octets) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(octets) }).promise;
  const res = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // regroupe les morceaux de texte par ligne (même hauteur à 2,5 pt près)
    const rangs = [];
    tc.items.filter(it => String(it.str).trim()).forEach(it => {
      const y = it.transform[5], x = it.transform[4];
      let r = rangs.find(g => Math.abs(g.y - y) <= 2.5);
      if (!r) rangs.push(r = { y, items: [] });
      r.items.push({ x, s: it.str });
    });
    rangs.sort((a, b) => b.y - a.y).forEach(r => {
      const l = lireLigne(r.items.sort((a, b) => a.x - b.x).map(i => i.s));
      if (l) res.push(l);
    });
  }
  if (!res.length) throw new Error('Aucune ligne « n° de réserve · désignation · prix » trouvée dans ce PDF (scan ou mise en page différente ?).');
  return unique(res);
}

async function lireTableur(octets, sheetjs) {
  const X = await sheetjs();
  const wb = X.read(octets, { type: 'array' });
  const res = [];
  wb.SheetNames.forEach(n => {
    const aoa = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
    // en-têtes reconnues : N° / PU (prix unitaire, unité H.T.) / Qté (quantité)
    const h = aoa.findIndex(r => r.some(c => /^(pu|prix unitaire|unite h\.?t|p\.u)/.test(norm(c))));
    if (h >= 0) {
      const H = aoa[h].map(norm);
      const iPu = H.findIndex(c => /^(pu|prix unitaire|unite h\.?t|p\.u)/.test(c));
      const iQ = H.findIndex(c => /^(qte|quantite|qt)/.test(c));
      let iN = H.findIndex(c => /^(n°|no|num|reserve)/.test(c));
      aoa.slice(h + 1).forEach(r => {
        const num = String(iN >= 0 ? r[iN] : r.find(c => String(c).trim() !== '')).trim();
        if (!RE_NUM.test(num)) return;
        const v = c => (c === '' || c == null || estVide(c)) ? null : (typeof c === 'number' ? c : nombre(c));
        res.push({ num, pu: v(r[iPu]), qte: iQ >= 0 ? v(r[iQ]) : null, des: '' });
      });
    } else aoa.forEach(r => { const l = lireLigne(r.map(c => typeof c === 'number' ? String(c).replace('.', ',') : c)); if (l) res.push(l); });
  });
  if (!res.length) throw new Error('Aucune ligne « n° de réserve · prix » trouvée dans ce fichier.');
  return unique(res);
}

export async function lire(fichier, sheetjs) {
  const octets = await fichier.arrayBuffer();
  const debut = String.fromCharCode.apply(null, new Uint8Array(octets.slice(0, 5)));
  if (debut === '%PDF-' || /\.pdf$/i.test(fichier.name)) return lirePdf(octets);
  return lireTableur(octets, sheetjs);
}
