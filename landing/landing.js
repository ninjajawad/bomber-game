/**
 * landing.js — Animations, aperçus canvas et formulaire de la landing page.
 * Réutilise la palette et les sprites du jeu (aucune image externe).
 */
import { PALETTE } from '../js/constants.js';
import { sprites } from '../assets/sprites.js';
import { HEROES, RARITY, rarityColor, CHESTS } from '../js/heroes.js';

// ===========================================================================
// CONFIGURATION DU FORMULAIRE — choisis où vont les données
// ===========================================================================
const FORM_CONFIG = {
  /**
   *  'local'     : localStorage du navigateur (par défaut, aucune installation)
   *  'formspree' : envoi vers Formspree (colle ton URL ci-dessous)
   *  'php'       : envoi vers contact.php + MySQL (XAMPP)
   */
  mode: 'local',
  storageKey: 'bomber-game.contacts.v1',
  formspreeUrl: '', // ex. 'https://formspree.io/f/xxxxxxxx'
  phpUrl: 'landing/contact.php' // relatif à la page d'accueil (index.html),
};

// ---- Palette -> variables CSS (même source de couleurs que le jeu) ----------
for (const [name, value] of Object.entries(PALETTE)) {
  document.documentElement.style.setProperty(`--${name}`, value);
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ===========================================================================
// Apparition au scroll
// ===========================================================================
const revealIO = ('IntersectionObserver' in window && !reduceMotion)
  ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('visible'); revealIO.unobserve(e.target); }
      }
    }, { threshold: 0.12 })
  : null;

/** Observe un élément .reveal (ou l'affiche tout de suite si l'observer est indisponible). */
function revealObserve(el) {
  el.dataset.observed = '1';
  if (revealIO) revealIO.observe(el);
  else el.classList.add('visible');
}
document.querySelectorAll('.reveal').forEach(revealObserve);

// ===========================================================================
// Icônes des cartes (sprites du jeu)
// ===========================================================================
function spriteFor(spec) {
  const [kind, arg] = spec.split(':');
  if (kind === 'item') return sprites.item(arg);
  if (kind === 'enemy') return sprites.enemy(arg, 0);
  if (kind === 'exit') return sprites.exit(true, 0);
  return sprites.heart(true);
}
document.querySelectorAll('canvas[data-sprite]').forEach((cv) => {
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(spriteFor(cv.dataset.sprite), 0, 0);
});

// ===========================================================================
// Héros : groupe flottant du hero, cartes de la collection, coffres
// ===========================================================================
function heroCanvas(heroId, size, className = '') {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  cv.className = className;
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(sprites.player('down', 0, false, heroId), 0, 0, 64, 64);
  return cv;
}

// Groupe de héros qui flottent doucement sous le titre (animation idle en CSS)
const party = document.getElementById('party');
['pyro', 'mage', 'king', 'dragon', 'knight'].forEach((id, i) => {
  const hero = HEROES.find((h) => h.id === id);
  const wrap = document.createElement('div');
  wrap.className = `party-hero rarity-${hero.rarity}`;
  wrap.style.setProperty('--rc', rarityColor(hero.rarity));
  wrap.style.setProperty('--i', i);
  wrap.append(heroCanvas(id, id === 'king' || id === 'dragon' ? 112 : 84));
  party.append(wrap);
});

