/**
 * chest-anim.js — Animation d'ouverture d'un coffre sur un canvas.
 *
 * Déroulé : le coffre tremble → s'illumine → le couvercle s'ouvre (flash) →
 * le héros jaillit avec un effet qui dépend de sa rareté.
 *   commun : petit nuage blanc · rare : étincelles bleues
 *   épique : anneaux violets · légendaire : flash doré, rayons, pluie de pièces
 */
import { PALETTE } from './constants.js';
import { rarityColor } from './heroes.js';
import { sprites } from '../assets/sprites.js';

// Chronologie (secondes)
const T_GLOW = 1.3; // fin du tremblement, début de la lueur
const T_OPEN = 2.1; // ouverture du couvercle + éclat
const T_REVEAL = 2.3; // le héros apparaît
const T_END = 3.7; // animation terminée (le héros continue de flotter)

const FX = {
  common: { count: 14, flash: 0.25, flashColor: '#ffffff', rings: 0, rays: false, rain: false },
  rare: { count: 34, flash: 0.45, flashColor: PALETTE.rarityRare, rings: 0, rays: false, rain: false },
  epic: { count: 55, flash: 0.6, flashColor: PALETTE.rarityEpic, rings: 3, rays: true, rain: false },
  legendary: { count: 100, flash: 0.9, flashColor: PALETTE.goldHi, rings: 4, rays: true, rain: true },
};

const easeOut = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{type: string, hero: object}} opts type = 'bronze' | 'silver' | 'gold'
 * @returns {{stop: Function, done: Promise<void>}}
 */
export function playChestAnimation(canvas, { type, hero }) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const W = canvas.width;
  const H = canvas.height;
  const cx = W / 2;
  const cy = H * 0.76;
  const color = rarityColor(hero.rarity);
  const fx = FX[hero.rarity];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const body = sprites.chest(type, 'body');
  const lid = sprites.chest(type, 'lid');
  const heroImg = sprites.player('down', 0, false, hero.id);
  const coinImg = sprites.coin();

  let t = reduce ? T_END : 0;
  let last = performance.now();
  let raf = 0;
  let stopped = false;
  let burst = false;
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  const particles = [];

  function spawnBurst() {
    burst = true;
    for (let i = 0; i < fx.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 220;
      particles.push({
        x: cx, y: cy - 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 0.8 + Math.random() * 0.9, age: 0, size: 3 + Math.random() * 4,
        color: Math.random() < 0.5 ? color : '#ffffff', grav: 260,
      });
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Fond sombre avec halo
    const bg = ctx.createRadialGradient(cx, cy - 40, 10, cx, cy - 40, W * 0.7);
    bg.addColorStop(0, PALETTE.bgLight);
    bg.addColorStop(1, PALETTE.bg);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Lueur de plus en plus forte
    const glow = t < T_GLOW ? 0 : Math.min(1, (t - T_GLOW) / (T_OPEN - T_GLOW));
    const afterOpen = t >= T_OPEN;
    if (glow > 0 || afterOpen) {
      const power = afterOpen ? 1 : glow * 0.7;
      const g = ctx.createRadialGradient(cx, cy - 20, 5, cx, cy - 20, 60 + power * 150);
      g.addColorStop(0, rgba(afterOpen ? color : PALETTE.gold, 0.55 * power));
      g.addColorStop(1, rgba(PALETTE.gold, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Rayons tournants (épique, légendaire)
    if (afterOpen && fx.rays) {
      const fade = Math.min(1, (t - T_OPEN) / 0.5);
      ctx.save();
      ctx.translate(cx, cy - 60);
      ctx.rotate(t * 0.35);
      ctx.fillStyle = rgba(color, 0.16 * fade);
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-26, -W);
        ctx.lineTo(26, -W);
        ctx.fill();
      }
      ctx.restore();
    }

    // Anneaux (épique, légendaire)
    for (let i = 0; i < fx.rings; i++) {
      const rt = t - T_OPEN - i * 0.18;
      if (rt > 0 && rt < 1.1) {
        ctx.strokeStyle = rgba(color, 1 - rt / 1.1);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy - 40, 20 + rt * 220, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Coffre : tremblement avant l'ouverture, couvercle qui bascule ensuite
    const size = 160;
    const shakeAmp = t < T_GLOW ? (t / T_GLOW) * 7 : t < T_OPEN ? 7 : 0;
    const sx = Math.sin(t * 55) * shakeAmp;
    const sy = Math.abs(Math.sin(t * 40)) * shakeAmp * 0.3;
    const openP = easeOut((t - T_OPEN) / 0.35);

    ctx.save();
    ctx.translate(cx + sx, cy - size / 2 + sy);
    ctx.drawImage(body, -size / 2, -size / 2, size, size);
    if (glow > 0 && !afterOpen) {
      // la caisse s'illumine : surcouche additive
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = glow * (0.35 + Math.sin(t * 20) * 0.1);
      ctx.drawImage(body, -size / 2, -size / 2, size, size);
      ctx.drawImage(lid, -size / 2, -size / 2, size, size);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    // Couvercle : pivote autour de son coin arrière-gauche et monte
    ctx.translate(-size / 2 + 12, 2);
    ctx.rotate(-openP * 0.5);
    ctx.translate(size / 2 - 12, -openP * 14);
    ctx.drawImage(lid, -size / 2, -size / 2, size, size);
    ctx.restore();

    // Héros qui jaillit
    if (t >= T_REVEAL) {
      const rp = easeOut((t - T_REVEAL) / 0.7);
      const bob = t > T_END - 0.6 ? Math.sin(t * 3) * 4 : 0;
      const hs = 130 * (0.3 + 0.7 * rp);
      const hy = cy - 55 - 100 * rp + bob;
      const aura = ctx.createRadialGradient(cx, hy, 5, cx, hy, 110);
      aura.addColorStop(0, rgba(color, 0.6 * rp));
      aura.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = aura;
      ctx.fillRect(cx - 120, hy - 120, 240, 240);
      ctx.drawImage(heroImg, Math.round(cx - hs / 2), Math.round(hy - hs / 2), hs, hs);
    }

    // Particules
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      if (p.coin) ctx.drawImage(coinImg, Math.round(p.x), Math.round(p.y), 18, 18);
      else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // Flash d'ouverture (doré pour un légendaire, teinté sinon) : doux, jamais agressif
    const ft = t - T_OPEN;
    if (ft > 0 && ft < 0.7) {
      ctx.globalAlpha = fx.flash * (1 - ft / 0.7) * 0.8;
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const before = t;
    if (!reduce) t += dt;
    if (!burst && t >= T_OPEN) spawnBurst();
    // Pluie de pièces dorées (légendaire)
    if (fx.rain && t > T_OPEN && t < T_END && Math.random() < 0.35) {
      particles.push({ x: Math.random() * W, y: -20, vx: 0, vy: 120 + Math.random() * 120, life: 2.5, age: 0, grav: 0, coin: true });
    }
    for (const p of particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].age >= particles[i].life) particles.splice(i, 1);
    draw();
    if (before < T_END && t >= T_END) resolveDone();
    // L'animation s'arrête d'elle-même si le canvas n'est plus visible
    if (canvas.offsetParent === null) { stopped = true; resolveDone(); return; }
    raf = requestAnimationFrame(frame);
  }

  if (reduce) {
    spawnBurst();
    particles.length = 0;
    draw();
    resolveDone();
    return { stop() {}, done };
  }
  raf = requestAnimationFrame(frame);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); resolveDone(); },
    done,
  };
}
