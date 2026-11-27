/**
 * enemy.js — Ennemis et leurs IA.
 *
 * Les ennemis se déplacent de centre de case en centre de case :
 *  - balloon : errance aléatoire, lent
 *  - chaser  : rapide, suit le joueur par BFS (plus court chemin)
 *  - ghost   : traverse les blocs destructibles, se rapproche du joueur
 *  - boss    : plusieurs points de vie, poursuite BFS + charges rapides annoncées
 */
import { COLS, ROWS, DIRS, ENEMY_TYPES } from './constants.js';

const DIR_LIST = Object.keys(DIRS);
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export class Enemy {
  constructor(type, r, c, level, speedMult = 1, bossHp = 8) {
    const def = ENEMY_TYPES[type];
    this.type = type;
    this.r = r;
    this.c = c;
    this.x = c + 0.5;
    this.y = r + 0.5;
    this.target = null; // { r, c } de la case en cours de traversée
    this.dir = DIR_LIST[Math.floor(Math.random() * 4)];
    this.speed = def.speed * Math.min(1.6, 1 + 0.04 * (level - 1)) * speedMult;
    this.score = def.score;
    this.alive = true;
    this.dying = 0; // > 0 pendant l'animation de mort
    this.animTime = Math.random() * 2;
    this.passSoft = type === 'ghost';
    this.speedMul = 1; // multiplicateur temporaire (charge du boss)

    if (type === 'boss') {
      this.hp = bossHp;
      this.maxHp = bossHp;
      this.hitCd = 0; // invincibilité courte après un coup
      this.hurtFlash = 0;
      this.phase = 'chase'; // chase -> windup (annonce) -> charge -> chase
      this.phaseT = 5;
    }
  }

  /** Boss : encaisse un coup d'explosion. @returns {{hit:boolean, dead:boolean}} */
  takeHit() {
    if (this.type !== 'boss' || !this.alive || this.hitCd > 0) return { hit: false, dead: false };
    this.hp -= 1;
    this.hitCd = 1.0;
    this.hurtFlash = 0.6;
    return { hit: true, dead: this.hp <= 0 };
  }

  /** Cycle du boss : poursuite, puis arrêt d'annonce (0,9 s), puis charge rapide (1,4 s). */
  #bossTick(dt) {
    this.hitCd = Math.max(0, this.hitCd - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.phaseT -= dt;
    const rage = 1 + (1 - this.hp / this.maxHp) * 0.6; // plus rapide quand il est blessé
    if (this.phase === 'chase') {
      this.speedMul = rage;
      if (this.phaseT <= 0) { this.phase = 'windup'; this.phaseT = 0.9; }
    } else if (this.phase === 'windup') {
      this.speedMul = 0;
      if (this.phaseT <= 0) { this.phase = 'charge'; this.phaseT = 1.4; }
    } else {
      this.speedMul = 2.4 * rage;
      if (this.phaseT <= 0) { this.phase = 'chase'; this.phaseT = 4.5 + Math.random() * 2; }
    }
  }

  /** Marque l'ennemi comme tué (animation de mort puis retrait). */
  kill() {
    if (!this.alive) return false;
    this.alive = false;
    this.dying = 0.5;
    return true;
  }

  get cellR() {
    return Math.floor(this.y);
  }

  get cellC() {
    return Math.floor(this.x);
  }

  update(dt, game) {
    this.animTime += dt;
    if (!this.alive) {
      this.dying -= dt;
      return;
    }

    if (this.type === 'boss') this.#bossTick(dt);
    if (!this.target) this.#chooseTarget(game);
    if (!this.target) return;

    // Avance vers le centre de la case cible
    const tx = this.target.c + 0.5;
    const ty = this.target.r + 0.5;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * this.speedMul * dt;
    if (dist <= step) {
      this.x = tx;
      this.y = ty;
      this.r = this.target.r;
      this.c = this.target.c;
      this.target = null;
    } else {
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
    }
  }

  /** Cases voisines accessibles pour cet ennemi. */
  #neighbors(game, avoidFlames) {
    const out = [];
    for (const dir of DIR_LIST) {
      const d = DIRS[dir];
      const r = this.r + d.y;
      const c = this.c + d.x;
      if (!this.canEnter(game, r, c)) continue;
      if (avoidFlames && game.flameAt(r, c)) continue;
      out.push({ dir, r, c });
    }
    return out;
  }

  canEnter(game, r, c) {
    if (game.map.isHard(r, c)) return false;
    if (!this.passSoft && game.map.isSoft(r, c)) return false;
    if (game.bombAt(r, c)) return false;
    return true;
  }

  #chooseTarget(game) {
    let options = this.#neighbors(game, true);
    if (!options.length) options = this.#neighbors(game, false);
    if (!options.length) return;

    let pick = null;
    const player = game.player;
    const hunting = !player.dying && game.state === 'PLAYING';

    if ((this.type === 'chaser' || this.type === 'boss') && hunting && Math.random() > (this.type === 'boss' ? 0.02 : 0.08)) {
      const step = this.#bfsFirstStep(game, player.cellR, player.cellC);
      if (step) pick = options.find((o) => o.r === step.r && o.c === step.c) || null;
    } else if (this.type === 'ghost' && hunting && Math.random() < 0.65) {
      // Glouton : la case voisine qui rapproche le plus du joueur (sans faire demi-tour)
      const sorted = options
        .filter((o) => o.dir !== OPPOSITE[this.dir] || options.length === 1)
        .sort((a, b) => manhattan(a, player) - manhattan(b, player));
      pick = sorted[0] || null;
    }

    if (!pick) {
      // Errance : on continue tout droit la plupart du temps, sans faire demi-tour sauf impasse
      const straight = options.find((o) => o.dir === this.dir);
      const forward = options.filter((o) => o.dir !== OPPOSITE[this.dir]);
      if (straight && Math.random() < 0.75) pick = straight;
      else if (forward.length) pick = forward[Math.floor(Math.random() * forward.length)];
      else pick = options[Math.floor(Math.random() * options.length)];
    }

    this.dir = pick.dir;
    this.target = { r: pick.r, c: pick.c };
  }

  /** Premier pas du plus court chemin vers (tr, tc), ou null. Distance max limitée. */
  #bfsFirstStep(game, tr, tc) {
    if (tr === this.r && tc === this.c) return null;
    const visited = new Uint8Array(ROWS * COLS);
    const queue = [];
    const startKey = this.r * COLS + this.c;
    visited[startKey] = 1;
    queue.push({ r: this.r, c: this.c, first: null, d: 0 });
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      if (node.d >= 30) continue;
      for (const dir of DIR_LIST) {
        const dd = DIRS[dir];
        const r = node.r + dd.y;
        const c = node.c + dd.x;
        if (r < 0 || c < 0 || r >= ROWS || c >= COLS) continue;
        const key = r * COLS + c;
        if (visited[key] || !this.canEnter(game, r, c) || game.flameAt(r, c)) continue;
        visited[key] = 1;
        const first = node.first || { r, c };
        if (r === tr && c === tc) return first;
        queue.push({ r, c, first, d: node.d + 1 });
      }
    }
    return null;
  }
}

function manhattan(cell, player) {
  return Math.abs(cell.r - player.cellR) + Math.abs(cell.c - player.cellC);
}
