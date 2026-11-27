/**
 * dashboard.js — Dashboard admin : affiche, modifie, ajoute et supprime les
 * lignes des 5 tables Supabase. Chaque action écrit VRAIMENT dans la base,
 * puis le tableau est rechargé. Mise à jour en direct via Supabase Realtime
 * (avec un rafraîchissement automatique toutes les 15 s en secours).
 */
import { PALETTE } from './constants.js';
import { CONFIG } from '../config.js';
import { getClient, describeError } from './supabase-client.js';

// Même palette que le jeu, injectée en variables CSS
for (const [name, value] of Object.entries(PALETTE)) {
  document.documentElement.style.setProperty(`--${name}`, value);
}

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// ---------------------------------------------------------------------------
// Description des tables
//   t : text | int | json | time | select      ro : lecture seule (auto-généré)
//   pkInput : la clé primaire se saisit à l'ajout (heros.id est un texte)
// ---------------------------------------------------------------------------
const TABLES = {
  joueurs: {
    label: 'Joueurs', pk: 'id',
    cols: [
      { n: 'id', t: 'int', ro: true },
      { n: 'pseudo', t: 'text' },
      { n: 'email', t: 'text' },
      { n: 'avatar', t: 'text' },
      { n: 'date_inscription', t: 'time', ro: true },
    ],
    warn: 'Supprimer un joueur supprime aussi ses scores, son profil et ses héros (cascade).',
  },
  scores: {
    label: 'Scores', pk: 'id',
    cols: [
      { n: 'id', t: 'int', ro: true },
      { n: 'joueur_id', t: 'int' },
      { n: 'score', t: 'int' },
      { n: 'niveau', t: 'int' },
      { n: 'duree_sec', t: 'int' },
      { n: 'mode', t: 'text' },
      { n: 'created_at', t: 'time', ro: true },
    ],
  },
  heros: {
    label: 'Héros', pk: 'id', pkInput: true,
    cols: [
      { n: 'id', t: 'text', ro: true, pkInput: true },
      { n: 'nom', t: 'text' },
      { n: 'rarete', t: 'select', options: ['common', 'rare', 'epic', 'legendary'] },
      { n: 'stats', t: 'json', def: '{"bombs":1,"range":2,"speed":1,"hp":1}' },
    ],
    order: 'id', asc: true,
  },
  joueur_heros: {
    label: 'Joueur ↔ héros', pk: 'id',
    cols: [
      { n: 'id', t: 'int', ro: true },
      { n: 'joueur_id', t: 'int' },
      { n: 'hero_id', t: 'text' },
    ],
  },
  missions: {
    label: 'Missions', pk: 'id', pkInput: true, order: 'ordre', asc: true,
    cols: [
      { n: 'id', t: 'text', ro: true, pkInput: true },
      { n: 'type', t: 'select', options: ['campagne', 'quotidienne'] },
      { n: 'ordre', t: 'int' },
      { n: 'titre', t: 'text' },
      { n: 'description', t: 'text' },
      { n: 'objectif', t: 'int' },
      { n: 'recompense_pieces', t: 'int' },
      { n: 'recompense_hero', t: 'text', nullable: true },
    ],
  },
  joueur_missions: {
    label: 'Joueur ↔ missions', pk: 'id',
    cols: [
      { n: 'id', t: 'int', ro: true },
      { n: 'joueur_id', t: 'int' },
      { n: 'mission_id', t: 'text' },
      { n: 'progression', t: 'int' },
      { n: 'reclamee', t: 'bool' },
      { n: 'jour', t: 'text' },
      { n: 'updated_at', t: 'time', ro: true },
    ],
  },
  profils: {
    label: 'Profils', pk: 'id',
    cols: [
      { n: 'id', t: 'int', ro: true },
      { n: 'joueur_id', t: 'int' },
      { n: 'pieces', t: 'int' },
      { n: 'hero_selectionne', t: 'text' },
      { n: 'parties_jouees', t: 'int' },
      { n: 'ennemis_tues', t: 'int' },
      { n: 'niveau_max', t: 'int' },
      { n: 'preferences', t: 'json', def: '{}' },
    ],
  },
};

const ROW_LIMIT = 500;
const state = {}; // par table : { rows, count, error, editing: id|null, adding: bool, filter: '' }
for (const name of Object.keys(TABLES)) state[name] = { rows: [], count: 0, error: '', editing: null, adding: false, filter: '' };

