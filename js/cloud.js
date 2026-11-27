/**
 * cloud.js — Synchronisation du jeu avec Supabase (base de données en ligne).
 *
 * Principe : le localStorage reste un CACHE rapide (le jeu l'utilise en
 * permanence, de façon synchrone) et Supabase est la source de vérité en ligne.
 *  - connexion / inscription : lues et écrites dans la table `joueurs`
 *  - pièces, héros, stats    : table `profils` + `joueur_heros` (envoi différé)
 *  - score de fin de partie  : table `scores`
 *  - classement top 10       : lu dans `scores`
 * Si Supabase est injoignable, rien ne plante : on passe en mode "hors-ligne"
 * (sauvegarde locale) et la synchronisation reprend dès que la connexion revient.
 */
import { getClient, describeError } from './supabase-client.js';
import * as store from './profile.js';
import { STARTER_ID } from './heroes.js';
import { MISSIONS_BY_ID, CAMPAIGN, CAMPAIGN_DATE, todayStr, normalizeState } from './missions-data.js';

const DIRTY_KEY = 'bomber-game.sync-dirty';

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&'); // ilike : '_' et '%' sont des jokers

// ---------------------------------------------------------------------------
// État de la connexion (affiché dans le menu)
// ---------------------------------------------------------------------------

let status = 'unknown'; // 'unknown' | 'online' | 'offline'
let lastError = '';
const statusListeners = new Set();

function setStatus(next, err) {
  status = next;
  lastError = err ? describeError(err) : '';
  statusListeners.forEach((fn) => fn(status, lastError));
}

/** Lance une requête et lève l'erreur Supabase éventuelle. */
function check(res) {
  if (res.error) throw res.error;
  return res.data;
}

// ---------------------------------------------------------------------------
// Conversion : lignes Supabase <-> profil local
// ---------------------------------------------------------------------------

/** Données sans colonne dédiée : rangées dans profils.preferences (jsonb). */
function prefsOf(p) {
  return {
    country: p.country || '',
    bio: p.bio || '',
    settings: p.settings,
    bestScore: p.stats?.bestScore || 0,
    coinsEarned: p.stats?.coinsEarned || 0,
    chests: p.stats?.chests || 0,
    challenges: p.challenges || {},
  };
}

function profilRow(p) {
  return {
    pieces: p.coins || 0,
    hero_selectionne: p.hero || STARTER_ID,
    parties_jouees: p.stats?.games || 0,
    ennemis_tues: p.stats?.kills || 0,
    niveau_max: p.stats?.maxLevel || 0,
    preferences: prefsOf(p),
  };
}

/** Erreur « colonne inconnue » : le SQL de mise à jour n'a pas encore été exécuté. */
const isMissingColumn = (err) =>
  err && (err.code === 'PGRST204' || err.code === '42703' || /column .* does not exist|could not find the .* column/i.test(err.message || ''));

/** Lignes joueur_missions -> état de missions local. */
function missionsFromRows(rows) {
  const today = todayStr();
  const state = { campaign: {}, daily: { date: today, items: {} } };
  for (const r of rows) {
    const m = MISSIONS_BY_ID[r.mission_id];
    if (!m) continue;
    const entry = { p: r.progression, c: r.reclamee };
    if (m.kind === 'campaign') state.campaign[m.id] = entry;
    else if (r.jour === today) state.daily.items[m.id] = entry;
  }
  return normalizeState(state);
}

/** État de missions local -> lignes joueur_missions (seulement celles qui ont avancé). */
function missionRows(profile) {
  const rows = [];
  const m = profile.missions || normalizeState(null);
  for (const mission of CAMPAIGN) {
    const e = m.campaign[mission.id];
    if (e.p > 0 || e.c) rows.push({ joueur_id: profile.cloudId, mission_id: mission.id, progression: e.p, reclamee: e.c, jour: CAMPAIGN_DATE });
  }
  for (const [id, e] of Object.entries(m.daily.items)) {
    if (e.p > 0 || e.c) rows.push({ joueur_id: profile.cloudId, mission_id: id, progression: e.p, reclamee: e.c, jour: m.daily.date });
  }
  return rows;
}

