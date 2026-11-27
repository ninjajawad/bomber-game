/**
 * game.js — Cœur du jeu : machine à états, règles, collisions, progression.
 *
 * États : MENU → INTRO → PLAYING ⇄ PAUSE → LEVEL_CLEAR → INTRO → ... → GAME_OVER
 *
 * Modes : « classique » (niveaux enchaînés) ou un des challenges de challenges.js
 * (Time Attack, Survie, Labyrinthe, Boss, Map piégée).
 */
import {
  CFG, COLS, ROWS, TILE, WIDTH, HEIGHT, DEFAULT_COLS, DEFAULT_ROWS, setGrid,
  STATE, ENEMY_TYPES, PALETTE, DIFFICULTY,
} from './constants.js';
import { GameMap } from './map.js';
import { Player } from './player.js';
import { Bomb, Flame, computeBlast } from './bomb.js';
import { Enemy } from './enemy.js';
import { PowerUp, POWERUP_INFO, applyPowerUp } from './powerup.js';
import { MODES, createRules } from './challenges.js';
import { MAP_THEMES, themeForLevel } from './themes.js';
import { setMapTheme } from './mapstyle.js';
import { Ambience, makeVignette } from './ambience.js';

export class Game {
  constructor(input) {
    this.input = input;
    this.player = new Player();
    this.state = STATE.MENU;
    this.onStateChange = null; // callback(state) pour l'interface
    this.onEvent = null; // callback(nom) pour les effets sonores
    this.difficulty = 'normal'; // 'easy' | 'normal' | 'hard'
    this.kills = 0; // ennemis tués pendant la partie
    this.levelsCleared = 0; // niveaux terminés pendant la partie
    this.runTime = 0; // durée de jeu effective (secondes)

    this.clock = 0; // temps global (animations)
    this.level = 1;
    this.score = 0;
    this.lives = CFG.startLives;
    this.timeLeft = 0;
    this.stateTimer = 0;
    this.shake = 0;
    this.flash = 0;
    this.bonus = null; // détail du bonus de fin de niveau

    this.mode = MODES.classic;
    this.rules = createRules(MODES.classic);
    this.result = null; // résultat de fin de partie (voir #endRun)
    this.maxLives = CFG.startLives;
    this.levelElapsed = 0; // secondes écoulées dans le niveau courant
    this.banner = null; // bandeau temporaire (ex. « VAGUE 3 »)
    this.themeId = 'base';
    this.ambience = null;
    this.vignette = makeVignette(WIDTH, HEIGHT);
    this.onGridChange = null; // callback() quand la taille de la grille change
    this.onMission = null; // callback(evt, payload) pour le suivi des missions

    this.map = new GameMap(1);
    this.bombs = [];
    this.flames = [];
    this.enemies = [];
    this.items = [];
    this.particles = [];
    this.popups = [];
  }

  // -------------------------------------------------------------------------
  // États
  // -------------------------------------------------------------------------

  setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.input.reset();
    if (state === STATE.MENU) this.#resetVisuals();
    if (this.onStateChange) this.onStateChange(state);
  }

  /** Partie classique : niveaux enchaînés, un thème de map par niveau. */
  startNewGame() {
    this.#beginRun(MODES.classic);
  }

  /** Lance un challenge (voir MODES dans challenges.js). */
  startChallenge(id) {
    this.#beginRun(MODES[id] && MODES[id].challenge ? MODES[id] : MODES.classic);
  }

  #beginRun(mode) {
    this.mode = mode;
    this.rules = createRules(mode);
    this.result = null;
    this.score = 0;
    this.kills = 0;
    this.levelsCleared = 0;
    this.runTime = 0;
    this.lives = mode.lives ?? DIFFICULTY[this.difficulty].lives;
    this.maxLives = this.lives;
    this.player.resetStats();
    this.startLevel(1);
  }

  /** Retour au décor et à la grille d'origine (menu). */
  #resetVisuals() {
    this.#applyGrid(DEFAULT_COLS, DEFAULT_ROWS);
    setMapTheme('base');
    this.themeId = 'base';
    this.ambience = null;
  }

  #applyGrid(cols, rows) {
    if (cols === COLS && rows === ROWS) return;
    setGrid(cols, rows);
    this.vignette = makeVignette(WIDTH, HEIGHT);
    if (this.onGridChange) this.onGridChange();
  }

  startLevel(level) {
    this.level = level;
    const mode = this.mode;
    this.#applyGrid(...mode.grid);
    this.themeId = mode.theme || themeForLevel(level);
    setMapTheme(this.themeId);
    this.ambience = new Ambience(MAP_THEMES[this.themeId].ambience, WIDTH, HEIGHT);
    this.map = new GameMap(level, { layout: mode.layout, density: mode.density });
    this.levelElapsed = 0;
    this.banner = null;
    this.bombs = [];
    this.flames = [];
    this.items = [];
    this.particles = [];
    this.popups = [];
    this.bonus = null;
    this.shake = 0;
    this.flash = 0;
    this.player.spawn(1);
    const factor = DIFFICULTY[this.difficulty].time;
    if (mode.challenge) this.timeLeft = mode.timeLimit ? mode.timeLimit * factor : Infinity;
    else this.timeLeft = Math.max(CFG.minLevelTime, CFG.levelTime - (level - 1) * 8) * factor;
    this.#spawnEnemies(level);
    this.rules.setup(this);
    this.stateTimer = CFG.introDuration;
    this.setState(STATE.INTRO);
  }

  togglePause() {
    if (this.state === STATE.PLAYING) this.setState(STATE.PAUSE);
    else if (this.state === STATE.PAUSE) this.setState(STATE.PLAYING);
  }

  backToMenu() {
    this.setState(STATE.MENU);
  }

  /** Nombre d'ennemis vivants. */
  get enemiesAlive() {
    return this.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
  }

  // -------------------------------------------------------------------------
  // Boucle
  // -------------------------------------------------------------------------

  update(dt) {
    dt = Math.min(dt, 0.05); // évite les gros sauts après un changement d'onglet
    this.clock += dt;

    switch (this.state) {
      case STATE.INTRO:
        this.#tickEffects(dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) this.setState(STATE.PLAYING);
        break;
      case STATE.PLAYING:
        this.#updatePlaying(dt);
        break;
      case STATE.PAUSE:
        if (this.input.consume('pause')) this.togglePause();
        break;
      case STATE.LEVEL_CLEAR:
        this.#tickEffects(dt);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (this.mode.challenge) this.#endRun(true);
          else this.startLevel(this.level + 1);
        }
        break;
      case STATE.GAME_OVER:
      case STATE.MENU:
        this.#tickEffects(dt);
        this.input.consume('pause');
        break;
    }
  }

  #updatePlaying(dt) {
    const p = this.player;
    if (this.input.consume('pause')) {
      this.togglePause();
      return;
    }

    this.runTime += dt;
    this.levelElapsed += dt;

    // Chrono
    if (!p.dying) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.#hurtPlayer(true);
      }
    }

    // Actions du joueur
    const wantsBomb = this.input.consume('bomb');
    const wantsDetonate = this.input.consume('detonate');
    if (!p.dying) {
      if (wantsBomb) this.#placeBomb();
      if (wantsDetonate) this.#detonate();
    }

    p.update(dt, this, this.input);

    // Bombes : mèches et explosions
    for (const b of this.bombs) b.update(dt);
    for (const b of this.bombs.filter((x) => x.timer <= 0)) this.#explode(b);

    // Flammes
    for (const f of this.flames) f.age += dt;
    this.flames = this.flames.filter((f) => !f.done);
    this.#applyFlames();

    // Ennemis
    for (const e of this.enemies) e.update(dt, this);
    this.enemies = this.enemies.filter((e) => e.alive || e.dying > 0);
    this.rules.update(this, dt);
    this.#updateSpecials(dt);
    if (p.vulnerable) {
      for (const e of this.enemies) {
        const reach = e.type === 'boss' ? 0.85 : 0.6; // le boss est plus gros
        if (e.alive && Math.abs(e.x - p.x) < reach && Math.abs(e.y - p.y) < reach) {
          this.#hurtPlayer();
          break;
        }
      }
    }

    // Power-ups
    for (const item of this.items) item.update(dt);
    if (!p.dying) {
      for (const item of this.items) {
        if (item.r === p.cellR && item.c === p.cellC) this.#pickUp(item);
      }
      this.items = this.items.filter((i) => !i.dead);
    }

    // Victoire : sortie (classique + la plupart des challenges) ou boss vaincu
    const exit = this.map.exit;
    const atExit =
      !p.dying && this.mode.win === 'exit' && exit.revealed && this.enemiesAlive === 0 && p.cellR === exit.r && p.cellC === exit.c;
    if (atExit) {
      if (this.mode.challenge) this.#challengeWin();
      else this.#levelClear();
    } else if (!p.dying && this.mode.win === 'boss' && this.rules.winCheck(this)) {
      this.#challengeWin();
    }

    // Mort du joueur → réapparition ou fin de partie
    if (p.dying && p.deathTimer >= CFG.deathDuration) {
      if (this.lives <= 0) {
        this.#endRun(false);
      } else {
        p.spawn(CFG.respawnInvuln);
        if (this.timeLeft <= 0) this.timeLeft = 60;
      }
    }

    this.#tickEffects(dt);
  }

  /** Particules, popups, secousse et flash (indépendants de l'état). */
  #tickEffects(dt) {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.popups) {
      t.age += dt;
      t.y -= 28 * dt;
    }
    this.popups = this.popups.filter((t) => t.age < 1.1);
    if (this.banner && (this.banner.age += dt) > 2.2) this.banner = null;
    if (this.ambience && this.state !== STATE.PAUSE) this.ambience.update(dt);
    if (this.state === STATE.LEVEL_CLEAR || this.state === STATE.GAME_OVER || this.state === STATE.INTRO) {
      for (const e of this.enemies) e.animTime += dt;
    }
  }

  // -------------------------------------------------------------------------
  // Requêtes utilitaires
  // -------------------------------------------------------------------------

  bombAt(r, c) {
    return this.bombs.find((b) => b.r === r && b.c === c) || null;
  }

  flameAt(r, c) {
    return this.flames.some((f) => f.r === r && f.c === c && f.age < f.duration * 0.9);
  }

  // -------------------------------------------------------------------------
  // Bombes & explosions
  // -------------------------------------------------------------------------

  #placeBomb() {
    const p = this.player;
    const r = p.cellR;
    const c = p.cellC;
    if (this.map.isBlock(r, c) || this.bombAt(r, c)) return;
    const mine = this.bombs.filter((b) => b.owner === p).length;
    if (mine >= p.maxBombs) return;
    const fuse = p.remote ? CFG.remoteFuse : CFG.bombFuse;
    this.bombs.push(new Bomb(r, c, p.range, p, fuse, p.remote));
    p.placeTimer = 0.25;
    this.#emit('bomb');
  }

  /** Détonateur : déclenche toutes les bombes télécommandées du joueur. */
  #detonate() {
    const p = this.player;
    if (!p.remote) return;
    for (const b of this.bombs) {
      if (b.owner === p && b.remote) b.timer = Math.min(b.timer, 0);
    }
  }

  #explode(bomb) {
    this.bombs = this.bombs.filter((b) => b !== bomb);
    const { cells, softHits, bombHits } = computeBlast(this.map, this.bombs, bomb);

    for (const cell of cells) {
      this.flames.push(new Flame(cell.r, cell.c, cell.kind, cell.dir, CFG.flameDuration));
    }

    for (const { r, c } of softHits) {
      const { item, exit } = this.map.destroySoft(r, c);
      this.score += CFG.score.block;
      this.#burst((c + 0.5) * TILE, (r + 0.5) * TILE, [PALETTE.softMid, PALETTE.softHi, PALETTE.softDark], 9, 150, 5);
      if (item) this.items.push(new PowerUp(r, c, item));
      if (exit) this.#popup(c + 0.5, r + 0.5, 'SORTIE !', PALETTE.good);
    }
    if (softHits.length) this.reportMission('block', { n: softHits.length });

    // Réaction en chaîne : les bombes touchées explosent presque aussitôt
    for (const { r, c } of bombHits) {
      const other = this.bombAt(r, c);
      if (other) other.timer = Math.min(other.timer, 0.08);
    }

    this.shake = Math.max(this.shake, 0.4);
    this.flash = Math.max(this.flash, 0.28);
    this.#emit('explode');
  }

  /** Les flammes tuent le joueur, les ennemis, détruisent les power-ups et déclenchent les bombes. */
  #applyFlames() {
    const p = this.player;
    for (const f of this.flames) {
      if (f.age > f.duration * 0.85) continue;

      if (!p.dying && p.vulnerable && p.cellR === f.r && p.cellC === f.c) this.#hurtPlayer();

      for (const e of this.enemies) {
        if (!e.alive || e.cellR !== f.r || e.cellC !== f.c) continue;
        if (e.type === 'boss') this.#hitBoss(e);
        else this.#killEnemy(e);
      }
      for (const item of this.items) {
        if (item.immune <= 0 && !item.dead && item.r === f.r && item.c === f.c) {
          item.dead = true;
          this.#burst((item.c + 0.5) * TILE, (item.r + 0.5) * TILE, [PALETTE.flameOut, PALETTE.flameMid], 8, 120, 4);
        }
      }
      const b = this.bombAt(f.r, f.c);
      if (b) b.timer = Math.min(b.timer, 0.08);
    }
    this.items = this.items.filter((i) => !i.dead);
  }

  // -------------------------------------------------------------------------
  // Joueur
  // -------------------------------------------------------------------------

  #hurtPlayer(force = false) {
    const p = this.player;
    if (p.dying) return;
    if (!force && !p.vulnerable) return;
    if (!force) {
      // Points de vie du héros : on n'en perd un qu'à la fois, puis courte invincibilité
      p.hp -= 1;
      if (p.hp > 0) {
        p.invuln = 1.4;
        this.shake = 0.5;
        this.flash = 0.3;
        this.#emit('hurt');
        this.#burst(p.x * TILE, p.y * TILE, [PALETTE.suit, PALETTE.danger], 8, 150, 4);
        return;
      }
    }
    p.dying = true;
    p.deathTimer = 0;
    p.moving = false;
    p.loseTemporaryPowerUps();
    this.lives -= 1;
    this.reportMission('death', {});
    this.#emit('hurt');
    this.shake = 0.7;
    this.flash = 0.5;
    this.#burst(p.x * TILE, p.y * TILE, [PALETTE.suit, PALETTE.helm, PALETTE.pom], 14, 200, 5);
  }

  #pickUp(item) {
    item.dead = true;
    applyPowerUp(this.player, item.type);
    this.score += CFG.score.powerup;
    this.#emit('pickup');
    this.reportMission('pickup', {});
    this.#popup(item.c + 0.5, item.r + 0.5, POWERUP_INFO[item.type].label, PALETTE.accent);
    this.#burst((item.c + 0.5) * TILE, (item.r + 0.5) * TILE, [PALETTE.ink, PALETTE.accent], 8, 110, 4);
  }

  #killEnemy(e) {
    if (!e.kill()) return;
    this.score += e.score;
    this.kills += 1;
    this.#emit('kill');
    this.#popup(e.x, e.y, `+${e.score}`, PALETTE.ink);
    const col = { balloon: PALETTE.balloon, chaser: PALETTE.chaser, ghost: PALETTE.ghost, boss: PALETTE.bossBody }[e.type];
    this.#burst(e.x * TILE, e.y * TILE, [col, PALETTE.ink], e.type === 'boss' ? 30 : 12, 160, 5);
    this.reportMission('kill', { type: e.type });
    if (e.type === 'boss') {
      this.shake = 1;
      this.flash = 0.8;
      this.reportMission('boss', {});
    }
    this.rules.onKill(this, e);
  }

  /** Le boss perd 1 PV par explosion (puis court délai d'invincibilité). */
  #hitBoss(boss) {
    const { hit, dead } = boss.takeHit();
    if (!hit) return;
    this.shake = Math.max(this.shake, 0.6);
    this.#popup(boss.x, boss.y - 0.4, '-1 PV', PALETTE.danger);
    this.#burst(boss.x * TILE, boss.y * TILE, [PALETTE.bossHorn, PALETTE.danger], 10, 150, 4);
    this.#emit('hurt');
    if (dead) this.#killEnemy(boss);
  }

  #levelClear() {
    const timeBonus = Math.floor(this.timeLeft) * CFG.score.timeBonusPerSecond;
    const total = CFG.score.levelClear + timeBonus;
    this.score += total;
    this.bonus = { base: CFG.score.levelClear, time: timeBonus, total };
    this.levelsCleared += 1;
    this.reportMission('level', { time: this.levelElapsed, hero: this.player.skin, level: this.level });
    this.#emit('clear');
    this.stateTimer = CFG.clearDuration;
    this.player.moving = false;
    this.setState(STATE.LEVEL_CLEAR);
  }

  /** Victoire d'un challenge : bonus de score puis écran « défi réussi ». */
  #challengeWin() {
    const timeBonus = Number.isFinite(this.timeLeft) ? Math.floor(this.timeLeft) * CFG.score.timeBonusPerSecond : 0;
    const total = CFG.score.levelClear + timeBonus;
    this.score += total;
    this.bonus = { base: CFG.score.levelClear, time: timeBonus, total };
    this.levelsCleared += 1;
    this.reportMission('level', { time: this.levelElapsed, hero: this.player.skin, level: this.level });
    this.#emit('clear');
    this.stateTimer = 2.6;
    this.player.moving = false;
    this.setState(STATE.LEVEL_CLEAR);
  }

  /** Fin de partie : fabrique le résultat (affiché et enregistré par main.js). */
  #endRun(won) {
    const waves = this.rules.state && this.rules.state.wave !== undefined ? this.rules.state.wave : 0;
    this.result = {
      id: this.mode.id,
      challenge: this.mode.challenge,
      won,
      score: this.score,
      kills: this.kills,
      level: this.level,
      time: Math.round(this.runTime),
      waves,
      bonus: this.mode.challenge ? Math.round(this.rules.reward(this, won)) : 0,
    };
    if (this.mode.challenge) this.reportMission('challenge', { id: this.mode.id, won, waves });
    this.setState(STATE.GAME_OVER);
  }

  // -------------------------------------------------------------------------
  // Cases spéciales (map piégée)
  // -------------------------------------------------------------------------

  #updateSpecials(dt) {
    if (!this.map.special.size) return;
    const p = this.player;
    for (const cell of this.map.special.values()) {
      if (cell.type === 'hazard' && this.map.hazardPhase(cell, this.clock) === 2) {
        // Zone qui explose : traite la case comme une flamme
        if (!p.dying && p.vulnerable && p.cellR === cell.r && p.cellC === cell.c) this.#hurtPlayer();
        for (const e of this.enemies) {
          if (e.alive && e.type !== 'boss' && e.cellR === cell.r && e.cellC === cell.c) this.#killEnemy(e);
        }
      }
    }
    // Téléporteur : envoie le joueur sur la case jumelle (délai pour ne pas rebondir)
    const here = this.map.specialAt(p.cellR, p.cellC);
    if (!p.dying && here && here.type === 'tele' && p.teleCd <= 0 &&
        Math.abs(p.x - (here.c + 0.5)) < 0.3 && Math.abs(p.y - (here.r + 0.5)) < 0.3) {
      this.#burst(p.x * TILE, p.y * TILE, [PALETTE.info, PALETTE.rarityEpic], 10, 120, 4);
      p.x = here.to.c + 0.5;
      p.y = here.to.r + 0.5;
      p.teleCd = 1.2;
      this.#burst(p.x * TILE, p.y * TILE, [PALETTE.info, PALETTE.rarityEpic], 10, 120, 4);
      this.#emit('pickup');
    }
  }

  /** Transmet un événement au suivi des missions (voir missions.js). */
  reportMission(evt, payload) {
    if (this.onMission) this.onMission(evt, payload);
  }

  /** Temps affiché dans le HUD : compte à rebours, ou temps tenu (survie). */
  get displayTime() {
    return Number.isFinite(this.timeLeft) ? this.timeLeft : this.runTime;
  }

  get countsDown() {
    return Number.isFinite(this.timeLeft);
  }

  // -------------------------------------------------------------------------
  // Ennemis : composition du niveau
  // -------------------------------------------------------------------------

  #spawnEnemies(level) {
    const counts = this.mode.enemies || {
      balloon: Math.max(2, 4 - Math.floor(level / 2)),
      chaser: Math.min(5, Math.floor(level * 0.8)),
      ghost: level >= 3 ? Math.min(4, level - 2) : 0,
    };
    const farEnough = Math.floor((ROWS + COLS) * 0.33); // distance minimale au point de départ

    // Cases libres éloignées du point de départ
    const empty = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (!this.map.isBlock(r, c) && r + c >= farEnough) empty.push([r, c]);
      }
    }
    for (let i = empty.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [empty[i], empty[j]] = [empty[j], empty[i]];
    }

    this.enemies = [];
    for (const type of ['balloon', 'chaser', 'ghost']) {
      for (let n = 0; n < (counts[type] || 0) && empty.length; n++) {
        const [r, c] = empty.pop();
        this.enemies.push(new Enemy(type, r, c, level, DIFFICULTY[this.difficulty].enemySpeed));
      }
    }
  }

  // -------------------------------------------------------------------------
  // Effets visuels
  // -------------------------------------------------------------------------

  #burst(x, y, colors, count, speed, size) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 40,
        gravity: 320,
        life: 0.45 + Math.random() * 0.45,
        size: size * (0.6 + Math.random() * 0.6),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  #emit(name) {
    if (this.onEvent) this.onEvent(name);
  }

  #popup(x, y, text, color) {
    this.popups.push({ x: x * TILE, y: y * TILE - 14, text, color, age: 0 });
  }
}
