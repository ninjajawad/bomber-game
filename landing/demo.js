/**
 * demo.js — Démo AUTOMATIQUE du vrai jeu pour le hero de la landing.
 *
 * On réutilise tel quel le moteur du jeu (Game, map, bombes, ennemis, rendu) ;
 * seule la manette est remplacée par un BOT qui joue à la place d'un humain :
 * il fuit les explosions, pose des bombes là où elles sont utiles (blocs, ennemis),
 * ramasse les power-ups et rejoint la sortie. Sans son. La démo enchaîne les
 * niveaux (un décor différent à chaque fois) puis recommence en boucle.
 */
import { Game } from '../js/game.js';
import { render } from '../js/render.js';
import { STATE, COLS, ROWS } from '../js/constants.js';
import { computeBlast } from '../js/bomb.js';

const NEIGH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const key = (r, c) => r * COLS + c;

/**
 * Le bot se comporte comme l'objet Input du jeu : `direction` et `consume(action)`.
 * Il réfléchit toutes les ~0,16 s puis suit le chemin choisi image par image.
 */
class Bot {
  constructor() {
    this.game = null;
    this.dir = null;
    this.wantBomb = false;
    this.path = [];
    this.thinkIn = 0;
    this.lastBomb = -9;
    this.mark = { x: 0, y: 0, t: 0 };
  }

  attach(game) {
    this.game = game;
  }

  // --- interface Input attendue par Game / Player ---
  get direction() {
    return this.dir;
  }

  consume(action) {
    if (action === 'bomb' && this.wantBomb) {
      this.wantBomb = false;
      return true;
    }
    return false;
  }

  reset() {
    this.dir = null;
    this.path = [];
    this.wantBomb = false;
  }

  // --- cerveau ---

  update(dt) {
    const g = this.game;
    const p = g.player;
    if (g.state !== STATE.PLAYING || p.dying) {
      this.dir = null;
      return;
    }
    this.thinkIn -= dt;
    if (this.thinkIn <= 0) {
      this.thinkIn = 0.16;
      this.decide();
    }
    this.follow();
    this.unstick(dt);
  }

  passable(r, c) {
    const g = this.game;
    return !g.map.isBlock(r, c) && !g.bombAt(r, c) && !g.flameAt(r, c);
  }

  /** Cases dangereuses : souffle des bombes posées, flammes, ennemis et leurs voisines. */
  dangerSet() {
    const g = this.game;
    const set = new Set();
    for (const b of g.bombs) for (const cell of computeBlast(g.map, g.bombs, b).cells) set.add(key(cell.r, cell.c));
    for (const f of g.flames) if (f.age < f.duration * 0.9) set.add(key(f.r, f.c));
    for (const e of g.enemies) {
      if (!e.alive) continue;
      set.add(key(e.cellR, e.cellC));
      for (const [dr, dc] of NEIGH) set.add(key(e.cellR + dr, e.cellC + dc));
    }
    return set;
  }

  /** Parcours en largeur depuis (r0, c0) ; `avoid` = cases à éviter (sauf le départ). */
  flood(r0, c0, avoid) {
    const dist = new Map([[key(r0, c0), 0]]);
    const prev = new Map();
    const queue = [[r0, c0]];
    for (let i = 0; i < queue.length; i++) {
      const [r, c] = queue[i];
      const d = dist.get(key(r, c));
      if (d >= 26) continue;
      for (const [dr, dc] of NEIGH) {
        const nr = r + dr;
        const nc = c + dc;
        const kk = key(nr, nc);
        if (dist.has(kk) || !this.passable(nr, nc) || (avoid && avoid.has(kk))) continue;
        dist.set(kk, d + 1);
        prev.set(kk, key(r, c));
        queue.push([nr, nc]);
      }
    }
    return { dist, prev };
  }

  pathTo(prev, r0, c0, target) {
    const out = [];
    for (let k = target; k !== key(r0, c0) && k !== undefined; k = prev.get(k)) out.push({ r: Math.floor(k / COLS), c: k % COLS });
    return out.reverse();
  }

  /** Valeur d'une bombe posée en (r, c) : blocs détruits + ennemis touchés (comptés double). */
  bombScore(r, c) {
    const g = this.game;
    const { cells, softHits } = computeBlast(g.map, g.bombs, { r, c, range: g.player.range });
    const set = new Set(cells.map((x) => key(x.r, x.c)));
    const enemies = g.enemies.filter((e) => e.alive && set.has(key(e.cellR, e.cellC))).length;
    return softHits.length + enemies * 4;
  }