// Collection complète (les stats viennent de la même source que le jeu : heroes.js)
const heroGrid = document.getElementById('hero-grid');
[...HEROES].sort((a, b) => RARITY[a.rarity].order - RARITY[b.rarity].order).forEach((hero, i) => {
  const s = hero.stats;
  const card = document.createElement('article');
  card.className = `hero-card rarity-${hero.rarity} reveal`;
  card.style.setProperty('--rc', rarityColor(hero.rarity));
  card.style.setProperty('--i', i);
  card.style.setProperty('--d', `${(i % 4) * 0.08}s`);
  const art = heroCanvas(hero.id, 88, 'hero-art');
  const name = document.createElement('h3');
  name.textContent = hero.name;
  const tag = document.createElement('span');
  tag.className = 'rarity-tag';
  tag.textContent = RARITY[hero.rarity].label;
  const list = document.createElement('ul');
  list.className = 'hero-stats';
  list.innerHTML = `<li><span>Bombes</span><b>${s.bombs}</b></li><li><span>Portée</span><b>${s.range}</b></li>` +
    `<li><span>Vitesse</span><b>x${s.speed.toFixed(2)}</b></li><li><span>PV</span><b>${s.hp}</b></li>`;
  const blurb = document.createElement('p');
  blurb.className = 'blurb';
  blurb.textContent = hero.blurb;
  card.append(art, name, tag, list, blurb);
  heroGrid.append(card);
});

// Coffres et probabilités
const chestGrid = document.getElementById('chest-grid');
Object.entries(CHESTS).forEach(([type, chest], i) => {
  const total = Object.values(chest.odds).reduce((a, b) => a + b, 0);
  const card = document.createElement('article');
  card.className = `chest-card reveal`;
  card.style.setProperty('--d', `${i * 0.1}s`);
  const art = document.createElement('canvas');
  art.width = 32;
  art.height = 32;
  art.className = 'chest-art';
  const g = art.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(sprites.chest(type, 'body'), 0, 8, 32, 32);
  g.drawImage(sprites.chest(type, 'lid'), 0, 8, 32, 32);
  const name = document.createElement('h3');
  name.textContent = chest.label;
  const price = document.createElement('p');
  price.className = 'price';
  price.innerHTML = `<canvas width="16" height="16"></canvas><b>${chest.price}</b> pièces`;
  price.querySelector('canvas').getContext('2d').drawImage(sprites.coin(), 0, 0);
  const odds = document.createElement('ul');
  odds.className = 'odds';
  odds.innerHTML = Object.entries(chest.odds)
    .map(([r, w]) => `<li class="rarity-${r}${w ? '' : ' zero'}"><span>${RARITY[r].label}</span><b>${Math.round((w / total) * 100)} %</b></li>`)
    .join('');
  card.append(art, name, price, odds);
  chestGrid.append(card);
});

// Les cartes ajoutées dynamiquement apparaissent aussi au scroll
document.querySelectorAll('.reveal:not(.visible)').forEach((el) => {
  if (!el.dataset.observed) revealObserve(el);
});

// ===========================================================================
// Fond du hero : particules pixel + petites explosions discrètes
// ===========================================================================
const bg = document.getElementById('hero-bg');
const bgCtx = bg.getContext('2d');
const SCALE = 4; // 1 "pixel" du fond = 4 pixels écran
let bgW = 0;
let bgH = 0;
const embers = [];
const blasts = [];
const EMBER_COLORS = [PALETTE.flameOut, PALETTE.flameMid, PALETTE.helmHi, PALETTE.puPass, PALETTE.pom];

