/**
 * profile.js — Comptes joueurs stockés dans localStorage.
 *
 * Deux clés :
 *   bomber-game.profiles.v1 : { [id]: profil }  (tous les profils de ce navigateur)
 *   bomber-game.session.v1  : id du profil connecté
 *
 * Il n'y a PAS de mot de passe : c'est un compte local à ce navigateur, adapté à
 * un jeu solo. La connexion se fait avec pseudo + email.
 *
 * Un profil :
 *   { id, pseudo, email, country, bio, createdAt,
 *     coins, heroes: [ids possédés], hero: id du héros équipé,
 *     settings: { keys, sound, music, volume, difficulty, theme },
 *     stats:    { bestScore, games, maxLevel, kills, coinsEarned, chests },
 *     missions: état des missions (voir missions-data.js),
 *     challenges: { [id]: { plays, wins, best } } }
 */
import { THEMES, DIFFICULTY, KEY_SCHEMES, COUNTRIES } from './constants.js';
import { HEROES_BY_ID, STARTER_ID, coinsForRun } from './heroes.js';
import { normalizeState, mergeStates } from './missions-data.js';

const PROFILES_KEY = 'bomber-game.profiles.v1';
const SESSION_KEY = 'bomber-game.session.v1';

const PSEUDO_RE = /^[\p{L}\p{N} _.\-]{2,15}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const BIO_MAX = 120;

// ---------------------------------------------------------------------------
// Accès localStorage protégé (navigation privée, quota...)
// ---------------------------------------------------------------------------

let memory = { profiles: {}, session: null }; // repli si localStorage est indisponible

// --- Notification des modifications (utilisée par cloud.js pour synchroniser Supabase) ---
let changeListener = null;

/** Enregistre une fonction appelée après chaque modification : fn(type, profil). */
export function onChange(fn) {
  changeListener = fn;
}