// ---------------------------------------------------------------------------
// Utilitaires d'interface
// ---------------------------------------------------------------------------
let toastTimer = null;
function toast(message, kind = 'info') {
  const t = $('toast');
  t.textContent = message;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4500);
}

function confirmBox(message) {
  return new Promise((resolve) => {
    $('confirm-msg').textContent = message;
    $('confirm').hidden = false;
    $('confirm-no').focus();
    const done = (value) => {
      $('confirm').hidden = true;
      $('confirm-yes').onclick = null;
      $('confirm-no').onclick = null;
      resolve(value);
    };
    $('confirm-yes').onclick = () => done(true);
    $('confirm-no').onclick = () => done(false);
  });
}

function setLive(stateName, text) {
  const live = $('live');
  live.dataset.state = stateName;
  live.textContent = text;
}

function fmtCell(col, value) {
  if (value === null || value === undefined) return el('span', { className: 'null', textContent: '—' });
  if (col.t === 'json') {
    const text = JSON.stringify(value);
    return el('code', { textContent: text.length > 70 ? `${text.slice(0, 67)}…` : text, title: text });
  }
  if (col.t === 'time') return document.createTextNode(new Date(value).toLocaleString('fr-FR'));
  if (col.t === 'bool') return document.createTextNode(value ? 'oui' : 'non');
  return document.createTextNode(String(value));
}

// ---------------------------------------------------------------------------
// Chargement des données
// ---------------------------------------------------------------------------
async function loadTable(name) {
  const def = TABLES[name];
  const s = state[name];
  try {
    const sb = await getClient();
    const { data, error, count } = await sb
      .from(name)
      .select('*', { count: 'exact' })
      .order(def.order || def.pk, { ascending: !!def.asc })
      .limit(ROW_LIMIT);
    if (error) throw error;
    s.rows = data;
    s.count = count ?? data.length;
    s.error = '';
  } catch (err) {
    s.error = describeError(err);
  }
}

async function refresh(names = Object.keys(TABLES)) {
  // On ne touche pas à un tableau en cours d'édition : la saisie serait perdue.
  const todo = names.filter((n) => state[n].editing === null && !state[n].adding);
  await Promise.all(todo.map(loadTable));
  todo.forEach(renderTable);
  renderCounters();
  const errors = Object.values(state).map((s) => s.error).filter(Boolean);
  $('notice').hidden = errors.length === 0;
  $('notice').textContent = errors[0] || '';
}

// ---------------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------------
function renderCounters() {
  $('counters').replaceChildren(
    ...Object.entries(TABLES).map(([name, def]) => {
      const a = el('a', { className: 'counter', href: `#t-${name}` });
      a.append(el('b', { textContent: state[name].error ? '!' : state[name].count }), el('span', { textContent: def.label }));
      return a;
    })
  );
}

function buildSections() {
  const root = $('tables');
  for (const [name, def] of Object.entries(TABLES)) {
    const section = el('section', { className: 'panel', id: `t-${name}` });
    const head = el('div', { className: 'panel-head' });
    const title = el('h2', { textContent: def.label });
    const meta = el('span', { className: 'meta', id: `meta-${name}` });
    const filter = el('input', { type: 'search', placeholder: 'Filtrer…', className: 'filter', ariaLabel: `Filtrer ${def.label}` });
    filter.addEventListener('input', () => {
      state[name].filter = filter.value.toLowerCase();
      renderTable(name);
    });
    const add = el('button', { className: 'btn small primary', type: 'button', textContent: '+ AJOUTER' });
    add.addEventListener('click', () => {
      state[name].adding = true;
      state[name].editing = null;
      renderTable(name);
      section.querySelector('tr.draft input, tr.draft textarea, tr.draft select')?.focus();
    });
    head.append(title, meta, filter, add);
    section.append(head, el('div', { className: 'table-wrap', id: `wrap-${name}` }));
    root.append(section);
  }
}

/** Champ de saisie adapté au type de la colonne. */
function inputFor(col, value) {
  let field;
  if (col.t === 'json') {
    field = el('textarea', { rows: 3, value: value === undefined || value === null ? col.def || '{}' : JSON.stringify(value, null, 1) });
  } else if (col.t === 'select' || col.t === 'bool') {
    field = el('select');
    const options = col.t === 'bool' ? ['false', 'true'] : col.options;
    options.forEach((o) => field.append(el('option', { value: o, textContent: col.t === 'bool' ? (o === 'true' ? 'oui' : 'non') : o })));
    field.value = col.t === 'bool' ? String(!!value) : value ?? options[0];
  } else {
    field = el('input', { type: col.t === 'int' ? 'number' : 'text', value: value ?? '' });
    if (col.t === 'int') field.step = '1';
  }
  field.dataset.col = col.n;
  field.setAttribute('aria-label', col.n);
  return field;
}

