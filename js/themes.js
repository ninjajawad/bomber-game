/**
 * themes.js — Thèmes visuels des maps (données uniquement).
 *
 * Chaque thème redéfinit les couleurs du DÉCOR (sol, murs, blocs) ; les couleurs
 * du héros, des bombes, des flammes et des ennemis ne changent jamais, pour que
 * le gameplay reste parfaitement lisible. Règle suivie : sol = tons moyens à
 * sombres et peu saturés, murs durs = froids/gris, blocs destructibles = tons
 * chauds et clairs.
 *
 *   palette  : surcharges appliquées sur PALETTE (voir mapstyle.js)
 *   deco     : couleurs des petits détails dessinés par sprites.js
 *   ambience : type de particules d'ambiance (voir ambience.js)
 *   glow     : couleur du halo autour de la scène (CSS)
 */

/** Clés de PALETTE que les thèmes de map ont le droit de modifier. */
export const WORLD_KEYS = [
  'floorA', 'floorB', 'floorShade',
  'hardHi', 'hardTop', 'hardMid', 'hardDark',
  'softHi', 'softMid', 'softDark', 'softMortar',
];

export const MAP_THEMES = {
  forest: {
    name: 'Forêt',
    palette: {
      floorA: '#3f8f5f', floorB: '#388258', floorShade: 'rgba(8, 28, 18, 0.34)',
      hardHi: '#5fae6a', hardTop: '#2f7a44', hardMid: '#1f5a34', hardDark: '#123a22',
      softHi: '#e0a96b', softMid: '#b3703a', softDark: '#7a4519', softMortar: '#4a2810',
    },
    deco: { a: '#59b06f', b: '#2d6a45', c: '#f6e27a', d: '#ff9ec4' },
    ambience: 'fireflies',
    glow: '#5ee6a0',
  },
  dungeon: {
    name: 'Donjon',
    palette: {
      floorA: '#3b3f56', floorB: '#34374c', floorShade: 'rgba(6, 6, 18, 0.38)',
      hardHi: '#b2b8d4', hardTop: '#8086a8', hardMid: '#585d80', hardDark: '#33364f',
      softHi: '#e0a060', softMid: '#b0622e', softDark: '#733a1a', softMortar: '#3d1f0d',
    },
    deco: { a: '#4a4f6b', b: '#2a2d42', c: '#6c9a5a', d: '#ffb347' },
    ambience: 'dust',
    glow: '#ffb347',
  },
  ice: {
    name: 'Glace',
    palette: {
      floorA: '#5a8cb3', floorB: '#5282a8', floorShade: 'rgba(8, 24, 48, 0.34)',
      hardHi: '#f2fbff', hardTop: '#c6e6f6', hardMid: '#86b9d6', hardDark: '#486f8c',
      softHi: '#e6a86a', softMid: '#b8743c', softDark: '#7a4a22', softMortar: '#4a2a10',
    },
    deco: { a: '#a9d3ec', b: '#3f6a8a', c: '#ffffff', d: '#d6f0ff' },
    ambience: 'snow',
    glow: '#9ee6ff',
  },
  factory: {
    name: 'Usine',
    palette: {
      floorA: '#41475a', floorB: '#3a4052', floorShade: 'rgba(6, 8, 18, 0.4)',
      hardHi: '#c4cbdc', hardTop: '#9099b0', hardMid: '#626b84', hardDark: '#383e52',
      softHi: '#f0b560', softMid: '#c47f2c', softDark: '#7e4e14', softMortar: '#4a2c08',
    },
    deco: { a: '#5a6178', b: '#2c3040', c: '#ffd23f', d: '#ff7b1c' },
    ambience: 'sparks',
    glow: '#ffd23f',
  },
  volcano: {
    name: 'Volcan',
    palette: {
      floorA: '#3a2c36', floorB: '#33262f', floorShade: 'rgba(4, 0, 6, 0.42)',
      hardHi: '#a898c4', hardTop: '#7a6a96', hardMid: '#54466e', hardDark: '#2e2440',
      softHi: '#ecd2a0', softMid: '#c4a06a', softDark: '#8a6a3a', softMortar: '#4e3a1c',
    },
    deco: { a: '#5a4252', b: '#241a22', c: '#ff7b1c', d: '#ffd23f' },
    ambience: 'embers',
    glow: '#ff7b1c',
  },
};

/** Thème utilisé pour chaque niveau du mode classique (en boucle). */
export const THEME_CYCLE = ['forest', 'dungeon', 'ice', 'factory', 'volcano'];

export const themeForLevel = (level) => THEME_CYCLE[(level - 1) % THEME_CYCLE.length];
