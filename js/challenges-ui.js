/**
 * challenges-ui.js — Fenêtre « Challenges » : liste des maps spéciales, règles
 * affichées AVANT le lancement, récompense et meilleur résultat.
 *
 * deps (fournis par main.js) :
 *   modals  : { openModal, closeModal } de profile-ui.js
 *   onStart(id) : lance le challenge choisi
 */
import { MODES, CHALLENGE_IDS } from './challenges.js';
import { MAP_THEMES } from './themes.js';
import * as store from './profile.js';
import { sprites } from '../assets/sprites.js';

const $ = (id) => document.getElementById(id);

/** Dessine l'icône d'un mode (sprite du jeu) dans un canvas 16x16 affiché en pixelisé. */
export function drawModeIcon(canvas, mode) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const { kind, id } = mode.icon;
  const img = kind === 'item' ? sprites.item(id) : kind === 'enemy' ? sprites.enemy(id, 0) : sprites.exit(true, 0);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
}

export function setupChallengesUI({ modals, onStart }) {
  const modal = $('challenges-modal');
  let selected = CHALLENGE_IDS[0];

  function open(id) {
    if (id && MODES[id]) selected = id;
    render();
    modals.openModal(modal);
  }

  function render() {
    const grid = $('challenge-grid');
    grid.replaceChildren();
    CHALLENGE_IDS.forEach((id, i) => {
      const mode = MODES[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `challenge-card${id === selected ? ' selected' : ''}`;
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', String(id === selected));
      card.style.setProperty('--i', i);
      const icon = document.createElement('canvas');
      icon.width = 16;
      icon.height = 16;
      drawModeIcon(icon, mode);
      const text = document.createElement('span');
      text.innerHTML = `<b></b><small></small>`;
      text.querySelector('b').textContent = mode.name;
      text.querySelector('small').textContent = mode.tagline;
      card.append(icon, text);
      card.addEventListener('click', () => {
        selected = id;
        render();
      });
      grid.append(card);
    });
    renderDetail();
  }

  function renderDetail() {
    const mode = MODES[selected];
    drawModeIcon($('cd-icon'), mode);
    $('cd-name').textContent = mode.name;
    $('cd-theme').textContent = `Décor : ${MAP_THEMES[mode.theme].name} · grille ${mode.grid[0]}×${mode.grid[1]}`;
    $('cd-tagline').textContent = mode.tagline;
    $('cd-rules').replaceChildren(
      ...mode.rules.map((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        return li;
      })
    );
    $('cd-reward').textContent = mode.rewardText;
    const profile = store.getCurrent();
    const best = profile && profile.challenges[selected];
    if (!profile) $('cd-best').textContent = 'Connecte-toi pour gagner des pièces et enregistrer tes résultats.';
    else if (!best) $('cd-best').textContent = 'Pas encore tenté.';
    else if (selected === 'survival') $('cd-best').textContent = `Meilleure vague : ${best.best} · parties : ${best.plays}`;
    else $('cd-best').textContent = `Meilleur score : ${best.best} · victoires : ${best.wins} / ${best.plays}`;
  }

  $('cd-start').addEventListener('click', () => {
    modals.closeModal(modal);
    onStart(selected);
  });

  return { open };
}
