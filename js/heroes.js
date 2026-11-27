/**
 * heroes.js — Héros collectionnables, raretés, coffres et économie de pièces.
 *
 * Tout est VIRTUEL : les pièces se gagnent uniquement en jouant, aucun argent
 * réel, aucune cryptomonnaie, aucun NFT.
 */
import { PALETTE } from './constants.js';

// ---------------------------------------------------------------------------
// Raretés
// ---------------------------------------------------------------------------

export const RARITY = {
  common: { label: 'Commun', key: 'rarityCommon', order: 0 },
  rare: { label: 'Rare', key: 'rarityRare', order: 1 },
  epic: { label: 'Épique', key: 'rarityEpic', order: 2 },
  legendary: { label: 'Légendaire', key: 'rarityLegendary', order: 3 },
};

/** Couleur d'une rareté (lue dans la palette à l'appel, donc toujours à jour). */
export const rarityColor = (rarity) => PALETTE[RARITY[rarity].key];

// ---------------------------------------------------------------------------
// Héros
// stats : bombs = bombes de départ, range = portée de départ,
//         speed = multiplicateur de vitesse, hp = points de vie par vie (1-3)
// look  : couleurs du sprite + accessoire (dessiné par code dans sprites.js)
// ---------------------------------------------------------------------------

const suit = '#f6f1e7';
const suitShade = '#c4bdd6';
const skin = '#ffd4a8';

export const HEROES = [
  {
    id: 'recruit', name: 'Recrue', rarity: 'common', starter: true,
    blurb: 'Le héros de départ, toujours disponible.',
    stats: { bombs: 1, range: 2, speed: 1.0, hp: 1 },
    look: { helm: '#3d8bff', dark: '#2457b3', hi: '#8cc0ff', pom: '#ff4d6d', accent: '#ff4d6d', suit, suitShade, skin, accessory: 'none' },
  },
  {
    id: 'scout', name: 'Éclaireur', rarity: 'common',
    blurb: 'Léger et rapide, il file entre les flammes.',
    stats: { bombs: 1, range: 2, speed: 1.12, hp: 1 },
    look: { helm: '#3dbd6b', dark: '#1f7a42', hi: '#9af0b6', pom: '#ffd23f', accent: '#ffd23f', suit, suitShade, skin, accessory: 'hood' },
  },
  {
    id: 'miner', name: 'Mineur', rarity: 'common',
    blurb: 'Il transporte toujours une bombe de plus.',
    stats: { bombs: 2, range: 2, speed: 1.0, hp: 1 },
    look: { helm: '#ff9f1c', dark: '#b3620a', hi: '#ffd48a', pom: '#3d8bff', accent: '#fff3a0', suit, suitShade, skin, accessory: 'lamp' },
  },
  {
    id: 'novice', name: 'Novice', rarity: 'common',
    blurb: 'Ses explosions portent un peu plus loin.',
    stats: { bombs: 1, range: 3, speed: 1.0, hp: 1 },
    look: { helm: '#ff7eb6', dark: '#c2428a', hi: '#ffc4e0', pom: '#4cc9f0', accent: '#4cc9f0', suit, suitShade, skin, accessory: 'none' },
  },
  {
    id: 'knight', name: 'Chevalier', rarity: 'rare',
    blurb: 'Une armure solide : il encaisse un coup de plus.',
    stats: { bombs: 2, range: 2, speed: 1.05, hp: 2 },
    look: { helm: '#8e9bb8', dark: '#4f5a78', hi: '#d5dcf0', pom: '#4cc9f0', accent: '#4cc9f0', suit: '#dfe5f5', suitShade: '#9aa6c4', skin, accessory: 'visor' },
  },
  {
    id: 'pyro', name: 'Pyromane', rarity: 'rare',
    blurb: 'Maître des flammes : ses explosions s\'étendent.',
    stats: { bombs: 2, range: 3, speed: 1.05, hp: 1 },
    look: { helm: '#e8452c', dark: '#8f2012', hi: '#ff9d86', pom: '#ffe45e', accent: '#ffe45e', suit: '#f3d9c9', suitShade: '#c9a590', skin, accessory: 'flame' },
  },
  {
    id: 'ranger', name: 'Rôdeuse', rarity: 'rare',
    blurb: 'Insaisissable, elle court plus vite que les chasseurs.',
    stats: { bombs: 2, range: 2, speed: 1.22, hp: 1 },
    look: { helm: '#2ec4f1', dark: '#1479a0', hi: '#a6ecff', pom: '#ff4d6d', accent: '#ff4d6d', suit: '#d6f1f7', suitShade: '#8fc0cc', skin, accessory: 'mask' },
  },
  {
    id: 'mage', name: 'Mage', rarity: 'epic',
    blurb: 'Trois bombes, trois cases de portée, deux vies de magie.',
    stats: { bombs: 3, range: 3, speed: 1.05, hp: 2 },
    look: { helm: '#9a5cf0', dark: '#5b2fa8', hi: '#cfb0ff', pom: '#7cffb2', accent: '#7a3fd6', suit: '#e5d8ff', suitShade: '#a98fd6', skin, accessory: 'wizard' },
  },
  {
    id: 'shadow', name: 'Lame d\'ombre', rarity: 'epic',
    blurb: 'Rapide comme l\'ombre, il frappe avant d\'être vu.',
    stats: { bombs: 2, range: 3, speed: 1.28, hp: 2 },
    look: { helm: '#3a3d5c', dark: '#1d1f35', hi: '#7a80a6', pom: '#ff2bd6', accent: '#ff2bd6', suit: '#6b6f94', suitShade: '#454866', skin: '#e8c4a0', accessory: 'mask' },
  },
  {
    id: 'dragon', name: 'Dragon', rarity: 'legendary',
    blurb: 'Écailles dorées et cornes : puissance maximale.',
    stats: { bombs: 3, range: 4, speed: 1.15, hp: 3 },
    look: { helm: '#ffb627', dark: '#a8620a', hi: '#fff0a0', pom: '#e8452c', accent: '#e8452c', suit: '#ffe6a8', suitShade: '#d6a54a', skin, accessory: 'horns' },
  },
  {
    id: 'king', name: 'Roi des Flammes', rarity: 'legendary',
    blurb: 'Le souverain du feu. Rien ne lui résiste.',
    stats: { bombs: 4, range: 3, speed: 1.2, hp: 3 },
    look: { helm: '#d62d20', dark: '#7d130c', hi: '#ff9d86', pom: '#ffd23f', accent: '#ffd23f', suit: '#ffd23f', suitShade: '#b3800f', skin, accessory: 'crown' },
  },
];