function fromRemote(joueur, profil, heroIds, bestRemote, missionRowsRemote = []) {
  const prefs = profil.preferences || {};
  return {
    id: `c${joueur.id}`,
    cloudId: joueur.id,
    pseudo: joueur.pseudo,
    email: joueur.email,
    hero: profil.hero_selectionne,
    heroes: heroIds,
    coins: profil.pieces,
    country: prefs.country || '',
    bio: prefs.bio || '',
    createdAt: Date.parse(joueur.date_inscription) || Date.now(),
    settings: prefs.settings || {},
    stats: {
      bestScore: Math.max(prefs.bestScore || 0, bestRemote || 0),
      games: profil.parties_jouees,
      maxLevel: profil.niveau_max,
      kills: profil.ennemis_tues,
      coinsEarned: prefs.coinsEarned || 0,
      chests: prefs.chests || 0,
    },
    challenges: prefs.challenges || {},
    missions: missionsFromRows(missionRowsRemote),
  };
}

/** Lit profil + héros + meilleur score d'un joueur (crée la ligne profils si absente). */
async function loadRemoteProfile(sb, joueur) {
  const [profilRes, heroesRes, bestRes, missionsRes] = await Promise.all([
    sb.from('profils').select('*').eq('joueur_id', joueur.id).maybeSingle(),
    sb.from('joueur_heros').select('hero_id').eq('joueur_id', joueur.id),
    sb.from('scores').select('score').eq('joueur_id', joueur.id).order('score', { ascending: false }).limit(1),
    // Les missions sont facultatives : si la table n'existe pas encore, on continue sans elles
    sb.from('joueur_missions').select('mission_id, progression, reclamee, jour').eq('joueur_id', joueur.id).then((r) => r, () => ({ data: [], error: null })),
  ]);
  let profil = check(profilRes);
  const heroIds = check(heroesRes).map((r) => r.hero_id);
  const best = check(bestRes)[0]?.score || 0;
  if (!profil) {
    profil = check(await sb.from('profils').insert({ joueur_id: joueur.id }).select().single());
  }
  const missionRowsRemote = missionsRes && !missionsRes.error && missionsRes.data ? missionsRes.data : [];
  return fromRemote(joueur, profil, heroIds, best, missionRowsRemote);
}

// ---------------------------------------------------------------------------
// Connexion / inscription
// ---------------------------------------------------------------------------

/**
 * Cherche le joueur par pseudo ; s'il n'existe pas, le crée. Lève une exception
 * si Supabase est injoignable. Retourne {ok:false, errors} pour une erreur "utilisateur".
 */
async function connect(pseudo, email) {
  const sb = await getClient();
  const found = check(await sb.from('joueurs').select('*').ilike('pseudo', escapeLike(pseudo)).limit(1));
  let joueur = found[0];
  let created = false;

  if (joueur) {
    if (joueur.email.toLowerCase() !== email) return { ok: false, errors: { email: 'Email incorrect pour ce pseudo.' } };
  } else {
    const sameMail = check(await sb.from('joueurs').select('id').ilike('email', escapeLike(email)).limit(1));
    if (sameMail.length) return { ok: false, errors: { email: 'Cet email est déjà utilisé par un autre pseudo.' } };

    // Un ancien profil local identique (créé avant Supabase) est repris tel quel
    const local = store.findLocal(pseudo, email);
    try {
      joueur = check(await sb.from('joueurs').insert({ pseudo, email, avatar: local?.hero || STARTER_ID }).select().single());
    } catch (err) {
      if (err.code === '23505') return { ok: false, errors: { pseudo: 'Ce pseudo est déjà pris.' } };
      throw err;
    }
    check(await sb.from('profils').insert({ joueur_id: joueur.id, ...(local ? profilRow(local) : {}) }));
    const heroes = local ? local.heroes : [STARTER_ID];
    check(await sb.from('joueur_heros').insert(heroes.map((hero_id) => ({ joueur_id: joueur.id, hero_id }))));
    created = true;
  }

  const profile = store.importProfile(await loadRemoteProfile(sb, joueur));
  setStatus('online');
  return { ok: true, profile, created };
}

