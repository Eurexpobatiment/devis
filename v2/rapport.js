/* Devis réserves – Eurexpo · édition de rapport : toutes les réserves de la dernière synchronisation,
 * filtrées (événement, hall, zone, lot, état, entreprise, article BPU, dates, texte), regroupées, puis sorties en PDF ou Excel. */
import * as L from './logic.js?v=5';
import * as OUT from './sortie.js?v=12';

const C = OUT.C;
const cmpTxt = (a, b) => String(a || '').localeCompare(String(b || ''), 'fr', { numeric: true, sensitivity: 'base' });

/* Filtres à choix multiples (k : champ de la ligne ; vide : libellé quand le champ n'est pas rempli) */
export const DIMS = [
  { k: 'ev', lib: 'Événement', vide: '(sans événement)' },
  { k: 'hall', lib: 'Hall' },
  { k: 'plan', lib: 'Zone / plan', vide: '(sans zone)' },
  { k: 'emp', lib: 'Emplacement', vide: '(sans emplacement)' },
  { k: 'lot', lib: 'Lot', vide: '(sans lot)' },
  { k: 'etat', lib: 'État', vide: '(sans état)' },
  { k: 'entr', lib: 'Entreprise', vide: '(sans entreprise)' },
  { k: 'art', lib: 'Article BPU' },
  { k: 'fact', lib: 'Facturable au salon' }
];
const DIM = k => DIMS.find(d => d.k === k);
export const valeur = (l, k) => { const d = DIM(k); return l[k] || (d && d.vide) || ''; };

/* Colonnes du rapport (w : largeur relative dans le PDF ; xl : largeur Excel) */
export const COLS = [
  { k: 'num', lib: 'N°', w: 36, xl: 8, al: 'center' },
  { k: 'ev', lib: 'Événement', w: 78, xl: 22 },
  { k: 'plan', lib: 'Hall / zone', w: 70, xl: 20 },
  { k: 'emp', lib: 'Emplacement', w: 70, xl: 20 },
  { k: 'lot', lib: 'Lot', w: 70, xl: 20 },
  { k: 'constat', lib: 'Constat', w: 110, xl: 28 },
  { k: 'obs', lib: 'Observations', w: 130, xl: 34 },
  { k: 'etat', lib: 'État', w: 48, xl: 12, al: 'center' },
  { k: 'cre', lib: 'Création', w: 60, xl: 12, al: 'center' },
  { k: 'entr', lib: 'Entreprise', w: 70, xl: 20 },
  { k: 'code', lib: 'Code BPU', w: 34, xl: 9, al: 'center' },
  { k: 'des', lib: 'Désignation', w: 130, xl: 36 },
  { k: 'unite', lib: 'Unité', w: 34, xl: 7, al: 'center' },
  { k: 'qte', lib: 'Qté', w: 26, xl: 6, al: 'center' },
  { k: 'pu', lib: 'PU HT', w: 52, xl: 12, al: 'right', eur: true },
  { k: 'rem', lib: 'Remise %', w: 40, xl: 10, al: 'center' },   // vide dans l'appli : à saisir dans l'Excel, le montant HT se recalcule
  { k: 'mt', lib: 'Montant HT', w: 60, xl: 14, al: 'right', eur: true }
];
export const COLS_DEF = ['num', 'ev', 'plan', 'emp', 'lot', 'constat', 'obs', 'etat', 'des', 'qte', 'mt'];

/* ---------- Version anglaise (case « Version anglaise ») ----------
 * Les intitulés fixes du rapport viennent de ce dictionnaire ; les textes des réserves (constat, observations, zones…)
 * sont traduits à part (traduction.js) avant la fabrication. R.en = true : rapport en anglais. */
export const EN = {
  'N°': 'No.', 'Événement': 'Event', 'Hall / zone': 'Hall / area', 'Emplacement': 'Location', 'Lot': 'Trade package', 'Constat': 'Finding',
  'Observations': 'Remarks', 'État': 'Status', 'Création': 'Created', 'Entreprise': 'Contractor', 'Code BPU': 'Rate code', 'Désignation': 'Description',
  'Unité': 'Unit', 'Qté': 'Qty', 'PU HT': 'Unit price excl. VAT', 'Remise %': 'Discount %', 'Montant HT': 'Amount excl. VAT',
  'Hall': 'Hall', 'Zone / plan': 'Area / plan', 'Article BPU': 'Schedule of rates item', 'Facturable au salon': 'Chargeable to the show',
  'Non classé': 'Unclassified', 'réserve': 'snag', 'photo': 'photo', 'Réserves': 'Snags', 'Total': 'Total', 'Photos': 'Photos',
  'Réserves BatiScript': 'BatiScript snags', 'Toutes les réserves (aucun filtre).': 'All snags (no filter).',
  'Détail des réserves': 'Snag details', 'Plan des réserves': 'Snag plan', 'Rapport des réserves': 'Snag report',
  'Signature client': 'Client signature', 'Nom et qualité :': 'Name and position:', 'Société :': 'Company:', 'Date :': 'Date:',
  '« Bon pour accord »': '“Read and approved”', 'Signature précédée de la mention « Bon pour accord »': 'Signature preceded by the words “Read and approved”',
  'Rapport': 'Report', 'Synthèse': 'Summary', 'Page': 'Page'
};
const T = (R, s) => R && R.en ? (EN[s] !== undefined ? EN[s] : s) : s;
const loc = R => R && R.en ? 'en-GB' : 'fr-FR';
const eur = (R, x) => !(R && R.en) || x === null || x === undefined || x === '' ? L.euros(x)
  : '€' + Number(x).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HT = R => R && R.en ? ' excl. VAT' : ' HT';
const nbRes = (R, n) => n + ' ' + T(R, 'réserve') + (n > 1 ? 's' : '');

/* Regroupements proposés */
export const GROUPES = [['', 'Aucun'], ['ev', 'Événement'], ['hall', 'Hall'], ['plan', 'Zone / plan'], ['emp', 'Emplacement'], ['lot', 'Lot'], ['etat', 'État'], ['entr', 'Entreprise'], ['art', 'Article BPU']];

// « 16/11/2026 » → 20261116 (0 si la date n'est pas lisible)
export function jour(t) {
  const m = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(String(t || ''));
  if (!m) return 0;
  const a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
  return a * 10000 + Number(m[2]) * 100 + Number(m[1]);
}
// champ <input type="date"> « 2026-11-16 » → 20261116
export const jourIso = t => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(t || '')); return m ? Number(m[1] + m[2] + m[3]) : 0; };

/* Une ligne par réserve (toutes, même hors devis), avec le classement BPU et les prix du devis */
export function lignes(reserves, mots, bpuListe, param) {
  const bpu = {};
  bpuListe.forEach(b => { if (/^\d{2}\.\d{2}$/.test(String(b.code).trim())) bpu[String(b.code).trim()] = b; });
  return reserves.map(r => {
    const l = L.ligne(r, mots, bpu, param, { force: r.force, qte: r.qte, puForce: r.puForce });
    l.ev = r.ev || ''; l.entr = r.entr || ''; l.emp = r.emp || ''; l.plan = r.plan || ''; l.lot = r.lot || ''; l.etat = r.etat || ''; l.cre = r.cre || '';
    l.hall = OUT.groupeHall(r.plan);
    l.fact = L.facturable(r, param.exclus) ? 'Oui' : 'Non';
    l.art = l.connu ? l.code + ' – ' + l.des : 'Non classé';
    l.jour = jour(r.cre);
    return l;
  });
}

// Valeurs d'un filtre, avec le nombre de réserves : [[valeur, n], …] dans l'ordre d'affichage
export function options(lignes, k) {
  const n = new Map();
  lignes.forEach(l => { const v = valeur(l, k); n.set(v, (n.get(v) || 0) + 1); });
  const cmp = k === 'hall' || k === 'plan' ? OUT.cmpHall : cmpTxt;
  return [...n.entries()].sort((a, b) => cmp(a[0], b[0]));
}

