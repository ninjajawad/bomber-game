/**
 * map.js — Grille de jeu, génération des niveaux et déplacement avec collisions.
 *
 * Convention : une case (r, c) occupe [c, c+1] x [r, r+1] en "unités case".
 * Les entités ont une position CENTRE (x, y) en unités case.
 */
import { COLS, ROWS, CELL, CFG } from './constants.js';
import { randomPowerUpType } from './powerup.js';

export class GameMap {
  /**
   * @param {number} level numéro de niveau (difficulté)
   * @param {object} [opts]
   * @param {'classic'|'arena'|'maze'|'traps'} [opts.layout]
   *   classic : blocs aléatoires + sortie cachée
   *   arena   : arène presque vide, sans sortie (survie, boss)
   *   maze    : labyrinthe (grille plus grande, voir setGrid), sortie très cachée
   *   traps   : comme classic + cases spéciales (téléporteurs, boue, zones piégées)
   * @param {number} [opts.density] densité de blocs destructibles
   */
  constructor(level, opts = {}) {
    /** @type {number[][]} */
    this.cells = [];
    /** Power-ups cachés sous les blocs : clé "r,c" -> type. */
    this.hidden = new Map();
    /** Sortie : cachée sous un bloc tant que `revealed` est faux. r = -1 : pas de sortie. */
    this.exit = { r: -1, c: -1, revealed: false };
    /** Cases spéciales (map piégée) : clé "r,c" -> { type: 'tele'|'mud'|'hazard', ... }. */
    this.special = new Map();
    this.level = level;
    this.layout = opts.layout || 'classic';
    this.#generate(level, opts);
  }

  inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  isHard(r, c) {
    return !this.inBounds(r, c) || this.cells[r][c] === CELL.HARD;
  }

  isSoft(r, c) {
    return this.inBounds(r, c) && this.cells[r][c] === CELL.SOFT;
  }

  /** Case occupée par un bloc (dur ou destructible) ? */
  isBlock(r, c) {
    return this.isHard(r, c) || this.isSoft(r, c);
  }

  specialAt(r, c) {
    return this.special.get(`${r},${c}`) || null;
  }

  /** Phase d'une zone piégée à l'instant t : 0 repos, 1 alerte, 2 active (dangereuse). */
  hazardPhase(cell, t) {
    const x = (t + cell.phase) % HAZARD_PERIOD;
    return x < 2.6 ? 0 : x < 3.4 ? 1 : 2;
  }

  /**
   * Détruit un bloc destructible.
   * @returns {{item: string|null, exit: boolean}} ce qui était caché dessous
   */
  destroySoft(r, c) {
    this.cells[r][c] = CELL.EMPTY;
    const key = `${r},${c}`;
    const item = this.hidden.get(key) || null;
    this.hidden.delete(key);
    let exit = false;
    if (this.exit.r === r && this.exit.c === c) {
      this.exit.revealed = true;
      exit = true;
    }
    return { item, exit };
  }

  countSoft() {
    let n = 0;
    for (const row of this.cells) for (const v of row) if (v === CELL.SOFT) n++;
    return n;
  }

  // -------------------------------------------------------------------------
  // Génération
  // -------------------------------------------------------------------------