function spawnEmber() {
  embers.push({
    x: Math.random() * bgW,
    y: Math.random() * bgH,
    vy: -(2 + Math.random() * 6),
    vx: (Math.random() - 0.5) * 2,
    s: Math.random() < 0.2 ? 2 : 1,
    c: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
    a: 0.25 + Math.random() * 0.4,
  });
}
function bgInit() {
  bgW = Math.ceil(bg.clientWidth / SCALE);
  bgH = Math.ceil(bg.clientHeight / SCALE);
  bg.width = bgW;
  bg.height = bgH;
  bgCtx.imageSmoothingEnabled = false;
  embers.length = 0;
  const n = Math.min(90, Math.floor((bgW * bgH) / 500));
  for (let i = 0; i < n; i++) spawnEmber();
}
let lastBg = performance.now();
let nextBlast = 1.5;
let bgRunning = false;
function bgFrame(now) {
  if (document.hidden) { bgRunning = false; return; }
  const dt = Math.min(0.05, (now - lastBg) / 1000);
  lastBg = now;
  bgCtx.clearRect(0, 0, bgW, bgH);

  for (const e of embers) {
    e.y += e.vy * dt;
    e.x += e.vx * dt;
    if (e.y < -2) { e.y = bgH + 2; e.x = Math.random() * bgW; }
    bgCtx.globalAlpha = e.a;
    bgCtx.fillStyle = e.c;
    bgCtx.fillRect(Math.round(e.x), Math.round(e.y), e.s, e.s);
  }

  // Explosions en croix, discrètes, qui apparaissent puis s'effacent
  nextBlast -= dt;
  if (nextBlast <= 0) {
    blasts.push({
      x: Math.floor((Math.random() * bgW) / 4) * 4,
      y: Math.floor((Math.random() * bgH) / 4) * 4,
      age: 0,
      arm: 3 + Math.floor(Math.random() * 4),
    });
    nextBlast = 1.8 + Math.random() * 2.2;
  }
  for (const b of blasts) {
    b.age += dt;
    const t = b.age / 1.2;
    const grow = Math.min(1, t * 3);
    bgCtx.globalAlpha = Math.max(0, 0.35 * (1 - t));
    bgCtx.fillStyle = t < 0.4 ? PALETTE.flameMid : PALETTE.flameOut;
    const len = Math.round(b.arm * 4 * grow);
    bgCtx.fillRect(b.x - len, b.y, len * 2 + 4, 4);
    bgCtx.fillRect(b.x, b.y - len, 4, len * 2 + 4);
  }
  for (let i = blasts.length - 1; i >= 0; i--) if (blasts[i].age > 1.2) blasts.splice(i, 1);
  bgCtx.globalAlpha = 1;
  requestAnimationFrame(bgFrame);
}
function startBg() {
  if (bgRunning || reduceMotion) return;
  bgRunning = true;
  lastBg = performance.now();
  requestAnimationFrame(bgFrame);
}
bgInit();
window.addEventListener('resize', bgInit);
document.addEventListener('visibilitychange', startBg);
startBg();

// ===========================================================================
// Aperçus (canvas) construits avec les vrais sprites du jeu
// ===========================================================================
function ctxOf(id) {
  const cv = document.getElementById(id);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [cv, g];
}
const T = 24; // taille d'une case dans les aperçus (sprites 16px agrandis x1.5)

function drawGround(g, cols, rows, softAt) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      g.drawImage(sprites.floor((r + c) & 1), c * T, r * T, T, T);
      const hard = r === 0 || c === 0 || r === rows - 1 || c === cols - 1 || (r % 2 === 0 && c % 2 === 0);
      if (hard) g.drawImage(sprites.hard(), c * T, r * T, T, T);
      else if (softAt(r, c)) g.drawImage(sprites.soft(), c * T, r * T, T, T);
    }
  }
}