  /** Après avoir posé une bombe en (r, c), existe-t-il une case sûre atteignable en peu de pas ? */
  canEscape(r, c, danger) {
    const g = this.game;
    const { cells } = computeBlast(g.map, g.bombs, { r, c, range: g.player.range });
    const blast = new Set(cells.map((x) => key(x.r, x.c)));
    const seen = new Set([key(r, c)]);
    let frontier = [[r, c]];
    for (let step = 0; step < 6 && frontier.length; step++) {
      const next = [];
      for (const [cr, cc] of frontier) {
        for (const [dr, dc] of NEIGH) {
          const nr = cr + dr;
          const nc = cc + dc;
          const kk = key(nr, nc);
          if (seen.has(kk) || !this.passable(nr, nc)) continue;
          if (!blast.has(kk) && !danger.has(kk)) return true;
          seen.add(kk);
          next.push([nr, nc]);
        }
      }
      frontier = next;
    }
    return false;
  }

  canBomb(r, c) {
    const g = this.game;
    const mine = g.bombs.filter((b) => b.owner === g.player).length;
    return mine < g.player.maxBombs && g.clock - this.lastBomb > 0.7 && !g.bombAt(r, c);
  }

  decide() {
    const g = this.game;
    const p = g.player;
    const r = p.cellR;
    const c = p.cellC;
    const danger = this.dangerSet();

    // 1) En danger : fuir vers la case sûre la plus proche
    if (danger.has(key(r, c))) {
      const fl = this.flood(r, c, null);
      let best = null;
      for (const [kk, d] of fl.dist) if (!danger.has(kk) && (!best || d < best.d)) best = { kk, d };
      if (best) {
        this.path = this.pathTo(fl.prev, r, c, best.kk);
        return;
      }
    }

    // 2) Une bombe utile ici, avec une issue de secours ? On la pose.
    if (this.canBomb(r, c) && this.bombScore(r, c) > 0 && this.canEscape(r, c, danger)) {
      this.wantBomb = true;
      this.lastBomb = g.clock;
      this.path = [];
      return;
    }

    // 3) Choisir un but : power-up, sortie, ou meilleure case pour poser une bombe
    const fl = this.flood(r, c, danger);
    let goal = null;
    let bestD = Infinity;
    for (const it of g.items) {
      const d = fl.dist.get(key(it.r, it.c));
      if (d !== undefined && d < bestD) {
        bestD = d;
        goal = key(it.r, it.c);
      }
    }
    const ex = g.map.exit;
    if (goal === null && ex.revealed && g.enemiesAlive === 0 && fl.dist.has(key(ex.r, ex.c))) goal = key(ex.r, ex.c);
    if (goal === null) {
      const spots = [...fl.dist].filter(([, d]) => d > 0 && d <= 16).sort((a, b) => a[1] - b[1]);
      for (const [kk] of spots) {
        const rr = Math.floor(kk / COLS);
        const cc = kk % COLS;
        if (this.bombScore(rr, cc) > 0 && this.canEscape(rr, cc, danger)) {
          goal = kk;
          break;
        }
      }
    }
    if (goal === null) {
      // Rien d'intéressant : on se promène
      const far = [...fl.dist].filter(([, d]) => d >= 3 && d <= 12);
      if (far.length) goal = far[Math.floor(Math.random() * far.length)][0];
    }
    this.path = goal !== null ? this.pathTo(fl.prev, r, c, goal) : [];
  }

  /** Traduit le chemin en direction (on se recentre d'abord sur l'axe du couloir). */
  follow() {
    const p = this.game.player;
    while (this.path.length && p.cellR === this.path[0].r && p.cellC === this.path[0].c &&
           Math.abs(p.x - (p.cellC + 0.5)) + Math.abs(p.y - (p.cellR + 0.5)) < 0.2) this.path.shift();
    if (!this.path.length) {
      // à l'arrêt : on revient doucement au centre de la case
      const dx = p.cellC + 0.5 - p.x;
      const dy = p.cellR + 0.5 - p.y;
      this.dir = Math.abs(dx) > 0.12 ? (dx > 0 ? 'right' : 'left') : Math.abs(dy) > 0.12 ? (dy > 0 ? 'down' : 'up') : null;
      return;
    }
    const n = this.path[0];
    const dr = n.r - p.cellR;
    const dc = n.c - p.cellC;
    if (dc !== 0) {
      const off = p.y - (p.cellR + 0.5);
      this.dir = Math.abs(off) > 0.18 ? (off > 0 ? 'up' : 'down') : dc > 0 ? 'right' : 'left';
    } else if (dr !== 0) {
      const off = p.x - (p.cellC + 0.5);
      this.dir = Math.abs(off) > 0.18 ? (off > 0 ? 'left' : 'right') : dr > 0 ? 'down' : 'up';
    } else {
      const dx = n.c + 0.5 - p.x;
      const dy = n.r + 0.5 - p.y;
      this.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    }
  }

