/**
 * challenges.js — Modes de jeu : classique + 5 maps de challenge aux règles spéciales.
 *
 * Chaque mode décrit sa map (grille, layout, thème), ses règles de base (vies,
 * chrono) et ses "règles actives" (vagues, boss...) via createRules().
 *
 * Interface d'une règle (appelée par game.js) :
 *   setup(game)         après la création de la map et des ennemis
 *   update(game, dt)    à chaque image pendant la partie
 *   onKill(game, enemy) quand un ennemi meurt
 *   winCheck(game)      true quand le défi est gagné (boss, hors sortie)
 *   hud(game)           {label, text} affiché dans le HUD, ou null
 *   reward(game, won)   pièces BONUS du défi (en plus des pièces de score/ennemis)
 */
import { DIFFICULTY, ROWS, COLS } from './constants.js';
import { Enemy } from './enemy.js';
import { randomPowerUpType, PowerUp } from './powerup.js';

// ---------------------------------------------------------------------------
// Définition des modes
// ---------------------------------------------------------------------------

export const MODES = {
  classic: {
    id: 'classic',
    challenge: false,
    name: 'Classique',
    grid: [15, 13],
    layout: 'classic',
    theme: null, // un thème différent à chaque niveau
    win: 'exit',
  },

  timeattack: {
    id: 'timeattack',
    challenge: true,
    name: 'Time Attack',
    icon: { kind: 'item', id: 'speed' },
    tagline: 'Finis la map avant la fin du chrono.',
    rules: [
      'Tue tous les ennemis, puis atteins la sortie cachée.',
      'Tu as 100 secondes. Une seule vie : le chrono à zéro = échec.',
      'Plus tu finis vite, plus la récompense est grande.',
    ],
    rewardText: '60 pièces + 2 par seconde restante',
    grid: [15, 13],
    layout: 'classic',
    density: 0.3,
    theme: 'factory',
    lives: 1,
    timeLimit: 100,
    win: 'exit',
    enemies: { balloon: 3, chaser: 2, ghost: 0 },
  },

  survival: {
    id: 'survival',
    challenge: true,
    name: 'Survie',
    icon: { kind: 'item', id: 'shield' },
    tagline: 'Des vagues sans fin : tiens le plus longtemps possible.',
    rules: [
      'Des vagues d’ennemis de plus en plus nombreuses arrivent dans l’arène.',
      'Une nouvelle vague part toutes les 28 s, ou 2 s après avoir tout nettoyé.',
      'Une seule vie, pas de sortie : le score dépend de la vague atteinte.',
      'Des power-ups tombent parfois des ennemis.',
    ],
    rewardText: '20 pièces par vague + 1 par 20 s tenues',
    grid: [15, 13],
    layout: 'arena',
    density: 0.14,
    theme: 'dungeon',
    lives: 1,
    timeLimit: null, // pas de chrono : on compte le temps tenu
    win: 'none',
    enemies: { balloon: 0, chaser: 0, ghost: 0 },
  },

  labyrinth: {
    id: 'labyrinth',
    challenge: true,
    name: 'Labyrinthe',
    icon: { kind: 'exit', id: 'open' },
    tagline: 'Une grande map dense. La sortie est très bien cachée.',
    rules: [
      'La map est plus grande (21×17) : couloirs, culs-de-sac, murs durs et blocs.',
      'Détruis les blocs pour te frayer un chemin, tue les ennemis, trouve la sortie.',
      '2 vies et 7 minutes.',
    ],
    rewardText: '150 pièces + 1 par 5 s restantes',
    grid: [21, 17],
    layout: 'maze',
    theme: 'forest',
    lives: 2,
    timeLimit: 420,
    win: 'exit',
    enemies: { balloon: 5, chaser: 3, ghost: 2 },
  },

  boss: {
    id: 'boss',
    challenge: true,
    name: 'Boss',
    icon: { kind: 'enemy', id: 'boss' },
    tagline: 'Un monstre résistant avec un pattern de charge.',
    rules: [
      'Le boss a plusieurs points de vie : chaque explosion qui le touche lui en retire un (puis courte invincibilité).',
      'Il te poursuit, puis s’arrête (il clignote) et CHARGE à toute vitesse : esquive !',
      'Plus il est blessé, plus il est rapide. 2 vies, 3 minutes.',
    ],
    rewardText: '250 pièces + 1 par 3 s restantes',
    grid: [15, 13],
    layout: 'arena',
    density: 0.08,
    theme: 'volcano',
    lives: 2,
    timeLimit: 180,
    win: 'boss',
    enemies: { balloon: 2, chaser: 0, ghost: 0 },
  },

  traps: {
    id: 'traps',
    challenge: true,
    name: 'Map piégée',
    icon: { kind: 'item', id: 'remote' },
    tagline: 'Téléporteurs, boue et zones qui explosent.',
    rules: [
      'Cases violettes/bleues : téléporteurs (par paires).',
      'Flaques brunes : la boue divise ta vitesse par 2.',
      'Plaques à bouches de chaleur : elles clignotent en rouge puis EXPLOSENT.',
      'Tue tous les ennemis et trouve la sortie. 2 vies.',
    ],
    rewardText: '120 pièces + 1 par 5 s restantes',
    grid: [15, 13],
    layout: 'traps',
    density: 0.32,
    theme: 'ice',
    lives: 2,
    timeLimit: 220,
    win: 'exit',
    enemies: { balloon: 3, chaser: 2, ghost: 1 },
  },
};

