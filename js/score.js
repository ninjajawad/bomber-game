/**
 * score.js — Classement (top 10) stocké dans localStorage.
 * Toutes les opérations sont protégées : si le stockage est indisponible
 * (navigation privée, quota...), le jeu continue de fonctionner en mémoire.
 */

const KEY = 'bomber-game.leaderboard.v1';
const NAME_KEY = 'bomber-game.lastName';
const MAX_ENTRIES = 10;

let memoryFallback = [];

/** Retourne la liste triée (meilleur score en premier). */
export function loadScores() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter((e) => e && typeof e.name === 'string' && Number.isFinite(e.score))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_ENTRIES);
  } catch {
    return memoryFallback.slice();
  }
}

/** Un score entre-t-il dans le top 10 ? */
export function qualifies(score) {
  if (score <= 0) return false;
  const list = loadScores();
  return list.length < MAX_ENTRIES || score > list[list.length - 1].score;
}

/** Ajoute un score. Retourne le rang (0 = premier) ou -1 s'il est hors top 10. */
export function saveScore(name, score, level) {
  const clean = sanitizeName(name);
  const entry = { name: clean, score, level, date: Date.now() };
  const list = loadScores();
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.date - b.date);
  const top = list.slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(KEY, JSON.stringify(top));
    localStorage.setItem(NAME_KEY, clean);
  } catch {
    memoryFallback = top;
  }
  return top.indexOf(entry);
}

export function lastName() {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

/** Nettoie le pseudo : 10 caractères max, sans balises, "JOUEUR" par défaut. */
export function sanitizeName(name) {
  const clean = String(name || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 10);
  return clean || 'JOUEUR';
}
