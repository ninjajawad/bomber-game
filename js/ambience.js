/**
 * ambience.js — Particules d'ambiance par thème de map (braises, flocons,
 * lucioles, poussière, étincelles).
 *
 * Légères par conception : ~36 particules de 1 à 3 px, pas d'allocation par
 * image, dessinées en un seul passage SOUS les bombes, flammes et personnages
 * (elles ne masquent donc jamais le gameplay) avec une transparence faible.
 */
import { PALETTE as P } from './constants.js';

// type -> réglages (vx, vy en px/s ; life en s ; colors = clés de PALETTE)
const KINDS = {
  embers: { count: 34, vx: [-8, 8], vy: [-46, -16], size: [2, 3], alpha: 0.7, colors: ['flameOut', 'flameMid'], sway: 6 },
  snow: { count: 40, vx: [-10, 10], vy: [18, 40], size: [2, 3], alpha: 0.75, colors: ['ink'], sway: 14 },
  fireflies: { count: 18, vx: [-10, 10], vy: [-10, 10], size: [2, 3], alpha: 0.9, colors: ['flameMid', 'good'], sway: 10, blink: true },
  dust: { count: 26, vx: [4, 14], vy: [-4, 6], size: [1, 2], alpha: 0.35, colors: ['inkDim'], sway: 4 },
  sparks: { count: 18, vx: [-30, 30], vy: [-60, -10], size: [2, 2], alpha: 0.85, colors: ['flameMid', 'flameOut'], sway: 0, short: true },
};

export class Ambience {
  /** @param {string} kind clé de KINDS (ou autre : aucune particule) */
  constructor(kind, width, height) {
    this.cfg = KINDS[kind] || null;
    this.w = width;
    this.h = height;
    this.items = [];
    if (this.cfg) for (let i = 0; i < this.cfg.count; i++) this.items.push(this.#spawn(true));
  }

  #spawn(anywhere) {
    const c = this.cfg;
    const r = (a, b) => a + Math.random() * (b - a);
    const vy = r(c.vy[0], c.vy[1]);
    // Les particules entrent par le bord vers lequel elles se dirigent
    const y = anywhere ? Math.random() * this.h : vy < 0 ? this.h + 4 : -4;
    return {
      x: Math.random() * this.w,
      y,
      vx: r(c.vx[0], c.vx[1]),
      vy,
      size: Math.round(r(c.size[0], c.size[1])),
      color: c.colors[Math.floor(Math.random() * c.colors.length)],
      phase: Math.random() * Math.PI * 2,
      life: c.short ? 0.6 + Math.random() * 0.9 : Infinity,
      age: 0,
    };
  }

  update(dt) {
    if (!this.cfg) return;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      p.age += dt;
      p.phase += dt * 2;
      p.x += (p.vx + Math.sin(p.phase) * this.cfg.sway) * dt;
      p.y += p.vy * dt;
      if (p.y < -6 || p.y > this.h + 6 || p.x < -6 || p.x > this.w + 6 || p.age > p.life) {
        this.items[i] = this.#spawn(false);
      }
    }
  }

  draw(ctx) {
    if (!this.cfg) return;
    const base = this.cfg.alpha;
    for (const p of this.items) {
      const blink = this.cfg.blink ? 0.35 + 0.65 * Math.abs(Math.sin(p.phase * 1.3)) : 1;
      const fade = p.life === Infinity ? 1 : Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = base * blink * fade;
      ctx.fillStyle = P[p.color];
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}

/** Voile sombre sur les bords de la scène (créé une fois par taille de grille). */
export function makeVignette(width, height) {
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const g = cv.getContext('2d');
  const r = Math.max(width, height) * 0.75;
  const grad = g.createRadialGradient(width / 2, height / 2, r * 0.45, width / 2, height / 2, r);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  g.fillStyle = grad;
  g.fillRect(0, 0, width, height);
  return cv;
}

