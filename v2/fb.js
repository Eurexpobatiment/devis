/* Devis réserves – Eurexpo · couche Firebase (projet de l'appli Équipe : mêmes comptes, mêmes accès) */
const V = '10.14.1';
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
/* App Check (Fraud Defense / reCAPTCHA Enterprise) : prouve à Firebase que les requêtes viennent bien de nos pages.
   Sans réseau ou si le module ne se charge pas, l'appli continue normalement. */
const AC_SITE = '6Le3lBguAAAAAGb774RgCJp5Gd_jfG38Tks9out3';
const AC = await Promise.race([import(`https://www.gstatic.com/firebasejs/${V}/firebase-app-check.js`), new Promise(r => setTimeout(() => r(null), 4000))]).catch(() => null);
let acInst = null;
// jeton App Check à joindre aux appels de la fonction Firebase (vide si indisponible)
export async function jetonAppCheck() { if (!acInst) return ''; try { return (await AC.getToken(acInst, false)).token; } catch (e) { return ''; } }
function appCheck(app) { if (!AC) return; try { acInst = AC.initializeAppCheck(app, { provider: new AC.ReCaptchaEnterpriseProvider(AC_SITE), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check :', e); } }

let app, auth, db;
/* Écoute en direct qui ne lâche pas : après un refus passager (jeton de connexion expiré pendant que l'onglet
   était en arrière-plan, réseau…) on renouvelle le jeton et on réécoute, de plus en plus espacé, et tout de suite
   au retour sur l'onglet. L'erreur n'est signalée qu'au 3e échec d'affilée. */
function onSnap(ref, ...args) {
  const opts = (args[0] && typeof args[0] === 'object') ? args.shift() : {};
  const next = args[0], err = args[1] || (() => {});
  let un = null, fini = false, n = 0, t = 0;
  const go = () => {
    if (fini) return;
    un = F.onSnapshot(ref, opts, s => { n = 0; next(s); }, e => {
      un = null; n++;
      if ((e.code === 'permission-denied' || e.code === 'unauthenticated') && auth && auth.currentUser) auth.currentUser.getIdToken(true).catch(() => {});
      if (n === 3) err(e);
      t = setTimeout(go, Math.min(30000, 1000 * 2 ** Math.min(n, 5)));
    });
  };
  const vis = () => { if (!document.hidden && !un && !fini) { clearTimeout(t); go(); } };
  document.addEventListener('visibilitychange', vis);
  go();
  return () => { fini = true; clearTimeout(t); document.removeEventListener('visibilitychange', vis); if (un) un(); };
}

let me = '', meEmail = '';
const unsub = [];

export function init(cfg) {
  app = initializeApp(cfg);
  appCheck(app);
  // Connexion partagée entre toutes les applis eurexpobatiment.github.io : même rangement partout (sinon elles se « volent » la session)
  try { auth = A.initializeAuth(app, { persistence: [A.browserLocalPersistence, A.indexedDBLocalPersistence] }); } catch (e) { auth = A.getAuth(app); }
  try {
    db = F.initializeFirestore(app, { ignoreUndefinedProperties: true,
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) { db = F.getFirestore(app); }
}

const MSG = {
  'auth/invalid-email': 'Adresse e-mail invalide',
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect',
  'auth/user-not-found': 'Aucun compte avec cette adresse : créez-le depuis l\'appli Équipe (« Première connexion »)',
  'auth/too-many-requests': 'Trop d\'essais : patientez quelques minutes',
  'auth/network-request-failed': 'Pas de connexion internet',
  'permission-denied': 'Accès refusé (votre compte n\'a pas les droits pour cette action)',
  'unavailable': 'Serveur injoignable (pas de connexion ?)'
};
export const errMsg = e => MSG[e && e.code] || (e && e.message) || String(e);
const wrap = p => p.catch(e => { throw new Error(errMsg(e)); });

export const login = (email, pw) => wrap(A.signInWithEmailAndPassword(auth, email.trim(), pw));
export const resetPw = email => wrap(A.sendPasswordResetEmail(auth, email.trim(), { url: location.href.split('#')[0] }));
export async function logout() { stop(); me = ''; await A.signOut(auth); }
export const whoami = () => ({ nom: me, email: meEmail });
export const jeton = () => auth.currentUser.getIdToken();

// cb({etat: 'deconnecte' | 'non-verifie' | 'sans-acces' | 'ok', email, nom})
export function onAuth(cb) {
  let accUnsub = null;
  A.onAuthStateChanged(auth, async u => {
    if (accUnsub) { accUnsub(); accUnsub = null; }
    if (!u || u.isAnonymous) { me = ''; meEmail = ''; return cb({ etat: 'deconnecte' }); } // anonyme = session des applis de saisie
    meEmail = String(u.email || '').toLowerCase();
    if (!u.emailVerified) {
      await u.reload().catch(() => {});
      if (!auth.currentUser.emailVerified) return cb({ etat: 'non-verifie', email: meEmail });
    }
    try { const r = await u.getIdTokenResult(); if (r.claims.email_verified !== true) await u.getIdToken(true); } catch (e) {}
    let essai = 0, dejaOk = false;
    const ecoute = () => {
      accUnsub = F.onSnapshot(F.doc(db, 'Acces', meEmail), { includeMetadataChanges: true }, s => {
        const a = s.exists() ? s.data() : null;
        if (a && a.actif !== 'non') { essai = 0; me = a.nom; if (!dejaOk) { dejaOk = true; cb({ etat: 'ok', email: meEmail, nom: me }); } return; }
        // Fiche absente du cache local : on attend la réponse du serveur avant de conclure
        if (!a && s.metadata.fromCache) return;
        dejaOk = false; cb({ etat: 'sans-acces', email: meEmail });
      }, async e => {
        accUnsub = null;
        // Erreur passagère (jeton expiré pendant que l'onglet était en arrière-plan, réseau…) : on renouvelle les jetons et on réessaie.
        // Une fois l'accès confirmé, on réessaie sans fin sans sortir l'utilisateur ; avant, on abandonne après 5 essais.
        essai++;
        if (e.code === 'permission-denied' || e.code === 'unauthenticated') {
          await u.getIdToken(true).catch(() => {});
          if (acInst) await AC.getToken(acInst, true).catch(() => {});
        }
        if (!dejaOk && essai > 5) { cb({ etat: 'erreur', email: meEmail, err: errMsg(e) }); return; }
        await new Promise(r => setTimeout(r, Math.min(30000, 800 * 2 ** Math.min(essai, 6))));
        if (auth.currentUser === u && !accUnsub) return ecoute();
      });
    };
    ecoute();
  });
}

/* ---------- Données en direct ---------- */
export function stop() { while (unsub.length) { try { unsub.pop()(); } catch (e) {} } }

// Relancer la vérification d'accès (bouton « Réessayer »)
export const recharger = () => location.reload();

// onData(nom, valeur) : 'bpu' (liste), 'reserves' (liste), 'registre' (liste), 'config', 'mots', 'meta', 'modeles' (objets)
export function start(onData, onErr) {
  stop();
  const liste = (col, nom) => unsub.push(onSnap(F.collection(db, col),
    s => onData(nom, s.docs.map(d => Object.assign({}, d.data(), { id: d.id })), s.metadata.fromCache),
    e => onErr(errMsg(e))));
  const objet = (id, nom) => unsub.push(onSnap(F.doc(db, 'DevisParam', id),
    s => onData(nom, s.exists() ? s.data() : null, s.metadata.fromCache),
    e => onErr(errMsg(e))));
  liste('DevisBPU', 'bpu');
  liste('DevisReserves', 'reserves');
  liste('DevisRegistre', 'registre');
  objet('config', 'config');
  objet('mots', 'mots');
  objet('meta', 'meta');
  objet('modeles', 'modeles');   // modèles de rapport (onglet Édition de rapport)
}

const stamp = () => ({ majPar: me, majLe: new Date().toISOString() });

// Écritures groupées (Firestore : 500 opérations par lot)
export async function ecrire(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = F.writeBatch(db);
    ops.slice(i, i + 400).forEach(o => {
      const ref = F.doc(db, o.col, o.id);
      if (o.suppr) b.delete(ref);
      else b.set(ref, Object.assign({}, o.data, stamp()), { merge: !!o.merge });
    });
    await wrap(b.commit());
  }
}

export const majParam = (id, data) => wrap(F.setDoc(F.doc(db, 'DevisParam', id), Object.assign({}, data, stamp()), { merge: true }));
export const majRegistre = (id, data) => wrap(F.setDoc(F.doc(db, 'DevisRegistre', id), Object.assign({}, data, stamp()), { merge: true }));
export const supprRegistre = id => wrap(F.deleteDoc(F.doc(db, 'DevisRegistre', id)));
export const effacerChamp = () => F.deleteField();

/* Passerelle avec le Planning EBMS de l'appli Équipe : les périodes importées (Documents/ebms-…, une par export EBMS),
   lues une seule fois, à la demande. Lecture seule : l'appli devis n'écrit jamais dans le planning. */
export const salonsEbms = () => wrap(F.getDocs(F.query(F.collection(db, 'Documents'), F.where('ebms', '==', 'oui')))).then(s => s.docs.map(d => Object.assign({}, d.data(), { id: d.id })));

// Numéro de devis suivant, attribué dans une transaction (deux personnes ne peuvent pas obtenir le même)
export async function attribuerNumero(regId, salon, annee) {
  return wrap(F.runTransaction(db, async tx => {
    const refR = F.doc(db, 'DevisRegistre', regId), refM = F.doc(db, 'DevisParam', 'meta');
    const [r, m] = [await tx.get(refR), await tx.get(refM)];
    if (r.exists() && r.data().num) return r.data().num;
    const cpt = Object.assign({}, (m.exists() && m.data().compteurs) || {});
    const n = (Number(cpt[annee]) || 0) + 1;
    cpt[annee] = n;
    const num = 'DEV-' + annee + '-' + String(n).padStart(3, '0');
    tx.set(refM, Object.assign({ compteurs: cpt }, stamp()), { merge: true });
    tx.set(refR, Object.assign({ salon, num, statut: 'Brouillon', date: new Date().toLocaleDateString('fr-FR') }, stamp()), { merge: true });
    return num;
  }));
}
