/**
 * heroes-ui.js — Fenêtre "Héros & coffres" : collection, choix du héros,
 * achat et ouverture des coffres (avec animation).
 *
 * deps (fournis par main.js) :
 *   modals  : { openModal, closeModal } de profile-ui.js
 *   onSession(profile) : appelé quand le profil change (pièces, héros équipé)
 *   openLogin()        : proposer la connexion si personne n'est connecté
 */
import { PALETTE } from './constants.js';
import { HEROES, HEROES_BY_ID, RARITY, rarityColor, CHESTS, DUPLICATE_REFUND, COIN_RULES } from './heroes.js';
import * as store from './profile.js';
import { openChest } from './chests.js';
import { playChestAnimation } from './chest-anim.js';
import { sprites } from '../assets/sprites.js';

const $ = (id) => document.getElementById(id);

/** Dessine le sprite d'un héros dans un canvas (pixelisé). */
export function drawHeroSprite(canvas, heroId, locked = false) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(sprites.player('down', 0, false, heroId), 0, 0, canvas.width, canvas.height);
  if (locked) canvas.classList.add('locked-art');
}

/** Libellé des stats d'un héros (pour les cartes). */
export function heroStatsList(hero) {
  const s = hero.stats;
  return [
    ['Bombes', s.bombs],
    ['Portée', s.range],
    ['Vitesse', `x${s.speed.toFixed(2)}`],
    ['PV', s.hp],
  ];
}