/* F : { sel: { k: Set de valeurs (vide = tout) }, du, au (20261116 ou 0), txt } */
export function filtrer(lignes, F) {
  const dims = DIMS.filter(d => F.sel[d.k] && F.sel[d.k].size);
  const mots = L.norm(F.txt).split(' ').filter(Boolean);
  return lignes.filter(l => {
    for (const d of dims) if (!F.sel[d.k].has(valeur(l, d.k))) return false;
    if (F.du && !(l.jour && l.jour >= F.du)) return false;
    if (F.au && !(l.jour && l.jour <= F.au)) return false;
    if (mots.length) {
      const t = L.norm([l.num, l.constat, l.obs, l.des, l.code, l.ev, l.plan, l.emp, l.lot, l.entr].join(' '));
      if (!mots.every(m => t.indexOf(m) >= 0)) return false;
    }
    return true;
  });
}

// Lignes rangées par hall puis n°, découpées selon le regroupement : [{ nom, lignes, n, ht }]
export function grouper(lignes, k) {
  let rows = OUT.parHall(lignes);
  // tri stable : l'ordre des halls est gardé à l'intérieur de chaque groupe (sans regroupement : par événement)
  if (k !== 'hall' && k !== 'plan') rows.sort((a, b) => (k ? cmpTxt(valeur(a, k), valeur(b, k)) : 0) || cmpTxt(a.ev, b.ev));
  const out = [];
  rows.forEach(l => {
    const g = k ? valeur(l, k) : '';
    let G = out[out.length - 1];
    if (!G || G.nom !== g) out.push(G = { nom: g, lignes: [], n: 0, ht: 0 });
    G.lignes.push(l); G.n++; if (l.mt !== null && l.mt !== undefined) G.ht += l.mt;
  });
  out.forEach(G => { G.ht = L.arrondi(G.ht); });
  return out;
}

/* ---------- Passerelle avec le Planning EBMS de l'appli Équipe (option) ----------
 * Les salons viennent des exports « Planning réservations » d'EBMS importés dans l'appli Équipe (Planning global › Planning EBMS).
 * Un salon = { id, salon (titre EBMS), debut, fin (2026-11-17 : 1er et dernier jour d'EXPLOITATION, montage et démontage
 * laissés de côté), esp : espaces EBMS réservés (« H. 2.1.A », « Accueil Confluence »…), halls : les mêmes, en clair }.
 * On en tire les réglages du rapport : l'événement BatiScript du salon et, pour l'état des lieux d'entrée seulement,
 * les zones BatiScript de ses espaces (halls + leurs sanitaires, d'office) et la date. L'état des lieux de sortie ne lit
 * ni les espaces ni les dates du planning. */
const cle = t => L.norm(t).replace(/[^a-z0-9]/g, '');
const AN = /\b((?:19|20)\d\d)\b/;
const estIso = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
const frIso = d => estIso(d) ? d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
const decale = (d, n) => { const p = d.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); };
const jourN = d => { const p = d.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); };
const isoN = n => new Date(n * 864e5).toISOString().slice(0, 10);
/* Réglages de la passerelle, modifiables dans l'onglet Paramètres (DevisParam/config, champ « salon ») :
 *  avant : entrée → réserves créées jusqu'à N jours avant le 1er jour d'exploitation (1 = la veille)
 *  etatsEntree : entrée → états gardés (les réserves encore ouvertes) ; liste vide = tous les états
 *  corrEbms : entrée → correspondances en plus de la règle des halls, une ligne « espace EBMS ou hall = zone ; zone… »
 *             (« Accueil Sanitaires* » = toutes les zones qui commencent ainsi)
 *  exclusEbms : mots qui écartent une réservation de la liste des salons (« Stockage » : « STOCKAGE SABLE - EQUITA 10/2026 »)
 *  sousEntree, sousSortie : début du sous-titre du rapport */
export const SALON_DEF = { avant: 1, etatsEntree: ['À corriger', 'En attente'], exclusEbms: ['Stockage'],
  corrEbms: ['Accueil Principal = Accueil Entrée principale ; Accueil Sanitaires*', 'Accueil Confluence = Confluence Accueil R+1',
    'Hall 2.1 = Sanitaires 213', 'Hall 3.1 = Sanitaires 213', 'Hall 5.1 = Sanitaires 516', 'Hall 6.1 = Sanitaires 516'],
  sousEntree: 'État des lieux d\'entrée', sousSortie: 'État des lieux de sortie' };
export function reglagesPasserelle(c) {
  c = c || {};
  const ent = (v, d, min) => { const n = Math.round(Number(v)); return v === '' || v === null || v === undefined || isNaN(n) || n < min || n > 365 ? d : n; };
  const txt = (v, d) => typeof v === 'string' ? v.trim().slice(0, 80) : d;
  return { avant: ent(c.avant, SALON_DEF.avant, 0),
    etatsEntree: (Array.isArray(c.etatsEntree) ? c.etatsEntree : SALON_DEF.etatsEntree).map(l => String(l).trim().slice(0, 40)).filter(Boolean).slice(0, 20),
    corrEbms: (Array.isArray(c.corrEbms) ? c.corrEbms : SALON_DEF.corrEbms).map(l => String(l).trim()).filter(l => l.indexOf('=') > 0).slice(0, 200),
    exclusEbms: (Array.isArray(c.exclusEbms) ? c.exclusEbms : SALON_DEF.exclusEbms).map(l => String(l).trim().slice(0, 60)).filter(Boolean).slice(0, 50),
    sousEntree: txt(c.sousEntree, SALON_DEF.sousEntree), sousSortie: txt(c.sousSortie, SALON_DEF.sousSortie) };
}
export const anSalon = s => (estIso(s.debut) ? s.debut.slice(0, 4) : '') || (AN.exec(s.salon || '') || [])[1] || '';
export const nomSalon = s => { const n = String(s.salon || '').trim(), a = anSalon(s); return n + (a && !AN.test(n) ? ' ' + a : ''); };
export const periodeSalon = s => estIso(s.debut) && estIso(s.fin) ? (s.debut === s.fin ? 'le ' + frIso(s.debut) : 'du ' + frIso(s.debut) + ' au ' + frIso(s.fin)) : '';
// Nom d'un espace EBMS en clair (comme dans le Planning EBMS de l'appli Équipe) : « H. 02.1 » → « Hall 2.1 »
export const nomEspace = n => String(n || '').trim().replace(/^H\. ?0?(?=\d)/, 'Hall ').replace(/^Gal\. /, 'Galerie ').replace(/^Vest\. Gal\. /, 'Vestiaire galerie ')
  .replace(/^Pass\. /, 'Passage ').replace(/^Bur\. /, 'Bureau ');

/* Salons du Planning EBMS. docs : les périodes importées (Documents/ebms-…, champ « data » = JSON de l'export :
 * esp [[groupe, espace]], titres, T [[esp, jour, nbJours, titre…]], P [[esp, jour, nbJours, phase…]]).
 * Comme dans l'appli Équipe, sur les jours communs à deux imports le plus récent l'emporte. Un salon à cheval sur deux
 * trimestres est recollé par son titre. Seules les réservations qui ont une phase d'exploitation (code E) sont gardées :
 * les travaux, options et blocages sans exploitation ne sont pas des salons. exclus : mots (réglage exclusEbms) qui écartent
 * une réservation dès que son titre en contient un, sans tenir compte des accents ni des majuscules. */
