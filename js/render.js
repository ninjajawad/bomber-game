/**
 * render.js — Dessin du jeu sur le canvas 2D (aucune logique de gameplay ici).
 */
import { COLS, ROWS, TILE, WIDTH, HEIGHT, PALETTE as P, STATE, CFG } from './constants.js';
import { sprites } from '../assets/sprites.js';
import { HEROES_BY_ID, rarityColor } from './heroes.js';
import { MAP_THEMES } from './themes.js';

const FONT = '"Courier New", Courier, monospace';
const ROT = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

/** Dessine un sprite 16x16 centré sur (cx, cy), à l'échelle `scale` (1 = une case). */
function drawSprite(ctx, img, cx, cy, scale = 1) {
  const s = TILE * scale;
  ctx.drawImage(img, Math.round(cx - s / 2), Math.round(cy - s / 2), s, s);
}

/** Variante de tuile (0-3) déterministe pour une case : casse la répétition du décor. */
function variantAt(r, c, n = 4) {
  return (((r * 73856093) ^ (c * 19349663)) >>> 0) % n;
}

/** '#rrggbb' -> 'rgba(r,g,b,a)' */
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Aura lumineuse au sol : couleur et intensité selon la rareté du héros. */
function drawAura(ctx, x, y, rarity, clock) {
  const strength = { rare: 0.28, epic: 0.4, legendary: 0.55 }[rarity];
  if (!strength) return;
  const color = rarityColor(rarity);
  const pulse = 1 + Math.sin(clock * 3) * 0.08;
  const r = (rarity === 'legendary' ? 46 : 36) * pulse;
  const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
  grad.addColorStop(0, rgba(color, strength));
  grad.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawText(ctx, text, x, y, size, color, align = 'center') {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.outline;
  ctx.fillText(text, x + size / 12, y + size / 12);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function render(game, ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  if (game.state === STATE.MENU) {
    drawMenuBackdrop(ctx, game.clock);
    return;
  }

  ctx.save();
  if (game.shake > 0) {
    const m = game.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  drawWorld(game, ctx);
  ctx.restore();

  // Flash blanc d'explosion
  if (game.flash > 0) {
    ctx.globalAlpha = Math.min(0.45, game.flash * 0.6);
    ctx.fillStyle = P.flash;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
  }

  if (game.state === STATE.INTRO) drawIntro(game, ctx);
  else if (game.state === STATE.LEVEL_CLEAR) drawLevelClear(game, ctx);
  else if (game.state === STATE.PAUSE || game.state === STATE.GAME_OVER) {
    ctx.fillStyle = P.shade;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

// ---------------------------------------------------------------------------
// Monde
// ---------------------------------------------------------------------------

function drawWorld(game, ctx) {
  const { map } = game;

  // Sol (variantes de tuiles + ombre portée sous les blocs)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      ctx.drawImage(sprites.floor((r + c) & 1, variantAt(r, c)), c * TILE, r * TILE, TILE, TILE);
      if (!map.isBlock(r, c) && map.isBlock(r - 1, c)) {
        ctx.fillStyle = P.floorShade;
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE * 0.28);
      }
    }
  }

  // Cases spéciales (map piégée) : téléporteurs, boue, zones qui explosent
  for (const cell of map.special.values()) drawSpecial(ctx, cell, game.clock, map);

  // Sortie
  const ex = map.exit;
  if (ex.revealed) {
    const open = game.enemiesAlive === 0;
    const frame = Math.floor(game.clock * 6) % 4;
    ctx.drawImage(sprites.exit(open, frame), ex.c * TILE, ex.r * TILE, TILE, TILE);
  }

  // Power-ups (flottent doucement)
  for (const item of game.items) {
    const bob = Math.sin(item.age * 5) * 2.5;
    const blink = item.age > 0 && item.immune > 0 ? 0.7 + 0.3 * Math.sin(item.age * 30) : 1;
    ctx.globalAlpha = blink;
    drawSprite(ctx, sprites.item(item.type), (item.c + 0.5) * TILE, (item.r + 0.5) * TILE + bob, 0.85);
    ctx.globalAlpha = 1;
  }

  // Blocs
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map.isHard(r, c)) ctx.drawImage(sprites.hard(variantAt(r, c, 3)), c * TILE, r * TILE, TILE, TILE);
      else if (map.isSoft(r, c)) ctx.drawImage(sprites.soft(variantAt(c, r, 3)), c * TILE, r * TILE, TILE, TILE);
    }
  }

  // Ambiance (braises, flocons...) : sous les bombes, flammes et personnages
  if (game.ambience) game.ambience.draw(ctx);

  // Bombes (pulsation + mèche qui clignote, accélère avant l'explosion)
  for (const b of game.bombs) drawBomb(ctx, b, game.clock);

  // Flammes
  for (const f of game.flames) drawFlame(ctx, f);

  // Entités triées par profondeur
  const drawables = [];
  for (const e of game.enemies) drawables.push({ y: e.y, draw: () => drawEnemy(ctx, e) });
  drawables.push({ y: game.player.y, draw: () => drawPlayer(ctx, game.player, game.clock) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Particules
  for (const p of game.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2.5);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Popups de score
  for (const t of game.popups) {
    ctx.globalAlpha = Math.max(0, 1 - t.age / 1.1);
    drawText(ctx, t.text, t.x, t.y, 20, t.color);
  }
  ctx.globalAlpha = 1;

  // Ombre douce sur les bords de la scène
  if (game.vignette && game.themeId !== 'base') ctx.drawImage(game.vignette, 0, 0);

  drawBossBar(ctx, game);
  if (game.banner) {
    const a = Math.min(1, game.banner.age * 4, (2.2 - game.banner.age) * 2);
    ctx.globalAlpha = Math.max(0, a);
    drawText(ctx, game.banner.text, WIDTH / 2, HEIGHT * 0.2, 54, P.accent);
    ctx.globalAlpha = 1;
  }
}

/** Barre de vie du boss, en haut de la scène. */
function drawBossBar(ctx, game) {
  const boss = game.rules.state && game.rules.state.boss;
  if (!boss || !boss.alive) return;
  const w = Math.min(420, WIDTH * 0.6);
  const x = (WIDTH - w) / 2;
  const y = 10;
  ctx.fillStyle = P.shade;
  ctx.fillRect(x - 4, y - 4, w + 8, 26);
  ctx.fillStyle = P.outline;
  ctx.fillRect(x, y, w, 18);
  ctx.fillStyle = boss.hurtFlash > 0 ? P.ink : P.danger;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, boss.hp / boss.maxHp), 14);
  ctx.fillStyle = P.shade;
  for (let i = 1; i < boss.maxHp; i++) ctx.fillRect(x + 2 + ((w - 4) * i) / boss.maxHp - 1, y + 2, 2, 14);
  drawText(ctx, 'BOSS', WIDTH / 2, y + 36, 16, P.ink);
}