// Aperçu 1 : bombe -> explosion en boucle
const [sceneCv, sceneG] = ctxOf('preview-scene');
const SC = sceneCv.width / T; // 15 colonnes
const SR = sceneCv.height / T; // 10 lignes
const BOMB = { r: 5, c: 7 };
function drawScene(time) {
  const cycle = time % 4;
  const exploded = cycle >= 2.2;
  const age = cycle - 2.2;
  // Blocs détruits par la croix une fois l'explosion lancée
  const hit = (r, c) => exploded && age > 0.1 && (r === BOMB.r || c === BOMB.c) && Math.abs(r - BOMB.r) + Math.abs(c - BOMB.c) <= 3;
  drawGround(sceneG, SC, SR, (r, c) => (r + c * 3) % 4 === 0 && !(r === BOMB.r && c === BOMB.c) && !hit(r, c));

  if (!exploded) {
    const pulse = 1 + Math.sin(cycle * (6 + cycle * 3)) * 0.07;
    const s = T * 0.9 * pulse;
    const flash = cycle > 1.6 && Math.floor(cycle * 10) % 2 === 0;
    sceneG.drawImage(sprites.bomb(flash), BOMB.c * T + (T - s) / 2, BOMB.r * T + (T - s) / 2, s, s);
  } else if (age < 0.6) {
    const frame = Math.min(3, Math.floor((age / 0.6) * 4));
    const cells = [['center', null, 0, 0]];
    for (let i = 1; i <= 3; i++) {
      const kind = i === 3 ? 'end' : 'arm';
      cells.push([kind, 'right', 0, i], [kind, 'left', 0, -i], [kind, 'down', i, 0], [kind, 'up', -i, 0]);
    }
    for (const [kind, dir, dr, dc] of cells) {
      sceneG.save();
      sceneG.translate((BOMB.c + dc + 0.5) * T, (BOMB.r + dr + 0.5) * T);
      if (dir === 'up' || dir === 'down') {
        sceneG.rotate(kind === 'end' ? (dir === 'up' ? -Math.PI / 2 : Math.PI / 2) : Math.PI / 2);
      } else if (dir === 'left') sceneG.rotate(Math.PI);
      sceneG.drawImage(sprites.flame(kind, frame), -T / 2, -T / 2, T, T);
      sceneG.restore();
    }
  }
  // Le joueur fait des allers-retours sur la rangée du haut, un ballon en bas
  const span = (SC - 4) * T;
  const p = (time * 50) % (span * 2);
  const right = p < span;
  const x = T * 1.5 + (right ? p : span * 2 - p);
  sceneG.drawImage(sprites.player(right ? 'right' : 'left', Math.floor(time * 9) % 4), x - T / 2, T - 6, T, T);
  const q = (time * 30) % (span * 2);
  const bx = T * 1.5 + (q < span ? q : span * 2 - q);
  sceneG.drawImage(sprites.enemy('balloon', Math.floor(time * 4) % 2), bx - T / 2, (SR - 2) * T - 4, T, T);
}

// Aperçu 2 : power-ups qui flottent
const [itemsCv, itemsG] = ctxOf('preview-items');
const ITEM_TYPES = ['bomb', 'flame', 'speed', 'remote', 'pass', 'shield'];
function drawItems(time) {
  itemsG.fillStyle = PALETTE.bg;
  itemsG.fillRect(0, 0, itemsCv.width, itemsCv.height);
  ITEM_TYPES.forEach((type, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 40 + col * 110;
    const y = 40 + row * 100 + Math.sin(time * 3 + i) * 4;
    itemsG.drawImage(sprites.item(type), x, y, 64, 64);
  });
}

// Aperçu 3 : ennemis
const [enemiesCv, enemiesG] = ctxOf('preview-enemies');
const ENEMIES = [
  ['balloon', 'BALLON', PALETTE.balloon],
  ['chaser', 'CHASSEUR', PALETTE.chaser],
  ['ghost', 'FANTÔME', PALETTE.ghost],
];
function drawEnemies(time) {
  enemiesG.fillStyle = PALETTE.bg;
  enemiesG.fillRect(0, 0, enemiesCv.width, enemiesCv.height);
  enemiesG.font = 'bold 14px "Courier New", monospace';
  enemiesG.textAlign = 'center';
  ENEMIES.forEach(([type, label, color], i) => {
    const cx = 60 + i * 120;
    const bob = type === 'ghost' ? Math.sin(time * 3) * 6 : 0;
    const frame = Math.floor(time * (type === 'chaser' ? 8 : 4)) % 2;
    enemiesG.drawImage(sprites.enemy(type, frame), cx - 40, 70 + bob, 80, 80);
    enemiesG.fillStyle = color;
    enemiesG.fillText(label, cx, 185);
  });
}

