/**
 * constants.js — Configuration centrale du jeu.
 * Toute la palette, les dimensions et les réglages d'équilibrage vivent ici.
 */

// ---------- Grille ----------
export const TILE = 48; // taille d'une case en pixels logiques (sprites 16x16 agrandis x3)
export const DEFAULT_COLS = 15;
export const DEFAULT_ROWS = 13;

// La taille de la grille peut changer selon la map (ex. labyrinthe plus grand).
// Ce sont des "live bindings" ES : les modules qui importent COLS / ROWS /
// WIDTH / HEIGHT voient automatiquement la nouvelle valeur après setGrid().
export let COLS = DEFAULT_COLS;
export let ROWS = DEFAULT_ROWS;
export let WIDTH = COLS * TILE;
export let HEIGHT = ROWS * TILE;

/** Change la taille de la grille (nombres IMPAIRS : murs en damier). */
export function setGrid(cols, rows) {
  COLS = cols;
  ROWS = rows;
  WIDTH = cols * TILE;
  HEIGHT = rows * TILE;
}

// ---------- États de la boucle de jeu ----------
export const STATE = Object.freeze({
  MENU: 'MENU',
  INTRO: 'INTRO', // petit écran "NIVEAU N" avant de jouer
  PLAYING: 'PLAYING',
  PAUSE: 'PAUSE',
  LEVEL_CLEAR: 'LEVEL_CLEAR',
  GAME_OVER: 'GAME_OVER',
});

// ---------- Types de cases ----------
export const CELL = Object.freeze({ EMPTY: 0, HARD: 1, SOFT: 2 });

export const DIRS = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
});

// ---------- Types de power-ups ----------
export const POWERUP = Object.freeze({
  BOMB: 'bomb',
  FLAME: 'flame',
  SPEED: 'speed',
  REMOTE: 'remote',
  PASS: 'pass',
  SHIELD: 'shield',
});

// ---------- Réglages de gameplay ----------
export const CFG = {
  startLives: 3,
  bombFuse: 2.5, // secondes avant explosion
  remoteFuse: 12, // mèche de sécurité quand le détonateur est actif
  flameDuration: 0.6,
  playerSpeed: 3.2, // cases / seconde
  speedStep: 0.45,
  maxSpeed: 6,
  baseBombs: 1,
  maxBombs: 8,
  baseRange: 2,
  maxRange: 8,
  shieldDuration: 8,
  respawnInvuln: 2.5,
  dropChance: 0.15, // proportion de blocs cachant un power-up
  levelTime: 200, // secondes pour le niveau 1
  minLevelTime: 140,
  introDuration: 1.8,
  clearDuration: 3.2,
  deathDuration: 1.4,
  score: {
    block: 10,
    powerup: 50,
    levelClear: 1000,
    timeBonusPerSecond: 10,
  },
};

// ---------- Ennemis ----------
export const ENEMY_TYPES = {
  balloon: { name: 'Ballon', speed: 1.5, score: 100 }, // lent, aléatoire
  chaser: { name: 'Chasseur', speed: 2.7, score: 300 }, // rapide, BFS vers le joueur
  ghost: { name: 'Fantôme', speed: 1.8, score: 500 }, // traverse les blocs destructibles
  boss: { name: 'Boss', speed: 1.7, score: 2000 }, // mode Challenge « Boss » (plusieurs PV)
};

// ---------- Palette (seule source de couleurs du projet) ----------
export const PALETTE = {
  // Interface
  bg: '#120d24',
  bgLight: '#1d1540',
  panel: '#241a4d',
  panelEdge: '#4b3a96',
  ink: '#f6f1e7',
  inkDim: '#a69fc8',
  accent: '#ffd23f',
  danger: '#ff4d6d',
  good: '#5ee6a0',
  info: '#4cc9f0',
  shade: 'rgba(8, 5, 20, 0.74)',
  shadow: 'rgba(0, 0, 0, 0.35)',
  scrim: 'rgba(8, 5, 20, 0.96)', // fond des fenêtres modales
  flash: '#ffffff',

  // Décor
  floorA: '#3f8f5f',
  floorB: '#388258',
  floorShade: 'rgba(8, 28, 18, 0.30)',
  hardHi: '#c3c8de',
  hardTop: '#9399b6',
  hardMid: '#686e8f',
  hardDark: '#3f4466',
  softHi: '#f0a868',
  softMid: '#c0622b',
  softDark: '#82401c',
  softMortar: '#5a2a12',
  outline: '#16102a',

  // Joueur
  skin: '#ffd4a8',
  suit: '#f6f1e7',
  suitShade: '#c4bdd6',
  helm: '#3d8bff',
  helmDark: '#2457b3',
  helmHi: '#8cc0ff',
  pom: '#ff4d6d',

  // Bombe
  bombBody: '#2b2e44',
  bombHi: '#7a80a6',
  fuse: '#d2a85e',
  sparkA: '#fff3a0',
  sparkB: '#ff8a3d',

  // Explosion
  flameEdge: '#d62d20',
  flameOut: '#ff7b1c',
  flameMid: '#ffd23f',
  flameCore: '#fff8d6',

  // Ennemis
  balloon: '#ff7eb6',
  balloonDark: '#c2428a',
  balloonHi: '#ffc4e0',
  chaser: '#e8452c',
  chaserDark: '#8f2012',
  chaserEye: '#ffe45e',
  ghost: '#b79bff',
  ghostDark: '#6a4fc4',
  ghostHi: '#e6dcff',
  eyeWhite: '#ffffff',

  // Boss
  bossBody: '#7a2150',
  bossDark: '#3d1030',
  bossHorn: '#e8dcc0',
  bossEye: '#ffe45e',

  // Power-ups
  puBomb: '#ff5a5f',
  puFlame: '#ff9f1c',
  puSpeed: '#2ec4f1',
  puRemote: '#b86bff',
  puPass: '#4ade80',
  puShield: '#4f8dff',

  // Sortie
  exitOpen: '#7cffb2',
  exitClosed: '#59607f',
  heart: '#ff4d6d',

  // Accent néon : action principale de la landing page (utilisé avec parcimonie)
  neon: '#3dffa2',

  // Or / fantasy (accents "épiques")
  gold: '#ffd23f',
  goldHi: '#fff0a0',
  goldDark: '#b3800f',

  // Raretés des héros
  rarityCommon: '#9aa3bf',
  rarityRare: '#4cc9f0',
  rarityEpic: '#b86bff',
  rarityLegendary: '#ffb627',

  // Coffres
  chestBronze: '#c9783a',
  chestBronzeDark: '#7d4318',
  chestSilver: '#c9d3ea',
  chestSilverDark: '#6f7a96',
  chestGold: '#ffcf40',
  chestGoldDark: '#a8730a',
};

