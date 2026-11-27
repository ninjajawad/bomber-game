/**
 * fx.js — Effets visuels de la landing page : fond animé du hero (particules,
 * décor du jeu qui flotte, parallax) et explosion au clic sur JOUER.
 *
 * Conçu pour rester fluide sur un PC moyen :
 *  - tout est dessiné en BASSE RÉSOLUTION puis agrandi (rendu pixel-art, peu de pixels à remplir) ;
 *  - une seule boucle requestAnimationFrame, arrêtée quand le hero n'est plus visible ;
 *  - la parallaxe utilise des transformations CSS (GPU) sur les calques, pas de redessin ;
 *  - un moniteur de fluidité passe automatiquement en mode « léger » (moins de particules,
 *    décor à 30 images/s) si l'appareil est lent ; prefers-reduced-motion = image fixe.
 */
import { PALETTE as P } from '../js/constants.js';
import { sprites } from '../assets/sprites.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Appareil probablement lent ou économe : on allège d'emblée. */
function detectLite() {
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  const saveData = navigator.connection && navigator.connection.saveData;
  return cores <= 4 || memory <= 4 || !!saveData || window.innerWidth < 700;
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------------------------------------------------------------------------
// Décor du jeu qui flotte (couleurs et sprites identiques au jeu)
// ---------------------------------------------------------------------------

/**
 * Modèles de décor : x, y en proportion de l'écran ; s = taille (en cases de 16 px bas-résolution) ;
 * a = opacité (faible pour rester lisible) ; amp/speed = flottement ; pulse = pulsation d'opacité.
 */
const FAR_DECOR = [
  { kind: 'hard', v: 0, x: 0.07, y: 0.18, s: 2.2, a: 0.2, amp: 2, speed: 0.6 },
  { kind: 'soft', v: 1, x: 0.18, y: 0.72, s: 2, a: 0.22, amp: 2, speed: 0.8 },
  { kind: 'hard', v: 2, x: 0.93, y: 0.26, s: 2.4, a: 0.2, amp: 2, speed: 0.5 },
  { kind: 'coin', x: 0.84, y: 0.7, s: 1.6, a: 0.3, amp: 3, speed: 1.1, pulse: 2 },
  { kind: 'soft', v: 0, x: 0.52, y: 0.9, s: 1.8, a: 0.18, amp: 2, speed: 0.7 },
  { kind: 'hard', v: 1, x: 0.36, y: 0.08, s: 1.8, a: 0.16, amp: 2, speed: 0.9 },
  { kind: 'coin', x: 0.28, y: 0.4, s: 1.2, a: 0.25, amp: 3, speed: 1.3, pulse: 2.4 },
  { kind: 'soft', v: 2, x: 0.7, y: 0.1, s: 1.5, a: 0.16, amp: 2, speed: 0.6 },
];
const NEAR_DECOR = [
  { kind: 'bomb', x: 0.1, y: 0.5, s: 3, a: 0.34, amp: 4, speed: 0.9 },
  { kind: 'blast', x: 0.88, y: 0.5, s: 1.6, a: 0.3, amp: 2, speed: 0.7, pulse: 1.6 },
  { kind: 'bomb', x: 0.78, y: 0.86, s: 2.2, a: 0.26, amp: 3, speed: 1.1 },
  { kind: 'blast', x: 0.22, y: 0.9, s: 1.3, a: 0.24, amp: 2, speed: 0.8, pulse: 1.9 },
  { kind: 'coin', x: 0.8, y: 0.12, s: 2, a: 0.34, amp: 4, speed: 1.4, pulse: 2.2 },
];

function drawDecor(g, items, t, W, H, unit) {
  g.clearRect(0, 0, W, H);
  for (const it of items) {
    const bob = Math.sin(t * it.speed + it.x * 9) * it.amp;
    const sway = Math.cos(t * it.speed * 0.7 + it.y * 7) * it.amp * 0.6;
    const size = Math.round(16 * it.s * unit);
    const x = Math.round(it.x * W + sway);
    const y = Math.round(it.y * H + bob);
    g.globalAlpha = it.a * (it.pulse ? 0.7 + 0.3 * Math.sin(t * it.pulse + it.x * 5) : 1);
    if (it.kind === 'hard') g.drawImage(sprites.hard(it.v), x - size / 2, y - size / 2, size, size);
    else if (it.kind === 'soft') g.drawImage(sprites.soft(it.v), x - size / 2, y - size / 2, size, size);
    else if (it.kind === 'coin') g.drawImage(sprites.coin(), x - size / 2, y - size / 2, size, size);
    else if (it.kind === 'bomb') {
      g.drawImage(sprites.bomb(Math.floor(t * 4 + it.x * 10) % 6 === 0), x - size / 2, y - size / 2, size, size);
      g.fillStyle = Math.floor(t * 9) % 2 ? P.sparkA : P.sparkB; // mèche qui crépite
      g.fillRect(x - size / 2 + Math.round(size * 0.62), y - size / 2, Math.max(2, Math.round(size / 8)), Math.max(2, Math.round(size / 8)));
    } else if (it.kind === 'blast') {
      // petite croix d'explosion stylisée
      const frame = 1 + (Math.floor(t * 3 + it.x * 8) % 3);
      const arms = [[0, 0, 'center'], [1, 0, 'end'], [-1, 0, 'end'], [0, 1, 'end'], [0, -1, 'end']];
      for (const [dx, dy, kind] of arms) {
        g.save();
        g.translate(x + dx * size, y + dy * size);
        g.rotate(dx === -1 ? Math.PI : dy === 1 ? Math.PI / 2 : dy === -1 ? -Math.PI / 2 : 0);
        g.drawImage(sprites.flame(kind, frame), -size / 2, -size / 2, size, size);
        g.restore();
      }
    }
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Particules (braises, étincelles, poussière lumineuse)
// ---------------------------------------------------------------------------

const KINDS = {
  ember: () => ({ vx: rand(-4, 4), vy: -rand(8, 26), size: Math.random() < 0.25 ? 2 : 1, color: pick([P.flameOut, P.flameMid, P.flameOut]), a: rand(0.45, 0.9), life: Infinity, flick: 0 }),
  spark: () => ({ vx: rand(-14, 14), vy: -rand(26, 66), size: 1, color: pick([P.flameCore, P.sparkA]), a: 1, life: rand(0.5, 1.3), flick: 14 }),
  dust: () => ({ vx: rand(2, 9), vy: rand(-4, 3), size: 1, color: pick([P.helmHi, P.inkDim, P.goldHi]), a: rand(0.18, 0.4), life: Infinity, flick: 0 }),
};
const KIND_WEIGHTS = ['ember', 'ember', 'ember', 'spark', 'dust', 'dust', 'dust'];

// ---------------------------------------------------------------------------
// Fond du hero
// ---------------------------------------------------------------------------

/**
 * @param {{hero: HTMLElement, bg: HTMLCanvasElement, far: HTMLCanvasElement, near: HTMLCanvasElement, inner: HTMLElement}} els
 */
export function startHeroFx({ hero, bg, far, near, inner }) {
  let lite = detectLite();
  const gBg = bg.getContext('2d');
  const gFar = far.getContext('2d');
  const gNear = near.getContext('2d');
  let bgW = 0, bgH = 0, farW = 0, farH = 0, nearW = 0, nearH = 0;
  let unit = 1;
  let particles = [];
  let t = 0;

  function spawn(anywhere) {
    const kind = pick(KIND_WEIGHTS);
    const p = { kind, x: Math.random() * bgW, y: anywhere ? Math.random() * bgH : bgH + 2, age: 0, ...KINDS[kind]() };
    if (kind === 'spark' && anywhere) p.age = Math.random() * p.life;
    if (p.vy > 0) p.y = anywhere ? p.y : -2;
    return p;
  }

  /** (Re)calcule la taille des calques ; les canvas sont à basse résolution. */
  function layout() {
    const sBg = lite ? 5 : 4;
    const sDec = lite ? 4 : 3;
    bgW = Math.ceil(bg.clientWidth / sBg);
    bgH = Math.ceil(bg.clientHeight / sBg);
    bg.width = bgW;
    bg.height = bgH;
    farW = nearW = Math.ceil(far.clientWidth / sDec);
    farH = nearH = Math.ceil(far.clientHeight / sDec);
    far.width = near.width = farW;
    far.height = near.height = farH;
    for (const g of [gBg, gFar, gNear]) g.imageSmoothingEnabled = false;
    unit = Math.max(0.8, Math.min(1.6, farW / 480)); // le décor suit la largeur de l'écran
    const count = Math.min(110, Math.floor((bgW * bgH) / 900)) * (lite ? 0.45 : 1);
    particles = Array.from({ length: Math.max(14, Math.round(count)) }, () => spawn(true));
    paintStatic();
  }

  const farItems = () => (window.innerWidth < 700 ? FAR_DECOR.slice(0, 5) : FAR_DECOR);
  const nearItems = () => (window.innerWidth < 700 ? NEAR_DECOR.filter((i) => i.kind !== 'blast') : NEAR_DECOR);

  function drawParticles() {
    gBg.clearRect(0, 0, bgW, bgH);
    for (const p of particles) {
      const fade = p.life === Infinity ? 1 : Math.max(0, 1 - p.age / p.life);
      const flick = p.flick ? 0.55 + 0.45 * Math.sin(t * p.flick + p.x) : 1;
      gBg.globalAlpha = p.a * fade * flick;
      gBg.fillStyle = p.color;
      gBg.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size * (p.kind === 'spark' ? 2 : 1));
    }
    gBg.globalAlpha = 1;
  }

  function updateParticles(dt) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.age += dt;
      p.x += (p.vx + (p.kind === 'dust' ? Math.sin(t + p.y) * 3 : 0)) * dt;
      p.y += p.vy * dt;
      if (p.y < -4 || p.y > bgH + 4 || p.x > bgW + 4 || p.x < -4 || p.age > p.life) particles[i] = spawn(false);
    }
  }

  function paintStatic() {
    drawParticles();
    drawDecor(gFar, farItems(), 0, farW, farH, unit);
    drawDecor(gNear, nearItems(), 0, nearW, nearH, unit);
  }

  // ---- parallaxe : souris + défilement, appliquée en CSS (calques déplacés par le GPU)
  let mx = 0, my = 0, cx = 0, cy = 0;
  const last = { far: '', near: '', bg: '', inner: '' };
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (finePointer && !reduceMotion) {
    window.addEventListener('pointermove', (e) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  function setT(el, key, value) {
    if (last[key] !== value) {
      last[key] = value;
      el.style.transform = value;
    }
  }

  function parallax(sy, heroH) {
    const q = (n) => Math.round(n * 10) / 10;
    setT(far, 'far', `translate3d(${q(-cx * 9)}px, ${q(-cy * 6 + sy * 0.12)}px, 0)`);
    setT(near, 'near', `translate3d(${q(-cx * 22)}px, ${q(-cy * 14 + sy * 0.28)}px, 0)`);
    setT(bg, 'bg', `translate3d(${q(-cx * 4)}px, ${q(sy * 0.06)}px, 0)`);
    setT(inner, 'inner', `translate3d(${q(cx * 7)}px, ${q(cy * 4 + sy * 0.3)}px, 0)`);
    inner.style.opacity = String(Math.max(0, Math.min(1, 1 - sy / (heroH * 0.85))).toFixed(2));
  }

  // ---- boucle principale
  let running = false;
  let raf = 0;
  let prev = 0;
  let frames = 0;
  let slow = 0;
  let toggle = false;

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    t += dt;
    frames += 1;

    // Moniteur de fluidité : si trop d'images sont lentes, on passe en mode léger
    if (!lite && frames > 30 && frames <= 150) {
      if (dt > 0.026) slow += 1;
      if (frames === 150 && slow > 45) {
        lite = true;
        layout();
      }
    }

    cx += (mx - cx) * Math.min(1, dt * 3.5);
    cy += (my - cy) * Math.min(1, dt * 3.5);
    const sy = window.scrollY;
    const heroH = hero.offsetHeight;
    parallax(sy, heroH);

    updateParticles(dt);
    drawParticles();
    toggle = !toggle;
    if (!lite || toggle) { // mode léger : décor à 30 images/s
      drawDecor(gFar, farItems(), t, farW, farH, unit);
      drawDecor(gNear, nearItems(), t, nearW, nearH, unit);
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduceMotion) return;
    running = true;
    prev = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  layout();
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 150);
  });

  // L'animation ne tourne que quand le hero est visible et l'onglet actif
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => (entries[0].isIntersecting && !document.hidden ? start() : stop()), { threshold: 0.02 }).observe(hero);
  } else {
    start();
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  return { isLite: () => lite };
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
