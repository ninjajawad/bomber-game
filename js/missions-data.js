/**
 * missions-data.js — Catalogue des missions et fonctions pures sur leur état.
 * (Aucun accès au stockage ici : voir missions.js pour le suivi et les récompenses.)
 *
 * Deux familles :
 *   campagne  : à faire dans l'ordre (la suivante se débloque quand la précédente est terminée)
 *   quotidien : 3 défis tirés au sort chaque jour, qui se renouvellent à minuit
 *
 * Un objectif décrit comment un événement du jeu fait avancer la mission :
 *   evt   : nom de l'événement (block, kill, pickup, chest, level, run, challenge, boss, wave)
 *   add   : nombre ajouté (fixe ou fonction du payload)  — cumul
 *   max   : valeur candidate (fonction du payload)       — on garde le maximum
 *   when  : condition sur le payload
 *   streak: true → série d'ennemis tués sans mourir dans la partie en cours
 */
import { HEROES_BY_ID } from './heroes.js';

export const CAMPAIGN_DATE = '2000-01-01'; // « jour » des missions de campagne dans Supabase

export const MISSIONS = [
  // ------------------------------------------------------------- Campagne
  { id: 'c_blocks', kind: 'campaign', title: 'Démolisseur', desc: 'Détruis 50 blocs.', goal: 50, reward: { coins: 60 },
    track: { evt: 'block', add: (p) => p.n } },
  { id: 'c_kills', kind: 'campaign', title: 'Chasseur de monstres', desc: 'Élimine 10 ennemis.', goal: 10, reward: { coins: 80 },
    track: { evt: 'kill', add: 1 } },
  { id: 'c_streak', kind: 'campaign', title: 'Intouchable', desc: 'Tue 10 ennemis sans mourir (en une partie).', goal: 10, reward: { coins: 120 },
    track: { streak: true } },
  { id: 'c_fast', kind: 'campaign', title: 'Éclair', desc: 'Termine un niveau en moins de 60 secondes.', goal: 1, reward: { coins: 150 },
    track: { evt: 'level', when: (p) => p.time < 60, add: 1 } },
  { id: 'c_chests', kind: 'campaign', title: 'Collectionneur', desc: 'Ouvre 3 coffres.', goal: 3, reward: { coins: 200 },
    track: { evt: 'chest', add: 1 } },
  { id: 'c_level5', kind: 'campaign', title: 'Aventurier', desc: 'Atteins le niveau 5 en mode classique.', goal: 5, reward: { hero: 'knight' },
    track: { evt: 'level', when: (p) => p.mode === 'classic', max: (p) => p.level } },
  { id: 'c_challenge', kind: 'campaign', title: 'Challenger', desc: 'Réussis un challenge.', goal: 1, reward: { coins: 250 },
    track: { evt: 'challenge', when: (p) => p.won, add: 1 } },
  { id: 'c_survive', kind: 'campaign', title: 'Survivant', desc: 'Atteins la vague 5 en mode Survie.', goal: 5, reward: { coins: 300 },
    track: { evt: 'wave', max: (p) => p.n } },
  { id: 'c_boss', kind: 'campaign', title: 'Tueur de boss', desc: 'Bats le Boss.', goal: 1, reward: { hero: 'mage' },
    track: { evt: 'boss', add: 1 } },
  { id: 'c_legend', kind: 'campaign', title: 'Légende vivante', desc: 'Termine un niveau avec un héros légendaire.', goal: 1, reward: { coins: 500 },
    track: { evt: 'level', when: (p) => HEROES_BY_ID[p.hero]?.rarity === 'legendary', add: 1 } },

  // ----------------------------------------------- Défis quotidiens (3 par jour)
  { id: 'd_blocks', kind: 'daily', title: 'Démolition du jour', desc: 'Détruis 30 blocs.', goal: 30, reward: { coins: 30 },
    track: { evt: 'block', add: (p) => p.n } },
  { id: 'd_kills', kind: 'daily', title: 'Nettoyage', desc: 'Élimine 8 ennemis.', goal: 8, reward: { coins: 40 },
    track: { evt: 'kill', add: 1 } },
  { id: 'd_games', kind: 'daily', title: 'Joueur assidu', desc: 'Joue 3 parties.', goal: 3, reward: { coins: 40 },
    track: { evt: 'run', add: 1 } },
  { id: 'd_pickups', kind: 'daily', title: 'Équipé', desc: 'Ramasse 5 power-ups.', goal: 5, reward: { coins: 40 },
    track: { evt: 'pickup', add: 1 } },
  { id: 'd_level', kind: 'daily', title: 'Sortie de secours', desc: 'Termine un niveau.', goal: 1, reward: { coins: 50 },
    track: { evt: 'level', add: 1 } },
  { id: 'd_score', kind: 'daily', title: 'Haut score', desc: 'Marque 800 points en une partie.', goal: 800, reward: { coins: 50 },
    track: { evt: 'run', max: (p) => p.score } },
  { id: 'd_challenge', kind: 'daily', title: 'Un défi', desc: 'Joue un challenge.', goal: 1, reward: { coins: 60 },
    track: { evt: 'challenge', add: 1 } },
  { id: 'd_streak', kind: 'daily', title: 'Sans faute', desc: 'Tue 5 ennemis sans mourir.', goal: 5, reward: { coins: 50 },
    track: { streak: true } },
];

