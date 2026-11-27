/**
 * supabase-client.js — Crée (une seule fois) le client supabase-js.
 *
 * La librairie officielle est chargée depuis un CDN, À LA DEMANDE : si le CDN
 * ou le réseau est inaccessible, l'import échoue proprement (promesse rejetée)
 * et le jeu continue en mode hors-ligne au lieu de planter au démarrage.
 */
import { CONFIG } from '../config.js';

// (globalThis.__SUPABASE_JS__ permet aux tests automatiques de substituer un faux client ; inutilisé en production)
const SUPABASE_JS = globalThis.__SUPABASE_JS__ || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

let clientPromise = null;

/** @returns {Promise<import('@supabase/supabase-js').SupabaseClient>} */
export function getClient() {
  if (!clientPromise) {
    clientPromise = import(/* @vite-ignore */ SUPABASE_JS)
      .then(({ createClient }) =>
        createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
          auth: { persistSession: false, autoRefreshToken: false }, // pas d'Auth : on n'utilise que la base
        })
      )
      .catch((err) => {
        clientPromise = null; // permet de réessayer plus tard
        throw err;
      });
  }
  return clientPromise;
}

/** Message lisible pour une erreur Supabase / réseau. */
export function describeError(err) {
  const code = err?.code || '';
  const msg = String(err?.message || err || '');
  if (code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(msg)) {
    return "Tables introuvables : exécute supabase/schema.sql dans le SQL Editor de Supabase.";
  }
  if (code === '23505') return 'Cette valeur existe déjà (pseudo ou email en doublon).';
  if (code === '23503') return 'Impossible : cette ligne est liée à une autre table.';
  if (/failed to fetch|networkerror|load failed|fetch/i.test(msg) || err instanceof TypeError) {
    return 'Supabase est injoignable (connexion Internet ?).';
  }
  return msg || 'Erreur inconnue.';
}