export function salonsEbms(docs, exclus) {
  const hors = (exclus || SALON_DEF.exclusEbms).map(m => L.norm(m)).filter(Boolean);
  const per = [];
  (docs || []).forEach(x => {
    try { const o = JSON.parse(x.data); if (o && estIso(o.debut) && estIso(o.fin) && Array.isArray(o.T) && Array.isArray(o.esp) && Array.isArray(o.titres)) per.push(Object.assign(o, { majLe: String(x.majLe || '') })); } catch (e) {}
  });
  per.sort((a, b) => a.majLe.localeCompare(b.majLe) || a.debut.localeCompare(b.debut));
  // morceaux de [s, e] que les imports suivants ne recouvrent pas
  const reste = (s, e, i) => {
    let R = [[s, e]];
    for (let j = i + 1; j < per.length && R.length; j++) {
      const x = jourN(per[j].debut), y = jourN(per[j].fin);
      R = R.flatMap(([a, b]) => b < x || a > y ? [[a, b]] : [].concat(a < x ? [[a, x - 1]] : [], b > y ? [[y + 1, b]] : []));
    }
    return R;
  };
  const evs = new Map(), sp = new Map();
  // 1er passage : étendue de chaque réservation (tous jours confondus), pour rattacher les salles de réunion à leur salon
  per.forEach((p, i) => {
    const o = jourN(p.debut);
    p.T.forEach(t => {
      const esp = p.esp[t[0]], titre = String(p.titres[t[3]] || '').trim();
      if (!esp || !titre || esp[0] === 'Repères') return;
      reste(o + t[1], o + t[1] + t[2] - 1, i).forEach(([x, y]) => { const e = sp.get(titre); if (e) { e.s = Math.min(e.s, x); e.f = Math.max(e.f, y); } else sp.set(titre, { s: x, f: y }); });
    });
  });
  const lies = liensSalles(sp);
  per.forEach((p, i) => {
    const o = jourN(p.debut), expl = new Map();
    (p.P || []).forEach(q => { if (q[3] === 'E') { if (!expl.has(q[0])) expl.set(q[0], []); expl.get(q[0]).push([o + q[1], o + q[1] + q[2] - 1]); } });
    p.T.forEach(t => {
      const esp = p.esp[t[0]], t0 = String(p.titres[t[3]] || '').trim(), titre = lies.get(t0) || t0, sr = titre !== t0;
      if (!esp || !t0 || esp[0] === 'Repères') return;
      reste(o + t[1], o + t[1] + t[2] - 1, i).forEach(([x, y]) => {
        let ev = evs.get(titre); if (!ev) evs.set(titre, ev = { salon: titre, esp: new Set(), d: Infinity, f: -Infinity, sd: Infinity, sf: -Infinity, lies: new Set() });
        ev.esp.add(esp[1]); if (sr) ev.lies.add(t0);
        // dates d'exploitation : celles du salon ; celles de ses salles de réunion ne servent que s'il n'en a aucune
        (expl.get(t[0]) || []).forEach(([a, b]) => { a = Math.max(a, x); b = Math.min(b, y); if (a <= b) { if (sr) { ev.sd = Math.min(ev.sd, a); ev.sf = Math.max(ev.sf, b); } else { ev.d = Math.min(ev.d, a); ev.f = Math.max(ev.f, b); } } });
      });
    });
  });
  evs.forEach(ev => { if (!isFinite(ev.d)) { ev.d = ev.sd; ev.f = ev.sf; } });
  return [...evs.values()].filter(ev => isFinite(ev.d) && !hors.some(m => L.norm(ev.salon).indexOf(m) >= 0)).map(ev => {
    const esp = [...ev.esp];
    return { id: 'ebms:' + ev.salon, salon: ev.salon, debut: isoN(ev.d), fin: isoN(ev.f), esp, halls: lisibles(esp).join(', '), lies: [...ev.lies] };
  });
}

/* Salles de réunion d'un salon, réservées à part dans EBMS (« SALLES DE REUNION X », « MEETING ROOMS - X ») : rattachées au salon X
 * (même nom à l'année près, à 45 jours au plus), comme dans le Planning EBMS de l'appli Équipe. sp : Map titre → {s, f} (jours).
 * Retour : Map titre des salles de réunion → titre du salon. */
