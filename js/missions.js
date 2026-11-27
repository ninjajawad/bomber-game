/**
 * missions.js — Suivi automatique des missions pendant les parties, validation
 * et réclamation des récompenses.
 *
 * Le jeu envoie des événements (block, kill, pickup, level, run, challenge...) ;
 * le tracker fait avancer les missions actives du joueur connecté. L'état est
 * enregistré dans son profil (localStorage) et synchronisé avec Supabase par
 * cloud.js (table joueur_missions) ; sans connexion, il reste en local.
 */
import * as store from './profile.js';
import { HEROES_BY_ID, DUPLICATE_REFUND } from './heroes.js';
import {
  CAMPAIGN, MISSIONS_BY_ID, dailyIds, todayStr, normalizeState, mergeStates, entryOf, isUnlocked, isComplete, claimableCount,
} from './missions-data.js';

class MissionTracker {
  constructor() {
    this.state = null; // état du joueur connecté (null si invité)
    this.dirty = false;
    this.timer = null;
    this.streak = 0; // ennemis tués d'affilée sans mourir (partie en cours)
    this.onComplete = null; // callback(mission) : mission tout juste terminée
    this.onChange = null; // callback() : l'affichage doit se mettre à jour
  }

  /** (Re)lie le tracker au profil connecté (ou null). */
  bind(profile) {
    if (this.dirty) this.flush(true);
    this.state = profile ? normalizeState(profile.missions) : null;
    this.streak = 0;
    this.#changed();
  }

  /** Nouvelle partie : la série « sans mourir » repart de zéro. */
  newRun() {
    this.streak = 0;
  }

  /** Missions qui peuvent progresser maintenant. */
  #active() {
    const daily = dailyIds(this.state.daily.date).map((id) => MISSIONS_BY_ID[id]);
    return [...CAMPAIGN.filter((m) => isUnlocked(this.state, m)), ...daily];
  }

  /** Reçoit un événement du jeu. */
  record(evt, payload = {}) {
    if (evt === 'kill') this.streak += 1;
    if (evt === 'death') this.streak = 0;
    if (!this.state) return;
    if (this.state.daily.date !== todayStr()) {
      this.state = normalizeState(this.state); // minuit passé : nouveaux défis du jour
      this.#changed();
    }
    const completed = [];
    for (const m of this.#active()) {
      const entry = entryOf(this.state, m);
      if (entry.p >= m.goal) continue;
      const t = m.track;
      let next = entry.p;
      if (t.streak) {
        if (evt === 'kill') next = Math.max(next, this.streak);
      } else if (t.evt === evt && (!t.when || t.when(payload))) {
        if (t.add !== undefined) next += typeof t.add === 'function' ? t.add(payload) : t.add;
        if (t.max) next = Math.max(next, t.max(payload));
      }
      next = Math.min(m.goal, next);
      if (next !== entry.p) {
        entry.p = next;
        this.dirty = true;
        if (next >= m.goal) completed.push(m);
      }
    }
    if (this.dirty) {
      this.#scheduleSave();
      this.#changed();
    }
    // Une mission terminée est enregistrée tout de suite (et envoyée en ligne)
    if (completed.length) {
      this.flush(true);
      completed.forEach((m) => this.onComplete && this.onComplete(m));
    }
  }

  #scheduleSave() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 2000);
  }

  /** Écrit l'état dans le profil ; `sync` déclenche aussi l'envoi vers Supabase. */
  flush(sync = false) {
    clearTimeout(this.timer);
    if (!this.state) return;
    store.saveMissions(this.state, sync);
    this.dirty = false;
  }

  /** Liste prête à afficher : [{mission, progress, claimed, complete, locked}]. */
  list(kind) {
    if (!this.state) return [];
    const missions = kind === 'campaign' ? CAMPAIGN : dailyIds(this.state.daily.date).map((id) => MISSIONS_BY_ID[id]);
    return missions.map((mission) => {
      const e = entryOf(this.state, mission);
      return {
        mission,
        progress: e.p,
        claimed: e.c,
        complete: isComplete(this.state, mission),
        locked: !isUnlocked(this.state, mission),
      };
    });
  }

  claimable() {
    return this.state ? claimableCount(this.state) : 0;
  }

  /**
   * Réclame la récompense d'une mission terminée.
   * @returns {{ok:boolean, coins?:number, hero?:string|null, duplicate?:boolean}}
   */
  claim(id) {
    const m = MISSIONS_BY_ID[id];
    if (!this.state || !m) return { ok: false };
    const entry = entryOf(this.state, m);
    if (entry.c || !isUnlocked(this.state, m) || !isComplete(this.state, m)) return { ok: false };
    entry.c = true;

    let coins = m.reward.coins || 0;
    let hero = null;
    let duplicate = false;
    store.mutateCurrent((p) => {
      p.missions = mergeStates(p.missions, this.state);
      const h = m.reward.hero;
      if (h) {
        if (p.heroes.includes(h)) {
          duplicate = true;
          coins += DUPLICATE_REFUND[HEROES_BY_ID[h].rarity]; // héros déjà possédé : converti en pièces
        } else {
          p.heroes.push(h);
          hero = h;
        }
      }
      p.coins += coins;
    });
    this.dirty = false;
    this.#changed();
    return { ok: true, coins, hero, duplicate };
  }

  #changed() {
    if (this.onChange) this.onChange();
  }
}

export const missions = new MissionTracker();
