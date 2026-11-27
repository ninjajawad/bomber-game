/**
 * main.js — Point d'entrée : branche le jeu, le HUD, les écrans et la boucle
 * requestAnimationFrame (delta time).
 */
import { PALETTE, BASE_PALETTE, THEMES, STATE, CFG, WIDTH, HEIGHT } from './constants.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { render } from './render.js';
import { POWERUP_INFO } from './powerup.js';
import { loadScores, saveScore, qualifies, lastName } from './score.js';
import { sprites } from '../assets/sprites.js';
import { audio } from './audio.js';
import * as store from './profile.js';
import { setupProfileUI } from './profile-ui.js';
import { setupHeroesUI, drawHeroSprite, heroStatsList } from './heroes-ui.js';
import { HEROES, HEROES_BY_ID, RARITY, rarityColor, coinsForRun } from './heroes.js';
import { cloud } from './cloud.js';
import { missions } from './missions.js';
import { setupMissionsUI } from './missions-ui.js';
import { setupChallengesUI } from './challenges-ui.js';
import { MODES } from './challenges.js';
import { setMapTheme } from './mapstyle.js';

// --- Palette JS -> variables CSS (une seule source de couleurs) ---------------
function applyPalette() {
  for (const [name, value] of Object.entries(PALETTE)) {
    document.documentElement.style.setProperty(`--${name}`, value);
  }
}

/** Applique un thème : palette de base + surcharges, sprites redessinés. */
function applyTheme(name) {
  Object.assign(PALETTE, BASE_PALETTE, (THEMES[name] || THEMES.dark).overrides);
  setMapTheme(); // réapplique le décor de la map courante (le thème d'interface a pu écraser le sol)
  applyPalette();
}
applyPalette();

const $ = (id) => document.getElementById(id);
const canvas = $('game');
canvas.width = WIDTH;
canvas.height = HEIGHT;
const ctx = canvas.getContext('2d');

const input = new Input();
const game = new Game(input);

// La grille peut changer de taille (labyrinthe 21×17) : le canvas et le ratio d'affichage suivent.
game.onGridChange = () => {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  document.documentElement.style.setProperty('--ratio', (WIDTH / HEIGHT).toFixed(4));
};
// Les événements du jeu alimentent le suivi des missions
game.onMission = (evt, payload) => missions.record(evt, payload);

// --- Partie : enregistrement des statistiques du profil ---------------------
let runRecorded = false;
let lastRunCoins = 0; // pièces gagnées lors de la dernière partie enregistrée
let activeProfile = null; // profil connecté (mis en cache pour le HUD)

let lastBonus = 0; // pièces bonus du dernier challenge

function startGame() {
  runRecorded = false;
  lastRunCoins = 0;
  lastBonus = 0;
  missions.newRun();
  game.startNewGame();
}

/** Lance un challenge (voir challenges.js). */
function startChallenge(id) {
  runRecorded = false;
  lastRunCoins = 0;
  lastBonus = 0;
  missions.newRun();
  game.startChallenge(id);
}

/** Ajoute la partie aux stats du joueur connecté (une seule fois par partie). */
function recordRun(force = false) {
  if (runRecorded) return;
  if (!store.getCurrent()) return;
  if (!force && game.score <= 0 && !game.result) return;
  runRecorded = true;
  const r = game.result; // renseigné seulement quand la partie est réellement terminée
  const res = store.recordGame({ score: game.score, level: game.level, kills: game.kills, levelsCleared: game.levelsCleared });
  lastRunCoins = res ? res.coins : 0;
  if (r && r.challenge) {
    // Challenge : pièces bonus selon le résultat + meilleur résultat mémorisé
    lastBonus = r.bonus;
    store.mutateCurrent((p) => {
      p.coins += r.bonus;
      p.stats.coinsEarned += r.bonus;
    });
    store.recordChallenge(r.id, { won: r.won, score: r.score, waves: r.waves });
  }
  missions.record('run', { score: game.score, mode: game.mode.id }); // « Joue 3 parties », « Marque 800 points »...
  missions.flush(true);
  activeProfile = store.getCurrent();
  profileUI.refreshAccountUI(activeProfile);
}

