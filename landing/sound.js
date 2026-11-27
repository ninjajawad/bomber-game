/**
 * sound.js — Ambiance sonore de la landing page, entièrement générée par code
 * (Web Audio API, via js/audio.js comme dans le jeu) : musique d'ambiance douce
 * en boucle + petits sons au survol et au clic des boutons.
 *
 * Règle des navigateurs : aucun son avant la première interaction de l'utilisateur.
 * Le bouton 🔊/🔇 coupe ou réactive le son ; son choix est mémorisé (localStorage).
 */
import { audio } from '../js/audio.js';

const KEY = 'bomber-landing.sound';
const VOLUME = 45; // volume global discret
const HOVER_TARGETS = '.btn, .card, .hero-card, .chest-card, .sound-toggle, .scroll-cue';

let enabled = true;
let unlocked = false;
let button = null;

try {
  enabled = localStorage.getItem(KEY) !== '0';
} catch {
  /* stockage indisponible : son activé par défaut */
}

function save() {
  try {
    localStorage.setItem(KEY, enabled ? '1' : '0');
  } catch {
    /* sans importance */
  }
}

function render() {
  if (!button) return;
  button.textContent = enabled ? '🔊' : '🔇';
  button.setAttribute('aria-pressed', String(enabled));
  button.title = enabled ? 'Son activé — cliquer pour couper' : 'Son coupé — cliquer pour activer';
  button.setAttribute('aria-label', button.title);
}

/** Applique l'état courant : musique en boucle si le son est activé et débloqué. */
function apply() {
  audio.configure({ sound: enabled, music: enabled, volume: VOLUME });
  if (enabled && unlocked) audio.startMusic();
  else audio.stopMusic();
}

/** Débloque l'audio (doit être appelé depuis un geste de l'utilisateur). */
function unlock() {
  unlocked = true;
  audio.unlock();
  apply();
}

/** Joue un effet si le son est activé. L'effet attend que l'audio soit réellement autorisé. */
export function playSfx(name) {
  if (!enabled || !unlocked) return;
  const ready = audio.unlock();
  (ready && ready.then ? ready : Promise.resolve()).then(() => audio.play(name));
}

export function initSound(toggleButton) {
  button = toggleButton;
  audio.setMusicStyle('ambient');
  render();

  // Premier geste de l'utilisateur : le son peut démarrer (sauf si c'est le clic sur le bouton son lui-même)
  const first = (e) => {
    if (e.target instanceof Node && button.contains(e.target)) return;
    if (!unlocked) unlock();
  };
  window.addEventListener('pointerdown', first, { capture: true });
  window.addEventListener('keydown', first, { capture: true });

  button.addEventListener('click', () => {
    enabled = !enabled;
    save();
    render();
    if (enabled) {
      unlock();
      playSfx('click');
    } else {
      apply();
    }
  });

  // Survol : petit « tick » (souris uniquement, une fois par élément)
  let hovered = null;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const target = e.target instanceof Element ? e.target.closest(HOVER_TARGETS) : null;
    if (target && target !== hovered) {
      hovered = target;
      playSfx('hover');
    }
  });
  document.addEventListener('pointerout', (e) => {
    if (hovered && !(e.relatedTarget instanceof Node && hovered.contains(e.relatedTarget))) hovered = null;
  });
  // Clic
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (el && el.closest('.btn, .scroll-cue') && !el.closest('[data-play]')) playSfx('click');
  });
}
