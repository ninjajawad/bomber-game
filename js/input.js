/**
 * input.js — Gestion du clavier et des contrôles tactiles.
 *
 * - Directions : flèches et/ou ZQSD selon la préférence du profil (setScheme).
 *   La dernière touche enfoncée prime.
 * - Actions ponctuelles (bombe, détonateur, pause, valider) : file "pressed"
 *   consommée avec consume().
 * - Le clavier est ignoré dans les champs de saisie et quand une fenêtre
 *   modale (profil, connexion) est ouverte.
 */

const ARROW_KEYS = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' };
const LETTER_KEYS = { z: 'up', w: 'up', s: 'down', q: 'left', a: 'left', d: 'right' };
const COMMON_KEYS = { ' ': 'bomb', e: 'detonate', p: 'pause', escape: 'pause', enter: 'confirm' };

const DIR_ACTIONS = new Set(['up', 'down', 'left', 'right']);
const IGNORED_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export class Input {
  constructor() {
    this.dirStack = []; // directions maintenues, la dernière est prioritaire
    this.pressed = new Set(); // actions déclenchées depuis le dernier consume()
    this.bombHeld = false;
    this.scheme = 'both'; // 'both' | 'arrows' | 'zqsd'

    window.addEventListener('keydown', (e) => this.#onKey(e, true));
    window.addEventListener('keyup', (e) => this.#onKey(e, false));
    window.addEventListener('blur', () => this.reset());
  }

  /** Choisit les touches de déplacement : 'both', 'arrows' ou 'zqsd'. */
  setScheme(scheme) {
    this.scheme = ['both', 'arrows', 'zqsd'].includes(scheme) ? scheme : 'both';
    this.reset();
  }

  /** Direction courante ('up' | 'down' | 'left' | 'right') ou null. */
  get direction() {
    return this.dirStack.length ? this.dirStack[this.dirStack.length - 1] : null;
  }

  /** Retourne true une seule fois par pression de l'action. */
  consume(action) {
    return this.pressed.delete(action);
  }

  /** Vide tous les états (perte de focus, changement d'écran). */
  reset() {
    this.dirStack.length = 0;
    this.pressed.clear();
    this.bombHeld = false;
  }

  /** API commune clavier / tactile. */
  press(action) {
    if (DIR_ACTIONS.has(action)) {
      if (!this.dirStack.includes(action)) this.dirStack.push(action);
    } else {
      this.pressed.add(action);
      if (action === 'bomb') this.bombHeld = true;
    }
  }

  release(action) {
    if (DIR_ACTIONS.has(action)) {
      this.dirStack = this.dirStack.filter((d) => d !== action);
    } else if (action === 'bomb') {
      this.bombHeld = false;
    }
  }

  /** Traduit une touche en action selon le schéma choisi. */
  #lookup(key) {
    if (COMMON_KEYS[key]) return COMMON_KEYS[key];
    if (this.scheme !== 'zqsd' && ARROW_KEYS[key]) return ARROW_KEYS[key];
    if (this.scheme !== 'arrows' && LETTER_KEYS[key]) return LETTER_KEYS[key];
    return null;
  }

  #onKey(e, down) {
    if (document.body.classList.contains('modal-open')) return; // fenêtre profil ouverte
    if (e.target && IGNORED_TAGS.has(e.target.tagName)) return; // saisie de texte
    const action = this.#lookup(e.key.toLowerCase());
    if (!action) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Évite le scroll de la page et l'activation de boutons focalisés avec Espace/Entrée.
    e.preventDefault();
    if (down) {
      if (e.repeat && !DIR_ACTIONS.has(action)) return;
      this.press(action);
    } else {
      this.release(action);
    }
  }
}
