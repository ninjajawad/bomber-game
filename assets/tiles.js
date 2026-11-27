/**
 * tiles.js — Textures du décor, par thème de map : sol, murs durs, blocs
 * destructibles, cases spéciales (pièges) et boss. Tout est dessiné par code.
 *
 * Variations : chaque type de case existe en plusieurs variantes (fissures,
 * mousse, rivets...) choisies par un hash de la position → le décor ne se
 * répète pas de façon visible. Les couleurs viennent de PALETTE (modifiée par
 * le thème) et de MAP_THEMES[...].deco ; seuls les voiles de biseau ci-dessous
 * sont des alphas neutres.
 */
import { PALETTE as P } from '../js/constants.js';
import { MAP_THEMES } from '../js/themes.js';

const BEVEL_LIGHT = 'rgba(255, 255, 255, 0.07)';
const BEVEL_DARK = 'rgba(0, 0, 0, 0.12)';

function make() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [canvas, g];
}

const R = (g, color, x, y, w, h, alpha = 1) => {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
  g.globalAlpha = 1;
};

/** Plusieurs petits points d'une même couleur : dots(g, couleur, [[x,y],...], alpha). */
const dots = (g, color, list, alpha = 1) => list.forEach(([x, y]) => R(g, color, x, y, 1, 1, alpha));

const deco = (theme) => MAP_THEMES[theme].deco;

// ---------------------------------------------------------------------------
// Sol
// ---------------------------------------------------------------------------

