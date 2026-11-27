/**
 * chests.js — Logique des coffres : achat en pièces virtuelles, tirage d'un
 * héros, gestion des doublons. (Aucun argent réel.)
 *
 * Le résultat est décidé et enregistré AVANT l'animation : fermer la fenêtre
 * pendant l'ouverture ne fait rien perdre au joueur.
 */
import { CHESTS, DUPLICATE_REFUND, rollHero } from './heroes.js';
import * as store from './profile.js';
import { missions } from './missions.js';

/**
 * Ouvre un coffre pour le joueur connecté.
 * @returns {{ok:true, hero, duplicate:boolean, refund:number, profile}
 *          |{ok:false, error:string}}
 */
export function openChest(type, rng = Math.random) {
  const chest = CHESTS[type];
  const player = store.getCurrent();
  if (!chest) return { ok: false, error: 'Coffre inconnu.' };
  if (!player) return { ok: false, error: 'Connecte-toi pour ouvrir des coffres.' };
  if (player.coins < chest.price) {
    return { ok: false, error: `Il te manque ${chest.price - player.coins} pièces.` };
  }

  const hero = rollHero(type, rng);
  const duplicate = player.heroes.includes(hero.id);
  const refund = duplicate ? DUPLICATE_REFUND[hero.rarity] : 0;

  const profile = store.mutateCurrent((p) => {
    p.coins -= chest.price;
    if (duplicate) p.coins += refund; // doublon : converti en pièces
    else p.heroes.push(hero.id);
    p.stats.chests = (p.stats.chests || 0) + 1;
  });
  missions.record('chest', {}); // suivi des missions (« Ouvre 3 coffres »)
  return { ok: true, hero, duplicate, refund, profile };
}
