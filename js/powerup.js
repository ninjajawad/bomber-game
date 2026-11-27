/**
 * powerup.js — Définition, tirage aléatoire et application des power-ups.
 */
import { POWERUP, CFG } from './constants.js';

/** Métadonnées affichées dans le HUD / la page d'aide. `weight` = probabilité relative. */
export const POWERUP_INFO = {
  [POWERUP.BOMB]: { label: 'Bombe +', desc: '+1 bombe posable en même temps', weight: 22 },
  [POWERUP.FLAME]: { label: 'Flamme +', desc: '+1 case de portée', weight: 22 },
  [POWERUP.SPEED]: { label: 'Vitesse +', desc: 'Déplacement plus rapide', weight: 14 },
  [POWERUP.REMOTE]: { label: 'Détonateur', desc: 'Touche E : fait exploser tes bombes à distance', weight: 10 },
  [POWERUP.PASS]: { label: 'Traverse-bombes', desc: 'Marche à travers les bombes', weight: 10 },
  [POWERUP.SHIELD]: { label: 'Bouclier', desc: `Invincible ${CFG.shieldDuration} secondes`, weight: 12 },
};

/** Tirage pondéré d'un type de power-up. */
export function randomPowerUpType() {
  const entries = Object.entries(POWERUP_INFO);
  const total = entries.reduce((sum, [, info]) => sum + info.weight, 0);
  let roll = Math.random() * total;
  for (const [type, info] of entries) {
    roll -= info.weight;
    if (roll <= 0) return type;
  }
  return POWERUP.BOMB;
}

/** Power-up posé au sol, révélé quand un bloc est détruit. */
export class PowerUp {
  constructor(r, c, type) {
    this.r = r;
    this.c = c;
    this.type = type;
    this.age = 0;
    this.immune = 0.8; // l'explosion qui l'a révélé ne le détruit pas
    this.dead = false;
  }

  update(dt) {
    this.age += dt;
    if (this.immune > 0) this.immune -= dt;
  }
}

/** Applique l'effet d'un power-up ramassé au joueur. */
export function applyPowerUp(player, type) {
  switch (type) {
    case POWERUP.BOMB:
      player.maxBombs = Math.min(CFG.maxBombs, player.maxBombs + 1);
      break;
    case POWERUP.FLAME:
      player.range = Math.min(CFG.maxRange, player.range + 1);
      break;
    case POWERUP.SPEED:
      player.speed = Math.min(CFG.maxSpeed, player.speed + CFG.speedStep);
      break;
    case POWERUP.REMOTE:
      player.remote = true;
      break;
    case POWERUP.PASS:
      player.passBombs = true;
      break;
    case POWERUP.SHIELD:
      player.shield = CFG.shieldDuration;
      break;
  }
}
