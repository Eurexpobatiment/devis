/* Devis réserves – Eurexpo · version anglaise du rapport.
 * Les intitulés fixes viennent du dictionnaire EN de rapport.js. Les textes des réserves (constat, observations, zones,
 * emplacements, lots, états, désignations BPU) passent par le traducteur intégré au navigateur (API Translator de Chrome 138+
 * et Edge récents) : traduction faite sur l'ordinateur, gratuite, sans envoi des textes à un service extérieur.
 * La 1re fois, le navigateur télécharge le modèle français → anglais ; ensuite tout est immédiat.
 * Un petit glossaire passe avant (états BatiScript, oui/non, unités…), et les traductions déjà faites sont gardées
 * dans le navigateur (localStorage) pour aller plus vite la fois suivante. L'événement et l'entreprise restent tels quels. */
import * as RAP from './rapport.js?v=23';
import * as L from './logic.js?v=5';

const cle = t => L.norm(t).replace(/\s+/g, ' ').trim();
const GLOSS = new Map(Object.entries({
  'a corriger': 'To be corrected', 'corrigee': 'Corrected', 'corrige': 'Corrected', 'en attente': 'Pending', 'validee': 'Validated', 'valide': 'Validated',
  'abandonnee': 'Abandoned', 'abandonne': 'Abandoned', 'oui': 'Yes', 'non': 'No', 'non classe': 'Unclassified', 'sans zone': 'No area',
  '(sans evenement)': '(no event)', '(sans zone)': '(no area)', '(sans emplacement)': '(no location)', '(sans lot)': '(no trade package)',
  '(sans etat)': '(no status)', '(sans entreprise)': '(no contractor)',
  'rapport des reserves': 'Snag report', "etat des lieux d'entree": 'Check-in condition report', 'etat des lieux de sortie': 'Check-out condition report',
  'etat des lieux entrant': 'Check-in condition report', 'etat des lieux sortant': 'Check-out condition report',
  'edl entrant': 'Check-in condition report', 'edl sortant': 'Check-out condition report'
}).map(([k, v]) => [cle(k), v]));
// unités du BPU : jamais traduites par la machine (« ml » n'est pas un millilitre ici)
const UNITES = new Map(Object.entries({ 'u': 'u', 'un': 'u', 'unite': 'unit', 'ml': 'lm', 'm2': 'm²', 'm²': 'm²', 'm3': 'm³', 'ens': 'set', 'ensemble': 'set',
  'forfait': 'lump sum', 'fft': 'lump sum', 'ft': 'lump sum', 'h': 'h', 'heure': 'hour', 'j': 'day', 'jour': 'day', 'kg': 'kg', 'l': 'l', 'pce': 'pc', 'piece': 'piece' }));