export const MISSIONS_BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const CAMPAIGN = MISSIONS.filter((m) => m.kind === 'campaign');
export const DAILY_POOL = MISSIONS.filter((m) => m.kind === 'daily');
export const DAILY_COUNT = 3;

// ---------------------------------------------------------------------------
// Dates et tirage quotidien
// ---------------------------------------------------------------------------

/** Date locale AAAA-MM-JJ. */
export function todayStr(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Secondes avant minuit (renouvellement des défis). */
export function secondsUntilReset(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, Math.round((next - now) / 1000));
}

/** Les 3 défis du jour : tirage déterministe (même résultat toute la journée, partout). */
export function dailyIds(dateStr) {
  let seed = [...dateStr].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pool = DAILY_POOL.map((m) => m.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, DAILY_COUNT);
}

// ---------------------------------------------------------------------------
// État d'un joueur : { campaign: {id: {p, c}}, daily: {date, items: {id: {p, c}}} }
//   p = progression, c = récompense réclamée
// ---------------------------------------------------------------------------

const entry = (e) => ({
  p: Math.max(0, Math.floor(Number(e && e.p) || 0)),
  c: !!(e && e.c),
});

/** Remet l'état au bon format et renouvelle les défis si le jour a changé. */
export function normalizeState(raw, today = todayStr()) {
  const state = { campaign: {}, daily: { date: today, items: {} } };
  for (const m of CAMPAIGN) state.campaign[m.id] = entry(raw && raw.campaign && raw.campaign[m.id]);
  const sameDay = raw && raw.daily && raw.daily.date === today;
  for (const id of dailyIds(today)) state.daily.items[id] = entry(sameDay ? raw.daily.items && raw.daily.items[id] : null);
  return state;
}

/** Fusion sans perte (plus grande progression, « réclamée » si l'un des deux l'est). */
export function mergeStates(a, b, today = todayStr()) {
  const A = normalizeState(a, today);
  const B = normalizeState(b, today);
  const out = normalizeState(null, today);
  for (const id of Object.keys(out.campaign)) {
    out.campaign[id] = { p: Math.max(A.campaign[id].p, B.campaign[id].p), c: A.campaign[id].c || B.campaign[id].c };
  }
  for (const id of Object.keys(out.daily.items)) {
    out.daily.items[id] = { p: Math.max(A.daily.items[id].p, B.daily.items[id].p), c: A.daily.items[id].c || B.daily.items[id].c };
  }
  return out;
}

/** Progression d'une mission dans un état donné. */
export function entryOf(state, mission) {
  return mission.kind === 'campaign' ? state.campaign[mission.id] : state.daily.items[mission.id];
}

/** Une mission de campagne est active si la précédente est terminée (objectif atteint). */
export function isUnlocked(state, mission) {
  if (mission.kind !== 'campaign') return true;
  const i = CAMPAIGN.indexOf(mission);
  return i === 0 || state.campaign[CAMPAIGN[i - 1].id].p >= CAMPAIGN[i - 1].goal;
}

export const isComplete = (state, mission) => entryOf(state, mission).p >= mission.goal;

/** Nombre de récompenses prêtes à être réclamées. */
export function claimableCount(state) {
  const all = [...CAMPAIGN, ...dailyIds(state.daily.date).map((id) => MISSIONS_BY_ID[id])];
  return all.filter((m) => isUnlocked(state, m) && isComplete(state, m) && !entryOf(state, m).c).length;
}