export const CHALLENGE_IDS = Object.keys(MODES).filter((id) => MODES[id].challenge);

// ---------------------------------------------------------------------------
// Utilitaires de spawn
// ---------------------------------------------------------------------------

/** Cases libres, au moins `minDist` cases (Manhattan) de (fromR, fromC). */
function freeCellsAway(game, fromR, fromC, minDist) {
  const cells = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (game.map.isBlock(r, c) || game.bombAt(r, c)) continue;
      if (Math.abs(r - fromR) + Math.abs(c - fromC) < minDist) continue;
      if (game.enemies.some((e) => e.alive && e.cellR === r && e.cellC === c)) continue;
      cells.push([r, c]);
    }
  }
  return cells;
}

const pick = (list) => list.splice(Math.floor(Math.random() * list.length), 1)[0];

// ---------------------------------------------------------------------------
// Règles actives
// ---------------------------------------------------------------------------

const NO_RULES = {
  setup() {},
  update() {},
  onKill() {},
  winCheck: () => false,
  hud: () => null,
  reward: () => 0,
};

/** Survie : vagues successives d'ennemis. */
function survivalRules() {
  const s = { wave: 0, timer: 2, waveFlash: 0 };
  const spawnWave = (game) => {
    s.wave += 1;
    const n = s.wave;
    const counts = {
      balloon: Math.min(6, 2 + Math.floor(n / 2)),
      chaser: Math.min(5, Math.floor(n / 2)),
      ghost: n >= 3 ? Math.min(4, Math.floor((n - 1) / 2)) : 0,
    };
    const spots = freeCellsAway(game, game.player.cellR, game.player.cellC, 6);
    const speed = DIFFICULTY[game.difficulty].enemySpeed;
    for (const [type, count] of Object.entries(counts)) {
      for (let i = 0; i < count && spots.length && game.enemiesAlive < 16; i++) {
        const [r, c] = pick(spots);
        game.enemies.push(new Enemy(type, r, c, n, speed));
      }
    }
    if (n > 1) game.score += 100 * n; // bonus de vague tenue
    game.banner = { text: `VAGUE ${n}`, age: 0 };
    game.reportMission('wave', { n });
  };
  return {
    state: s,
    setup(game) {
      game.enemies = [];
      s.wave = 0;
      s.timer = 2;
    },
    update(game, dt) {
      s.timer -= dt;
      // Arène vide : on n'attend pas la fin du délai
      if (game.enemiesAlive === 0 && s.timer > 2) s.timer = 2;
      if (s.timer <= 0) {
        spawnWave(game);
        s.timer = 28;
      }
    },
    onKill(game, enemy) {
      // 12 % de chance qu'un ennemi laisse un power-up
      if (Math.random() < 0.12) game.items.push(new PowerUp(enemy.cellR, enemy.cellC, randomPowerUpType()));
    },
    winCheck: () => false,
    hud: () => ({ label: 'VAGUE', text: String(s.wave) }),
    reward: (game) => s.wave * 20 + Math.floor(game.runTime / 20),
    get wave() {
      return s.wave;
    },
  };
}

/** Boss : un ennemi à plusieurs PV (le pattern de charge est dans enemy.js). */
function bossRules() {
  const s = { boss: null, deadTimer: 0 };
  return {
    state: s,
    setup(game) {
      const hp = { easy: 6, normal: 8, hard: 10 }[game.difficulty];
      // Apparaît au point le plus éloigné du joueur
      const spots = freeCellsAway(game, 1, 1, 12).sort((a, b) => b[0] + b[1] - (a[0] + a[1]));
      const [r, c] = spots[0] || [ROWS - 2, COLS - 2];
      s.boss = new Enemy('boss', r, c, 1, DIFFICULTY[game.difficulty].enemySpeed, hp);
      s.deadTimer = 0;
      game.enemies.push(s.boss);
    },
    update(game, dt) {
      if (s.boss && !s.boss.alive) s.deadTimer += dt;
    },
    onKill() {},
    winCheck: () => !!s.boss && !s.boss.alive && s.deadTimer > 1.4,
    hud: () => (s.boss ? { label: 'BOSS', text: `${Math.max(0, s.boss.hp)}/${s.boss.maxHp}` } : null),
    reward: (game, won) => (won ? 250 + Math.floor(game.timeLeft / 3) : 0),
    get boss() {
      return s.boss;
    },
  };
}

/** Chrono + sortie : récompense proportionnelle au temps restant. */
function rewardByTime(base, perSeconds) {
  return {
    ...NO_RULES,
    reward: (game, won) => (won ? base + Math.floor(game.timeLeft / perSeconds) : 0),
  };
}

/** Construit les règles actives d'un mode. */
export function createRules(mode) {
  switch (mode.id) {
    case 'survival': return survivalRules();
    case 'boss': return bossRules();
    case 'timeattack': return { ...NO_RULES, reward: (game, won) => (won ? 60 + Math.floor(game.timeLeft) * 2 : 0) };
    case 'labyrinth': return rewardByTime(150, 5);
    case 'traps': return rewardByTime(120, 5);
    default: return { ...NO_RULES };
  }
}
