/**
 * fx.js — Effets de la landing : poussière lumineuse très discrète derrière le hero,
 * et explosion plein écran au clic sur JOUER.
 *
 * Léger par conception : particules dessinées en basse résolution (agrandies en
 * pixel-art), boucle requestAnimationFrame arrêtée quand le hero n'est plus
 * visible, nombre de particules réduit sur appareil lent, image fixe si
 * prefers-reduced-motion.
 */
import { PALETTE as P } from '../js/constants.js';
import { sprites } from '../assets/sprites.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function detectLite() {
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  return cores <= 4 || memory <= 4 || window.innerWidth < 700 || !!(navigator.connection && navigator.connection.saveData);
}

/** Braises et poussière qui montent doucement : une simple lueur de fond, pas un décor. */
export function startAmbient({ hero, canvas }) {
  const g = canvas.getContext('2d');
  const lite = detectLite();
  const SCALE = lite ? 6 : 4;
  let w = 0;
  let h = 0;
  let parts = [];
  const colors = [P.neon, P.goldHi, P.flameOut, P.helmHi];

  const make = (anywhere) => ({
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : h + 2,
    vx: rand(-3, 3),
    vy: -rand(4, 16),
    c: pick(colors),
    a: rand(0.12, 0.38),
    s: Math.random() < 0.2 ? 2 : 1,
    ph: Math.random() * 6,
  });

  function layout() {
    w = Math.ceil(canvas.clientWidth / SCALE);
    h = Math.ceil(canvas.clientHeight / SCALE);
    canvas.width = w;
    canvas.height = h;
    g.imageSmoothingEnabled = false;
    parts = Array.from({ length: Math.min(lite ? 10 : 22, Math.floor((w * h) / 2600)) }, () => make(true));
    paint(0);
  }

  function paint(t) {
    g.clearRect(0, 0, w, h);
    for (const p of parts) {
      g.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t * 1.5 + p.ph));
      g.fillStyle = p.c;
      g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    g.globalAlpha = 1;
  }

  let running = false;
  let raf = 0;
  let prev = 0;
  let t = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    t += dt;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -3) parts[i] = make(false);
    }
    paint(t);
    raf = requestAnimationFrame(frame);
  }
  const start = () => {
    if (running || reduceMotion) return;
    running = true;
    prev = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  layout();
  let timer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(layout, 150);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((e) => (e[0].isIntersecting && !document.hidden ? start() : stop())).observe(hero);
  } else start();
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
}

// ---------------------------------------------------------------------------
// Explosion au clic sur JOUER
// ---------------------------------------------------------------------------

/**
 * Explosion plein écran centrée en (x, y) (coordonnées de la fenêtre) : croix de
 * flammes du jeu, étincelles, onde de choc, flash. Dure environ 1 s.
 * @returns {Promise<void>} résolue à la fin de l'animation
 */
export function burstAt(canvas, x, y) {
  const g = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.hidden = false;
  g.imageSmoothingEnabled = false;
  const colors = [P.flameCore, P.flameMid, P.flameOut, P.flameEdge, P.sparkA];
  const sparks = Array.from({ length: 70 }, () => {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(140, 620);
    return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, size: Math.round(rand(4, 10)), color: pick(colors), life: rand(0.5, 1) };
  });
  const cell = Math.max(44, Math.min(70, canvas.width / 16));
  let t = 0;
  let prev = performance.now();

  return new Promise((resolve) => {
    function frame(now) {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      t += dt;
      g.clearRect(0, 0, canvas.width, canvas.height);

      // flash
      if (t < 0.35) {
        g.globalAlpha = 0.5 * (1 - t / 0.35);
        g.fillStyle = P.flameCore;
        g.fillRect(0, 0, canvas.width, canvas.height);
      }
      // onde de choc
      g.globalAlpha = Math.max(0, 0.8 - t * 1.2);
      g.strokeStyle = P.goldHi;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, y, 10 + t * 520, 0, Math.PI * 2);
      g.stroke();

      // croix de flammes (sprites du jeu), 5 cases de portée
      if (t < 0.7) {
        const frameIdx = Math.min(3, Math.floor((t / 0.7) * 4));
        g.globalAlpha = Math.min(1, (0.7 - t) * 3);
        const cells = [[0, 0, 'center', 0]];
        for (let k = 1; k <= 5; k++) {
          const kind = k === 5 ? 'end' : 'arm';
          cells.push([k, 0, kind, 0], [-k, 0, kind, Math.PI], [0, k, kind, Math.PI / 2], [0, -k, kind, kind === 'end' ? -Math.PI / 2 : Math.PI / 2]);
        }
        for (const [dx, dy, kind, rot] of cells) {
          g.save();
          g.translate(x + dx * cell, y + dy * cell);
          g.rotate(rot);
          g.drawImage(sprites.flame(kind, frameIdx), -cell / 2, -cell / 2, cell, cell);
          g.restore();
        }
      }

      // étincelles
      for (const s of sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 520 * dt;
        g.globalAlpha = Math.max(0, 1 - t / s.life);
        g.fillStyle = s.color;
        g.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
      g.globalAlpha = 1;

      if (t < 1.1) requestAnimationFrame(frame);
      else {
        g.clearRect(0, 0, canvas.width, canvas.height);
        canvas.hidden = true;
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}
