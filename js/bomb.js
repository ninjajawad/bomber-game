/**
 * bomb.js — Bombes posées et calcul de la zone d'explosion en croix.
 */

export class Bomb {
  /**
   * @param {number} r ligne
   * @param {number} c colonne
   * @param {number} range portée en cases
   * @param {object} owner joueur qui l'a posée
   * @param {number} fuse durée de la mèche (s)
   * @param {boolean} remote déclenchable à distance
   */
  constructor(r, c, range, owner, fuse, remote) {
    this.r = r;
    this.c = c;
    this.range = range;
    this.owner = owner;
    this.timer = fuse;
    this.fuse = fuse;
    this.remote = remote;
    this.age = 0;
    /** Tant que le poseur est encore sur la case, la bombe ne le bloque pas. */
    this.escaping = true;
  }

  update(dt) {
    this.age += dt;
    this.timer -= dt;
  }
}

/** Une case de flamme à l'écran. kind : 'center' | 'arm' | 'end'. */
export class Flame {
  constructor(r, c, kind, dir, duration) {
    this.r = r;
    this.c = c;
    this.kind = kind;
    this.dir = dir; // 'up' | 'down' | 'left' | 'right' | null
    this.age = 0;
    this.duration = duration;
  }

  get done() {
    return this.age >= this.duration;
  }

  /** Index de frame 0..3 pour l'animation. */
  get frame() {
    return Math.min(3, Math.floor((this.age / this.duration) * 4));
  }
}

const ARMS = [
  ['up', -1, 0],
  ['down', 1, 0],
  ['left', 0, -1],
  ['right', 0, 1],
];

/**
 * Calcule la zone touchée par une bombe.
 * - s'arrête sur un mur incassable
 * - détruit le premier bloc destructible rencontré (et s'arrête)
 * - s'arrête sur une autre bombe (qui sera déclenchée en chaîne)
 * @returns {{cells: {r,c,kind,dir}[], softHits: {r,c}[], bombHits: {r,c}[]}}
 */
export function computeBlast(map, bombs, bomb) {
  const cells = [{ r: bomb.r, c: bomb.c, kind: 'center', dir: null }];
  const softHits = [];
  const bombHits = [];

  for (const [dir, dr, dc] of ARMS) {
    for (let i = 1; i <= bomb.range; i++) {
      const r = bomb.r + dr * i;
      const c = bomb.c + dc * i;
      if (map.isHard(r, c)) break;

      if (map.isSoft(r, c)) {
        cells.push({ r, c, kind: 'end', dir });
        softHits.push({ r, c });
        break;
      }

      const other = bombs.find((b) => b !== bomb && b.r === r && b.c === c);
      if (other) {
        cells.push({ r, c, kind: 'end', dir });
        bombHits.push({ r, c });
        break;
      }

      const last = i === bomb.range || map.isHard(r + dr, c + dc);
      cells.push({ r, c, kind: last ? 'end' : 'arm', dir });
    }
  }
  return { cells, softHits, bombHits };
}