// ---------------------------------------------------------------------------
// Profil joueur : skins, thèmes, difficultés, pays
// ---------------------------------------------------------------------------

/** Copie de la palette d'origine (sert à restaurer avant d'appliquer un thème). */
export const BASE_PALETTE = { ...PALETTE };

/** Thèmes : surcharges appliquées par-dessus BASE_PALETTE. */
export const THEMES = {
  dark: { label: 'Sombre', overrides: {} },
  light: {
    label: 'Clair',
    overrides: {
      bg: '#dcd3f0', bgLight: '#c9bee6',
      floorA: '#8fd19e', floorB: '#82c593', floorShade: 'rgba(20, 40, 30, 0.22)',
      hardTop: '#b4b9d2', hardMid: '#8c92b3', hardDark: '#5d6385',
    },
  },
  neon: {
    label: 'Néon',
    overrides: {
      bg: '#05010f', bgLight: '#0d0224', panel: '#14052e', panelEdge: '#ff2bd6',
      accent: '#00f0ff', danger: '#ff2bd6', good: '#39ff88', info: '#00f0ff',
      floorA: '#0b1d3a', floorB: '#0a1730', floorShade: 'rgba(0, 0, 0, 0.45)',
      hardHi: '#8a6bff', hardTop: '#3b2a7a', hardMid: '#2a1c5c', hardDark: '#150d33',
      softHi: '#ff7bf0', softMid: '#c2189f', softDark: '#6b0a58', softMortar: '#2a0422',
    },
  },
};

/** Niveaux de difficulté (modifient vies, vitesse des ennemis et temps). */
export const DIFFICULTY = {
  easy: { label: 'Facile', lives: 4, enemySpeed: 0.85, time: 1.25 },
  normal: { label: 'Normal', lives: 3, enemySpeed: 1, time: 1 },
  hard: { label: 'Difficile', lives: 2, enemySpeed: 1.2, time: 0.85 },
};

/** Schémas de touches de déplacement. */
export const KEY_SCHEMES = {
  both: 'Flèches + ZQSD',
  arrows: 'Flèches uniquement',
  zqsd: 'ZQSD uniquement',
};

/** Pays proposés dans le profil [code ISO, nom]. */
export const COUNTRIES = [
  ['FR', 'France'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['CA', 'Canada'], ['LU', 'Luxembourg'],
  ['MA', 'Maroc'], ['DZ', 'Algérie'], ['TN', 'Tunisie'], ['SN', 'Sénégal'], ['CI', "Côte d'Ivoire"],
  ['DE', 'Allemagne'], ['ES', 'Espagne'], ['IT', 'Italie'], ['PT', 'Portugal'], ['NL', 'Pays-Bas'],
  ['GB', 'Royaume-Uni'], ['IE', 'Irlande'], ['SE', 'Suède'], ['NO', 'Norvège'], ['PL', 'Pologne'],
  ['US', 'États-Unis'], ['MX', 'Mexique'], ['BR', 'Brésil'], ['AR', 'Argentine'],
  ['JP', 'Japon'], ['KR', 'Corée du Sud'], ['CN', 'Chine'], ['IN', 'Inde'], ['AU', 'Australie'], ['TR', 'Turquie'],
];

/** Emoji drapeau depuis un code pays (peut s'afficher en lettres sous Windows). */
export function flagEmoji(code) {
  return [...code].map((ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65)).join('');
}