// Effets sonores déclenchés par le jeu
game.onEvent = (name) => audio.play(name);
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => audio.unlock());

// --- Écrans ----------------------------------------------------------------
const screens = {
  menu: $('ov-menu'),
  howto: $('ov-howto'),
  scores: $('ov-scores'),
  pause: $('ov-pause'),
  gameover: $('ov-gameover'),
  result: $('ov-result'),
};
let currentScreen = 'menu';

function showScreen(name) {
  currentScreen = name;
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  if (name === 'gameover') {
    const nameInput = $('name-input');
    nameInput.value = lastName();
    setTimeout(() => nameInput.focus(), 60);
  }
}

function hideScreens() {
  currentScreen = null;
  for (const el of Object.values(screens)) el.hidden = true;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

game.onStateChange = (state) => {
  $('hud').hidden = state === STATE.MENU;
  if (state === STATE.PLAYING || state === STATE.INTRO) audio.startMusic();
  else audio.stopMusic();
  switch (state) {
    case STATE.MENU:
      showScreen('menu');
      setTimeout(pullRemote, 300);
      break;
    case STATE.PAUSE:
      showScreen('pause');
      break;
    case STATE.GAME_OVER: {
      if (game.result && game.result.challenge) {
        finishChallengeRun();
        break;
      }
      audio.play('gameover');
      $('go-score').textContent = game.score;
      $('go-level').textContent = `Niveau atteint : ${game.level} · connecte-toi pour gagner des pièces`;
      const player = store.getCurrent();
      recordRun(true); // statistiques du profil
      if (game.score <= 0) {
        game.backToMenu();
      } else if (player) {
        finishLoggedRun(player);
      } else {
        showScreen('gameover');
      }
      break;
    }
    default:
      hideScreens();
  }
};

// --- Légende des power-ups (écran d'aide) -----------------------------------
const legend = $('powerup-legend');
for (const [type, info] of Object.entries(POWERUP_INFO)) {
  const li = document.createElement('li');
  const img = document.createElement('img');
  img.src = sprites.url(sprites.item(type));
  img.alt = '';
  const text = document.createElement('div');
  text.innerHTML = `<b>${info.label}</b><em>${info.desc}</em>`;
  li.append(img, text);
  legend.append(li);
}

// --- Icônes du HUD ----------------------------------------------------------
for (const type of ['bomb', 'flame', 'speed', 'remote', 'pass', 'shield']) {
  $(`ico-${type}`).src = sprites.url(sprites.item(type));
}
const heartFull = sprites.url(sprites.heart(true));
const heartEmpty = sprites.url(sprites.heart(false));

// --- Toast (petits messages) -------------------------------------------------
let toastTimer = null;
function toast(message, kind = 'info') {
  const el = $('toast');
  el.textContent = message;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 5000);
}

// --- Indicateur de connexion Supabase -----------------------------------------
function renderNetStatus(status, error) {
  const el = $('net-status');
  el.dataset.state = status;
  el.textContent =
    status === 'online' ? 'En ligne' : status === 'offline' ? 'Hors-ligne (sauvegarde locale)' : 'Connexion…';
  el.title = status === 'offline' && error ? `${error} — clic : réessayer` : 'État de la connexion à Supabase (clic : retester)';
}
cloud.onStatus(renderNetStatus);
renderNetStatus(cloud.status, '');
$('net-status').addEventListener('click', () => cloud.ping().then(pullRemote));

/** Fin de partie d'un joueur connecté : score envoyé à Supabase, puis classement en ligne. */
async function finishLoggedRun(player) {
  const coinsNote = lastRunCoins ? `  +${lastRunCoins} pièces gagnées !` : '';
  const localRank = qualifies(game.score) ? saveScore(player.pseudo, game.score, game.level) : -1; // copie de secours
  showLeaderboard({ loading: true });
  const res = await cloud.pushScore({ score: game.score, level: game.level, duration: game.runTime });
  showLeaderboard({
    id: res.ok ? res.id : null,
    localRank,
    fromGame: true,
    extra: coinsNote + (res.ok ? '' : `  Score non envoyé en ligne : ${res.error}`),
  });
}