const SR = /^(salles? de reunions?|meeting rooms?)\b\s*[-–:]*\s*/;
const coeur = t => L.norm(t).trim().replace(/^#\s*/, '').replace(/\b\d{1,2}\s*[\/.\-]\s*(\d{4}|\d{2})\b/g, ' ').replace(/\b(19|20)\d{2}\b/g, ' ').replace(/\boption\s*\d+\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => w.length > 3 ? w.replace(/s$/, '') : w).join(' ');
export function liensSalles(sp) {
  const princ = [...sp.keys()].filter(t => !SR.test(L.norm(t).trim())).map(t => Object.assign({ t, c: coeur(t) }, sp.get(t))), R = new Map();
  sp.forEach((o, t) => {
    const n = L.norm(t).trim(); if (!SR.test(n)) return;
    const c = coeur(n.replace(SR, '')); if (c.length < 3) return;
    const ec = x => Math.max(0, x.s - o.f, o.s - x.f);
    const C = princ.filter(x => x.c && (x.c === c || x.c.startsWith(c + ' ') || c.startsWith(x.c + ' ')) && ec(x) <= 45);
    if (C.length) { C.sort((a, b) => (a.c === c ? 0 : 1) - (b.c === c ? 0 : 1) || ec(a) - ec(b)); R.set(t, C[0].t); }
  });
  return R;
}

// Salons à venir ou tout juste finis d'abord (du plus proche au plus lointain), puis les anciens (du plus récent au plus ancien)
export function trierSalons(salons, auj) {
  const seuil = decale(estIso(auj) ? auj : new Date().toISOString().slice(0, 10), -45);
  const S = salons.filter(s => s && String(s.salon || '').trim());
  const txt = (a, b) => cmpTxt(a.salon, b.salon);
  return S.filter(s => String(s.fin || '') >= seuil).sort((a, b) => String(a.debut).localeCompare(String(b.debut)) || txt(a, b))
    .concat(S.filter(s => String(s.fin || '') < seuil).sort((a, b) => String(b.debut).localeCompare(String(a.debut)) || txt(a, b)));
}

/* Événement BatiScript du salon. Les titres EBMS sont plus longs (« FESTIVAL JAPAN TOUCH SALON DE L'ASIE 11/2026 » pour
 * « Japan Touch 2026 ») : même année, et tous les mots de l'événement BatiScript se retrouvent dans le titre EBMS
 * (sans accents ni ponctuation). Entre plusieurs candidats, celui qui a le plus de mots en commun. */
const motsEv = t => L.norm(String(t || '').replace(/\b\d{1,2}\s*[\/.]\s*(?=(?:19|20)\d\d\b)/g, ' ').replace(new RegExp(AN.source, 'g'), ' ')).split(/[^a-z0-9]+/).filter(Boolean);
export function evDuSalon(s, evs) {
  const T = motsEv(s.salon), an = anSalon(s), col = T.join('');
  if (!T.length) return '';
  let best = '', n = 0;
  evs.forEach(e => {
    const a = (AN.exec(e) || [])[1]; if (a && a !== an) return;
    const M = motsEv(e); if (!M.length) return;
    if (!(M.every(m => T.indexOf(m) >= 0) || M.join('') === col)) return;
    const score = M.length * 2 + (a ? 1 : 0);
    if (score > n) { n = score; best = e; }
  });
  return best;
}

/* Halls réellement réservés. EBMS affiche aussi une réservation sur les lignes « parentes » et sur les combinaisons
 * (le 2.1.A réservé apparaît sur « H. 2 », « H. 2.1 » et « H. 2.1 A+B ») : on ne lit donc que les lignes les plus fines.
 * Retour : Map « Hall 2.1 » → lettres réservées (Set : A, B, C) ou null (hall entier, ou hall sans découpage). */
const HALL_EBMS = /^(?:H\.|Hall)\s*0?(\d+)(?:\.(\d+))?(?:[ .]([A-C](?:\+[A-C])*))?$/i;
export function hallsEbms(espaces) {
  const P = (espaces || []).map(n => HALL_EBMS.exec(String(n).trim())).filter(Boolean), sous = new Set(), H = new Map();
  P.forEach(m => { if (m[2]) sous.add(m[1]); });
  P.forEach(m => {
    if (!m[2] && !m[3] && sous.has(m[1])) return;   // « H. 2 » : ses halls 2.1, 2.2… sont lus à part
    const k = 'Hall ' + Number(m[1]) + (m[2] ? '.' + Number(m[2]) : '');
    if (!H.has(k)) H.set(k, { seuls: new Set(), combis: new Set() });
    if (m[3]) { const l = m[3].toUpperCase().split('+'); l.forEach(x => (l.length > 1 ? H.get(k).combis : H.get(k).seuls).add(x)); }
  });
  const out = new Map();
  H.forEach((h, k) => out.set(k, h.seuls.size ? h.seuls : h.combis.size ? h.combis : null));
  return out;
}
// Espaces du salon en clair, sans les lignes parentes ni les combinaisons : « Hall 2.1 A, Hall 3.1, Accueil Confluence… »
function lisibles(esp) {
  const out = [];
  hallsEbms(esp).forEach((l, k) => { if (l) [...l].sort().forEach(x => out.push(k + ' ' + x)); else out.push(k); });
  out.sort(OUT.cmpHall);
  return out.concat((esp || []).filter(n => !HALL_EBMS.test(String(n).trim())).map(nomEspace));
}
// Hall et lettres d'une zone BatiScript : « Sanitaires Hall 2.1 BC NORD 2.08 » → { n: 2, m: 1, lettres: 'BC' }
function hallZone(z) {
  const m = /hall\s*(\d+)(?:\.(\d+))?/i.exec(String(z || '')); if (!m) return null;
  const l = /^\s+([A-C]{1,3})(?![A-Za-zÀ-ÿ])/.exec(String(z).slice(m.index + m[0].length));
  return { n: Number(m[1]), m: m[2] ? Number(m[2]) : 0, lettres: l ? l[1] : '' };
}

/* Zones BatiScript d'un salon, parmi les zones des réserves :
 *  - ses halls : « H. 2.1.A » → « Hall 2.1 A » (une zone sans lettre vaut pour tout le hall) ;
 *  - d'office, les sanitaires de ces halls (« Sanitaires Hall 3.2 latéral », « Sanitaires Hall 2.1 BC NORD 2.08 ») ;
 *  - la correspondance (réglage corrEbms), lue pour chaque espace EBMS (« Accueil Principal ») et chaque hall réservé (« Hall 5.1 »).
 * Retour : { zones, sanit (nombre de zones sanitaires), ignores (espaces EBMS sans zone parmi les réserves) } */
export function zonesDuSalon(s, zones, corr) {
  const out = new Set(), table = {}, H = hallsEbms(s.esp), trouves = new Set(), ignores = [];
  (corr || SALON_DEF.corrEbms).forEach(l => { const i = String(l).indexOf('='); if (i > 0) { const k = cle(l.slice(0, i)); table[k] = (table[k] || []).concat(l.slice(i + 1).split(';').map(x => x.trim()).filter(Boolean)); } });
  const parTable = k => { const t = table[cle(k)]; return t ? zones.filter(o => t.some(m => /\*\s*$/.test(m) ? cle(o).indexOf(cle(m)) === 0 : cle(o) === cle(m))) : []; };
  zones.forEach(z => {
    const h = hallZone(z); if (!h || !/^\s*(hall|sanitaires?)(?![a-zà-ÿ])/i.test(z)) return;
    const k = [...H.keys()].find(k => k === 'Hall ' + h.n + (h.m ? '.' + h.m : '') || k === 'Hall ' + h.n);   // « Hall 2 » entier : toutes ses zones 2.x
    if (!k) return;
    const l = H.get(k);
    if (h.lettres && l && ![...l].some(x => h.lettres.indexOf(x) >= 0)) return;   // « Hall 2.1 BC » alors que seul le 2.1.A est réservé
    out.add(z); trouves.add(k);
  });
  H.forEach((l, k) => { const z = parTable(k); z.forEach(o => out.add(o)); if (z.length) trouves.add(k); if (!trouves.has(k)) ignores.push(k); });
  (s.esp || []).filter(n => !HALL_EBMS.test(String(n).trim())).forEach(n => {
    const z = parTable(n).concat(parTable(nomEspace(n)));
    if (z.length) z.forEach(o => out.add(o)); else ignores.push(nomEspace(n));
  });
  const Z = [...out].sort(OUT.cmpHall);
  return { zones: Z, sanit: Z.filter(z => /sanitaire/i.test(z)).length, ignores };
}

/* Réglages du rapport pour un salon. mode :
 *  'sortie' : les réserves du salon, c'est-à-dire toutes celles de son événement BatiScript (tous halls et zones), sans rien
 *             lire du planning (ni espaces ni dates). Événement introuvable dans BatiScript → pas de rapport.
 *  'entree' : l'existant avant le salon → zones de ses espaces EBMS (halls + sanitaires), tous événements, réserves encore
 *             ouvertes (réglage « etatsEntree » : à corriger, en attente) créées jusqu'à N jours avant le 1er jour
 *             d'exploitation (réglage « avant »).
 * Retour : { ok, err, ev, zones, sanit, etats, du, au (2026-11-17 ou ''), titre, sous, ignores, parEv } */
export function reglagesSalon(s, mode, lignes, reglages) {
  const P = reglagesPasserelle(reglages);
  const evs = options(lignes, 'ev').map(o => o[0]), zones = options(lignes, 'plan').map(o => o[0]);
  const ev = evDuSalon(s, evs);
  const R = { ok: true, err: '', ev: '', zones: [], sanit: 0, etats: [], du: '', au: '', ignores: [], parEv: false, titre: ev || nomSalon(s),
    sous: mode === 'entree' ? P.sousEntree : P.sousSortie };
  if (mode !== 'entree') {
    if (!ev) return Object.assign(R, { ok: false, err: 'Événement « ' + R.titre + ' » introuvable dans BatiScript : aucune réserve de sortie pour ce salon.' });
    R.ev = ev; R.parEv = true; return R;
  }
  if (!estIso(s.debut)) return Object.assign(R, { ok: false, err: 'Ce salon n\'a pas de dates d\'exploitation dans le Planning EBMS.' });
  const Z = zonesDuSalon(s, zones, P.corrEbms);
  const e = !(s.esp || []).length ? 'Ce salon n\'a aucun espace dans le Planning EBMS.'
    : !Z.zones.length ? 'Aucune réserve dans les espaces de ce salon (' + s.halls + ').' : '';
  if (e) return Object.assign(R, { ok: false, err: e });
  R.zones = Z.zones; R.sanit = Z.sanit; R.ignores = Z.ignores;
  R.au = decale(s.debut, -P.avant);
  // états gardés, tels qu'ils sont écrits dans les réserves (« a corriger » → « À corriger ») ; un état réglé mais absent des réserves ne filtre rien de plus
  const voulus = P.etatsEntree.map(e => L.norm(e));
  if (voulus.length) { R.etats = options(lignes, 'etat').map(o => o[0]).filter(e => voulus.indexOf(L.norm(e)) >= 0); if (!R.etats.length) R.etats = P.etatsEntree.slice(); }
  return R;
}

// Rappel des filtres en clair, pour l'en-tête du rapport
// tr (version anglaise) : traduction des valeurs ; l'événement et l'entreprise restent tels quels
export const DIMS_TEXTE = ['hall', 'plan', 'emp', 'lot', 'etat', 'art', 'fact'];
export function resume(F, tr) {
  const out = [], en = !!tr;
  DIMS.forEach(d => {
    const s = F.sel[d.k]; if (!s || !s.size) return;
    let v = [...s].sort(d.k === 'hall' || d.k === 'plan' ? OUT.cmpHall : cmpTxt);
    if (en && (DIMS_TEXTE.indexOf(d.k) >= 0 || v.some(x => x === d.vide))) v = v.map(x => DIMS_TEXTE.indexOf(d.k) >= 0 || x === d.vide ? tr(x) : x);
    out.push((en ? (EN[d.lib] || d.lib) + ': ' : d.lib + ' : ') + (v.length > 6 ? v.slice(0, 6).join(', ') + '… (' + v.length + (en ? ' values)' : ' valeurs)') : v.join(', ')));
  });
  const fr = j => j ? String(j).replace(/^(\d{4})(\d\d)(\d\d)$/, '$3/$2/$1') : '';
  if (F.du || F.au) out.push(en ? 'Created: ' + (F.du ? 'from ' + fr(F.du) : '') + (F.du && F.au ? ' ' : '') + (F.au ? 'to ' + fr(F.au) : '')
    : 'Création : ' + (F.du ? 'du ' + fr(F.du) : '') + (F.du && F.au ? ' ' : '') + (F.au ? 'au ' + fr(F.au) : ''));
  if (L.norm(F.txt)) out.push(en ? 'Search: “' + String(F.txt).trim() + '”' : 'Recherche : « ' + String(F.txt).trim() + ' »');
  return out;
}

/* Rapport prêt à sortir. o : { titre, sous (sous-titre), garde (page de garde, oui par défaut), groupe, cols: [clés], source } */
export function rapport(lignesFiltrees, F, o) {
  const G = grouper(lignesFiltrees, o.groupe);
  const cols = COLS.filter(c => o.cols.indexOf(c.k) >= 0);
  let ht = 0; lignesFiltrees.forEach(l => { if (l.mt !== null && l.mt !== undefined) ht += l.mt; });
  return { titre: String(o.titre || '').trim() || 'Rapport des réserves', sous: String(o.sous || '').trim(), garde: o.garde !== false, filtres: resume(F), groupes: G, cols, n: lignesFiltrees.length, ht: L.arrondi(ht),
    signature: o.signature !== false, F, groupe: o.groupe || '',
    groupeLib: o.groupe ? (GROUPES.find(g => g[0] === o.groupe) || [])[1] : '', avecMt: cols.some(c => c.k === 'mt'), source: o.source || '', plans: [], photos: [] };
}

// Le fichier porte le nom du rapport, suivi du sous-titre s'il y en a un
const propre = t => String(t || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
export const nomFichier = (R, ext) =>
  ((propre(R.titre) || 'Rapport des réserves') + (propre(R.sous) ? ' - ' + propre(R.sous) : '')).slice(0, 165) + (R.en ? ' - EN' : '') + (R.signe ? (R.en ? ' - signed' : ' - signé') : '') + '.' + ext;

// Texte d'une cellule (écran, PDF) ; Excel garde les nombres
export function texte(l, c, R) {
  if (c.k === 'des') return l.connu ? (l.des || '') : T(R, 'Non classé');
  if (c.k === 'code') return l.connu ? l.code : '';
  if (c.k === 'qte') return R && R.en ? String(l.qte) : String(l.qte).replace('.', ',');
  if (c.k === 'rem') return '';
  if (c.eur) return l[c.k] === null || l[c.k] === undefined ? '' : eur(R, l[c.k]);
  return String(l[c.k] == null ? '' : l[c.k]);
}
const titreGroupe = (R, G) => (G.nom || '—') + '  ·  ' + nbRes(R, G.n) + (R.avecMt ? '  ·  ' + eur(R, G.ht) + HT(R) : '');
const bilan = R => nbRes(R, R.n) + (R.avecMt ? ' · ' + eur(R, R.ht) + HT(R) : '');

/* ---------- PDF ---------- */
/* Organisation : page de garde (au choix), en-tête et synthèse, puis le détail.
 * Sans photo ni plan : un seul tableau, avec une ligne de titre par groupe.
 * Avec photos ou plans : une partie par groupe (par hall, par défaut), dans cet ordre : réserves, photos, plans.
 * Un plan est rangé dans la partie de ses réserves ; s'il porte des réserves de plusieurs groupes, il va à la fin. */
export async function pdf(R) {
  const pm = await OUT.pdfmake();
  const [logo, photo] = await Promise.all([OUT.image('logo.png'), R.garde ? OUT.image('Agenda_EurexpoLyon.jpg') : null]);
  const W = 841.89, H = 595.28;
  const edite = new Date().toLocaleDateString(loc(R));
  const t = x => T(R, x), euros = x => eur(R, x), grpLib = t(R.groupeLib || '');
  const nb = R.cols.length;
  const g0 = R.garde ? 1 : 0;   // pages avant le rapport lui-même
  const ligneOr = () => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 205, y2: 0, lineWidth: 1.5, lineColor: C.accent }], margin: [0, 2, 0, 8] });
  const pluriel = (n, mot) => n + ' ' + t(mot) + (n > 1 ? 's' : '');

  const garde = R.garde ? [
    { text: 'CENTRE DE CONGRÈS DE LYON\nEUREXPO LYON\nLA SUCRIÈRE\nMATMUT STADIUM', absolutePosition: { x: 560, y: 78 },
      width: 236, alignment: 'right', fontSize: 6.5, color: C.fonce, lineHeight: 1.15 },
    { image: logo, width: 145, absolutePosition: { x: 30, y: 128 } },
    { text: 'HOME OF\nEXCELLENCE', absolutePosition: { x: 32, y: 222 }, fontSize: 21, color: C.fonce, lineHeight: 1.05 },
    { image: photo, width: 285, height: 187, absolutePosition: { x: 374, y: 120 } },
    { stack: [
      { text: R.titre, bold: true, fontSize: R.titre.length > 60 ? 14 : 18, color: C.fonce },
      R.sous ? { text: R.sous, bold: true, fontSize: 13, color: C.fonce, margin: [0, 4, 0, 0] } : {},
      { text: t('Réserves BatiScript') + ' · ' + edite, fontSize: 10, color: C.fonce, margin: [0, 14, 0, 0] },
      { text: bilan(R), fontSize: 9, color: C.fonce, margin: [0, 12, 0, 0] }
    ], alignment: 'right', absolutePosition: { x: 400, y: 356 }, width: 396 },
    { text: (R.en ? 'Issued on ' : 'Édité le ') + edite + ' – GL events Lyon', italics: true, fontSize: 7, color: C.texte, absolutePosition: { x: 30, y: 524 } },
    { text: '', pageBreak: 'after' }
  ] : [];

  const entete = {
    columns: [
      { width: '*', stack: [
        { text: R.titre, bold: true, fontSize: 18, color: C.fonce },
        { text: (R.sous ? R.sous + ' · ' : '') + t('Réserves BatiScript') + ' · ' + bilan(R), fontSize: 10, color: C.texte, margin: [0, 4, 0, 2] },
        ligneOr(),
        R.filtres.length ? { stack: R.filtres.map(t => ({ text: t })), fontSize: 8.5 } : { text: t('Toutes les réserves (aucun filtre).'), fontSize: 8.5 }
      ] },
      { width: 230, stack: [
        { image: logo, width: 110, alignment: 'right' },
        { text: OUT.EMETTEUR + '\n' + OUT.SITES, fontSize: 7, alignment: 'right', color: C.texte, margin: [0, 6, 0, 0] }
      ] }
    ],
    margin: [0, 0, 0, 10]
  };

  const petit = nb > 11;   // beaucoup de colonnes : texte un peu plus petit
  const th = t => ({ text: t, bold: true, color: '#FFFFFF', fillColor: C.fonce, alignment: 'center', fontSize: petit ? 7 : 8 });
  const contenu = garde.concat([entete]);

  // Synthèse par groupe
  const synthese = !!(R.groupeLib && R.groupes.length > 1);
  if (synthese) {
    const s = [[th(grpLib), th(t('Réserves'))].concat(R.avecMt ? [th(t('Montant HT'))] : [])];
    R.groupes.forEach(G => s.push([G.nom || '—', { text: String(G.n), alignment: 'center' }].concat(R.avecMt ? [{ text: euros(G.ht), alignment: 'right' }] : [])));
    s.push([{ text: t('Total'), bold: true, color: C.fonce }, { text: String(R.n), bold: true, alignment: 'center', color: C.fonce }]
      .concat(R.avecMt ? [{ text: euros(R.ht), bold: true, alignment: 'right', color: C.fonce }] : []));
    contenu.push({ text: (R.en ? 'Summary by ' : 'Synthèse par ') + grpLib.toLowerCase(), bold: true, fontSize: 11, color: C.fonce, margin: [0, 2, 0, 5] });
    contenu.push({ table: { headerRows: 1, dontBreakRows: true, widths: [250, 55].concat(R.avecMt ? [80] : []), body: s },
      layout: { fillColor: i => i > 0 && i % 2 === 0 ? C.clair : null, hLineWidth: i => i === 0 ? 0 : 0.4, vLineWidth: () => 0, hLineColor: () => '#E7E5E4', paddingTop: () => 3, paddingBottom: () => 3 },
      margin: [0, 0, 0, 14] });
  }
  const notes = [];
  if (R.avecMt) notes.push({ text: R.en ? 'Amounts excl. VAT estimated with the post-show repair schedule of rates (BPU); unclassified snags or snags without a price are not costed.'
    : 'Montants HT estimés avec le bordereau de prix (BPU) remise en état après salon ; les réserves non classées ou sans prix ne sont pas chiffrées.', fontSize: 7.5, italics: true });
  notes.push({ text: (R.en ? 'Snags recorded in BatiScript' : 'Réserves relevées dans BatiScript') + (R.source ? ' – ' + R.source : '') + (R.en ? '. Issued on ' : '. Édité le ') + edite + '.', fontSize: 7.5, italics: true });
  if (R.en) notes.push({ text: R.machine ? 'English version: snag texts machine-translated from French.' : 'English version: snag texts kept in French (automatic translation unavailable).', fontSize: 7.5, italics: true });

  // Tableau des réserves d'une liste de groupes (titres : une ligne de titre par groupe ; total : ligne de total général)
  const dispo = W - 40 - 24 - nb * 6 - 2, somme = R.cols.reduce((n, c) => n + c.w, 0);
  const widths = R.cols.map(c => Math.floor(c.w * dispo / somme * 10) / 10);
  function tableau(groupes, titres, total) {
    const corps = [R.cols.map(c => th(t(c.lib)))], speciales = [];
    groupes.forEach(G => {
      if (titres) {
        speciales.push(corps.length);
        corps.push([{ text: titreGroupe(R, G), colSpan: nb, bold: true, color: C.fonce, fillColor: '#E6F6F2' }].concat(Array(nb - 1).fill('')));
      }
      G.lignes.forEach(l => corps.push(R.cols.map(c => {
        const o = { text: texte(l, c, R), alignment: c.al || 'left' };
        if (c.k === 'des' && !l.connu) { o.color = C.alerte; o.bold = true; }
        return o;
      })));
    });
    if (total && R.avecMt && nb > 1) {
      const f = { bold: true, color: C.fonce, fillColor: '#E6F6F2' };
      const n = groupes.reduce((x, G) => x + G.n, 0), ht = L.arrondi(groupes.reduce((x, G) => x + G.ht, 0));
      speciales.push(corps.length);
      const i = R.cols.findIndex(c => c.k === 'mt');
      const ligne = R.cols.map(() => Object.assign({ text: '' }, f));
      if (i > 0) { ligne[0] = Object.assign({ text: total + ' (' + pluriel(n, 'réserve') + ')', colSpan: i, alignment: 'right' }, f); for (let j = 1; j < i; j++) ligne[j] = ''; }
      ligne[i] = Object.assign({ text: euros(ht), alignment: 'right' }, f);
      corps.push(ligne);
    }
    let k = 0; const zebre = corps.map((r, i) => i === 0 || speciales.indexOf(i) >= 0 ? (k = 0, false) : (++k % 2 === 0));
    return { fontSize: petit ? 7 : 8, table: { headerRows: 1, dontBreakRows: true, widths, body: corps },
      layout: { fillColor: i => zebre[i] ? C.clair : null, hLineWidth: i => i === 0 ? 0 : 0.4, vLineWidth: () => 0, hLineColor: () => '#E7E5E4',
        paddingTop: () => 3.5, paddingBottom: () => 3.5, paddingLeft: () => 3, paddingRight: () => 3 } };
  }
  // Photos (4 par rangée) ; le titre reste avec la première rangée et se répète en haut des pages suivantes
  const parNum = {}, groupeDe = {};
  R.groupes.forEach((G, i) => G.lignes.forEach(l => { parNum[String(l.num)] = l; groupeDe[String(l.num)] = i; }));
  function grillePhotos(photos, titre) {
    // photos au plus grand : toute la largeur de la case, 2 rangées par page ; cases serrées (2 pt de marge de chaque côté)
    const PAR = 4, LARG = Math.floor((W - 64) / PAR) - 4, cases = photos.map(p => {
      const l = parNum[p.num] || {};
      return { stack: [
        { image: p.img, fit: [LARG, 205], alignment: 'center' },
        { text: [{ text: t('N°') + ' ' + p.num + (p.n > 1 ? ' (' + (p.i + 1) + '/' + p.n + ')' : ''), bold: true, color: C.fonce }, { text: l.plan ? '  ·  ' + l.plan : '' }], fontSize: 7.5, margin: [0, 3, 0, 0] },
        { text: [l.constat, l.emp].filter(Boolean).join(' · '), fontSize: 7, color: C.gris }
      ], margin: [0, 0, 0, 6] };
    });
    const rangs = [[{ text: [{ text: titre, bold: true, fontSize: 11, color: C.fonce }, { text: '   ' + pluriel(photos.length, 'photo'), fontSize: 8, color: C.gris }], colSpan: PAR, margin: [0, 0, 0, 4] }, '', '', '']];
    for (let i = 0; i < cases.length; i += PAR) { const r = cases.slice(i, i + PAR); while (r.length < PAR) r.push(''); rangs.push(r); }
    return { table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: ['*', '*', '*', '*'], body: rangs },
      layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 2, paddingRight: () => 2, paddingTop: () => 2, paddingBottom: () => 2 }, margin: [0, 14, 0, 0] };
  }
  // Plan : une page par plan (R.plans : [{ nom, img, w, h, nums }])
  function pagePlan(P, rappel) {
    const portrait = P.h > P.w * 1.15;
    return [
      { pageBreak: 'before', pageOrientation: portrait ? 'portrait' : 'landscape', columns: [
        { width: '*', text: [{ text: t('Plan des réserves'), bold: true, fontSize: 13, color: C.fonce }, { text: '   ' + P.nom, fontSize: 11, color: C.texte }] },
        { width: 'auto', text: pluriel(P.nums.length, 'réserve') + ' · ' + rappel, fontSize: 8, color: C.gris, margin: [0, 5, 0, 0] }
      ] },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 205, y2: 0, lineWidth: 1.5, lineColor: C.accent }], margin: [0, 3, 0, 8] },
      { image: P.img, fit: portrait ? [H - 64, W - 58 - 40] : [W - 64, H - 58 - 40], alignment: 'center' }
    ];
  }

  const photos = R.photos || [], plans = (R.plans || []).slice().sort((a, b) => OUT.cmpHall(a.nom, b.nom));
  if (!photos.length && !plans.length) {
    // rapport simple : un seul tableau
    if (synthese) contenu.push({ text: t('Détail des réserves'), bold: true, fontSize: 11, color: C.fonce, margin: [0, 0, 0, 5] });
    contenu.push(tableau(R.groupes, !!R.groupeLib, t('Total')));
    contenu.push({ stack: notes, margin: [0, 12, 0, 0] });
  } else {
    // une partie par groupe : réserves, photos, plans
    contenu.push({ stack: notes, margin: [0, synthese ? 0 : 4, 0, 0] });
    const plansDe = R.groupes.map(() => []), plansFin = [];
    plans.forEach(P => {
      const gs = [...new Set(P.nums.map(n => groupeDe[String(n)]).filter(i => i !== undefined))];
      if (gs.length === 1) plansDe[gs[0]].push(P); else plansFin.push(P);
    });
    R.groupes.forEach((G, i) => {
      const nom = R.groupeLib ? (G.nom || '—') : t('Détail des réserves');
      contenu.push({ pageBreak: 'before', pageOrientation: 'landscape', columns: [
        { width: '*', text: nom, bold: true, fontSize: 15, color: C.fonce },
        { width: 'auto', text: pluriel(G.n, 'réserve') + (R.avecMt ? ' · ' + euros(G.ht) + HT(R) : '') + ' · ' + R.titre, fontSize: 8, color: C.gris, margin: [0, 7, 0, 0] }
      ] });
      contenu.push(ligneOr());
      contenu.push(tableau([G], false, R.avecMt ? (t('Total') + ' ' + (R.groupeLib ? G.nom || '' : '')).trim() : ''));
      const ph = photos.filter(p => groupeDe[p.num] === i);
      if (ph.length) contenu.push(grillePhotos(ph, t('Photos') + (R.groupeLib ? ' – ' + (G.nom || '—') : '')));
      plansDe[i].forEach(P => contenu.push(...pagePlan(P, nom)));
    });
    plansFin.forEach(P => contenu.push(...pagePlan(P, R.titre)));
  }

  // Cadre « Signature client », à la fin du rapport (jamais coupé entre deux pages).
  // R.signe = { nom, societe, date, img } : signature tracée à l'écran ; sinon le cadre reste vide, à signer sur papier.
  if (R.signature) {
    const Sg = R.signe || null;
    const champ = (lib, val) => val
      ? { text: [{ text: lib + ' ', color: C.texte }, { text: val, bold: true, color: C.fonce }], fontSize: 8, margin: [0, 0, 0, 9] }
      : { columns: [
        { width: 'auto', text: lib, fontSize: 8, color: C.texte },
        { width: '*', canvas: [{ type: 'line', x1: 4, y1: 9, x2: 170, y2: 9, lineWidth: 0.5, lineColor: C.gris }] }
      ], margin: [0, 0, 0, 9] };
    const jour = Sg ? Sg.date.toLocaleDateString(loc(R)) : '';
    const heure = Sg ? Sg.date.toLocaleTimeString(loc(R), { hour: '2-digit', minute: '2-digit' }) : '';
    contenu.push({ unbreakable: true, margin: [0, 18, 0, 0], columns: [
      { width: '*', text: '' },
      { width: 250, table: { widths: ['*'], body: [
        [{ text: t('Signature client'), bold: true, color: '#FFFFFF', fillColor: C.fonce, fontSize: 9, margin: [4, 2, 0, 2] }],
        [{ stack: Sg ? [
          champ(t('Nom et qualité :'), Sg.nom), champ(t('Société :'), Sg.societe), champ(t('Date :'), jour + (R.en ? ' at ' : ' à ') + heure),
          { text: t('« Bon pour accord »'), fontSize: 8, bold: true, color: C.fonce },
          { image: Sg.img, fit: [236, 58], alignment: 'center', margin: [0, 3, 0, 2] },
          { text: (R.en ? 'Signed on screen on ' + jour + ' at ' : 'Signature tracée à l\'écran le ' + jour + ' à ') + heure + ' · ' + pluriel(R.n, 'réserve'), fontSize: 6, italics: true, color: C.gris, margin: [0, 0, 0, 4] }
        ] : [
          champ(t('Nom et qualité :')), champ(t('Société :')), champ(t('Date :')),
          { text: t('Signature précédée de la mention « Bon pour accord »'), fontSize: 7, italics: true, color: C.gris },
          { text: '', margin: [0, 62, 0, 0] }
        ], margin: [4, 6, 4, 0] }]
      ] }, layout: { hLineWidth: () => 0.8, vLineWidth: () => 0.8, hLineColor: () => C.fonce, vLineColor: () => C.fonce } }
    ] });
  }

  const doc = {
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [40, 28, 24, 30],
    info: { title: R.titre, author: OUT.EMETTEUR },
    defaultStyle: { fontSize: 8, color: C.texte, lineHeight: 1.1 },
    background: (page, taille) => g0 && page === 1
      ? { canvas: [
          { type: 'rect', x: 0, y: 0, w: 374, h: H, color: C.clair },
          { type: 'rect', x: 374, y: 0, w: W - 374, h: H, color: C.vert },
          { type: 'rect', x: 233, y: 116, w: 141, h: 195, color: C.fonce }
        ] }
      : { canvas: [{ type: 'rect', x: 0, y: 0, w: 12, h: taille && taille.height ? taille.height : H, color: C.vert }] },
    footer: (page, n) => g0 && page === 1 ? null : { columns: [
      { text: R.titre + ' – ' + OUT.EMETTEUR, fontSize: 7, color: C.gris },
      { text: t('Page') + ' ' + (page - g0) + ' / ' + (n - g0), fontSize: 7, color: C.gris, alignment: 'right' }
    ], margin: [40, 8, 24, 0] },
    content: contenu
  };
  return new Promise((ok, ko) => { try { pm.createPdf(doc).getBlob(ok); } catch (e) { ko(e); } });
}