/** Lit les champs d'une ligne et construit l'objet à envoyer à Supabase. */
function readRow(tr, def, { forInsert }) {
  const payload = {};
  for (const col of def.cols) {
    if (col.ro && !(forInsert && col.pkInput)) continue;
    const field = tr.querySelector(`[data-col="${col.n}"]`);
    if (!field) continue;
    const raw = field.value.trim();
    if (col.t === 'int') {
      if (raw === '') {
        if (!forInsert) payload[col.n] = null; // sera refusé par la base si la colonne est obligatoire
        continue;
      }
      const n = Number(raw);
      if (!Number.isInteger(n)) throw new Error(`« ${col.n} » doit être un nombre entier.`);
      payload[col.n] = n;
    } else if (col.t === 'json') {
      try {
        payload[col.n] = raw === '' ? {} : JSON.parse(raw);
      } catch {
        throw new Error(`« ${col.n} » n'est pas un JSON valide.`);
      }
    } else if (col.t === 'bool') {
      payload[col.n] = raw === 'true';
    } else {
      if (forInsert && raw === '') continue; // laisse la valeur par défaut de la base
      payload[col.n] = col.nullable && raw === '' ? null : raw;
    }
  }
  return payload;
}

function renderTable(name) {
  const def = TABLES[name];
  const s = state[name];
  const wrap = $(`wrap-${name}`);
  $(`meta-${name}`).textContent = s.error ? 'erreur' : `${s.count} ligne${s.count > 1 ? 's' : ''}${s.count > ROW_LIMIT ? ` (${ROW_LIMIT} affichées)` : ''}`;

  if (s.error) {
    wrap.replaceChildren(el('p', { className: 'table-error', textContent: s.error }));
    return;
  }

  const table = el('table');
  const headRow = el('tr');
  def.cols.forEach((c) => headRow.append(el('th', { textContent: c.n })));
  headRow.append(el('th', { textContent: 'Actions', className: 'actions-col' }));
  table.append(el('thead', {}, headRow));

  const body = el('tbody');

  // Ligne d'ajout
  if (s.adding) {
    const tr = el('tr', { className: 'draft' });
    def.cols.forEach((c) => {
      const td = el('td');
      if (c.ro && !c.pkInput) td.append(el('span', { className: 'null', textContent: 'auto' }));
      else td.append(inputFor(c, undefined));
      tr.append(td);
    });
    const actions = el('td', { className: 'actions-col' });
    const save = el('button', { className: 'btn small primary', type: 'button', textContent: 'ENREGISTRER' });
    const cancel = el('button', { className: 'btn small', type: 'button', textContent: 'ANNULER' });
    save.addEventListener('click', () => saveRow(name, tr, null));
    cancel.addEventListener('click', () => {
      s.adding = false;
      renderTable(name);
    });
    actions.append(save, cancel);
    tr.append(actions);
    body.append(tr);
  }

  const rows = s.filter ? s.rows.filter((r) => JSON.stringify(r).toLowerCase().includes(s.filter)) : s.rows;
  if (!rows.length && !s.adding) {
    body.append(el('tr', {}, el('td', { colSpan: def.cols.length + 1, className: 'empty', textContent: 'Aucune ligne' })));
  }

  for (const row of rows) {
    const id = row[def.pk];
    const editing = s.editing === id;
    const tr = el('tr', { className: editing ? 'editing' : '' });
    def.cols.forEach((c) => {
      const td = el('td');
      td.dataset.label = c.n;
      if (editing && !c.ro) td.append(inputFor(c, row[c.n]));
      else td.append(fmtCell(c, row[c.n]));
      tr.append(td);
    });
    const actions = el('td', { className: 'actions-col' });
    if (editing) {
      const save = el('button', { className: 'btn small primary', type: 'button', textContent: 'ENREGISTRER' });
      const cancel = el('button', { className: 'btn small', type: 'button', textContent: 'ANNULER' });
      save.addEventListener('click', () => saveRow(name, tr, id));
      cancel.addEventListener('click', () => {
        s.editing = null;
        renderTable(name);
      });
      actions.append(save, cancel);
    } else {
      const edit = el('button', { className: 'btn small', type: 'button', textContent: 'MODIFIER' });
      const del = el('button', { className: 'btn small danger', type: 'button', textContent: 'SUPPRIMER' });
      edit.addEventListener('click', () => {
        s.editing = id;
        s.adding = false;
        renderTable(name);
        wrap.querySelector('tr.editing input, tr.editing textarea, tr.editing select')?.focus();
      });
      del.addEventListener('click', () => deleteRow(name, id));
      actions.append(edit, del);
    }
    tr.append(actions);
    body.append(tr);
  }
  table.append(body);
  wrap.replaceChildren(table);
}

