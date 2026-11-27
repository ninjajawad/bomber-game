/**
 * missions-ui.js — Fenêtre « Missions » : campagne (dans l'ordre) et défis du jour,
 * barres de progression, récompenses et bouton RÉCLAMER.
 *
 * deps (fournis par main.js) :
 *   modals     : { openModal, closeModal } de profile-ui.js
 *   openLogin  : proposer la connexion si personne n'est connecté
 *   onClaimed(res, mission) : appelé après une réclamation réussie
 */
import { HEROES_BY_ID, RARITY, rarityColor } from './heroes.js';
import { secondsUntilReset } from './missions-data.js';
import { missions } from './missions.js';
import * as store from './profile.js';
import { sprites } from '../assets/sprites.js';

const $ = (id) => document.getElementById(id);

export function setupMissionsUI({ modals, openLogin, onClaimed }) {
  const modal = $('missions-modal');
  let tab = 'campaign';
  let timer = null;

  $('mm-coin-ico').getContext('2d').drawImage(sprites.coin(), 0, 0);

  function open() {
    if (!store.getCurrent()) return openLogin();
    render();
    modals.openModal(modal);
    clearInterval(timer);
    timer = setInterval(() => {
      if (modal.hidden) clearInterval(timer);
      else updateLead();
    }, 1000);
  }

  function selectTab(name) {
    tab = name;
    render();
  }
  $('mtab-campaign').addEventListener('click', () => selectTab('campaign'));
  $('mtab-daily').addEventListener('click', () => selectTab('daily'));

  function updateLead() {
    if (tab === 'campaign') {
      $('mm-lead').textContent = 'Missions à faire dans l’ordre : la suivante se débloque quand la précédente est terminée.';
    } else {
      const s = secondsUntilReset();
      const pad = (n) => String(n).padStart(2, '0');
      $('mm-lead').textContent = `3 défis par jour, renouvelés à minuit (dans ${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}).`;
    }
  }

  function rewardChips(m) {
    const wrap = document.createElement('div');
    wrap.className = 'reward-chips';
    if (m.reward.coins) {
      const chip = document.createElement('span');
      chip.className = 'chip-reward';
      const ico = document.createElement('canvas');
      ico.width = 16;
      ico.height = 16;
      ico.getContext('2d').drawImage(sprites.coin(), 0, 0);
      chip.append(ico, document.createTextNode(`+${m.reward.coins}`));
      wrap.append(chip);
    }
    if (m.reward.hero) {
      const hero = HEROES_BY_ID[m.reward.hero];
      const chip = document.createElement('span');
      chip.className = 'chip-reward';
      chip.style.setProperty('--rc', rarityColor(hero.rarity));
      const ico = document.createElement('canvas');
      ico.width = 24;
      ico.height = 24;
      const g = ico.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(sprites.player('down', 0, false, hero.id), 0, 0, 24, 24);
      chip.append(ico, document.createTextNode(`${hero.name} (${RARITY[hero.rarity].label})`));
      wrap.append(chip);
    }
    return wrap;
  }

  function render() {
    const profile = store.getCurrent();
    $('mm-coins').textContent = (profile ? profile.coins : 0).toLocaleString('fr-FR');
    $('mtab-campaign').setAttribute('aria-selected', String(tab === 'campaign'));
    $('mtab-daily').setAttribute('aria-selected', String(tab === 'daily'));
    updateLead();

    const list = $('mission-list');
    list.replaceChildren();
    missions.list(tab).forEach(({ mission: m, progress, claimed, complete, locked }, i) => {
      const card = document.createElement('article');
      card.className = `mission-card${locked ? ' locked' : ''}${complete ? ' complete' : ''}${claimed ? ' claimed' : ''}`;
      card.style.setProperty('--i', i);

      const num = document.createElement('div');
      num.className = 'mission-num';
      num.textContent = tab === 'campaign' ? String(i + 1) : '★';

      const body = document.createElement('div');
      body.className = 'mission-body';
      const title = document.createElement('h3');
      title.textContent = m.title;
      const desc = document.createElement('p');
      desc.textContent = locked ? 'Termine la mission précédente pour la débloquer.' : m.desc;
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(m.goal));
      bar.setAttribute('aria-valuenow', String(progress));
      const fill = document.createElement('i');
      fill.style.width = `${Math.round((Math.min(progress, m.goal) / m.goal) * 100)}%`;
      bar.append(fill);
      const count = document.createElement('span');
      count.className = 'bar-count';
      count.textContent = `${Math.min(progress, m.goal)} / ${m.goal}`;
      body.append(title, desc, bar, count);

      const side = document.createElement('div');
      side.className = 'mission-side';
      side.append(rewardChips(m));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn small' + (complete && !claimed ? ' primary' : '');
      if (claimed) {
        btn.textContent = 'RÉCLAMÉE';
        btn.disabled = true;
      } else if (complete) {
        btn.textContent = 'RÉCLAMER';
        btn.addEventListener('click', () => {
          const res = missions.claim(m.id);
          if (res.ok) onClaimed(res, m);
          render();
        });
      } else {
        btn.textContent = locked ? 'VERROUILLÉE' : 'EN COURS';
        btn.disabled = true;
      }
      side.append(btn);
      card.append(num, body, side);
      list.append(card);
    });
  }

  // Badge « récompenses à réclamer » sur le bouton du menu
  function refreshBadge() {
    const n = store.getCurrent() ? missions.claimable() : 0;
    const badge = $('mission-badge');
    badge.hidden = n === 0;
    badge.textContent = String(n);
  }

  missions.onChange = () => {
    refreshBadge();
    if (!modal.hidden) render();
  };

  return { open, refreshBadge, render };
}