  #generate(level, opts) {
    this.#baseGrid();
    if (this.layout === 'maze') {
      this.#maze();
    } else if (this.layout === 'arena') {
      this.#scatter(opts.density ?? 0.14, false);
    } else {
      this.#scatter(opts.density ?? Math.min(0.56, 0.34 + 0.02 * level), true);
      if (this.layout === 'traps') this.#placeTraps();
    }
  }

  /** Murs incassables : bordure + damier. */
  #baseGrid() {
    for (let r = 0; r < ROWS; r++) {
      this.cells[r] = [];
      for (let c = 0; c < COLS; c++) {
        const border = r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1;
        const pillar = r % 2 === 0 && c % 2 === 0;
        this.cells[r][c] = border || pillar ? CELL.HARD : CELL.EMPTY;
      }
    }
  }

  /** Zone de départ à garder libre. */
  #isSafe(r, c) {
    return (r === 1 && c <= 3) || (c === 1 && r <= 3);
  }

  /** Répartit des blocs destructibles au hasard, puis cache sortie et power-ups. */
  #scatter(density, withExit) {
    const softCells = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (this.cells[r][c] !== CELL.EMPTY || this.#isSafe(r, c)) continue;
        if (Math.random() < density) {
          this.cells[r][c] = CELL.SOFT;
          softCells.push([r, c]);
        }
      }
    }
    this.#hideSecrets(softCells, withExit);
  }

  /** Sortie sous un bloc éloigné du départ, power-ups (~15 % des blocs) sous les autres. */
  #hideSecrets(softCells, withExit) {
    let er = -1;
    let ec = -1;
    if (withExit && softCells.length) {
      const minDist = Math.floor((ROWS + COLS) * (this.layout === 'maze' ? 0.62 : 0.36));
      const far = softCells.filter(([r, c]) => r + c >= minDist);
      const pool = far.length ? far : softCells;
      [er, ec] = pool[Math.floor(Math.random() * pool.length)];
      this.exit = { r: er, c: ec, revealed: false };
    }
    for (const [r, c] of softCells) {
      if (r === er && c === ec) continue;
      if (Math.random() < CFG.dropChance) this.hidden.set(`${r},${c}`, randomPowerUpType());
    }
  }

  /**
   * Labyrinthe : couloirs creusés par parcours en profondeur entre les "salles"
   * (cases impaires) ; les murs restants sont des blocs destructibles (60 %)
   * ou des murs durs (40 %), avec quelques raccourcis et blocs dans les salles.
   */
  #maze() {
    // 1) tout est mur, sauf les salles
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (r % 2 === 1 && c % 2 === 1) this.cells[r][c] = CELL.EMPTY;
        else if (!(r % 2 === 0 && c % 2 === 0)) this.cells[r][c] = CELL.HARD; // mur provisoire
      }
    }
    // 2) creusage (labyrinthe parfait : un seul chemin entre deux salles)
    const seen = new Set(['1,1']);
    const stack = [[1, 1]];
    const dirs = [[0, 2], [0, -2], [2, 0], [-2, 0]];
    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const options = dirs
        .map(([dr, dc]) => [r + dr, c + dc, dr / 2, dc / 2])
        .filter(([nr, nc]) => nr > 0 && nc > 0 && nr < ROWS - 1 && nc < COLS - 1 && !seen.has(`${nr},${nc}`));
      if (!options.length) { stack.pop(); continue; }
      const [nr, nc, hr, hc] = options[Math.floor(Math.random() * options.length)];
      this.cells[r + hr][c + hc] = CELL.EMPTY;
      seen.add(`${nr},${nc}`);
      stack.push([nr, nc]);
    }
    // 3) départ dégagé
    this.cells[1][2] = CELL.EMPTY;
    this.cells[2][1] = CELL.EMPTY;
    // 4) murs restants : blocs destructibles ou murs durs ; quelques raccourcis
    const softCells = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        const wall = this.cells[r][c] === CELL.HARD && !(r % 2 === 0 && c % 2 === 0);
        if (!wall) continue;
        const roll = Math.random();
        if (roll < 0.08) this.cells[r][c] = CELL.EMPTY;
        else if (roll < 0.62) { this.cells[r][c] = CELL.SOFT; softCells.push([r, c]); }
      }
    }
    // 5) blocs dans certaines salles (labyrinthe dense)
    for (let r = 1; r < ROWS - 1; r += 2) {
      for (let c = 1; c < COLS - 1; c += 2) {
        if (r + c <= 6 || Math.random() > 0.2) continue;
        this.cells[r][c] = CELL.SOFT;
        softCells.push([r, c]);
      }
    }
    this.#hideSecrets(softCells, true);
  }

  /** Cases spéciales de la map piégée : 2 paires de téléporteurs, flaques de boue, zones piégées. */
  #placeTraps() {
    const free = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (this.cells[r][c] === CELL.EMPTY && r + c >= 7) free.push([r, c]);
      }
    }
    const shuffle = () => free.sort(() => Math.random() - 0.5);
    shuffle();
    const take = (minDist = 0, from = []) => {
      const i = free.findIndex(([r, c]) => from.every(([fr, fc]) => Math.abs(fr - r) + Math.abs(fc - c) >= minDist));
      return i >= 0 ? free.splice(i, 1)[0] : null;
    };
    const used = [];

    for (let pair = 0; pair < 2; pair++) {
      const a = take(5, used);
      if (!a) break;
      used.push(a);
      const b = take(6, [a, ...used]);
      if (!b) break;
      used.push(b);
      this.special.set(`${a[0]},${a[1]}`, { type: 'tele', pair, r: a[0], c: a[1], to: { r: b[0], c: b[1] } });
      this.special.set(`${b[0]},${b[1]}`, { type: 'tele', pair, r: b[0], c: b[1], to: { r: a[0], c: a[1] } });
    }
    // Flaques de boue : petits groupes
    for (let g = 0; g < 3; g++) {
      const seed = take();
      if (!seed) break;
      this.special.set(`${seed[0]},${seed[1]}`, { type: 'mud', r: seed[0], c: seed[1] });
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1]]) {
        const key = `${seed[0] + dr},${seed[1] + dc}`;
        const idx = free.findIndex(([r, c]) => `${r},${c}` === key);
        if (idx >= 0 && Math.random() < 0.7) {
          free.splice(idx, 1);
          this.special.set(key, { type: 'mud', r: seed[0] + dr, c: seed[1] + dc });
        }
      }
    }
    // Zones piégées : déphasées pour ne pas toutes exploser en même temps
    for (let h = 0; h < 6; h++) {
      const cell = take();
      if (!cell) break;
      this.special.set(`${cell[0]},${cell[1]}`, { type: 'hazard', r: cell[0], c: cell[1], phase: Math.random() * HAZARD_PERIOD });
    }
  }
}