/** Téléporteur, boue ou zone piégée (repos / alerte clignotante / explosion). */
function drawSpecial(ctx, cell, clock, map) {
  const x = cell.c * TILE;
  const y = cell.r * TILE;
  if (cell.type === 'tele') {
    ctx.drawImage(sprites.teleporter(cell.pair, Math.floor(clock * 5) % 4), x, y, TILE, TILE);
  } else if (cell.type === 'mud') {
    ctx.drawImage(sprites.mud(), x, y, TILE, TILE);
  } else if (cell.type === 'hazard') {
    const phase = map.hazardPhase(cell, clock);
    if (phase === 2) {
      drawFlame(ctx, { r: cell.r, c: cell.c, kind: 'center', dir: null, frame: Math.floor(clock * 10) % 3 + 1 });
    } else {
      const blink = phase === 1 && Math.floor(clock * 8) % 2 === 0;
      ctx.drawImage(sprites.hazard(phase === 1 && blink ? 1 : 0), x, y, TILE, TILE);
    }
  }
}

function drawBomb(ctx, b, clock) {
  const cx = (b.c + 0.5) * TILE;
  const cy = (b.r + 0.5) * TILE;
  const urgency = b.remote ? 0 : Math.max(0, 1 - b.timer / 1.2);
  const pulse = 1 + Math.sin(b.age * (6 + urgency * 14)) * (0.06 + urgency * 0.05);
  const flash = !b.remote && b.timer < 0.9 && Math.floor(b.age * 10) % 2 === 0;

  ctx.fillStyle = P.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const s = TILE * 0.9 * pulse;
  ctx.drawImage(sprites.bomb(flash), Math.round(cx - s / 2), Math.round(cy - s / 2 - 2 + (TILE * 0.9 - s) / 2), s, s);

  // Étincelle de la mèche
  const k = s / 16;
  const blink = Math.floor(clock * (8 + urgency * 14)) % 2;
  ctx.fillStyle = blink ? P.sparkA : P.sparkB;
  ctx.fillRect(Math.round(cx - s / 2 + 10 * k), Math.round(cy - s / 2 - 2 + 0), k * 2, k * 2);
}