function emit(type, profile) {
  try {
    if (changeListener) changeListener(type, profile);
  } catch (err) {
    console.warn('[profile] écouteur en erreur :', err);
  }
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeRaw(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function loadAll() {
  const data = readJSON(PROFILES_KEY, null);
  if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  return memory.profiles;
}

function saveAll(profiles) {
  memory.profiles = profiles;
  writeRaw(PROFILES_KEY, JSON.stringify(profiles));
}

function getSessionId() {
  try {
    return localStorage.getItem(SESSION_KEY) || memory.session;
  } catch {
    return memory.session;
  }
}

function setSessionId(id) {
  memory.session = id;
  writeRaw(SESSION_KEY, id);
}

// ---------------------------------------------------------------------------
// Valeurs par défaut et nettoyage
// ---------------------------------------------------------------------------

export function defaultSettings() {
  return { keys: 'both', sound: true, music: true, volume: 70, difficulty: 'normal', theme: 'dark' };
}

export function defaultStats() {
  return { bestScore: 0, games: 0, maxLevel: 0, kills: 0, coinsEarned: 0, chests: 0 };
}

/** Force des réglages valides (protège contre un localStorage modifié à la main). */
export function sanitizeSettings(s = {}) {
  const d = defaultSettings();
  return {
    keys: s.keys in KEY_SCHEMES ? s.keys : d.keys,
    sound: typeof s.sound === 'boolean' ? s.sound : d.sound,
    music: typeof s.music === 'boolean' ? s.music : d.music,
    volume: Number.isFinite(+s.volume) ? Math.max(0, Math.min(100, Math.round(+s.volume))) : d.volume,
    difficulty: s.difficulty in DIFFICULTY ? s.difficulty : d.difficulty,
    theme: s.theme in THEMES ? s.theme : d.theme,
  };
}

function newId() {
  return `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Valide les champs d'identité. Retourne un objet { champ: message } (vide = OK).
 * `excludeId` : profil en cours d'édition (pour l'unicité pseudo / email).
 */
export function validateIdentity(fields, excludeId = null) {
  const errors = {};
  const pseudo = (fields.pseudo ?? '').trim();
  const email = (fields.email ?? '').trim();
  const others = Object.values(loadAll()).filter((p) => p.id !== excludeId);

  if (!pseudo) errors.pseudo = 'Le pseudo est obligatoire.';
  else if (pseudo.length < 2 || pseudo.length > 15) errors.pseudo = 'Le pseudo doit faire entre 2 et 15 caractères.';
  else if (!PSEUDO_RE.test(pseudo)) errors.pseudo = 'Lettres, chiffres, espace, _ . - uniquement.';
  else if (others.some((p) => p.pseudo.toLowerCase() === pseudo.toLowerCase())) errors.pseudo = 'Ce pseudo est déjà pris.';

  if (!email) errors.email = "L'email est obligatoire.";
  else if (!EMAIL_RE.test(email)) errors.email = "Format d'email invalide (ex. nom@domaine.fr).";
  else if (others.some((p) => p.email.toLowerCase() === email.toLowerCase())) errors.email = 'Cet email est déjà utilisé.';

  if (fields.bio !== undefined && fields.bio.length > BIO_MAX) errors.bio = `La bio est limitée à ${BIO_MAX} caractères.`;
  if (fields.country && !COUNTRIES.some(([code]) => code === fields.country)) errors.country = 'Pays inconnu.';
  return errors;
}

/** Valide uniquement le FORMAT du pseudo et de l'email (l'unicité est vérifiée par Supabase). */
export function validateFormat({ pseudo = '', email = '' }) {
  const errors = {};
  const p = pseudo.trim();
  const e = email.trim();
  if (!p) errors.pseudo = 'Le pseudo est obligatoire.';
  else if (p.length < 2 || p.length > 15) errors.pseudo = 'Le pseudo doit faire entre 2 et 15 caractères.';
  else if (!PSEUDO_RE.test(p)) errors.pseudo = 'Lettres, chiffres, espace, _ . - uniquement.';
  if (!e) errors.email = "L'email est obligatoire.";
  else if (!EMAIL_RE.test(e)) errors.email = "Format d'email invalide (ex. nom@domaine.fr).";
  return errors;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export function listProfiles() {
  return Object.values(loadAll()).sort((a, b) => a.pseudo.localeCompare(b.pseudo));
}

/** Profil connecté, ou null. */
export function getCurrent() {
  const id = getSessionId();
  const p = id ? loadAll()[id] : null;
  return p ? normalize(p) : null;
}

/** Profil local (pas encore lié à Supabase) correspondant à pseudo + email, ou null. */
export function findLocal(pseudo, email) {
  return (
    Object.values(loadAll()).find(
      (p) => !p.cloudId && p.pseudo.toLowerCase() === pseudo.toLowerCase() && p.email.toLowerCase() === email.toLowerCase()
    ) || null
  );
}

/**
 * Enregistre un profil venu de Supabase dans le cache local et l'ouvre en session.
 * Les anciens profils locaux équivalents (même cloudId, ou même pseudo + email sans
 * cloudId) sont fusionnés pour éviter les doublons.
 */
export function importProfile(profile) {
  const all = loadAll();
  for (const [id, p] of Object.entries(all)) {
    const sameCloud = p.cloudId && p.cloudId === profile.cloudId;
    const oldLocal = !p.cloudId && p.pseudo.toLowerCase() === profile.pseudo.toLowerCase() && p.email.toLowerCase() === profile.email.toLowerCase();
    if (sameCloud || oldLocal) {
      // Missions et challenges : on fusionne sans rien perdre (le cloud ne connaît pas toujours tout)
      profile.missions = mergeStates(p.missions, profile.missions);
      profile.challenges = mergeChallenges(p.challenges, profile.challenges);
      delete all[id];
    }
  }
  all[profile.id] = normalize(profile);
  saveAll(all);
  setSessionId(profile.id);
  return getCurrent();
}

/** Fusion des résultats de challenges : le meilleur de chaque côté. */
export function mergeChallenges(a = {}, b = {}) {
  const out = { ...a };
  for (const [id, v] of Object.entries(b)) {
    const o = out[id] || { plays: 0, wins: 0, best: 0 };
    out[id] = { plays: Math.max(o.plays, v.plays || 0), wins: Math.max(o.wins, v.wins || 0), best: Math.max(o.best, v.best || 0) };
  }
  return out;
}

/** Normalisation défensive (anciens profils, localStorage modifié à la main). */
function normalize(p) {
  p.settings = sanitizeSettings(p.settings);
  p.stats = { ...defaultStats(), ...p.stats };
  const owned = Array.isArray(p.heroes) ? p.heroes.filter((id) => id in HEROES_BY_ID) : [];
  p.heroes = [...new Set([STARTER_ID, ...owned])];
  p.hero = p.heroes.includes(p.hero) ? p.hero : STARTER_ID;
  p.coins = Number.isFinite(p.coins) && p.coins > 0 ? Math.floor(p.coins) : 0;
  p.missions = normalizeState(p.missions); // renouvelle aussi les défis du jour si besoin
  p.challenges = p.challenges && typeof p.challenges === 'object' ? p.challenges : {};
  return p;
}

/**
 * Connexion ou inscription avec pseudo + email.
 *  - pseudo existant : l'email doit correspondre → connexion
 *  - pseudo inconnu  : validation puis création du profil
 * @returns {{ok: boolean, profile?: object, created?: boolean, errors?: object}}
 */
export function loginOrRegister(pseudoRaw, emailRaw) {
  const pseudo = (pseudoRaw ?? '').trim();
  const email = (emailRaw ?? '').trim();
  const existing = Object.values(loadAll()).find((p) => p.pseudo.toLowerCase() === pseudo.toLowerCase());

  if (existing) {
    if (!email) return { ok: false, errors: { email: "L'email est obligatoire." } };
    if (existing.email.toLowerCase() !== email.toLowerCase()) {
      return { ok: false, errors: { email: 'Email incorrect pour ce pseudo.' } };
    }
    setSessionId(existing.id);
    return { ok: true, profile: getCurrent(), created: false };
  }

  const errors = validateIdentity({ pseudo, email });
  if (Object.keys(errors).length) return { ok: false, errors };

  const profile = {
    id: newId(),
    pseudo,
    email,
    hero: STARTER_ID,
    heroes: [STARTER_ID],
    coins: 0,
    country: '',
    bio: '',
    createdAt: Date.now(),
    settings: defaultSettings(),
    stats: defaultStats(),
    missions: normalizeState(null),
    challenges: {},
  };
  const all = loadAll();
  all[profile.id] = profile;
  saveAll(all);
  setSessionId(profile.id);
  emit('create', profile);
  return { ok: true, profile, created: true };
}

export function logout() {
  setSessionId(null);
}

// ---------------------------------------------------------------------------
// Modification
// ---------------------------------------------------------------------------

/**
 * Met à jour le profil connecté.
 * @param {{pseudo,email,country,bio,settings}} patch
 * @returns {{ok: boolean, errors?: object, profile?: object}}
 */
export function updateProfile(patch) {
  const current = getCurrent();
  if (!current) return { ok: false, errors: { _: 'Aucun joueur connecté.' } };

  const next = {
    pseudo: (patch.pseudo ?? current.pseudo).trim(),
    email: (patch.email ?? current.email).trim(),
    country: patch.country ?? current.country,
    bio: (patch.bio ?? current.bio).trim(),
  };
  const errors = validateIdentity(next, current.id);
  if (Object.keys(errors).length) return { ok: false, errors };

  const all = loadAll();
  all[current.id] = {
    ...current,
    ...next,
    settings: sanitizeSettings({ ...current.settings, ...(patch.settings || {}) }),
  };
  saveAll(all);
  emit('update', getCurrent());
  return { ok: true, profile: getCurrent() };
}

export function resetStats() {
  const current = getCurrent();
  if (!current) return null;
  const all = loadAll();
  all[current.id].stats = defaultStats(); // les pièces et les héros sont conservés
  saveAll(all);
  emit('update', getCurrent());
  return getCurrent();
}

export function deleteProfile() {
  const current = getCurrent();
  if (!current) return;
  emit('delete', current); // cloud.js supprime aussi la ligne dans Supabase
  const all = loadAll();
  delete all[current.id];
  saveAll(all);
  setSessionId(null);
}

/**
 * Met à jour les statistiques à la fin d'une partie et crédite les pièces gagnées
 * (score, ennemis tués, niveaux terminés : voir coinsForRun dans heroes.js).
 * @returns {{profile: object, coins: number}|null}
 */
export function recordGame({ score, level, kills, levelsCleared = 0 }) {
  const current = getCurrent();
  if (!current) return null;
  const all = loadAll();
  const p = normalize(all[current.id]);
  const coins = coinsForRun({ score, kills, levelsCleared });
  p.stats.games += 1;
  p.stats.bestScore = Math.max(p.stats.bestScore || 0, score);
  p.stats.maxLevel = Math.max(p.stats.maxLevel || 0, level);
  p.stats.kills = (p.stats.kills || 0) + kills;
  p.stats.coinsEarned = (p.stats.coinsEarned || 0) + coins;
  p.coins += coins;
  all[p.id] = p;
  saveAll(all);
  emit('update', getCurrent());
  return { profile: getCurrent(), coins };
}

/**
 * Modifie le profil connecté via fn(profil) puis sauvegarde (pièces, héros...).
 * `silent` : n'envoie pas la modification à Supabase (écriture locale seulement).
 */
export function mutateCurrent(fn, { silent = false } = {}) {
  const current = getCurrent();
  if (!current) return null;
  const all = loadAll();
  const p = normalize(all[current.id]);
  fn(p);
  all[p.id] = normalize(p);
  saveAll(all);
  if (!silent) emit('update', getCurrent());
  return getCurrent();
}

/** Enregistre l'état des missions (fusionné sans perte avec l'existant). */
export function saveMissions(state, sync = false) {
  return mutateCurrent((p) => {
    p.missions = mergeStates(p.missions, state);
  }, { silent: !sync });
}

/** Mémorise le résultat d'un challenge : parties, victoires, meilleur résultat. */
export function recordChallenge(id, { won, score, waves }) {
  return mutateCurrent((p) => {
    const c = (p.challenges[id] ||= { plays: 0, wins: 0, best: 0 });
    c.plays += 1;
    if (won) c.wins += 1;
    c.best = Math.max(c.best, id === 'survival' ? waves : score); // la survie se classe à la vague atteinte
  });
}

/** Équipe un héros possédé. */
export function setHero(heroId) {
  return mutateCurrent((p) => {
    if (p.heroes.includes(heroId)) p.hero = heroId;
  });
}

/*
 * ===========================================================================
 * VERSION PHP + MySQL (désactivée) — pour plus tard avec XAMPP
 * ===========================================================================
 * Les fonctions ci-dessus lisent/écrivent localStorage. Pour passer sur MySQL :
 *   1. Importer api/joueurs.sql dans phpMyAdmin (table `joueurs`).
 *   2. Décommenter le code de api/joueurs.php.
 *   3. Remplacer les fonctions ci-dessus par des appels fetch(), par exemple :
 *
 *   const API = 'api/joueurs.php';
 *   async function api(action, data = {}) {
 *     const res = await fetch(API, {
 *       method: 'POST',
 *       headers: { 'Content-Type': 'application/json' },
 *       credentials: 'same-origin', // cookie de session PHP
 *       body: JSON.stringify({ action, ...data }),
 *     });
 *     return res.json();
 *   }
 *   // export const loginOrRegister = (pseudo, email) => api('login', { pseudo, email });
 *   // export const updateProfile   = (patch)         => api('update', patch);
 *   // export const recordGame      = (game)          => api('record', game);
 *   // export const openChest       = (type)          => api('open_chest', { type }); // api/joueurs.php
 *   // export const setHero         = (heroId)        => api('set_hero', { heroId });
 *   // export const resetStats      = ()              => api('reset_stats');
 *   // export const deleteProfile   = ()              => api('delete');
 *   // export const logout          = ()              => api('logout');
 *
 *   Attention : ces appels sont asynchrones (async/await), il faudra donc
 *   ajouter `await` dans profile-ui.js et main.js aux endroits qui les utilisent.
 */