/* ---------- Excel ---------- */
const argb = h => 'FF' + h.replace('#', '').toUpperCase();
const colXl = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const hauteur = (t, wch) => String(t == null ? '' : t).split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(p.length / (wch * 1.1))), 0);

export async function excel(R) {
  const EJ = await OUT.exceljs();
  const logo = await OUT.image('logo.png');
  const dim = await new Promise(ok => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok({ w: 3, h: 1 }); i.src = logo; });
  const amp = t => String(t || '').replace(/&/g, '&&');
  const t = x => T(R, x), grpLib = t(R.groupeLib || '');
  const nb = R.cols.length, der = colXl(nb);
  const wb = new EJ.Workbook(); wb.creator = OUT.EMETTEUR;
  const feuille = t('Rapport');
  const ws = wb.addWorksheet(feuille, {
    properties: { tabColor: { argb: argb(C.vert) } },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.25 } },
    headerFooter: { oddFooter: '&L&8' + amp(R.titre) + '&R&8Page &P / &N' }
  });
  ws.columns = R.cols.map(c => ({ width: c.xl }));
  const F = o => Object.assign({ name: 'Arial', size: 9, color: { argb: argb(C.texte) } }, o);
  const fond = h => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(h) } });
  const EUR = '#,##0.00 "€"';
  const trait = { style: 'thin', color: { argb: 'FFE7E5E4' } };

  ws.getCell('A1').value = R.titre; ws.getCell('A1').font = F({ size: 18, bold: true, color: { argb: argb(C.fonce) } });
  ws.getRow(1).height = 28;
  // Montant HT en formule (Qté × PU HT × (1 − remise)) : il suit les prix, quantités et remises saisis dans le classeur
  const iQ = R.cols.findIndex(c => c.k === 'qte'), iP = R.cols.findIndex(c => c.k === 'pu'), iR = R.cols.findIndex(c => c.k === 'rem');
  const iMt = R.cols.findIndex(c => c.k === 'mt');
  const formules = iMt >= 0 && (iR >= 0 || (iQ >= 0 && iP >= 0));
  const nbR = nbRes(R, R.n);
  ws.getCell('A2').value = t('Réserves BatiScript') + ' · ' + (formules ? nbR : bilan(R)) + (R.en ? ' · issued on ' : ' · édité le ') + new Date().toLocaleDateString(loc(R)); ws.getCell('A2').font = F({ size: 10 });
  let r = 3;
  (R.filtres.length ? R.filtres : [t('Toutes les réserves (aucun filtre).')]).forEach(t => { ws.getCell('A' + r).value = t; ws.getCell('A' + r).font = F({ size: 8.5 }); r++; });
  if (R.en) { ws.getCell('A' + r).value = R.machine ? 'English version: snag texts machine-translated from French.' : 'English version: snag texts kept in French (automatic translation unavailable).'; ws.getCell('A' + r).font = F({ size: 7.5, italic: true }); r++; }
  if (R.source) { ws.getCell('A' + r).value = (R.en ? 'Source: ' : 'Source : ') + R.source; ws.getCell('A' + r).font = F({ size: 7.5, italic: true }); r++; }
  if (iR >= 0) { ws.getCell('A' + r).value = R.en ? 'Discount %: enter the discount of each line (10 for 10%)' + (iMt >= 0 ? '; the amount excl. VAT and the totals are recalculated.' : '.')
    : 'Remise % : saisissez la remise de chaque ligne (10 pour 10 %)' + (iMt >= 0 ? ' ; le montant HT et les totaux se recalculent.' : '.'); ws.getCell('A' + r).font = F({ size: 7.5, italic: true, color: { argb: argb(C.fonce) } }); r++; }
  const largeur = R.cols.reduce((n, c) => n + c.xl, 0) * 7.2, lw = 140;
  let x = 0, col = 0; while (col < nb && x + R.cols[col].xl * 7.2 < largeur - lw - 6) { x += R.cols[col].xl * 7.2; col++; }
  if (nb > 3) ws.addImage(wb.addImage({ base64: logo, extension: 'png' }), { tl: { col: Math.min(col + 0.2, nb - 0.5), row: 0.15 }, ext: { width: lw, height: lw * dim.h / dim.w } });

  const hr = r + 1;
  const th = ws.getRow(hr);
  th.values = R.cols.map(c => t(c.lib)); th.height = 24;
  th.eachCell(c => { c.fill = fond(C.fonce); c.font = F({ bold: true, color: { argb: 'FFFFFFFF' } }); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
  r = hr; let k = 0;
  const cel = (i, y) => colXl(i + 1) + y, plages = [];
  R.groupes.forEach(G => {
    if (R.groupeLib) {
      r++; k = 0;
      if (nb > 1) ws.mergeCells('A' + r + ':' + der + r);
      const c = ws.getCell('A' + r);
      c.value = formules ? (G.nom || '—') + '  ·  ' + nbRes(R, G.n) : titreGroupe(R, G); c.fill = fond('#E6F6F2'); c.font = F({ bold: true, color: { argb: argb(C.fonce) } });
      c.alignment = { vertical: 'middle' }; ws.getRow(r).height = 17;
    }
    G.lignes.forEach(l => {
      r++; k++;
      const row = ws.getRow(r);
      row.values = R.cols.map(c => {
        if (c.k === 'num') { const n = Number(l.num); return isNaN(n) || l.num === '' ? l.num : n; }
        if (c.k === 'qte') return l.qte;
        if (c.k === 'rem') return null;
        if (c.k === 'mt' && formules) {
          const rem = iR >= 0 ? '*(1-' + cel(iR, r) + ')' : '', mt = l.mt === null || l.mt === undefined ? '' : L.arrondi(l.mt);
          if (iQ >= 0 && iP >= 0) { const f = { formula: 'IF(' + cel(iP, r) + '="","",ROUND(' + cel(iQ, r) + '*' + cel(iP, r) + rem + ',2))' }; if (mt !== '') f.result = mt; return f; }
          return mt === '' ? null : { formula: 'ROUND(' + mt + rem + ',2)', result: mt };
        }
        if (c.eur) return l[c.k] === null || l[c.k] === undefined ? null : L.arrondi(l[c.k]);
        return texte(l, c, R);
      });
      let h = 1;
      R.cols.forEach((c, i) => {
        const x = row.getCell(i + 1);
        x.font = c.k === 'des' && !l.connu ? F({ bold: true, color: { argb: argb(C.alerte) } }) : F();
        x.border = { bottom: trait };
        x.alignment = { vertical: 'middle', wrapText: true, horizontal: c.al || 'left' };
        if (c.eur) x.numFmt = EUR;
        if (c.k === 'rem') x.numFmt = '0%';
        if (k % 2 === 0) x.fill = fond(C.clair);
        if (!c.eur && typeof x.value === 'string') h = Math.max(h, hauteur(x.value, c.xl));
      });
      row.height = Math.max(16, 3 + 11.5 * h);
    });
    plages.push(G.lignes.length ? [r - G.lignes.length + 1, r] : null);
  });
  const fin = r;
  if (!R.groupeLib && fin > hr) ws.autoFilter = 'A' + hr + ':' + der + fin;
  ws.views = [{ state: 'frozen', ySplit: hr, showGridLines: false }];
  ws.pageSetup.printTitlesRow = hr + ':' + hr;
  if (R.avecMt && fin > hr) {
    r++;
    const row = ws.getRow(r), cm = colXl(iMt + 1);
    if (iMt > 0) { if (iMt > 1) ws.mergeCells('A' + r + ':' + colXl(iMt) + r); row.getCell(1).value = t('Total') + ' (' + nbRes(R, R.n) + ')'; row.getCell(1).alignment = { horizontal: 'right' }; }
    row.getCell(iMt + 1).value = { formula: 'SUM(' + cm + (hr + 1) + ':' + cm + fin + ')', result: R.ht };
    row.getCell(iMt + 1).numFmt = EUR; row.getCell(iMt + 1).alignment = { horizontal: 'right' };
    for (let i = 1; i <= nb; i++) { row.getCell(i).fill = fond('#E6F6F2'); row.getCell(i).font = F({ bold: true, color: { argb: argb(C.fonce) } }); }
    row.height = 17;
  }

  // Synthèse par groupe (2e onglet)
  if (R.groupeLib) {
    const rc = wb.addWorksheet(t('Synthèse'), { properties: { tabColor: { argb: argb(C.fonce) } }, views: [{ showGridLines: false }] });
    rc.columns = [{ width: 44 }, { width: 12 }, { width: 16 }];
    rc.getCell('A1').value = (R.en ? 'Summary by ' : 'Synthèse par ') + grpLib.toLowerCase() + ' – ' + R.titre;
    rc.getCell('A1').font = F({ size: 13, bold: true, color: { argb: argb(C.fonce) } });
    const h = rc.getRow(3); h.values = [grpLib, t('Réserves')].concat(R.avecMt ? [t('Montant HT')] : []);
    h.eachCell(c => { c.fill = fond(C.fonce); c.font = F({ bold: true, color: { argb: 'FFFFFFFF' } }); c.alignment = { horizontal: 'center' }; });
    let y = 3;
    R.groupes.forEach((G, i) => {
      const pl = plages[i], cm = colXl(iMt + 1);
      const ht = formules && pl ? { formula: 'SUM(\'' + feuille + '\'!' + cm + pl[0] + ':' + cm + pl[1] + ')', result: G.ht } : G.ht;
      y++; const row = rc.getRow(y); row.values = [G.nom || '—', G.n].concat(R.avecMt ? [ht] : []);
      row.eachCell(c => { c.font = F(); c.border = { bottom: trait }; if (i % 2) c.fill = fond(C.clair); });
      row.getCell(2).alignment = { horizontal: 'center' }; if (R.avecMt) row.getCell(3).numFmt = EUR;
    });
    y++; const tot = rc.getRow(y);
    tot.values = [t('Total'), { formula: 'SUM(B4:B' + (y - 1) + ')', result: R.n }].concat(R.avecMt ? [{ formula: 'SUM(C4:C' + (y - 1) + ')', result: R.ht }] : []);
    tot.eachCell(c => { c.font = F({ bold: true, color: { argb: argb(C.fonce) } }); c.fill = fond('#E6F6F2'); });
    tot.getCell(2).alignment = { horizontal: 'center' }; if (R.avecMt) tot.getCell(3).numFmt = EUR;
  }

  OUT.feuillesPlans(wb, R.plans, R.titre || '', R.en);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