function drawFlame(ctx, f) {
  const img = sprites.flame(f.kind, f.frame);
  const cx = (f.c + 0.5) * TILE;
  const cy = (f.r + 0.5) * TILE;
  ctx.save();
  ctx.translate(cx, cy);
  if (f.dir === 'up' || f.dir === 'down') ctx.rotate(f.kind === 'end' ? ROT[f.dir] : Math.PI / 2);
  else if (f.dir === 'left') ctx.rotate(Math.PI);
  ctx.drawImage(img, -TILE / 2, -TILE / 2, TILE, TILE);
  ctx.restore();
}

function drawPlayer(ctx, p, clock) {
  const px = p.x * TILE;
  const py = p.y * TILE;

  // Ombre
  ctx.fillStyle = P.shadow;
  ctx.beginPath();
  ctx.ellipse(px, py + 15, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const hero = HEROES_BY_ID[p.skin];
  if (hero && !p.dying) drawAura(ctx, px, py + 2, hero.rarity, clock);

  if (p.dying) {
    const t = Math.min(1, p.deathTimer / CFG.deathDuration);
    ctx.save();
    ctx.translate(px, py - 6);
    ctx.rotate(t * Math.PI * 6);
    ctx.globalAlpha = 1 - t * 0.9;
    const s = TILE * (1 - t * 0.7);
    ctx.drawImage(sprites.player('down', 0, true, p.skin), -s / 2, -s / 2, s, s);
    ctx.restore();
    return;
  }

  // Clignote pendant l'invincibilité de réapparition
  if (p.invuln > 0 && Math.floor(clock * 14) % 2 === 0) return;

  const frame = p.moving ? p.walkFrame : 0;
  const img = sprites.player(p.dir, frame, p.placeTimer > 0, p.skin);
  ctx.drawImage(img, Math.round(px - TILE / 2), Math.round(py - TILE / 2 - 9), TILE, TILE);

  // Pseudo au-dessus du personnage
  if (p.name) {
    ctx.font = `bold 13px ${FONT}`;
    const w = ctx.measureText(p.name).width + 10;
    ctx.fillStyle = P.shade;
    ctx.fillRect(Math.round(px - w / 2), Math.round(py - 46), w, 17);
    drawText(ctx, p.name, px, py - 37, 13, P.ink);
  }

  // Bulle de bouclier
  if (p.shield > 0) {
    const fading = p.shield < 2 && Math.floor(clock * 10) % 2 === 0;
    if (!fading) {
      const pulse = 1 + Math.sin(clock * 6) * 0.05;
      ctx.beginPath();
      ctx.arc(px, py - 4, 27 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = P.puShield;
      ctx.globalAlpha = 0.28;
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.helmHi;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function drawEnemy(ctx, e) {
  const px = e.x * TILE;
  const bob = e.type === 'ghost' ? Math.sin(e.animTime * 4) * 3 : 0;
  const py = e.y * TILE + bob;

  ctx.fillStyle = P.shadow;
  ctx.beginPath();
  ctx.ellipse(px, e.y * TILE + 15, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const frame = Math.floor(e.animTime * (e.type === 'chaser' ? 8 : 4)) % 2;
  const img = sprites.enemy(e.type, frame);

  if (!e.alive) {
    const t = 1 - Math.max(0, e.dying) / 0.5;
    if (Math.floor(t * 12) % 2 === 0) return;
    const s = 1 - t * 0.6;
    ctx.globalAlpha = 1 - t;
    drawSprite(ctx, img, px, py - 6, s);
    ctx.globalAlpha = 1;
    return;
  }

  if (e.type === 'boss') {
    // Plus gros ; il clignote avant de charger et quand il est touché
    const s = TILE * 1.7;
    const windup = e.phase === 'windup' && Math.floor(e.animTime * 14) % 2 === 0;
    ctx.drawImage(img, Math.round(px - s / 2), Math.round(py - s / 2 - 12), s, s);
    if (windup || e.hurtFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = windup ? 0.55 : Math.min(0.7, e.hurtFlash);
      ctx.drawImage(img, Math.round(px - s / 2), Math.round(py - s / 2 - 12), s, s);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    return;
  }
  if (e.type === 'ghost') ctx.globalAlpha = 0.82;
  ctx.drawImage(img, Math.round(px - TILE / 2), Math.round(py - TILE / 2 - 7), TILE, TILE);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Écrans de transition
// ---------------------------------------------------------------------------

function drawIntro(game, ctx) {
  const t = 1 - game.stateTimer / CFG.introDuration; // 0 → 1
  const fade = t < 0.8 ? 0.7 : 0.7 * (1 - (t - 0.8) / 0.2);
  ctx.fillStyle = P.bg;
  ctx.globalAlpha = fade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalAlpha = 1;
  const slide = Math.min(1, t * 5);
  const x = WIDTH / 2 + (1 - slide) * -WIDTH * 0.6;
  const theme = MAP_THEMES[game.themeId];
  if (game.mode.challenge) {
    drawText(ctx, 'DÉFI', WIDTH / 2, HEIGHT / 2 - 100, 26, P.inkDim);
    drawText(ctx, game.mode.name.toUpperCase(), x, HEIGHT / 2 - 50, 60, P.accent);
    game.mode.rules.slice(0, 2).forEach((line, i) => {
      drawText(ctx, line.length > 70 ? `${line.slice(0, 67)}…` : line, WIDTH / 2, HEIGHT / 2 + 14 + i * 30, 18, P.ink);
    });
  } else {
    drawText(ctx, `NIVEAU ${game.level}`, x, HEIGHT / 2 - 40, 64, P.accent);
    drawText(ctx, 'Elimine tous les ennemis, puis trouve la sortie', WIDTH / 2, HEIGHT / 2 + 20, 20, P.ink);
  }
  if (theme) drawText(ctx, `— ${theme.name} —`, WIDTH / 2, HEIGHT / 2 + 100, 22, P.inkDim);
}

function drawLevelClear(game, ctx) {
  ctx.fillStyle = P.shade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const bounce = Math.sin(game.clock * 6) * 4;
  drawText(ctx, game.mode.challenge ? 'DÉFI RÉUSSI !' : 'NIVEAU TERMINE !', WIDTH / 2, HEIGHT / 2 - 90 + bounce, 52, P.good);
  if (game.bonus) {
    drawText(ctx, `Bonus de niveau   +${game.bonus.base}`, WIDTH / 2, HEIGHT / 2 - 10, 26, P.ink);
    drawText(ctx, `Bonus de temps    +${game.bonus.time}`, WIDTH / 2, HEIGHT / 2 + 30, 26, P.ink);
    drawText(ctx, `SCORE  ${game.score}`, WIDTH / 2, HEIGHT / 2 + 90, 36, P.accent);
  }
}

// ---------------------------------------------------------------------------
// Fond animé du menu : mini-scène qui tourne en boucle
// ---------------------------------------------------------------------------

function drawMenuBackdrop(ctx, clock) {
  // Décor déterministe (pas d'aléatoire pour éviter le scintillement)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const hard = r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0);
      const soft = !hard && ((r * 7 + c * 13) % 5 === 0) && !(r < 3 && c < 3);
      ctx.drawImage(sprites.floor((r + c) & 1), c * TILE, r * TILE, TILE, TILE);
      if (hard) ctx.drawImage(sprites.hard(), c * TILE, r * TILE, TILE, TILE);
      else if (soft) ctx.drawImage(sprites.soft(), c * TILE, r * TILE, TILE, TILE);
    }
  }

  // Bombe qui explose en boucle (cycle de 4 s)
  const cycle = clock % 4;
  const bombR = 5;
  const bombC = 7;
  if (cycle < 2.5) {
    drawBomb(ctx, { r: bombR, c: bombC, age: cycle, timer: 2.5 - cycle, remote: false }, clock);
  } else {
    const age = cycle - 2.5;
    const frame = Math.min(3, Math.floor((age / CFG.flameDuration) * 4));
    if (age < CFG.flameDuration) {
      const cells = [['center', null, 0, 0]];
      for (let i = 1; i <= 3; i++) {
        const kind = i === 3 ? 'end' : 'arm';
        cells.push([kind, 'right', 0, i], [kind, 'left', 0, -i], [kind, 'down', i, 0], [kind, 'up', -i, 0]);
      }
      for (const [kind, dir, dr, dc] of cells) {
        drawFlame(ctx, { r: bombR + dr, c: bombC + dc, kind, dir, frame });
      }
    }
  }

  // Joueur qui fait des allers-retours + ballon qui patrouille
  const span = (COLS - 3) * TILE;
  const pt = (clock * 90) % (span * 2);
  const goingRight = pt < span;
  const px = TILE * 1.5 + (goingRight ? pt : span * 2 - pt);
  const frame = Math.floor(clock * 9) % 4;
  ctx.drawImage(sprites.player(goingRight ? 'right' : 'left', frame), Math.round(px - TILE / 2), TILE * 1 + 3, TILE, TILE);

  const bt = (clock * 50) % (span * 2);
  const bx = TILE * 1.5 + (bt < span ? bt : span * 2 - bt);
  ctx.drawImage(sprites.enemy('balloon', Math.floor(clock * 4) % 2), Math.round(bx - TILE / 2), TILE * 11 - 4, TILE, TILE);
  ctx.drawImage(sprites.enemy('chaser', Math.floor(clock * 8) % 2), Math.round(WIDTH - bx - TILE / 2), TILE * 9 - 4, TILE, TILE);

  ctx.fillStyle = P.shade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}