export function buildFloor(theme, alt, variant) {
  const [cv, g] = make();
  const base = alt ? P.floorB : P.floorA;
  const speck = alt ? P.floorA : P.floorB;
  R(g, base, 0, 0, 16, 16);
  if (theme === 'base') {
    dots(g, speck, [[3, 4], [11, 9], [7, 13], [13, 2], [1, 10]]);
    return cv;
  }
  const d = deco(theme);
  // Joints de dalles : lumière en haut/gauche, ombre en bas/droite
  R(g, BEVEL_LIGHT, 0, 0, 16, 1);
  R(g, BEVEL_LIGHT, 0, 0, 1, 16);
  R(g, BEVEL_DARK, 0, 15, 16, 1);
  R(g, BEVEL_DARK, 15, 0, 1, 16);

  switch (theme) {
    case 'dungeon':
      if (variant === 1) dots(g, d.b, [[3, 3], [4, 4], [5, 4], [6, 5], [7, 6], [8, 7], [9, 7], [10, 8]], 0.9);
      if (variant === 2) { R(g, d.a, 4, 10, 2, 1); R(g, d.a, 10, 5, 1, 1); R(g, d.a, 11, 12, 2, 1); }
      if (variant === 3) { dots(g, d.c, [[3, 11], [4, 11], [4, 12], [11, 4], [12, 4], [12, 5]], 0.85); }
      break;
    case 'forest':
      dots(g, speck, [[3, 4], [11, 9], [7, 13]]);
      if (variant === 1) { for (const [x, y] of [[3, 3], [9, 6], [5, 11], [12, 12]]) { R(g, d.a, x, y, 1, 2); R(g, d.a, x + 1, y + 1, 1, 1); } }
      if (variant === 2) { R(g, d.d, 9, 6, 1, 1); R(g, d.d, 11, 6, 1, 1); R(g, d.d, 10, 5, 1, 1); R(g, d.d, 10, 7, 1, 1); R(g, d.c, 10, 6, 1, 1); }
      if (variant === 3) { R(g, d.b, 4, 9, 6, 3, 0.55); R(g, d.b, 5, 8, 4, 1, 0.55); }
      break;
    case 'ice':
      dots(g, d.d, [[2, 13], [3, 12], [4, 11]], 0.7);
      if (variant === 1) dots(g, d.c, [[8, 2], [8, 3], [9, 4], [10, 4], [10, 5], [11, 6], [12, 6]], 0.65);
      if (variant === 2) { R(g, d.c, 3, 9, 6, 2, 0.45); R(g, d.c, 5, 8, 3, 1, 0.45); }
      if (variant === 3) { R(g, d.c, 10, 5, 1, 3, 0.8); R(g, d.c, 9, 6, 3, 1, 0.8); }
      break;
    case 'factory':
      if (variant === 0 || variant === 3) dots(g, d.a, [[2, 2], [13, 2], [2, 13], [13, 13]], 0.9);
      if (variant === 1) { for (let y = 4; y < 12; y += 2) R(g, d.b, 3, y, 10, 1, 0.55); }
      if (variant === 2) { for (let i = 0; i < 16; i += 4) R(g, d.c, i, 13, 2, 2, 0.5); }
      if (variant === 3) { R(g, d.b, 5, 5, 6, 4, 0.5); R(g, d.b, 6, 4, 4, 1, 0.5); }
      break;
    case 'volcano':
      dots(g, d.a, [[3, 4], [11, 9], [7, 13], [13, 2]]);
      if (variant === 1) dots(g, d.c, [[3, 12], [4, 11], [5, 11], [6, 10], [7, 10], [8, 9], [9, 8], [9, 7]], 0.55);
      if (variant === 2) { dots(g, d.d, [[5, 5], [10, 10]], 0.7); dots(g, d.c, [[11, 4], [4, 11]], 0.7); }
      if (variant === 3) { R(g, d.b, 2, 6, 11, 1, 0.8); R(g, d.b, 8, 6, 1, 6, 0.8); }
      break;
    default:
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Murs durs (incassables) : froids, sombres, massifs
// ---------------------------------------------------------------------------

export function buildHard(theme, variant) {
  const [cv, g] = make();
  R(g, P.outline, 0, 0, 16, 16);
  R(g, P.hardMid, 1, 1, 14, 14);
  R(g, P.hardHi, 1, 1, 14, 1);
  R(g, P.hardTop, 1, 2, 14, 7); // face supérieure
  R(g, P.hardHi, 1, 2, 1, 7);
  R(g, P.hardDark, 1, 13, 14, 2); // ombre basse
  R(g, P.hardDark, 14, 9, 1, 4);
  R(g, P.hardMid, 4, 4, 8, 3);
  R(g, P.hardHi, 4, 4, 8, 1);
  for (const [x, y] of [[3, 10], [11, 10]]) {
    R(g, P.hardHi, x, y, 2, 2);
    R(g, P.hardDark, x + 1, y + 1, 1, 1);
  }
  if (theme === 'base') return cv;

  const d = deco(theme);
  switch (theme) {
    case 'forest': // tronc / canopée : feuillage sur la face supérieure
      if (variant === 0) { R(g, d.a, 3, 3, 3, 2, 0.8); R(g, d.a, 9, 5, 4, 2, 0.8); R(g, d.a, 6, 8, 3, 1, 0.8); }
      if (variant === 1) { R(g, d.a, 2, 2, 2, 5, 0.7); R(g, d.a, 12, 3, 2, 4, 0.7); R(g, d.d, 8, 10, 1, 1); R(g, d.d, 5, 11, 1, 1); }
      if (variant === 2) { R(g, d.a, 5, 3, 6, 2, 0.8); R(g, d.b, 3, 6, 10, 1, 0.9); R(g, d.d, 11, 9, 1, 1); }
      break;
    case 'dungeon': // fissures et mousse
      if (variant === 1) dots(g, P.outline, [[5, 2], [6, 3], [6, 4], [7, 5], [7, 6], [8, 7], [8, 8]], 0.9);
      if (variant === 2) { R(g, d.c, 2, 8, 3, 2, 0.85); R(g, d.c, 3, 7, 1, 1, 0.85); R(g, d.c, 11, 9, 2, 2, 0.85); }
      break;
    case 'ice': // reflets et stalactites
      R(g, d.c, 2, 2, 1, 4, 0.9); R(g, d.c, 3, 2, 3, 1, 0.9);
      if (variant === 1) dots(g, d.a, [[7, 3], [8, 4], [9, 4], [10, 5], [10, 6]], 0.9);
      if (variant === 2) { for (const x of [3, 7, 11]) { R(g, d.d, x, 13, 2, 1, 0.9); R(g, d.d, x, 14, 1, 1, 0.9); } }
      break;
    case 'factory': // bandes de danger et rivets
      if (variant === 0) { for (let x = 1; x < 15; x += 4) { R(g, d.c, x, 7, 2, 2); R(g, P.outline, x + 2, 7, 2, 2); } }
      if (variant === 1) { for (let y = 3; y < 8; y += 2) R(g, P.outline, 3, y, 10, 1, 0.55); }
      if (variant === 2) { R(g, d.a, 7, 3, 2, 10, 0.6); R(g, d.a, 3, 7, 10, 2, 0.6); R(g, d.c, 7, 7, 2, 2); }
      break;
    case 'volcano': // roche noire, veines de magma discrètes
      if (variant === 0) dots(g, d.c, [[4, 10], [4, 11], [5, 11], [5, 12], [6, 12]], 0.65);
      if (variant === 1) { R(g, P.hardHi, 3, 3, 1, 4, 0.8); R(g, P.hardHi, 4, 3, 3, 1, 0.8); dots(g, d.c, [[11, 10], [12, 11]], 0.6); }
      if (variant === 2) dots(g, P.outline, [[6, 2], [7, 3], [7, 4], [8, 5], [9, 5]], 0.8);
      break;
    default:
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Blocs destructibles : chauds, clairs, fissurés → on comprend qu'ils cassent
// ---------------------------------------------------------------------------

export function buildSoft(theme, variant) {
  const [cv, g] = make();
  R(g, P.softMortar, 0, 0, 16, 16);
  const rows = [
    [[0, 7], [8, 8]],
    [[0, 3], [4, 7], [12, 4]],
    [[0, 7], [8, 8]],
    [[0, 3], [4, 7], [12, 4]],
  ];
  rows.forEach((bricks, i) => {
    const y = i * 4;
    for (const [x, w] of bricks) {
      R(g, P.softMid, x, y, w, 3);
      R(g, P.softHi, x, y, w, 1);
      R(g, P.softDark, x, y + 2, w, 1);
    }
  });
  R(g, P.outline, 0, 0, 16, 1);
  R(g, P.outline, 0, 15, 16, 1);
  R(g, P.outline, 0, 0, 1, 16);
  R(g, P.outline, 15, 0, 1, 16);
  R(g, P.softHi, 1, 1, 14, 1);
  if (theme === 'base') return cv;

  const d = deco(theme);
  // Variantes communes : fissure ou éclat clair
  if (variant === 1) dots(g, P.softDark, [[9, 2], [8, 3], [8, 4], [7, 5], [7, 6], [6, 7]], 1);
  if (variant === 2) { R(g, P.softHi, 3, 5, 2, 1); R(g, P.softHi, 11, 9, 2, 1); }

  switch (theme) {
    case 'forest': // mousse sur le dessus
      R(g, d.a, 1, 1, 5, 1); R(g, d.a, 9, 1, 4, 1); R(g, d.a, 2, 2, 2, 1, 0.8);
      break;
    case 'ice': // neige accumulée
      R(g, d.c, 1, 1, 14, 2); R(g, d.c, 2, 3, 3, 1); R(g, d.c, 9, 3, 4, 1); R(g, d.d, 4, 1, 2, 1);
      break;
    case 'factory': // sangles métalliques et boulons (caisse)
      R(g, P.hardMid, 3, 1, 2, 14); R(g, P.hardMid, 11, 1, 2, 14);
      R(g, P.hardHi, 3, 1, 1, 14); R(g, P.hardHi, 11, 1, 1, 14);
      dots(g, d.c, [[3, 3], [4, 3], [11, 3], [12, 3], [3, 12], [11, 12]], 0.9);
      break;
    case 'volcano': // roche claire poreuse
      dots(g, P.softDark, [[3, 2], [12, 6], [5, 9], [10, 12], [2, 13]]);
      break;
    case 'dungeon': // tonneaux : sangle sombre
      R(g, P.softDark, 1, 5, 14, 1, 0.7); R(g, P.softDark, 1, 10, 14, 1, 0.7);
      break;
    default:
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Cases spéciales (map piégée)
// ---------------------------------------------------------------------------

/** Téléporteur : anneaux concentriques qui pulsent. pair = 0 | 1 (couleurs différentes). */
export function buildTeleporter(pair, frame) {
  const [cv, g] = make();
  const col = pair ? P.rarityEpic : P.info;
  R(g, P.outline, 1, 1, 14, 14, 0.55);
  for (let i = 0; i < 4; i++) {
    const size = 14 - ((i + frame) % 4) * 3;
    if (size < 2) continue;
    const o = (16 - size) / 2;
    R(g, col, o, o, size, 1, 0.9 - ((i + frame) % 4) * 0.15);
    R(g, col, o, o + size - 1, size, 1, 0.9 - ((i + frame) % 4) * 0.15);
    R(g, col, o, o, 1, size, 0.9 - ((i + frame) % 4) * 0.15);
    R(g, col, o + size - 1, o, 1, size, 0.9 - ((i + frame) % 4) * 0.15);
  }
  R(g, P.ink, 7, 7, 2, 2);
  return cv;
}

/** Boue qui ralentit : flaque brune avec bulles. */
export function buildMud() {
  const [cv, g] = make();
  R(g, P.softMortar, 1, 2, 14, 12, 0.85);
  R(g, P.softMortar, 2, 1, 12, 14, 0.85);
  R(g, P.softDark, 3, 4, 10, 8, 0.8);
  R(g, P.good, 3, 4, 10, 8, 0.28); // teinte verdâtre : on ne la confond pas avec une caisse
  dots(g, P.softMid, [[5, 6], [9, 5], [7, 9], [11, 10], [4, 10]], 0.9);
  dots(g, P.good, [[5, 5], [9, 4], [7, 8]], 0.8);
  return cv;
}

/** Zone piégée : plaque avec bouches de chaleur. state : 0 repos, 1 alerte. */
export function buildHazard(state) {
  const [cv, g] = make();
  R(g, P.outline, 1, 1, 14, 14, 0.7);
  R(g, state ? P.flameEdge : P.hardDark, 2, 2, 12, 12, state ? 0.85 : 0.9);
  for (const [x, y] of [[4, 4], [10, 4], [4, 10], [10, 10]]) {
    R(g, P.outline, x, y, 2, 2);
    R(g, state ? P.flameMid : P.flameOut, x, y, 2, 2, state ? 1 : 0.55);
  }
  if (state) { R(g, P.flameMid, 7, 5, 2, 4); R(g, P.flameMid, 7, 10, 2, 1); } // « ! » d'avertissement
  return cv;
}

// ---------------------------------------------------------------------------
// Boss
// ---------------------------------------------------------------------------

function disc(g, color, cx, cy, rx, ry = rx) {
  g.fillStyle = color;
  for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x < Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) g.fillRect(x, y, 1, 1);
    }
  }
}

export function buildBoss(frame) {
  const [cv, g] = make();
  const flap = frame ? 1 : 0;
  // cornes
  R(g, P.outline, 1, 0, 4, 6); R(g, P.bossHorn, 2, 0, 2, 5);
  R(g, P.outline, 11, 0, 4, 6); R(g, P.bossHorn, 12, 0, 2, 5);
  // corps
  disc(g, P.outline, 8, 9, 7.6, 6.8);
  disc(g, P.bossBody, 8, 9, 6.6, 5.8);
  disc(g, P.bossDark, 8, 12, 5.5, 3);
  // ailes qui battent
  R(g, P.outline, 0, 7 - flap * 2, 2, 6); R(g, P.bossDark, 0, 8 - flap * 2, 1, 4);
  R(g, P.outline, 14, 7 - flap * 2, 2, 6); R(g, P.bossDark, 15, 8 - flap * 2, 1, 4);
  // yeux furieux
  R(g, P.bossEye, 4, 7, 3, 2); R(g, P.bossEye, 9, 7, 3, 2);
  R(g, P.outline, 6, 7, 1, 2); R(g, P.outline, 9, 7, 1, 2);
  R(g, P.outline, 3, 6, 4, 1); R(g, P.outline, 9, 6, 4, 1);
  // crocs
  R(g, P.eyeWhite, 4, 12, 8, 2);
  for (const x of [5, 7, 9, 11]) R(g, P.outline, x, 12, 1, 2);
  return cv;
}
