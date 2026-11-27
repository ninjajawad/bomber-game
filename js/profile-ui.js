/**
 * profile-ui.js — Interface du compte : connexion, fenêtre "Mon profil",
 * confirmations. La logique de stockage est dans profile.js.
 *
 * hooks (fournis par main.js) :
 *   onSession(profile|null) : appelé après connexion, déconnexion, suppression
 *                             ou enregistrement du profil (appliquer les réglages)
 *   onOpenProfile()         : appelé avant l'ouverture (ex. mettre le jeu en pause)
 */
import { THEMES, DIFFICULTY, KEY_SCHEMES, COUNTRIES, flagEmoji } from './constants.js';
import { HEROES } from './heroes.js';
import * as store from './profile.js';
import { sprites } from '../assets/sprites.js';

const $ = (id) => document.getElementById(id);

export function setupProfileUI(hooks) {
  // --------------------------------------------------------------------- modales
  const openStack = [];
  let lastFocus = null;

  function openModal(el) {
    if (!openStack.length) lastFocus = document.activeElement;
    el.hidden = false;
    openStack.push(el);
    document.body.classList.add('modal-open'); // coupe le clavier du jeu (voir input.js)
    const first = el.querySelector('input:not([type=hidden]), select, button:not(.modal-x)');
    if (first) setTimeout(() => first.focus(), 30);
  }

  function closeModal(el) {
    el.hidden = true;
    const i = openStack.indexOf(el);
    if (i >= 0) openStack.splice(i, 1);
    // On se base sur les modales réellement visibles : le clavier du jeu ne reste jamais bloqué.
    const anyOpen = [...document.querySelectorAll('.modal')].some((m) => !m.hidden);
    document.body.classList.toggle('modal-open', anyOpen);
    if (!anyOpen) {
      openStack.length = 0;
      if (lastFocus && lastFocus.focus) lastFocus.blur();
    }
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openStack.length) {
      e.preventDefault();
      const top = openStack[openStack.length - 1];
      if (top.id === 'confirm-modal') $('cf-no').click();
      else closeModal(top);
    }
  });
  document.querySelectorAll('.modal').forEach((m) => {
    m.addEventListener('mousedown', (e) => {
      if (e.target === m && m.id !== 'confirm-modal') closeModal(m);
    });
    m.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', () => closeModal(m)));
  });

  /** Boîte de confirmation : retourne une promesse true/false. */
  function askConfirm(message, yesLabel = 'CONFIRMER') {
    return new Promise((resolve) => {
      const modal = $('confirm-modal');
      $('cf-msg').textContent = message;
      $('cf-yes').textContent = yesLabel;
      const done = (value) => {
        $('cf-yes').onclick = null;
        $('cf-no').onclick = null;
        closeModal(modal);
        resolve(value);
      };
      $('cf-yes').onclick = () => done(true);
      $('cf-no').onclick = () => done(false);
      openModal(modal);
      $('cf-no').focus();
    });
  }

  // ---------------------------------------------------------- aides de formulaire
  function setError(inputId, errId, msg) {
    $(errId).textContent = msg || '';
    const input = $(inputId);
    if (input) {
      input.closest('.field')?.classList.toggle('invalid', !!msg);
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    }
  }

  function fillSelect(select, entries) {
    select.replaceChildren(
      ...entries.map(([value, label]) => {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = label;
        return o;
      })
    );
  }

  fillSelect($('pf-keys'), Object.entries(KEY_SCHEMES));
  fillSelect($('pf-difficulty'), Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]));
  fillSelect($('pf-theme'), Object.entries(THEMES).map(([k, t]) => [k, t.label]));
  fillSelect($('pf-country'), [['', '— Non renseigné —'], ...COUNTRIES.map(([c, n]) => [c, `${flagEmoji(c)} ${n}`])]);

  // ------------------------------------------------------------------ connexion
  function openLogin() {
    $('login-form').reset();
    $('lg-status').textContent = '';
    setError('lg-pseudo', 'lg-e-pseudo', '');
    setError('lg-email', 'lg-e-email', '');
    const box = $('lg-existing');
    const profiles = store.listProfiles();
    box.hidden = profiles.length === 0;
    box.replaceChildren(
      ...profiles.map((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip-btn';
        b.textContent = p.pseudo;
        b.addEventListener('click', () => {
          $('lg-pseudo').value = p.pseudo;
          $('lg-email').focus();
        });
        return b;
      })
    );
    openModal($('login-modal'));
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = $('login-form').querySelector('button[type="submit"]');
    submit.disabled = true;
    $('lg-status').textContent = 'Connexion en cours…';
    // hooks.login = connexion Supabase (repli local si hors-ligne) ; sinon stockage local seul
    let res;
    try {
      res = await (hooks.login ? hooks.login($('lg-pseudo').value, $('lg-email').value) : store.loginOrRegister($('lg-pseudo').value, $('lg-email').value));
    } catch (err) {
      res = { ok: false, errors: {}, message: String(err?.message || err) };
    }
    submit.disabled = false;
    $('lg-status').textContent = res.message || '';
    setError('lg-pseudo', 'lg-e-pseudo', res.errors?.pseudo);
    setError('lg-email', 'lg-e-email', res.errors?.email);
    if (!res.ok) return;
    closeModal($('login-modal'));
    hooks.onSession(res.profile, { created: res.created, offline: res.offline, notice: res.notice });
  });
  $('lg-pseudo').addEventListener('input', () => setError('lg-pseudo', 'lg-e-pseudo', ''));
  $('lg-email').addEventListener('input', () => setError('lg-email', 'lg-e-email', ''));

  // --------------------------------------------------------------------- profil
  /** Aperçu du héros équipé (il se choisit dans « Héros & coffres »). */
  function drawHero(canvas, heroId) {
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(sprites.player('down', 0, false, heroId), 0, 0, canvas.width, canvas.height);
  }

  function refreshStats(profile) {
    const st = profile.stats;
    const fmt = (n) => Number(n || 0).toLocaleString('fr-FR');
    $('st-best').textContent = fmt(st.bestScore);
    $('st-games').textContent = fmt(st.games);
    $('st-level').textContent = fmt(st.maxLevel);
    $('st-kills').textContent = fmt(st.kills);
    $('st-coins').textContent = fmt(profile.coins);
    $('st-chests').textContent = fmt(st.chests);
    $('st-heroes').textContent = `${profile.heroes.length}/${HEROES.length}`;
    $('st-date').textContent = new Date(profile.createdAt).toLocaleDateString('fr-FR');
  }

  function fillProfile(profile) {
    $('pf-pseudo').value = profile.pseudo;
    $('pf-email').value = profile.email;
    $('pf-country').value = profile.country || '';
    $('pf-bio').value = profile.bio || '';
    $('pf-bio-count').textContent = `${$('pf-bio').value.length}/120`;
    const s = profile.settings;
    $('pf-keys').value = s.keys;
    $('pf-difficulty').value = s.difficulty;
    $('pf-theme').value = s.theme;
    $('pf-volume').value = s.volume;
    $('pf-volume-out').textContent = s.volume;
    $('pf-sound').checked = s.sound;
    $('pf-music').checked = s.music;
    drawHero($('pm-avatar'), profile.hero);
    $('pm-sub').textContent = `Connecté en tant que ${profile.pseudo}`;
    refreshStats(profile);
    for (const f of ['pseudo', 'email', 'country', 'bio']) setError(`pf-${f}`, `pf-e-${f}`, '');
    $('pf-status').textContent = '';
    $('pf-status').className = 'status';
  }

  function openProfile() {
    const profile = store.getCurrent();
    if (!profile) return openLogin(); // pas connecté : on propose la connexion
    hooks.onOpenProfile?.();
    fillProfile(profile);
    openModal($('profile-modal'));
  }

  $('pf-bio').addEventListener('input', () => {
    $('pf-bio-count').textContent = `${$('pf-bio').value.length}/120`;
    setError('pf-bio', 'pf-e-bio', '');
  });
  $('pf-volume').addEventListener('input', () => ($('pf-volume-out').textContent = $('pf-volume').value));
  $('pf-pseudo').addEventListener('input', () => setError('pf-pseudo', 'pf-e-pseudo', ''));
  $('pf-email').addEventListener('input', () => setError('pf-email', 'pf-e-email', ''));

  $('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const status = $('pf-status');
    const res = store.updateProfile({
      pseudo: $('pf-pseudo').value,
      email: $('pf-email').value,
      country: $('pf-country').value,
      bio: $('pf-bio').value,
      settings: {
        keys: $('pf-keys').value,
        difficulty: $('pf-difficulty').value,
        theme: $('pf-theme').value,
        volume: Number($('pf-volume').value),
        sound: $('pf-sound').checked,
        music: $('pf-music').checked,
      },
    });
    for (const f of ['pseudo', 'email', 'country', 'bio']) setError(`pf-${f}`, `pf-e-${f}`, res.errors?.[f]);
    if (!res.ok) {
      status.className = 'status ko';
      status.textContent = 'Corrige les champs en rouge.';
      $('profile-form').querySelector('.invalid input, .invalid select, .invalid textarea')?.focus();
      return;
    }
    status.className = 'status ok';
    status.textContent = 'Infos mises à jour !';
    $('pm-sub').textContent = `Connecté en tant que ${res.profile.pseudo}`;
    refreshStats(res.profile);
    hooks.onSession(res.profile, { updated: true }); // réglages appliqués immédiatement
  });

  $('pf-reset').addEventListener('click', async () => {
    if (!(await askConfirm('Remettre toutes tes statistiques à zéro ?', 'RÉINITIALISER'))) return;
    const profile = store.resetStats();
    if (!profile) return;
    refreshStats(profile);
    $('pf-status').className = 'status ok';
    $('pf-status').textContent = 'Statistiques réinitialisées.';
    hooks.onSession(profile, { updated: true });
  });

  $('pf-logout').addEventListener('click', () => {
    store.logout();
    closeModal($('profile-modal'));
    hooks.onSession(null, { loggedOut: true });
  });

  $('pf-delete').addEventListener('click', async () => {
    const name = store.getCurrent()?.pseudo ?? '';
    const ok = await askConfirm(`Supprimer définitivement le profil « ${name} » et toutes ses statistiques ? Cette action est irréversible.`, 'SUPPRIMER');
    if (!ok) return;
    store.deleteProfile();
    closeModal($('profile-modal'));
    hooks.onSession(null, { deleted: true });
  });

  // -------------------------------------------------- boutons d'accès + affichage
  $('btn-login').addEventListener('click', openLogin);
  for (const id of ['btn-profile', 'btn-profile-pause', 'btn-profile-hud']) {
    $(id).addEventListener('click', openProfile);
  }

  /** Affiche / masque les boutons selon qu'un joueur est connecté. */
  function refreshAccountUI(profile) {
    const logged = !!profile;
    $('btn-login').hidden = logged;
    $('btn-profile').hidden = !logged;
    $('btn-profile-pause').hidden = !logged;
    $('btn-profile-hud').hidden = !logged;
    $('btn-heroes').hidden = !logged;
    $('menu-user').hidden = !logged;
    if (logged) {
      const flag = profile.country ? `${profile.country} · ` : '';
      $('menu-user').textContent = `Connecté : ${profile.pseudo} (${flag}meilleur score ${profile.stats.bestScore})`;
      $('btn-profile-hud').textContent = profile.pseudo.toUpperCase();
    }
  }

  return { openProfile, openLogin, refreshAccountUI, openModal, closeModal };
}