export function setupHeroesUI({ modals, onSession, openLogin }) {
  const modal = $('heroes-modal');
  let anim = null;
  let busy = false; // une ouverture de coffre est en cours

  // ------------------------------------------------------------------ ouverture
  function openHeroes(tab = 'collection') {
    if (!store.getCurrent()) return openLogin();
    render();
    selectTab(tab);
    modals.openModal(modal);
  }

  function selectTab(name) {
    const isCollection = name === 'collection';
    $('tab-collection').setAttribute('aria-selected', String(isCollection));
    $('tab-chests').setAttribute('aria-selected', String(!isCollection));
    $('pane-collection').hidden = !isCollection;
    $('pane-chests').hidden = isCollection;
  }
  $('tab-collection').addEventListener('click', () => !busy && selectTab('collection'));
  $('tab-chests').addEventListener('click', () => !busy && selectTab('chests'));

  // ----------------------------------------------------------------- affichage
  function render() {
    const profile = store.getCurrent();
    if (!profile) return;
    $('hm-coins').textContent = profile.coins.toLocaleString('fr-FR');
    $('hm-count').textContent = `${profile.heroes.length}/${HEROES.length} héros`;
    renderCollection(profile);
    renderChests(profile);
  }

  function renderCollection(profile) {
    const grid = $('hero-grid');
    grid.replaceChildren();
    const sorted = [...HEROES].sort((a, b) => RARITY[a.rarity].order - RARITY[b.rarity].order);
    sorted.forEach((hero, i) => {
      const owned = profile.heroes.includes(hero.id);
      const equipped = profile.hero === hero.id;
      const card = document.createElement('article');
      card.className = `hero-card rarity-${hero.rarity}${owned ? ' owned' : ' locked'}${equipped ? ' equipped' : ''}`;
      card.style.setProperty('--rc', rarityColor(hero.rarity));
      card.style.setProperty('--i', i);

      const art = document.createElement('canvas');
      art.width = 64;
      art.height = 64;
      art.className = 'hero-art';
      drawHeroSprite(art, hero.id, !owned);

      const name = document.createElement('h3');
      name.textContent = owned ? hero.name : '???';
      const tag = document.createElement('span');
      tag.className = 'rarity-tag';
      tag.textContent = RARITY[hero.rarity].label;

      const list = document.createElement('ul');
      list.className = 'hero-stats';
      for (const [label, value] of heroStatsList(hero)) {
        const li = document.createElement('li');
        li.innerHTML = `<span>${label}</span><b>${owned ? value : '?'}</b>`;
        list.append(li);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn small';
      if (!owned) {
        btn.textContent = 'VERROUILLÉ';
        btn.disabled = true;
      } else if (equipped) {
        btn.textContent = 'ÉQUIPÉ';
        btn.disabled = true;
      } else {
        btn.textContent = 'CHOISIR';
        btn.addEventListener('click', () => {
          const updated = store.setHero(hero.id);
          onSession(updated);
          render();
        });
      }
      card.append(art, name, tag, list, btn);
      if (owned) card.title = hero.blurb;
      grid.append(card);
    });
  }

  function renderChests(profile) {
    const grid = $('chest-grid');
    grid.replaceChildren();
    for (const [type, chest] of Object.entries(CHESTS)) {
      const card = document.createElement('article');
      card.className = `chest-card chest-${type}`;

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
      price.innerHTML = `<canvas width="16" height="16" class="coin-ico"></canvas><b>${chest.price}</b>`;
      price.querySelector('canvas').getContext('2d').drawImage(sprites.coin(), 0, 0);

      const odds = document.createElement('ul');
      odds.className = 'odds';
      for (const [rarity, weight] of Object.entries(chest.odds)) {
        const total = Object.values(chest.odds).reduce((a, b) => a + b, 0);
        const li = document.createElement('li');
        li.style.setProperty('--rc', rarityColor(rarity));
        li.innerHTML = `<span>${RARITY[rarity].label}</span><b>${Math.round((weight / total) * 100)} %</b>`;
        if (weight === 0) li.classList.add('zero');
        odds.append(li);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn primary';
      const missing = chest.price - profile.coins;
      btn.textContent = missing > 0 ? `IL MANQUE ${missing}` : 'OUVRIR';
      btn.disabled = missing > 0;
      btn.addEventListener('click', () => startOpening(type));
      card.append(art, name, price, odds, btn);
      grid.append(card);
    }
    $('chest-hint').textContent =
      `Gagne des pièces en jouant : 1 pièce / ${COIN_RULES.perScore} points, ${COIN_RULES.perKill} par ennemi tué, ${COIN_RULES.perLevel} par niveau terminé. ` +
      `Un doublon est converti en pièces. Aucun argent réel.`;
  }

  // ------------------------------------------------------- ouverture d'un coffre
  async function startOpening(type) {
    if (busy) return;
    const res = openChest(type); // le résultat est déjà enregistré ici
    if (!res.ok) {
      $('chest-hint').textContent = res.error;
      return;
    }
    busy = true;
    onSession(res.profile); // met à jour pièces / menu
    $('hm-coins').textContent = res.profile.coins.toLocaleString('fr-FR');

    const stage = $('chest-stage');
    const result = $('chest-result');
    const done = $('chest-done');
    result.replaceChildren();
    done.hidden = true;
    $('pane-chests').hidden = true;
    $('pane-collection').hidden = true;
    stage.hidden = false;
    stage.style.setProperty('--rc', rarityColor(res.hero.rarity));

    anim = playChestAnimation($('chest-canvas'), { type, hero: res.hero });
    await anim.done;

    // Résultat affiché une fois l'animation terminée
    const hero = res.hero;
    const title = document.createElement('p');
    title.className = `reveal-rarity rarity-${hero.rarity}`;
    title.textContent = RARITY[hero.rarity].label.toUpperCase();
    const name = document.createElement('h3');
    name.textContent = hero.name;
    const stats = document.createElement('p');
    stats.className = 'reveal-stats';
    stats.textContent = heroStatsList(hero).map(([l, v]) => `${l} ${v}`).join(' · ');
    const msg = document.createElement('p');
    msg.className = res.duplicate ? 'reveal-dup' : 'reveal-new';
    msg.textContent = res.duplicate
      ? `Déjà possédé : converti en +${res.refund} pièces`
      : 'NOUVEAU HÉROS DÉBLOQUÉ !';
    result.append(title, name, stats, msg);
    done.hidden = false;
    done.focus();
  }

  $('chest-done').addEventListener('click', () => {
    anim?.stop();
    anim = null;
    busy = false;
    $('chest-stage').hidden = true;
    render();
    selectTab('collection');
  });

  // Fermer la fenêtre pendant l'animation : on nettoie, le héros est déjà gagné
  new MutationObserver(() => {
    if (modal.hidden && busy) {
      anim?.stop();
      anim = null;
      busy = false;
      $('chest-stage').hidden = true;
    }
  }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });

  $('hm-coin-ico').getContext('2d').drawImage(sprites.coin(), 0, 0);

  return { openHeroes, render };
}