  /** Si le bot ne bouge plus alors qu'il veut avancer, on replanifie. */
  unstick(dt) {
    const p = this.game.player;
    this.mark.t += dt;
    if (this.mark.t < 1.2) return;
    if (this.dir && Math.hypot(p.x - this.mark.x, p.y - this.mark.y) < 0.1) {
      this.path = [];
      this.thinkIn = 0;
    }
    this.mark = { x: p.x, y: p.y, t: 0 };
  }
}

// ---------------------------------------------------------------------------
// Boucle de la démo
// ---------------------------------------------------------------------------

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Appareil probablement lent : la démo tourne alors à 30 images/s sans particules d'ambiance. */
function detectLite() {
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  return cores <= 4 || memory <= 4 || window.innerWidth < 700 || !!(navigator.connection && navigator.connection.saveData);
}

/**
 * @param {{canvas: HTMLCanvasElement, frame: HTMLElement}} els
 *   frame = élément observé : la démo ne tourne que lorsqu'il est visible.
 */
export function startDemo({ canvas, frame }) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const bot = new Bot();
  const game = new Game(bot);
  bot.attach(game);
  game.difficulty = 'easy';
  let lite = detectLite();
  let clearSeen = false;

  function newRun() {
    game.player.setHero('dragon'); // héros légendaire : plus spectaculaire (aura, portée 4)
    game.player.name = '';
    game.startNewGame();
    game.stateTimer = 0.05; // pas d'écran d'introduction : on joue tout de suite
    if (lite) game.ambience = null;
  }

  /** Un pas de simulation + supervision (niveaux enchaînés, redémarrage en boucle). */
  function tick(dt) {
    bot.update(dt);
    game.update(dt);
    if (game.state === STATE.INTRO) game.stateTimer = Math.min(game.stateTimer, 0.05);
    if (game.state === STATE.LEVEL_CLEAR) {
      if (!clearSeen) game.stateTimer = Math.min(game.stateTimer, 1.2); // écran « niveau terminé » court
      clearSeen = true;
    } else {
      clearSeen = false;
    }
    if (game.state === STATE.GAME_OVER || game.level > 5) newRun();
    else if (game.state === STATE.PLAYING && game.levelElapsed > 36) {
      game.startLevel(game.level + 1); // niveau trop long : on passe au suivant (autre décor)
      game.stateTimer = 0.05;
      if (lite) game.ambience = null;
    }
  }

  const draw = () => {
    if (game.state !== STATE.INTRO) render(game, ctx);
  };

  newRun();
  tick(0.06); // sort de l'écran d'intro : la première image est déjà celle du jeu en cours
  window.__landingDemo = { game, bot }; // accès pour les tests / la console

  // Mouvement réduit : on avance la partie de quelques secondes et on affiche une image fixe
  if (reduceMotion) {
    for (let i = 0; i < 480; i++) tick(1 / 60);
    draw();
    return { isLite: () => lite, isStatic: true };
  }

  let running = false;
  let raf = 0;
  let prev = 0;
  let acc = 0;
  let slow = 0;
  let frames = 0;

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    frames += 1;
    // Moniteur de fluidité : trop d'images lentes au démarrage => mode léger
    if (!lite && frames > 20 && frames <= 140 && dt > 0.026) slow += 1;
    if (!lite && frames === 140 && slow > 40) {
      lite = true;
      game.ambience = null;
    }
    acc += dt;
    if (lite && acc < 1 / 30) return; // 30 images/s en mode léger
    tick(acc);
    acc = 0;
    draw();
  }

  const start = () => {
    if (running) return;
    running = true;
    prev = performance.now();
    raf = requestAnimationFrame(loop);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  // La démo ne tourne que quand elle est visible et que l'onglet est actif
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => (entries[0].isIntersecting && !document.hidden ? start() : stop()), { threshold: 0.12 }).observe(frame);
  } else {
    start();
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  draw();
  return { isLite: () => lite, isStatic: false };
}