/**
 * Connexion complète utilisée par l'interface. Si Supabase est injoignable, on se
 * rabat sur un profil local (mode hors-ligne) au lieu de bloquer le joueur.
 */
async function login(pseudoRaw, emailRaw) {
  const pseudo = (pseudoRaw ?? '').trim();
  const email = (emailRaw ?? '').trim().toLowerCase();
  const errors = store.validateFormat({ pseudo, email });
  if (Object.keys(errors).length) return { ok: false, errors };

  try {
    return await connect(pseudo, email);
  } catch (err) {
    setStatus('offline', err);
    const local = store.loginOrRegister(pseudo, email); // repli local (synchronisé plus tard)
    return local.ok ? { ...local, offline: true, notice: lastError } : local;
  }
}

// ---------------------------------------------------------------------------
// Envoi différé du profil (pièces, héros, stats)
// ---------------------------------------------------------------------------

let pending = null;
let timer = null;
let running = false;

/** Programme l'envoi du profil vers Supabase (regroupe les modifications rapprochées). */
function queueSync(profile) {
  if (!profile) return;
  pending = JSON.parse(JSON.stringify(profile));
  try {
    localStorage.setItem(DIRTY_KEY, profile.id);
  } catch {
    /* sans importance */
  }
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
}

async function pushProfile(p) {
  if (!p.cloudId) {
    // Profil créé hors-ligne : on le rattache (ou on le crée) dans Supabase
    const res = await connect(p.pseudo, p.email.toLowerCase());
    if (!res.ok) throw new Error(Object.values(res.errors)[0]);
    return;
  }
  const sb = await getClient();
  check(await sb.from('joueurs').update({ pseudo: p.pseudo, email: p.email.toLowerCase(), avatar: p.hero }).eq('id', p.cloudId));
  check(await sb.from('profils').upsert({ joueur_id: p.cloudId, ...profilRow(p) }, { onConflict: 'joueur_id' }));
  // Chaque étape est indépendante : un héros absent du catalogue `heros` (erreur 23503)
  // ou une table de missions absente ne doit pas empêcher d'envoyer le reste.
  const heroRes = await sb
    .from('joueur_heros')
    .upsert(p.heroes.map((hero_id) => ({ joueur_id: p.cloudId, hero_id })), { onConflict: 'joueur_id,hero_id', ignoreDuplicates: true });

  // Missions : facultatif (table créée par supabase/update_missions_challenges.sql)
  const rows = missionRows(p);
  let missionErr = null;
  if (rows.length) {
    const res = await sb.from('joueur_missions').upsert(rows, { onConflict: 'joueur_id,mission_id,jour' });
    if (res.error && res.error.code !== 'PGRST205' && res.error.code !== '42P01') missionErr = res.error;
  }
  if (heroRes.error && heroRes.error.code !== '23503') throw heroRes.error;
  if (missionErr) throw missionErr;
}

async function flush() {
  if (running || !pending) return;
  running = true;
  const snapshot = pending;
  pending = null;
  try {
    await pushProfile(snapshot);
    setStatus('online');
    if (!pending) {
      try {
        localStorage.removeItem(DIRTY_KEY);
      } catch {
        /* sans importance */
      }
    }
  } catch (err) {
    setStatus('offline', err);
    if (err?.code === '23505') {
      // Pseudo / email déjà pris en ligne : réessayer ne servirait à rien
      lastError = 'Pseudo ou email déjà utilisé par un autre joueur : modification non synchronisée.';
      statusListeners.forEach((fn) => fn('offline', lastError));
    } else {
      if (!pending) pending = snapshot;
      clearTimeout(timer);
      timer = setTimeout(flush, 15000); // nouvel essai plus tard
    }
  } finally {
    running = false;
    if (pending && !timer) timer = setTimeout(flush, 500);
  }
}

// ---------------------------------------------------------------------------
// Lecture, scores, classement
// ---------------------------------------------------------------------------

