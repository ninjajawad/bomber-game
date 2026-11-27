/**
 * landing.js — Landing page : palette, apparition au scroll, visuels des points forts,
 * carrousel de héros, démo automatique, son, explosion sur JOUER et formulaire.
 * Réutilise la palette, les sprites et le moteur du jeu (aucune image externe).
 */
import { PALETTE } from '../js/constants.js';
import { sprites } from '../assets/sprites.js';
import { HEROES, RARITY } from '../js/heroes.js';
import { startAmbient, burstAt } from './fx.js';
import { initSound, playSfx } from './sound.js';
import { startDemo } from './demo.js';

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
  phpUrl: 'landing/contact.php', // relatif à la page d'accueil (index.html)
};


// ---- Palette -> variables CSS (même source de couleurs que le jeu), puis affichage de la page
for (const [name, value] of Object.entries(PALETTE)) {
  document.documentElement.style.setProperty(`--${name}`, value);
}
document.documentElement.classList.add('ready');

const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;

// ===========================================================================
// Apparition au scroll : courte et nette (fade + léger glissement)
// ===========================================================================
const revealIO = 'IntersectionObserver' in window && !reduceMotion
  ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('visible'); revealIO.unobserve(e.target); }
      }
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' })
  : null;
const observeReveal = (el) => (revealIO ? revealIO.observe(el) : el.classList.add('visible'));

// ===========================================================================
// Points forts : visuels faits des sprites du jeu (images générées, animées en CSS)
// ===========================================================================
function spriteImg(canvas, px) {
  const img = new Image();
  img.src = canvas.toDataURL('image/png');
  img.alt = '';
  img.width = px;
  img.height = px;
  img.className = 'sp';
  return img;
}

const VISUALS = {
  powerups: () => ['bomb', 'flame', 'speed', 'remote', 'pass', 'shield'].map((t) => spriteImg(sprites.item(t), 52)),
  heroes: () => [['mage', 84], ['dragon', 112], ['knight', 84]].map(([id, px]) => spriteImg(sprites.player('down', 0, false, id), px)),
  challenges: () => [
    spriteImg(sprites.hazard(1), 60),
    spriteImg(sprites.enemy('boss', 0), 124),
    spriteImg(sprites.teleporter(1, 1), 60),
  ],
};
document.querySelectorAll('[data-visual]').forEach((stage) => stage.append(...VISUALS[stage.dataset.visual]()));

// ===========================================================================
// Carrousel de héros : défilement natif (scroll-snap) + boutons + glisser à la souris
// ===========================================================================
const track = $('hero-track');
const byRarity = [...HEROES].sort((a, b) => RARITY[b.rarity].order - RARITY[a.rarity].order); // légendaires en premier
for (const hero of byRarity) {
  const card = document.createElement('article');
  card.className = `hero-card rarity-${hero.rarity}`;
  card.tabIndex = 0;
  card.dataset.sfx = '';
  const sprite = spriteImg(sprites.player('down', 0, false, hero.id), 112);
  const pill = document.createElement('span');
  pill.className = 'pill';
  pill.textContent = RARITY[hero.rarity].label;
  const name = document.createElement('h3');
  name.textContent = hero.name;
  const blurb = document.createElement('p');
  blurb.textContent = hero.blurb;
  card.append(sprite, pill, name, blurb);
  track.append(card);
}

const prev = $('hc-prev');
const next = $('hc-next');
const scrollStep = () => Math.round(track.clientWidth * 0.8);
prev.addEventListener('click', () => track.scrollBy({ left: -scrollStep(), behavior: reduceMotion ? 'auto' : 'smooth' }));
next.addEventListener('click', () => track.scrollBy({ left: scrollStep(), behavior: reduceMotion ? 'auto' : 'smooth' }));
function updateArrows() {
  prev.disabled = track.scrollLeft < 8;
  next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 8;
}
let arrowFrame = 0;
track.addEventListener('scroll', () => {
  cancelAnimationFrame(arrowFrame);
  arrowFrame = requestAnimationFrame(updateArrows);
}, { passive: true });
window.addEventListener('resize', updateArrows);
updateArrows();

