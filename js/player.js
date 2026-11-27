/**
 * player.js — Le joueur : déplacement, statistiques (power-ups), états temporaires.
 */
import { CFG, DIRS } from './constants.js';
import { moveEntity } from './map.js';
import { HEROES_BY_ID, STARTER_ID } from './heroes.js';

export const PLAYER_HALF = 0.34; // demi-taille de la boîte de collision (en cases)

export class Player {
  constructor() {
    this.name = ''; // pseudo affiché au-dessus du personnage
    this.skin = STARTER_ID; // id du héros incarné (voir heroes.js)
    this.resetStats();
    this.spawn();
  }

  /** Choisit le héros incarné : ses stats deviennent les stats de départ. */
  setHero(heroId) {
    this.skin = heroId in HEROES_BY_ID ? heroId : STARTER_ID;
    this.resetStats();
  }

  /** Statistiques de départ (nouvelle partie) : celles du héros choisi. */
  resetStats() {
    const { stats } = HEROES_BY_ID[this.skin];
    this.maxBombs = stats.bombs;
    this.range = stats.range;
    this.speed = CFG.playerSpeed * stats.speed;
    this.maxHp = stats.hp; // points de vie par vie (1 à 3)
    this.hp = this.maxHp;
    this.remote = false; // détonateur
    this.passBombs = false; // traverse-bombes
  }

  /** Placement au point de départ (début de niveau ou réapparition). */
  spawn(invuln = 0) {
    this.x = 1.5;
    this.y = 1.5;
    this.dir = 'down';
    this.moving = false;
    this.animTime = 0;
    this.placeTimer = 0; // pose de bombe : animation "bras levés"
    this.shield = 0;
    this.invuln = invuln;
    this.dying = false;
    this.deathTimer = 0;
    this.teleCd = 0; // délai avant de pouvoir réutiliser un téléporteur
    this.hp = this.maxHp;
  }

  /** Perte d'un power-up "temporaire" à la mort. */
  loseTemporaryPowerUps() {
    this.remote = false;
    this.passBombs = false;
    this.shield = 0;
  }

  get cellR() {
    return Math.floor(this.y);
  }

  get cellC() {
    return Math.floor(this.x);
  }

  /** Vulnérable aux flammes et aux ennemis ? */
  get vulnerable() {
    return !this.dying && this.invuln <= 0 && this.shield <= 0;
  }

  update(dt, game, input) {
    if (this.dying) {
      this.deathTimer += dt;
      return;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.shield > 0) this.shield -= dt;
    if (this.placeTimer > 0) this.placeTimer -= dt;
    if (this.teleCd > 0) this.teleCd -= dt;

    const dirName = input.direction;
    this.moving = false;
    if (dirName) {
      this.dir = dirName;
      const d = DIRS[dirName];
      const slow = game.map.specialAt(this.cellR, this.cellC)?.type === 'mud' ? 0.5 : 1; // boue : vitesse /2
      this.moving = moveEntity(this, d.x, d.y, this.speed * slow * dt, PLAYER_HALF, (r, c) => this.#solid(game, r, c));
    }
    this.animTime = this.moving ? this.animTime + dt : 0;

    // Un bombe posée sous nos pieds redevient solide dès qu'on l'a quittée.
    for (const b of game.bombs) {
      if (!b.escaping || b.owner !== this) continue;
      const overlapX = Math.abs(this.x - (b.c + 0.5)) < 0.5 + PLAYER_HALF;
      const overlapY = Math.abs(this.y - (b.r + 0.5)) < 0.5 + PLAYER_HALF;
      if (!(overlapX && overlapY)) b.escaping = false;
    }
  }

  #solid(game, r, c) {
    if (game.map.isBlock(r, c)) return true;
    if (this.passBombs) return false;
    const bomb = game.bombAt(r, c);
    return !!bomb && !bomb.escaping;
  }

  /** Index de frame de marche 0..3. */
  get walkFrame() {
    return Math.floor(this.animTime * 9) % 4;
  }
}