/** Récupère le profil en ligne (par ex. modifié depuis le dashboard). */
async function pull() {
  const current = store.getCurrent();
  if (!current?.cloudId || pending || running) return null;
  try {
    const sb = await getClient();
    const joueur = check(await sb.from('joueurs').select('*').eq('id', current.cloudId).maybeSingle());
    setStatus('online');
    if (!joueur) return { deleted: true }; // supprimé depuis le dashboard
    return { profile: store.importProfile(await loadRemoteProfile(sb, joueur)) };
  } catch (err) {
    setStatus('offline', err);
    return null;
  }
}

/** Enregistre un score en fin de partie. @returns {{ok:boolean, id?:number, error?:string}} */
async function pushScore({ score, level, duration, mode = 'classic' }) {
  try {
    let profile = store.getCurrent();
    if (!profile) return { ok: false, error: 'Non connecté.' };
    if (!profile.cloudId) {
      const res = await connect(profile.pseudo, profile.email.toLowerCase());
      if (!res.ok) throw new Error(Object.values(res.errors)[0]);
      profile = res.profile;
    }
    const sb = await getClient();
    const base = { joueur_id: profile.cloudId, score, niveau: level, duree_sec: Math.round(duration) };
    let res = await sb.from('scores').insert({ ...base, mode }).select('id').single();
    // Colonne `mode` absente (SQL de mise à jour pas encore exécuté) : on enregistre sans elle
    if (isMissingColumn(res.error)) res = await sb.from('scores').insert(base).select('id').single();
    const row = check(res);
    setStatus('online');
    return { ok: true, id: row.id };
  } catch (err) {
    setStatus('offline', err);
    return { ok: false, error: describeError(err) };
  }
}

/** Top N des scores. @returns {{ok:boolean, rows?:{id,name,score,level}[], error?:string}} */
async function fetchLeaderboard(limit = 10, mode = 'classic') {
  try {
    const sb = await getClient();
    const query = (filtered) => {
      let q = sb.from('scores').select('id, score, niveau, created_at, joueurs(pseudo)');
      if (filtered) q = q.eq('mode', mode); // le classement classique ne mélange pas les challenges
      return q.order('score', { ascending: false }).order('created_at', { ascending: true }).limit(limit);
    };
    let res = await query(true);
    // Colonne `mode` absente (SQL de mise à jour pas encore exécuté) : classement sans filtre
    if (isMissingColumn(res.error)) res = await query(false);
    const data = check(res);
    setStatus('online');
    return {
      ok: true,
      rows: data.map((r) => ({ id: r.id, name: r.joueurs?.pseudo || '?', score: r.score, level: r.niveau })),
    };
  } catch (err) {
    setStatus('offline', err);
    return { ok: false, error: describeError(err) };
  }
}

async function removeAccount(cloudId) {
  try {
    const sb = await getClient();
    check(await sb.from('joueurs').delete().eq('id', cloudId)); // supprime aussi scores, profils, héros (cascade)
    setStatus('online');
  } catch (err) {
    setStatus('offline', err);
  }
}

/** Teste la connexion (au chargement de la page). */
async function ping() {
  try {
    const sb = await getClient();
    check(await sb.from('heros').select('id').limit(1));
    setStatus('online');
  } catch (err) {
    setStatus('offline', err);
  }
}

/** À appeler une fois au démarrage : branche la synchronisation automatique. */
function init() {
  store.onChange((type, profile) => {
    if (type === 'delete') {
      if (profile.cloudId) removeAccount(profile.cloudId);
    } else {
      queueSync(profile);
    }
  });
  window.addEventListener('online', () => flush());
  // Reprise d'une synchronisation interrompue (page fermée avant la fin de l'envoi)
  let dirty = null;
  try {
    dirty = localStorage.getItem(DIRTY_KEY);
  } catch {
    /* sans importance */
  }
  const current = store.getCurrent();
  if (dirty && current && current.id === dirty) queueSync(current);
  return ping();
}

export const cloud = {
  init,
  ping,
  login,
  pull,
  pushScore,
  fetchLeaderboard,
  get status() {
    return status;
  },
  get lastError() {
    return lastError;
  },
  onStatus(fn) {
    statusListeners.add(fn);
    return () => statusListeners.delete(fn);
  },
};