const brut = s => /^[\s\d.,:;/\-–+%°()#№]*$/.test(s) || /^(hall|h\.)\s*[\d.]+\s*([A-C](\+[A-C])*)?$/i.test(s);   // nombres, « Hall 2.1 A » : tels quels

const CACHE = 'devis-trad-en';
function lireCache() { try { return JSON.parse(localStorage.getItem(CACHE) || '{}') || {}; } catch (e) { return {}; } }
function garderCache(c) {
  try {
    let k = Object.keys(c); if (k.length > 4000) { const n = {}; k.slice(-3000).forEach(x => { n[x] = c[x]; }); c = n; }
    localStorage.setItem(CACHE, JSON.stringify(c));
  } catch (e) {}
}

/* À appeler dans le clic, avant toute attente : le 1er téléchargement du modèle demande un geste de l'utilisateur.
 * suivi(message) : progression du téléchargement. Renvoie une promesse : le traducteur, ou null s'il est indisponible. */
export function ouvrir(suivi) {
  if (!('Translator' in self)) return Promise.resolve(null);
  try {
    return self.Translator.create({ sourceLanguage: 'fr', targetLanguage: 'en', monitor(m) {
      m.addEventListener('downloadprogress', e => { if (suivi) suivi('Téléchargement du traducteur français → anglais (1re fois) : ' + Math.round((e.loaded || 0) * 100) + ' %…'); });
    } }).catch(e => { console.warn('Traducteur indisponible :', e); return null; });
  } catch (e) { console.warn('Traducteur indisponible :', e); return Promise.resolve(null); }
}

/* Traduit une liste de textes (glossaire, puis mémoire, puis traducteur du navigateur). Renvoie { tr, restes, machine } */
async function dictionnaire(textes, traducteur, suivi) {
  const T = await traducteur;
  const cache = lireCache(), out = new Map(), aFaire = [];
  textes.forEach(s => {
    const g = GLOSS.get(cle(s));
    if (g) out.set(s, g); else if (brut(s)) out.set(s, s); else if (cache[s]) out.set(s, cache[s]); else aFaire.push(s);
  });
  let restes = 0;
  if (T) {
    for (let i = 0; i < aFaire.length; i++) {
      if (suivi && i % 5 === 0) suivi('Traduction en anglais : ' + i + ' / ' + aFaire.length + '…');
      try { const e = String(await T.translate(aFaire[i]) || '').trim(); out.set(aFaire[i], e || aFaire[i]); if (e) cache[aFaire[i]] = e; }
      catch (e) { console.warn('Traduction :', aFaire[i], e); out.set(aFaire[i], aFaire[i]); restes++; }
    }
    try { T.destroy && T.destroy(); } catch (e) {}
    garderCache(cache);
  } else { aFaire.forEach(s => out.set(s, s)); restes = aFaire.length; }
  const tr = s => { const k = String(s == null ? '' : s).trim(); return k && out.has(k) ? out.get(k) : s; };
  return { tr, restes, machine: !!T || !aFaire.length };
}
const collecteur = () => { const textes = new Set(); return { textes, ajoute: s => { s = String(s == null ? '' : s).trim(); if (s) textes.add(s); } }; };

/* Devis en anglais : copie du devis d (celui de l'écran ne bouge pas), avec constat, observations, zones et désignations
 * traduits ; le nom du salon et les numéros restent tels quels. Renvoie { d, restes, machine } */
export async function traduireDevis(d, traducteur, suivi) {
  const champs = ['constat', 'obs', 'plan', 'des'], { textes, ajoute } = collecteur();
  (d.lignes || []).forEach(l => champs.forEach(k => ajoute(l[k])));
  (d.plans || []).forEach(P => ajoute(P.nom));
  const { tr, restes, machine } = await dictionnaire(textes, traducteur, suivi);
  const n = Object.assign({}, d, {
    lignes: (d.lignes || []).map(l => { const x = { ...l }; champs.forEach(k => { if (x[k]) x[k] = tr(x[k]); }); if (x.unite) x.unite = UNITES.get(cle(x.unite)) || x.unite; return x; }),
    plans: (d.plans || []).map(P => ({ ...P, nom: tr(P.nom) })), en: true, machine });
  return { d: n, restes, machine };
}

/* Passe le rapport R (déjà prêt : groupes, photos, plans) en anglais. Les lignes sont copiées : celles de l'écran ne bougent pas.
 * Renvoie { machine: traduction automatique faite, restes: nombre de textes laissés en français } */
export async function traduire(R, traducteur, suivi) {
  const champs = ['constat', 'obs', 'emp', 'plan', 'lot', 'etat', 'des', 'fact'];
  const textes = new Set(), ajoute = s => { s = String(s == null ? '' : s).trim(); if (s) textes.add(s); };
  R.groupes.forEach(G => { ajoute(G.nom); G.lignes.forEach(l => champs.forEach(k => ajoute(l[k]))); });
  (R.plans || []).forEach(P => ajoute(P.nom));
  ajoute(R.titre); ajoute(R.sous);
  RAP.DIMS.forEach(d => { if (d.vide) ajoute(d.vide); const s = R.F && R.F.sel[d.k]; if (s && RAP.DIMS_TEXTE.indexOf(d.k) >= 0) s.forEach(ajoute); });

  const { tr, restes, machine } = await dictionnaire(textes, traducteur, suivi);

  R.groupes = R.groupes.map(G => ({ ...G, nom: R.groupe === 'ev' || R.groupe === 'entr' ? (G.nom === (RAP.DIMS.find(d => d.k === R.groupe) || {}).vide ? tr(G.nom) : G.nom) : tr(G.nom),
    lignes: G.lignes.map(l => {
      const n = { ...l };
      champs.forEach(k => { if (n[k]) n[k] = tr(n[k]); });
      if (n.unite) n.unite = UNITES.get(cle(n.unite)) || n.unite;
      if (n.art) n.art = n.connu ? n.code + ' – ' + n.des : 'Unclassified';
      return n;
    }) }));
  R.plans = (R.plans || []).map(P => ({ ...P, nom: tr(P.nom) }));
  R.titre = R.titre ? tr(R.titre) : R.titre; R.sous = R.sous ? tr(R.sous) : R.sous;
  if (R.F) R.filtres = RAP.resume(R.F, tr);
  R.en = true; R.machine = machine;
  return { machine, restes };
}