/** Durée d'un cycle des zones piégées (repos → alerte → explosion). */
export const HAZARD_PERIOD = 4;

// ---------------------------------------------------------------------------
// Déplacement avec collisions (boîte centrée, "corner assist")
// ---------------------------------------------------------------------------

/** La boîte (x, y, demi-taille) touche-t-elle une case solide ? */
function boxBlocked(x, y, half, isSolid) {
  const eps = 1e-6;
  const r0 = Math.floor(y - half);
  const r1 = Math.floor(y + half - eps);
  const c0 = Math.floor(x - half);
  const c1 = Math.floor(x + half - eps);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (isSolid(r, c)) return true;
    }
  }
  return false;
}

/**
 * Déplace `e` ({x, y}) de `dist` cases dans la direction (dx, dy) (un seul axe).
 * Si un coin bloque, l'entité glisse vers l'axe de la case libre (confort de jeu).
 * @param {(r:number,c:number)=>boolean} isSolid
 * @returns {boolean} true si l'entité a bougé
 */
export function moveEntity(e, dx, dy, dist, half, isSolid) {
  const startX = e.x;
  const startY = e.y;
  while (dist > 1e-6) {
    const s = Math.min(dist, 0.1); // sous-pas pour ne jamais traverser un mur
    dist -= s;
    if (!stepOnce(e, dx, dy, s, half, isSolid)) break;
  }
  return Math.abs(e.x - startX) + Math.abs(e.y - startY) > 1e-6;
}

function stepOnce(e, dx, dy, s, half, isSolid) {
  const nx = e.x + dx * s;
  const ny = e.y + dy * s;
  if (!boxBlocked(nx, ny, half, isSolid)) {
    e.x = nx;
    e.y = ny;
    return true;
  }

  if (dx !== 0) {
    const row = Math.floor(e.y);
    const ahead = Math.floor(e.x + dx * (half + s));
    if (!isSolid(row, ahead)) {
      // La case devant (sur la ligne centrale) est libre : on glisse vers son axe.
      const off = row + 0.5 - e.y;
      if (Math.abs(off) > 1e-4) {
        e.y += Math.sign(off) * Math.min(Math.abs(off), s);
        return true;
      }
    }
    // Mur franc : on colle l'entité au mur.
    const wall = dx > 0 ? ahead - half - 1e-4 : ahead + 1 + half + 1e-4;
    e.x = dx > 0 ? Math.max(e.x, Math.min(wall, e.x + s)) : Math.min(e.x, Math.max(wall, e.x - s));
    return false;
  }

  const col = Math.floor(e.x);
  const ahead = Math.floor(e.y + dy * (half + s));
  if (!isSolid(ahead, col)) {
    const off = col + 0.5 - e.x;
    if (Math.abs(off) > 1e-4) {
      e.x += Math.sign(off) * Math.min(Math.abs(off), s);
      return true;
    }
  }
  const wall = dy > 0 ? ahead - half - 1e-4 : ahead + 1 + half + 1e-4;
  e.y = dy > 0 ? Math.max(e.y, Math.min(wall, e.y + s)) : Math.min(e.y, Math.max(wall, e.y - s));
  return false;
}