/** Fin d'un challenge : enregistrement, score en ligne (table scores, mode = id), écran de résultat. */
function finishChallengeRun() {
  const r = game.result;
  const player = store.getCurrent();
  audio.play(r.won ? 'clear' : 'gameover');
  recordRun(true);
  if (player && r.score > 0) cloud.pushScore({ score: r.score, level: r.level, duration: r.time, mode: r.id });
  showResult(r, !!player);
}

function showResult(r, logged) {
  const mode = MODES[r.id];
  const mmss = `${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}`;
  $('rs-title').textContent = r.won ? 'DÉFI RÉUSSI !' : r.id === 'survival' ? 'FIN DE LA SURVIE' : 'DÉFI ÉCHOUÉ';
  $('rs-title').className = r.won ? '' : 'danger';
  $('rs-sub').textContent = mode.name;
  const lines = [['Score', r.score], ['Ennemis tués', r.kills], ['Temps', mmss]];
  if (r.id === 'survival') lines.splice(1, 0, ['Vague atteinte', r.waves]);
  $('rs-stats').replaceChildren(
    ...lines.map(([label, value]) => {
      const li = document.createElement('li');
      li.innerHTML = '<span></span><b></b>';
      li.firstChild.textContent = label;
      li.lastChild.textContent = value;
      return li;
    })
  );
  $('rs-coins').textContent = logged
    ? `+${lastRunCoins + lastBonus} pièces${lastBonus ? ` (dont ${lastBonus} de bonus défi)` : ''}`
    : 'Connecte-toi pour gagner des pièces et enregistrer tes résultats.';
  showScreen('result');
}

$('rs-replay').addEventListener('click', () => game.result && startChallenge(game.result.id));
$('rs-challenges').addEventListener('click', () => {
  game.backToMenu();
  challengesUI.open();
});
$('rs-menu').addEventListener('click', () => game.backToMenu());

// --- Classement ------------------------------------------------------------
let leaderboardToken = 0;

/**
 * Affiche le top 10 EN LIGNE (Supabase). Si la base est injoignable, on affiche
 * le classement local à la place, avec un message.
 * options : { id: score à surligner (en ligne), localRank, fromGame, guest, extra, loading }
 */
async function showLeaderboard({ id = null, localRank = -1, fromGame = false, guest = false, extra = '', loading = false } = {}) {
  const token = ++leaderboardToken;
  const list = $('score-list');
  $('btn-scores-replay').hidden = !fromGame && !loading;
  $('score-note').textContent = '';
  if (loading) {
    list.replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: 'Envoi du score…' }));
    showScreen('scores');
    return;
  }
  list.replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: 'Chargement du classement…' }));
  showScreen('scores');

  const res = await cloud.fetchLeaderboard(10);
  if (token !== leaderboardToken) return; // un affichage plus récent a pris la place
  const online = res.ok;
  const rows = online ? res.rows : loadScores();
  $('score-title').textContent = online ? 'TOP 10 EN LIGNE' : 'TOP 10 LOCAL';
  list.replaceChildren();
  if (!rows.length) {
    list.append(Object.assign(document.createElement('li'), { className: 'empty', textContent: 'Aucun score pour le moment' }));
  }
  let rank = -1;
  rows.forEach((entry, i) => {
    const li = document.createElement('li');
    if (online ? id !== null && entry.id === id : i === localRank) {
      li.className = 'mine';
      rank = i;
    }
    const name = Object.assign(document.createElement('span'), { textContent: entry.name }); // textContent : pas d'injection HTML
    const lvl = Object.assign(document.createElement('span'), { className: 'lvl', textContent: `Niv.${entry.level}` });
    const pts = Object.assign(document.createElement('span'), { className: 'pts', textContent: entry.score });
    li.append(name, lvl, pts);
    list.append(li);
  });

  let note = '';
  if (guest) note = 'Score gardé en local. Connecte-toi pour apparaître dans le classement en ligne.';
  else if (rank >= 0) note = `Bravo ! Tu es n°${rank + 1} du classement.`;
  else if (fromGame) note = 'Pas dans le top 10 cette fois…';
  if (!online) note += `  Classement en ligne indisponible : ${res.error}`;
  $('score-note').textContent = note + extra;
}