// Glisser à la souris (au doigt, le défilement natif suffit)
let drag = null;
track.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  drag = { x: e.clientX, left: track.scrollLeft, moved: false };
});
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) > 5) {
    drag.moved = true;
    track.classList.add('dragging');
  }
  if (drag.moved) track.scrollLeft = drag.left - dx;
});
window.addEventListener('pointerup', () => {
  drag = null;
  track.classList.remove('dragging');
});

// ===========================================================================
// Hero : lueur, démo automatique du jeu, inclinaison de la borne
// ===========================================================================
const hero = document.querySelector('.hero');
startAmbient({ hero, canvas: $('ambient') });
startDemo({ canvas: $('demo-canvas'), frame: $('cabinet') });
initSound($('sound-toggle'));

// La borne s'incline très légèrement vers la souris (souris uniquement, jamais au toucher)
if (finePointer && !reduceMotion) {
  const cabinet = $('cabinet');
  const bezel = cabinet.querySelector('.bezel');
  cabinet.addEventListener('pointermove', (e) => {
    const r = cabinet.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    bezel.style.setProperty('--ry', `${(px * 5).toFixed(2)}deg`);
    bezel.style.setProperty('--rx', `${(-py * 4).toFixed(2)}deg`);
  });
  cabinet.addEventListener('pointerleave', () => {
    bezel.style.setProperty('--ry', '0deg');
    bezel.style.setProperty('--rx', '0deg');
  });
}

// ---- Parallaxe de l'illustration du hero : décalage lent au défilement (désactivé si mouvement réduit)
const heroArt = document.querySelector('.hero-art');
if (heroArt && !reduceMotion) {
  let pending = false;
  window.addEventListener('scroll', () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const y = window.scrollY;
      if (y < window.innerHeight * 1.3) heroArt.style.setProperty('--py', `${(y * 0.22).toFixed(1)}px`);
    });
  }, { passive: true });
}

// ---- Images de fond lourdes : chargées seulement à l'approche de l'écran (ou après le chargement de la page)
document.querySelectorAll('[data-lazy-bg]').forEach((el) => {
  if (!('IntersectionObserver' in window)) return el.classList.add('bg-ready');
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      el.classList.add('bg-ready');
      io.disconnect();
    }
  }, { rootMargin: '600px 0px' });
  io.observe(el);
});
// Fond de page : après le chargement, pour ne jamais retarder le premier affichage
window.addEventListener('load', () => document.documentElement.classList.add('bg-ready'), { once: true });
if (document.readyState === 'complete') document.documentElement.classList.add('bg-ready');

// ===========================================================================
// Clic sur JOUER : petite explosion, puis le jeu se lance (game.html)
// ===========================================================================
let navigating = false;
document.querySelectorAll('[data-play]').forEach((link) => {
  link.addEventListener('click', (e) => {
    // Ouverture dans un nouvel onglet / clic molette : comportement normal du lien
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (navigating) return;
    navigating = true;
    const go = () => { window.location.href = link.href; };
    playSfx('explode');
    if (reduceMotion) {
      setTimeout(go, 250);
      return;
    }
    const r = link.getBoundingClientRect();
    hero.classList.add('shake');
    burstAt($('fx-burst'), r.left + r.width / 2, r.top + r.height / 2);
    setTimeout(go, 800); // l'explosion continue pendant la navigation
  });
});
// Retour arrière depuis le jeu (cache du navigateur) : on remet la page en état
window.addEventListener('pageshow', () => {
  navigating = false;
  hero.classList.remove('shake');
  $('fx-burst').hidden = true;
});

// Les éléments « reveal » sont observés en dernier (le contenu dynamique existe déjà)
document.querySelectorAll('.reveal').forEach(observeReveal);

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