// Les aperçus ne s'animent que lorsqu'ils sont visibles à l'écran
const previews = [[sceneCv, drawScene], [itemsCv, drawItems], [enemiesCv, drawEnemies]];
const onScreen = new Set();
const previewObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) onScreen.add(e.target);
    else onScreen.delete(e.target);
  }
});
previews.forEach(([cv, draw]) => {
  previewObserver.observe(cv);
  draw(0);
});
function previewFrame(now) {
  if (!reduceMotion && !document.hidden) {
    for (const [cv, draw] of previews) if (onScreen.has(cv)) draw(now / 1000);
  }
  requestAnimationFrame(previewFrame);
}
requestAnimationFrame(previewFrame);

// ===========================================================================
// Formulaire
// ===========================================================================
const form = document.getElementById('contact-form');
const statusEl = document.getElementById('form-status');
const submitBtn = document.getElementById('submit-btn');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function setError(input, id, msg) {
  document.getElementById(id).textContent = msg;
  input.closest('.field').classList.toggle('invalid', !!msg);
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
}

/** Valide les champs ; retourne les données nettoyées ou null. */
function validate() {
  const pseudo = form.pseudo.value.trim();
  const email = form.email.value.trim();
  const message = form.message.value.trim();
  let ok = true;

  if (!pseudo) { setError(form.pseudo, 'e-pseudo', 'Le pseudo est obligatoire.'); ok = false; }
  else if (pseudo.length < 2) { setError(form.pseudo, 'e-pseudo', 'Au moins 2 caractères.'); ok = false; }
  else setError(form.pseudo, 'e-pseudo', '');

  if (!email) { setError(form.email, 'e-email', "L'email est obligatoire."); ok = false; }
  else if (!EMAIL_RE.test(email)) { setError(form.email, 'e-email', "Ce format d'email n'est pas valide (ex. nom@domaine.fr)."); ok = false; }
  else setError(form.email, 'e-email', '');

  return ok ? { pseudo, email, message } : null;
}

// L'erreur disparaît dès que l'utilisateur corrige
form.pseudo.addEventListener('input', () => setError(form.pseudo, 'e-pseudo', ''));
form.email.addEventListener('input', () => setError(form.email, 'e-email', ''));

/** Enregistre la demande selon FORM_CONFIG.mode. Lance une erreur en cas d'échec. */
async function save(data) {
  switch (FORM_CONFIG.mode) {
    case 'local': {
      // Stockage dans le navigateur du visiteur (DevTools > Application > Local Storage)
      const list = JSON.parse(localStorage.getItem(FORM_CONFIG.storageKey) || '[]');
      list.push({ ...data, created_at: new Date().toISOString() });
      localStorage.setItem(FORM_CONFIG.storageKey, JSON.stringify(list));
      return;
    }
    case 'formspree': {
      if (!FORM_CONFIG.formspreeUrl) throw new Error('URL Formspree non renseignée dans landing.js');
      const res = await fetch(FORM_CONFIG.formspreeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Formspree a refusé la requête');
      return;
    }
    case 'php': {
      const res = await fetch(FORM_CONFIG.phpUrl, { method: 'POST', body: new URLSearchParams(data) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erreur serveur');
      return;
    }
    default:
      throw new Error(`Mode inconnu : ${FORM_CONFIG.mode}`);
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  statusEl.className = 'status';
  statusEl.textContent = '';
  if (form.website.value) return; // champ piège rempli : c'est un robot, on ignore
  const data = validate();
  if (!data) {
    statusEl.className = 'status ko';
    statusEl.textContent = 'Corrige les champs en rouge.';
    (form.querySelector('.invalid input') || form.pseudo).focus();
    return;
  }
  submitBtn.disabled = true;
  try {
    await save(data);
    form.reset();
    statusEl.className = 'status ok';
    statusEl.textContent = "Merci, c'est enregistré !";
  } catch (err) {
    console.warn('Envoi du formulaire échoué :', err);
    statusEl.className = 'status ko';
    statusEl.textContent = "Oups, l'envoi a échoué. Réessaie dans un instant.";
  } finally {
    submitBtn.disabled = false;
  }
});