// --- Boutons ----------------------------------------------------------------
$('btn-play').addEventListener('click', startGame);
$('btn-howto').addEventListener('click', () => showScreen('howto'));
$('btn-scores').addEventListener('click', () => showLeaderboard());
$('btn-scores-replay').addEventListener('click', startGame);
$('btn-resume').addEventListener('click', () => game.togglePause());
$('btn-quit').addEventListener('click', () => {
  recordRun();
  game.backToMenu();
});
document.querySelectorAll('[data-close]').forEach((btn) =>
  btn.addEventListener('click', () => {
    if (game.state === STATE.GAME_OVER) game.backToMenu();
    else showScreen('menu');
  })
);

$('name-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const rank = qualifies(game.score) ? saveScore($('name-input').value, game.score, game.level) : -1;
  showLeaderboard({ localRank: rank, fromGame: true, guest: true });
});
$('btn-skip').addEventListener('click', () => showLeaderboard({ fromGame: true, guest: true }));

// Entrée = action principale de l'écran affiché
function confirmAction() {
  if (currentScreen === 'menu') startGame();
  else if (currentScreen === 'pause') game.togglePause();
  else if (currentScreen === 'result') startChallenge(game.result.id);
  else if (currentScreen === 'scores') {
    if (game.state === STATE.GAME_OVER) startGame();
    else showScreen('menu');
  } else if (currentScreen === 'howto') showScreen('menu');
}

// --- HUD --------------------------------------------------------------------
const hud = {
  lives: $('hud-lives'), level: $('hud-level'), score: $('hud-score'), time: $('hud-time'),
  goalLabel: $('hud-goal-label'), goal: $('hud-goal'),
  bombs: $('hud-bombs'), range: $('hud-range'), speed: $('hud-speed'), shield: $('hud-shield'),
  remote: $('chip-remote'), pass: $('chip-pass'), shieldChip: $('chip-shield'),
  hp: $('hud-hp'), coinsChip: $('chip-coins'), coins: $('hud-coins'),
};
$('ico-coin').src = sprites.url(sprites.coin());
let hudCache = {};

function setText(el, key, value) {
  if (hudCache[key] === value) return;
  hudCache[key] = value;
  el.textContent = value;
}

