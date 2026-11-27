/**
 * mapstyle.js — Applique un thème de map : couleurs du décor (PALETTE),
 * textures des sprites et halo CSS de la scène.
 *
 * Le thème 'base' (aucun) est le style d'origine, utilisé par le menu et la landing.
 */
import { PALETTE, BASE_PALETTE } from './constants.js';
import { MAP_THEMES, WORLD_KEYS } from './themes.js';
import { sprites } from '../assets/sprites.js';

let current = 'base';

export const currentMapTheme = () => current;

/** Applique (ou ré-applique) un thème de map. */
export function setMapTheme(id = current) {
  const theme = MAP_THEMES[id];
  current = theme ? id : 'base';
  for (const key of WORLD_KEYS) {
    PALETTE[key] = theme ? theme.palette[key] : BASE_PALETTE[key];
  }
  sprites.setTheme(current); // vide le cache : les sprites du décor sont redessinés
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--stageGlow', theme ? theme.glow : PALETTE.gold);
  }
}