export const HEROES_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const STARTER_ID = 'recruit';

// ---------------------------------------------------------------------------
// Coffres
// ---------------------------------------------------------------------------

/** odds = poids relatifs de chaque rareté pour ce coffre. */
export const CHESTS = {
  bronze: { label: 'Coffre Bronze', price: 100, odds: { common: 70, rare: 25, epic: 5, legendary: 0 } },
  silver: { label: 'Coffre Argent', price: 300, odds: { common: 35, rare: 45, epic: 17, legendary: 3 } },
  gold: { label: 'Coffre Or', price: 800, odds: { common: 10, rare: 40, epic: 35, legendary: 15 } },
};

/** Pièces rendues quand le héros tiré est déjà possédé. */
export const DUPLICATE_REFUND = { common: 30, rare: 80, epic: 200, legendary: 500 };

/** Tirage pondéré d'un héros pour un type de coffre (le héros de départ n'est pas dans les coffres). */
export function rollHero(chestType, rng = Math.random) {
  const odds = CHESTS[chestType].odds;
  const total = Object.values(odds).reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let rarity = 'common';
  for (const [r, weight] of Object.entries(odds)) {
    roll -= weight;
    if (roll < 0) { rarity = r; break; }
  }
  const pool = HEROES.filter((h) => h.rarity === rarity && !h.starter);
  return pool[Math.floor(rng() * pool.length)];
}

// ---------------------------------------------------------------------------
// Pièces gagnées en jouant
// ---------------------------------------------------------------------------

export const COIN_RULES = {
  perScore: 50, // 1 pièce tous les 50 points de score
  perKill: 3, // par ennemi éliminé
  perLevel: 40, // par niveau terminé
};

export function coinsForRun({ score = 0, kills = 0, levelsCleared = 0 }) {
  return Math.floor(score / COIN_RULES.perScore) + kills * COIN_RULES.perKill + levelsCleared * COIN_RULES.perLevel;
}
