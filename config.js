/**
 * config.js — SEUL endroit où sont écrits les identifiants Supabase et le code admin.
 *
 * La clé "publishable" est faite pour être visible dans un navigateur : elle
 * n'est pas secrète. En revanche, tant que RLS est désactivé (voir
 * supabase/schema.sql), quiconque la possède peut lire et modifier les données.
 * Ne mets JAMAIS ici la clé "secret" / "service_role".
 */
export const CONFIG = {
  SUPABASE_URL: 'https://linyupwrpclkwkyggdvp.supabase.co',
  SUPABASE_KEY: 'sb_publishable_TLsX50gdaqia4EwEbjghAQ_TzCzbyE6',

  /**
   * Code d'accès au dashboard. ATTENTION : il est lisible dans ce fichier par
   * n'importe quel visiteur, c'est une simple barrière de démo, pas une vraie
   * sécurité. Change-le avant de le donner à ton prof.
   */
  ADMIN_CODE: 'BMB-FZWH-DODT',
};