// ---------------------------------------------------------------------------
// Écritures dans Supabase
// ---------------------------------------------------------------------------
async function saveRow(name, tr, id) {
  const def = TABLES[name];
  const s = state[name];
  const forInsert = id === null;
  let payload;
  try {
    payload = readRow(tr, def, { forInsert });
  } catch (err) {
    toast(err.message, 'warn');
    return;
  }
  tr.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    const sb = await getClient();
    const query = forInsert ? sb.from(name).insert(payload) : sb.from(name).update(payload).eq(def.pk, id);
    const { data, error } = await query.select();
    if (error) throw error;
    if (!forInsert && (!data || data.length === 0)) throw new Error('Aucune ligne modifiée (elle a peut-être été supprimée).');
    s.editing = null;
    s.adding = false;
    toast(forInsert ? 'Ligne ajoutée dans Supabase.' : 'Ligne modifiée dans Supabase.', 'good');
    await refresh([name]);
  } catch (err) {
    toast(describeError(err), 'warn');
    tr.querySelectorAll('button').forEach((b) => (b.disabled = false));
  }
}

async function deleteRow(name, id) {
  const def = TABLES[name];
  const extra = def.warn ? `\n${def.warn}` : '';
  if (!(await confirmBox(`Supprimer la ligne ${def.pk} = ${id} de « ${def.label} » ?${extra}\nCette action est définitive.`))) return;
  try {
    const sb = await getClient();
    const { data, error } = await sb.from(name).delete().eq(def.pk, id).select();
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('Aucune ligne supprimée.');
    toast('Ligne supprimée de Supabase.', 'good');
    // Une suppression en cascade touche d'autres tables
    await refresh(name === 'joueurs' || name === 'heros' ? Object.keys(TABLES) : [name]);
  } catch (err) {
    toast(describeError(err), 'warn');
  }
}

// ---------------------------------------------------------------------------
// Temps réel
// ---------------------------------------------------------------------------
let realtimeTimer = null;
const touched = new Set();

function scheduleRefresh(table) {
  touched.add(table);
  clearTimeout(realtimeTimer);
  realtimeTimer = setTimeout(() => {
    const names = [...touched];
    touched.clear();
    refresh(names);
  }, 250);
}

async function startRealtime() {
  try {
    const sb = await getClient();
    sb.channel('dashboard')
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => scheduleRefresh(payload.table))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setLive('on', 'Temps réel actif');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setLive('poll', 'Actualisation toutes les 15 s');
      });
  } catch {
    setLive('poll', 'Actualisation toutes les 15 s');
  }
}

// ---------------------------------------------------------------------------
// Démarrage et code admin
// ---------------------------------------------------------------------------
let started = false;

async function start() {
  $('gate').hidden = true;
  $('app').hidden = false;
  if (started) return;
  started = true;
  buildSections();
  renderCounters();
  setLive('poll', 'Chargement…');
  await refresh();
  startRealtime();
  setInterval(() => !document.hidden && refresh(), 15000); // secours si le temps réel est indisponible
}

function unlocked() {
  try {
    return sessionStorage.getItem('bomber-admin') === '1';
  } catch {
    return false;
  }
}

$('gate-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('gate-code').value === CONFIG.ADMIN_CODE) {
    try {
      sessionStorage.setItem('bomber-admin', '1');
    } catch {
      /* le code sera redemandé au prochain chargement */
    }
    $('gate-error').textContent = '';
    start();
  } else {
    $('gate-error').textContent = 'Code incorrect.';
    $('gate-code').select();
  }
});

$('btn-refresh').addEventListener('click', () => {
  Object.values(state).forEach((s) => {
    s.editing = null;
    s.adding = false;
  });
  refresh().then(() => toast('Données actualisées.', 'info'));
});

$('btn-lock').addEventListener('click', () => {
  try {
    sessionStorage.removeItem('bomber-admin');
  } catch {
    /* rien */
  }
  location.reload();
});

if (unlocked()) start();
