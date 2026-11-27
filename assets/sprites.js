/**
 * sprites.js — Tous les sprites sont dessinés par code (aucune image externe).
 *
 * Chaque sprite est un petit canvas 16x16 "pixel-art" dessiné au rectangle
 * près, ensuite agrandi par le moteur de rendu (imageSmoothing désactivé).
 */
import { PALETTE as P } from '../js/constants.js';
import { HEROES_BY_ID } from '../js/heroes.js';
import * as T from './tiles.js';

const SIZE = 16;

function make(w = SIZE, h = SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [canvas, g];
}

/** Rectangle plein. */
function R(g, color, x, y, w, h) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

/** Disque / ellipse "pixelisé" (pas d'anti-aliasing). */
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

/** Dessine une grille de caractères (palette locale). */
function art(g, rows, colors, ox = 0, oy = 0, scale = 1) {
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (colors[ch]) R(g, colors[ch], ox + x * scale, oy + y * scale, scale, scale);
    });
  });
}

// ---------------------------------------------------------------------------
// Décor
// ---------------------------------------------------------------------------

function buildExit(open, frame) {
  const [cv, g] = make();
  R(g, P.outline, 0, 0, 16, 16);
  R(g, open ? P.hardDark : P.hardMid, 1, 1, 14, 14);
  if (!open) {
    // porte verrouillée : grille + cadenas
    for (let i = 3; i < 14; i += 3) R(g, P.hardDark, i, 2, 1, 12);
    R(g, P.exitClosed, 5, 7, 6, 5);
    R(g, P.outline, 7, 9, 2, 2);
    R(g, P.hardHi, 6, 4, 4, 1);
    R(g, P.hardHi, 6, 5, 1, 2);
    R(g, P.hardHi, 9, 5, 1, 2);
  } else {
    // portail : anneaux concentriques animés
    const rings = [P.exitOpen, P.flameCore, P.info, P.exitOpen];
    for (let i = 0; i < 4; i++) {
      const inset = 1 + ((i + frame) % 4) * 2;
      const size = 14 - inset * 2;
      if (size < 2) continue;
      R(g, rings[(i + frame) % 4], inset, inset, size, size);
      if (size > 4) R(g, P.hardDark, inset + 1, inset + 1, size - 2, size - 2);
    }
    R(g, P.flameCore, 7, 7, 2, 2);
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Bombe & explosion
// ---------------------------------------------------------------------------

function buildBomb(flash) {
  const [cv, g] = make();
  const body = flash ? P.flameCore : P.bombBody;
  const rim = flash ? P.sparkB : P.outline;
  disc(g, rim, 8, 10, 6.6, 6.2);
  disc(g, body, 8, 10, 5.4, 5);
  R(g, rim, 6, 3, 4, 3); // col
  R(g, flash ? P.sparkA : P.bombHi, 7, 4, 2, 2);
  R(g, P.fuse, 9, 2, 1, 2);
  R(g, P.fuse, 10, 1, 1, 1);
  if (!flash) {
    R(g, P.bombHi, 4, 8, 2, 3);
    R(g, P.bombHi, 6, 7, 1, 1);
  }
  return cv;
}

/** Épaisseur de la flamme selon la frame (0..3) : flash → plein → s'éteint. */
const FLAME_THICKNESS = [8, 14, 12, 6];

function buildFlame(kind, frame) {
  const [cv, g] = make();
  const t = FLAME_THICKNESS[frame];
  const layers = [
    [P.flameEdge, t],
    [P.flameOut, t - 2],
    [P.flameMid, t - 6],
    [P.flameCore, t - 10],
  ];
  for (const [color, th] of layers) {
    if (th <= 0) continue;
    const y = 8 - th / 2;
    if (kind === 'arm') {
      R(g, color, 0, y, 16, th);
    } else if (kind === 'end') {
      R(g, color, 0, y, 12, th);
      disc(g, color, 12, 8, th / 2, th / 2);
    } else {
      R(g, color, 0, y, 16, th);
      R(g, color, y, 0, th, 16);
      disc(g, color, 8, 8, th / 2 + 1.5, th / 2 + 1.5);
    }
  }
  return cv;
}

// ---------------------------------------------------------------------------
// Joueur
// ---------------------------------------------------------------------------

function buildPlayer(dir, frame, placing, heroId = 'recruit') {
  const [cv, g] = make();
  const S = (HEROES_BY_ID[heroId] || HEROES_BY_ID.recruit).look; // couleurs + accessoire du héros
  if (dir === 'right') {
    const left = buildPlayer('left', frame, placing, heroId);
    g.translate(16, 0);
    g.scale(-1, 1);
    g.drawImage(left, 0, 0);
    return cv;
  }

  const legL = frame === 1 ? 1 : 0;
  const legR = frame === 3 ? 1 : 0;
  const boot = (x, y) => {
    R(g, P.outline, x, y, 4, 3);
    R(g, S.dark, x + 1, y, 2, 2);
  };

  if (dir === 'left') {
    boot(4, 13 - legL);
    boot(8, 13 - legR);
    R(g, P.outline, 4, 8, 8, 6);
    R(g, S.suit, 5, 9, 6, 4);
    R(g, S.helm, 5, 11, 6, 1);
    R(g, S.suitShade, 5, 12, 6, 1);
    // bras
    if (placing) {
      R(g, P.outline, 5, 4, 3, 6);
      R(g, S.skin, 6, 5, 1, 4);
    } else {
      R(g, P.outline, 6, 9, 3, 4);
      R(g, S.skin, 7, 10, 1, 3);
    }
  } else {
    boot(4, 13 - legL);
    boot(8, 13 - legR);
    R(g, P.outline, 3, 8, 10, 6);
    R(g, S.suit, 4, 9, 8, 4);
    R(g, S.helm, 4, 11, 8, 1);
    R(g, S.suitShade, 4, 12, 8, 1);
    if (placing) {
      R(g, P.outline, 1, 4, 3, 6);
      R(g, S.skin, 2, 5, 1, 4);
      R(g, P.outline, 12, 4, 3, 6);
      R(g, S.skin, 13, 5, 1, 4);
    } else {
      R(g, P.outline, 1, 9, 3, 4);
      R(g, S.skin, 2, 10, 1, 3);
      R(g, P.outline, 12, 9, 3, 4);
      R(g, S.skin, 13, 10, 1, 3);
    }
  }

  // Tête : casque bleu avec pompon
  disc(g, P.outline, 8, 5.5, 5.6, 5.6);
  disc(g, S.helm, 8, 5.5, 4.6, 4.6);
  R(g, S.hi, 5, 2, 3, 1);
  R(g, S.hi, 4, 3, 1, 2);
  if (dir === 'down') {
    R(g, P.outline, 5, 5, 6, 5);
    R(g, S.skin, 6, 6, 4, 3);
    R(g, P.outline, 6, 7, 1, 2);
    R(g, P.outline, 9, 7, 1, 2);
  } else if (dir === 'up') {
    R(g, S.dark, 5, 7, 6, 2);
    R(g, S.dark, 7, 4, 2, 3);
  } else {
    R(g, P.outline, 3, 5, 5, 5);
    R(g, S.skin, 4, 6, 3, 3);
    R(g, P.outline, 4, 7, 1, 2);
  }
  R(g, S.pom, 7, 0, 2, 2);
  drawAccessory(g, S.accessory, S, dir);
  return cv;
}


/** Accessoires qui donnent une silhouette unique à chaque héros. */
function drawAccessory(g, kind, S, dir) {
  const o = P.outline;
  switch (kind) {
    case 'horns': // cornes
      R(g, o, 2, 0, 3, 4); R(g, S.accent, 3, 0, 1, 3);
      R(g, o, 11, 0, 3, 4); R(g, S.accent, 12, 0, 1, 3);
      break;
    case 'crown': // couronne
      R(g, o, 4, 0, 8, 3);
      R(g, S.accent, 5, 1, 6, 2);
      R(g, S.accent, 5, 0, 1, 1); R(g, S.accent, 7, 0, 2, 1); R(g, S.accent, 10, 0, 1, 1);
      R(g, P.pom, 7, 1, 2, 1);
      break;
    case 'wizard': // chapeau pointu
      R(g, o, 7, 0, 2, 1); R(g, o, 6, 1, 4, 1); R(g, o, 5, 2, 6, 1); R(g, o, 2, 3, 12, 2);
      R(g, S.accent, 7, 1, 2, 1); R(g, S.accent, 6, 2, 4, 1); R(g, S.accent, 3, 3, 10, 1);
      R(g, P.gold, 7, 2, 2, 1);
      break;
    case 'visor': // visière de chevalier
      if (dir === 'down') { R(g, o, 4, 4, 8, 2); R(g, S.hi, 5, 4, 6, 1); }
      R(g, S.accent, 7, 0, 2, 3); // plumet
      break;
    case 'flame': // flamme sur la tête
      R(g, P.flameEdge, 7, 0, 2, 2); R(g, P.flameMid, 7, 0, 2, 1);
      R(g, P.flameOut, 6, 1, 1, 1); R(g, P.flameOut, 9, 1, 1, 1);
      break;
    case 'lamp': // lampe de mineur
      R(g, o, 6, 1, 4, 3); R(g, S.accent, 7, 2, 2, 1);
      break;
    case 'mask': // masque / foulard
      if (dir !== 'up') { R(g, S.accent, 5, 8, 6, 2); R(g, o, 5, 10, 6, 1); }
      break;
    case 'hood': // capuche
      R(g, S.dark, 2, 4, 2, 6); R(g, S.dark, 12, 4, 2, 6);
      R(g, S.accent, 7, 0, 2, 1);
      break;
    default:
  }
}

// ---------------------------------------------------------------------------
// Ennemis
// ---------------------------------------------------------------------------

function buildBalloon(frame) {
  const [cv, g] = make();
  const ry = frame ? 6.6 : 6.1;
  disc(g, P.outline, 8, 8.5, 7.4, ry + 1);
  disc(g, P.balloon, 8, 8.5, 6.4, ry);
  R(g, P.balloonHi, 4, 4, 3, 2);
  R(g, P.balloonHi, 4, 6, 1, 1);
  R(g, P.balloonDark, 5, 12, 6, 1);
  // yeux
  R(g, P.eyeWhite, 4, 7, 3, 3);
  R(g, P.eyeWhite, 9, 7, 3, 3);
  R(g, P.outline, 5, 8, 1, 2);
  R(g, P.outline, 10, 8, 1, 2);
  // pieds
  if (frame) {
    R(g, P.outline, 5, 14, 3, 2);
    R(g, P.outline, 9, 14, 3, 2);
  } else {
    R(g, P.outline, 4, 14, 3, 2);
    R(g, P.outline, 10, 14, 3, 2);
  }
  return cv;
}

function buildChaser(frame) {
  const [cv, g] = make();
  const up = frame ? 1 : 0;
  // pointes
  for (const [x, w, h] of [[3, 3, 4], [6, 4, 5], [10, 3, 4]]) {
    R(g, P.outline, x - 1, 7 - h, w + 2, h + 2);
  }
  disc(g, P.outline, 8, 9.5, 7.4, 6.4);
  for (const [x, w, h] of [[3, 3, 4], [6, 4, 5], [10, 3, 4]]) {
    R(g, P.chaser, x, 7 - h + 1, w, h);
  }
  disc(g, P.chaser, 8, 9.5, 6.4, 5.4);
  disc(g, P.chaserDark, 8, 12, 5, 2.4);
  // ailes qui battent
  R(g, P.outline, 0, 8 - up * 2, 2, 5);
  R(g, P.outline, 14, 8 - up * 2, 2, 5);
  R(g, P.chaserDark, 0, 9 - up * 2, 1, 3);
  R(g, P.chaserDark, 15, 9 - up * 2, 1, 3);
  // regard furieux
  R(g, P.chaserEye, 4, 8, 3, 2);
  R(g, P.chaserEye, 9, 8, 3, 2);
  R(g, P.outline, 6, 8, 1, 2);
  R(g, P.outline, 9, 8, 1, 2);
  R(g, P.outline, 3, 7, 4, 1);
  R(g, P.outline, 9, 7, 4, 1);
  R(g, P.outline, 6, 6, 1, 1);
  R(g, P.outline, 9, 6, 1, 1);
  // dents
  R(g, P.eyeWhite, 5, 12, 6, 2);
  R(g, P.outline, 7, 12, 1, 2);
  R(g, P.outline, 9, 12, 1, 2);
  return cv;
}

function buildGhost(frame) {
  const [cv, g] = make();
  const teeth = frame ? [4, 8, 12, 2] : [2, 6, 10, 14];
  // contour
  disc(g, P.outline, 8, 7, 7.4, 7);
  R(g, P.outline, 1, 7, 14, 7);
  for (const x of teeth) R(g, P.outline, x - 1, 13, 4, 3);
  // corps
  disc(g, P.ghost, 8, 7, 6.4, 6);
  R(g, P.ghost, 2, 7, 12, 6);
  for (const x of teeth) R(g, P.ghost, x, 13, 2, 2);
  // reflets / ombre
  R(g, P.ghostHi, 4, 2, 3, 1);
  R(g, P.ghostHi, 3, 3, 1, 2);
  R(g, P.ghostDark, 12, 8, 2, 5);
  // visage
  R(g, P.eyeWhite, 4, 6, 3, 4);
  R(g, P.eyeWhite, 9, 6, 3, 4);
  R(g, P.ghostDark, 5, 8, 2, 2);
  R(g, P.ghostDark, 10, 8, 2, 2);
  R(g, P.ghostDark, 7, 11, 2, 1);
  return cv;
}

// ---------------------------------------------------------------------------
// Power-ups
// ---------------------------------------------------------------------------

function buildItem(type) {
  const [cv, g] = make();
  const colors = {
    bomb: P.puBomb, flame: P.puFlame, speed: P.puSpeed,
    remote: P.puRemote, pass: P.puPass, shield: P.puShield,
  };
  const col = colors[type];
  // pastille arrondie
  R(g, P.outline, 2, 1, 12, 14);
  R(g, P.outline, 1, 2, 14, 12);
  R(g, P.ink, 2, 2, 12, 12);
  R(g, col, 3, 3, 10, 10);
  R(g, P.ink, 3, 3, 10, 1);

  switch (type) {
    case 'bomb':
      disc(g, P.outline, 7.5, 9, 3.6);
      R(g, P.bombHi, 6, 8, 1, 1);
      R(g, P.ink, 8, 4, 1, 2);
      R(g, P.ink, 10, 4, 3, 1);
      R(g, P.ink, 11, 3, 1, 3);
      break;
    case 'flame':
      art(g, [
        '....#...',
        '...##...',
        '..###.#.',
        '..#####.',
        '.#######',
        '.###.###',
        '.##...##',
        '..#####.',
      ], { '#': P.ink }, 4, 4);
      R(g, P.puFlame, 7, 9, 2, 2);
      break;
    case 'speed':
      for (let k = 0; k < 4; k++) {
        R(g, P.ink, 7 + k, 4 + k, 2, 1);
        R(g, P.ink, 7 + k, 11 - k, 2, 1);
      }
      R(g, P.ink, 3, 7, 4, 1);
      R(g, P.ink, 4, 9, 3, 1);
      break;
    case 'remote':
      R(g, P.outline, 5, 6, 6, 8 - 1);
      R(g, P.suitShade, 6, 7, 4, 5);
      R(g, P.pom, 7, 8, 2, 2);
      R(g, P.outline, 8, 4, 1, 3);
      R(g, P.ink, 7, 3, 3, 1);
      R(g, P.ink, 11, 4, 1, 1);
      R(g, P.ink, 4, 4, 1, 1);
      break;
    case 'pass':
      disc(g, P.ink, 8, 8.5, 3.6);
      disc(g, col, 8, 8.5, 2.4);
      R(g, P.outline, 3, 8, 10, 1);
      R(g, P.outline, 11, 7, 1, 3);
      R(g, P.outline, 10, 6, 1, 5);
      break;
    case 'shield':
      art(g, [
        '########',
        '#......#',
        '#......#',
        '#......#',
        '.#....#.',
        '..#..#..',
        '...##...',
      ], { '#': P.ink }, 4, 4);
      R(g, P.helmHi, 6, 6, 4, 2);
      break;
  }
  return cv;
}


// ---------------------------------------------------------------------------
// Coffres et pièce
// ---------------------------------------------------------------------------

const CHEST_COLORS = {
  bronze: [P.chestBronze, P.chestBronzeDark],
  silver: [P.chestSilver, P.chestSilverDark],
  gold: [P.chestGold, P.chestGoldDark],
};

/** part : 'body' (caisse) ou 'lid' (couvercle) — dessinés séparément pour l'animation. */
function buildChest(type, part) {
  const [cv, g] = make();
  const [main, dark] = CHEST_COLORS[type];
  const wood = P.softDark;
  if (part === 'lid') {
    R(g, P.outline, 2, 2, 12, 1);
    R(g, P.outline, 1, 3, 14, 5);
    R(g, wood, 2, 3, 12, 4);
    R(g, P.softMid, 2, 3, 12, 2);
    R(g, main, 2, 3, 12, 1);
    R(g, dark, 2, 6, 12, 1);
    R(g, main, 3, 3, 2, 4); R(g, main, 11, 3, 2, 4); // sangles
    R(g, dark, 4, 3, 1, 4); R(g, dark, 12, 3, 1, 4);
  } else {
    R(g, P.outline, 1, 7, 14, 9);
    R(g, wood, 2, 8, 12, 7);
    R(g, P.softMid, 2, 8, 12, 3);
    R(g, dark, 2, 14, 12, 1);
    R(g, main, 2, 8, 12, 1);
    R(g, main, 3, 8, 2, 7); R(g, main, 11, 8, 2, 7);
    R(g, dark, 4, 8, 1, 7); R(g, dark, 12, 8, 1, 7);
    R(g, P.outline, 6, 7, 4, 4); // serrure
    R(g, P.gold, 7, 8, 2, 2);
    R(g, P.goldHi, 7, 8, 1, 1);
  }
  return cv;
}

function buildCoin() {
  const [cv, g] = make();
  disc(g, P.outline, 8, 8, 7, 7);
  disc(g, P.goldDark, 8, 8, 6, 6);
  disc(g, P.gold, 8, 8, 5, 5);
  R(g, P.goldDark, 7, 5, 2, 6);
  R(g, P.goldHi, 5, 5, 2, 1);
  R(g, P.goldHi, 4, 6, 1, 2);
  return cv;
}

// ---------------------------------------------------------------------------
// Coeur (HUD)
// ---------------------------------------------------------------------------

function buildHeart(full) {
  const [cv, g] = make(16, 14);
  const rows = [
    '.##..##.',
    '########',
    '########',
    '.######.',
    '..####..',
    '...##...',
  ];
  art(g, rows, { '#': P.outline }, 0, 0, 2);
  art(g, rows.map((r) => r.replace(/#/g, '#')), { '#': full ? P.heart : P.hardDark }, 1, 1, 2);
  // petit reflet
  if (full) R(g, P.ink, 3, 3, 2, 2);
  return cv;
}

// ---------------------------------------------------------------------------
// API publique
// ---------------------------------------------------------------------------

const cache = new Map();
function memo(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

/** Thème de map courant ('base' = style d'origine) : voir mapstyle.js et tiles.js. */
let themeId = 'base';

export const sprites = {
  /** Change le thème du décor : le cache est vidé, les textures sont redessinées à la demande. */
  setTheme: (id) => {
    themeId = id;
    cache.clear();
  },
  // Décor : `variant` (0-3) casse la répétition des tuiles
  floor: (alt, variant = 0) => memo(`floor${alt}${variant}`, () => T.buildFloor(themeId, alt ? 1 : 0, variant)),
  hard: (variant = 0) => memo(`hard${variant}`, () => T.buildHard(themeId, variant)),
  soft: (variant = 0) => memo(`soft${variant}`, () => T.buildSoft(themeId, variant)),
  teleporter: (pair, frame) => memo(`tele${pair}${frame}`, () => T.buildTeleporter(pair, frame)),
  mud: () => memo('mud', T.buildMud),
  hazard: (state) => memo(`hazard${state}`, () => T.buildHazard(state)),
  exit: (open, frame = 0) => memo(`exit${open}${frame}`, () => buildExit(open, frame)),
  bomb: (flash = false) => memo(`bomb${flash}`, () => buildBomb(flash)),
  flame: (kind, frame) => memo(`flame${kind}${frame}`, () => buildFlame(kind, frame)),
  player: (dir, frame = 0, placing = false, hero = 'recruit') =>
    memo(`player${dir}${frame}${placing}${hero}`, () => buildPlayer(dir, frame, placing, hero)),
  /** Vide le cache (après un changement de thème, les sprites sont redessinés). */
  clearCache: () => cache.clear(),
  enemy: (type, frame = 0) =>
    memo(`enemy${type}${frame}`, () =>
      type === 'balloon' ? buildBalloon(frame) : type === 'chaser' ? buildChaser(frame) : type === 'boss' ? T.buildBoss(frame) : buildGhost(frame)),
  item: (type) => memo(`item${type}`, () => buildItem(type)),
  heart: (full) => memo(`heart${full}`, () => buildHeart(full)),
  chest: (type, part = 'body') => memo(`chest${type}${part}`, () => buildChest(type, part)),
  coin: () => memo('coin', buildCoin),
  /** URL data: pour afficher un sprite dans le HUD (balises <img>). */
  url: (canvas) => canvas.toDataURL('image/png'),
};