function updateHud() {
  const p = game.player;
  // Vies (cœurs pleins / vides)
  const livesKey = `${game.lives}/${game.maxLives}`;
  if (hudCache.lives !== livesKey) {
    hudCache.lives = livesKey;
    hud.lives.replaceChildren();
    for (let i = 0; i < Math.max(game.maxLives, game.lives); i++) {
      const img = document.createElement('img');
      img.src = i < game.lives ? heartFull : heartEmpty;
      img.alt = '';
      hud.lives.append(img);
    }
  }
  setText(hud.level, 'level', game.level);
  setText(hud.score, 'score', game.score);

  const t = Math.max(0, Math.ceil(game.displayTime)); // compte à rebours (ou temps tenu en survie)
  setText(hud.time, 'time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
  hud.time.classList.toggle('low', game.countsDown && t <= 30);

  const alive = game.enemiesAlive;
  const custom = game.rules.hud(game); // objectif propre au mode (vague, boss...)
  if (custom) {
    setText(hud.goalLabel, 'goalLabel', custom.label);
    setText(hud.goal, 'goal', custom.text);
    hud.goal.classList.remove('hot');
  } else if (alive > 0) {
    setText(hud.goalLabel, 'goalLabel', 'ENNEMIS');
    setText(hud.goal, 'goal', alive);
    hud.goal.classList.remove('hot');
  } else {
    setText(hud.goalLabel, 'goalLabel', 'OBJECTIF');
    setText(hud.goal, 'goal', game.map.exit.revealed ? 'VA A LA SORTIE !' : 'TROUVE LA SORTIE');
    hud.goal.classList.add('hot');
  }

  setText(hud.bombs, 'bombs', p.maxBombs);
  setText(hud.range, 'range', p.range);
  setText(hud.speed, 'speed', `x${(p.speed / CFG.playerSpeed).toFixed(1)}`);
  hud.remote.classList.toggle('on', p.remote);
  hud.pass.classList.toggle('on', p.passBombs);
  hud.shieldChip.classList.toggle('on', p.shield > 0);
  setText(hud.shield, 'shield', p.shield > 0 ? `${Math.ceil(p.shield)}s` : '');

  // Points de vie du héros (pastilles pleines / vides)
  const hpKey = `${p.hp}/${p.maxHp}`;
  if (hudCache.hp !== hpKey) {
    hudCache.hp = hpKey;
    hud.hp.replaceChildren(
      ...Array.from({ length: p.maxHp }, (_, i) => {
        const pip = document.createElement('i');
        pip.className = i < p.hp ? 'pip full' : 'pip';
        return pip;
      })
    );
  }

  // Pièces gagnées pendant la partie (joueur connecté uniquement)
  hud.coinsChip.hidden = !activeProfile;
  if (activeProfile) {
    setText(hud.coins, 'coins', `+${coinsForRun({ score: game.score, kills: game.kills, levelsCleared: game.levelsCleared })}`);
  }
}

// --- Contrôles tactiles -----------------------------------------------------
function setupTouch() {
  const touch = $('touch');
  const enable = () => {
    touch.hidden = false;
    document.body.classList.add('touch-on');
  };
  if (window.matchMedia('(pointer: coarse)').matches) enable();
  window.addEventListener('touchstart', enable, { once: true, passive: true });

  touch.querySelectorAll('button').forEach((btn) => {
    const act = btn.dataset.act;
    const down = (e) => {
      e.preventDefault();
      btn.classList.add('down');
      input.press(act);
    };
    const up = (e) => {
      e.preventDefault();
      btn.classList.remove('down');
      input.release(act);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
setupTouch();

// Pause automatique quand l'onglet perd le focus
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === STATE.PLAYING) game.togglePause();
});

// --- Boucle principale (requestAnimationFrame + delta time) -----------------
let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;

  if (input.consume('confirm') && game.state !== STATE.PLAYING && currentScreen !== 'gameover') confirmAction();
  game.update(dt);
  render(game, ctx);
  if (game.state !== STATE.MENU) updateHud();
  requestAnimationFrame(frame);
}

// --- Compte joueur : connexion, profil, application des préférences -----------
const profileUI = setupProfileUI({
  login: (pseudo, email) => cloud.login(pseudo, email), // Supabase, avec repli local si hors-ligne
  onSession: (profile, info = {}) => {
    applyProfile(profile);
    if (info.created && !info.offline) toast('Profil créé et enregistré en ligne.', 'good');
    else if (info.offline) toast(`Mode hors-ligne — ${info.notice || 'Supabase injoignable.'} Tes données seront envoyées plus tard.`, 'warn');
  },
  // Ouvrir le profil en pleine partie met le jeu en pause
  onOpenProfile: () => {
    if (game.state === STATE.PLAYING) game.togglePause();
  },
});

/** Applique le profil (ou les réglages par défaut si personne n'est connecté). */
function applyProfile(profile) {
  const settings = profile ? profile.settings : store.defaultSettings();
  input.setScheme(settings.keys);
  audio.configure(settings);
  game.difficulty = settings.difficulty; // pris en compte à la prochaine partie
  applyTheme(settings.theme);
  game.player.name = profile ? profile.pseudo : '';
  const heroId = profile ? profile.hero : 'recruit';
  if (game.player.skin !== heroId) game.player.setHero(heroId); // stats du héros pour la prochaine partie
  activeProfile = profile;
  profileUI.refreshAccountUI(profile);
  refreshHeroPicker(profile);
  missions.bind(profile); // missions du joueur connecté (ou aucune pour un invité)
  missionsUI.refreshBadge();
}

// --- Héros : sélecteur du menu et fenêtre "Héros & coffres" -------------------
const heroesUI = setupHeroesUI({
  modals: profileUI,
  onSession: applyProfile,
  openLogin: () => profileUI.openLogin(),
});
$('btn-heroes').addEventListener('click', () => heroesUI.openHeroes());

// --- Missions et challenges ---------------------------------------------------
const missionsUI = setupMissionsUI({
  modals: profileUI,
  openLogin: () => profileUI.openLogin(),
  onClaimed: (res, mission) => {
    applyProfile(store.getCurrent()); // pièces / héros reçus
    const reward = [res.coins ? `+${res.coins} pièces` : '', res.hero ? `héros ${HEROES_BY_ID[res.hero].name} débloqué !` : '']
      .filter(Boolean)
      .join(' · ');
    toast(`Récompense réclamée : ${mission.title}${reward ? ` — ${reward}` : ''}`, 'good');
    audio.play('pickup');
  },
});
missions.onComplete = (mission) => {
  toast(`Mission accomplie : ${mission.title} — réclame ta récompense dans MISSIONS.`, 'good');
  audio.play('clear');
};
$('btn-missions').addEventListener('click', () => missionsUI.open());

const challengesUI = setupChallengesUI({ modals: profileUI, onStart: startChallenge });
$('btn-challenges').addEventListener('click', () => challengesUI.open());
$('hp-card').addEventListener('click', () => heroesUI.openHeroes());

/** Affiche le héros équipé dans le menu, avec flèches pour changer avant de jouer. */
function refreshHeroPicker(profile) {
  const box = $('hero-pick');
  box.hidden = !profile;
  if (!profile) return;
  const hero = HEROES_BY_ID[profile.hero];
  drawHeroSprite($('hp-canvas'), hero.id);
  $('hp-name').textContent = hero.name;
  $('hp-rarity').textContent = RARITY[hero.rarity].label;
  $('hp-stats').textContent = heroStatsList(hero).map(([l, v]) => `${l} ${v}`).join(' · ');
  box.style.setProperty('--rc', rarityColor(hero.rarity));
  const many = profile.heroes.length > 1;
  $('hp-prev').hidden = !many;
  $('hp-next').hidden = !many;
}

function cycleHero(step) {
  const profile = store.getCurrent();
  if (!profile) return;
  const owned = HEROES.filter((h) => profile.heroes.includes(h.id));
  const i = owned.findIndex((h) => h.id === profile.hero);
  const next = owned[(i + step + owned.length) % owned.length];
  applyProfile(store.setHero(next.id));
}
$('hp-prev').addEventListener('click', () => cycleHero(-1));
$('hp-next').addEventListener('click', () => cycleHero(1));

applyProfile(store.getCurrent()); // restaure la session précédente

// --- Synchronisation avec Supabase --------------------------------------------
let lastPull = 0;

/** Recharge le profil depuis Supabase (utile si le dashboard l'a modifié). Menu uniquement. */
async function pullRemote() {
  if (game.state !== STATE.MENU || document.body.classList.contains('modal-open')) return;
  if (!store.getCurrent() || Date.now() - lastPull < 5000) return;
  lastPull = Date.now();
  const res = await cloud.pull();
  if (!res || game.state !== STATE.MENU) return;
  if (res.deleted) {
    toast('Ton compte a été supprimé en ligne : déconnexion.', 'warn');
    store.deleteProfile();
    applyProfile(null);
  } else if (res.profile) {
    applyProfile(res.profile);
  }
}

cloud.init().then(pullRemote); // teste la connexion, reprend une synchro interrompue
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pullRemote();
});

showScreen('menu');
requestAnimationFrame(frame);

// Exposé pour le débogage dans la console (ex. window.__bomber.game)
window.__bomber = { game, input, store, applyProfile, missions, MODES };
