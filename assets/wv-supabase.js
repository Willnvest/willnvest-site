// assets/wv-supabase.js — Backend réel willnvest.fr (Supabase, projet « willnvest »,
// région Paris eu-west-3). La clé ci-dessous est la clé publique publishable :
// elle est publique par conception, la sécurité repose sur la RLS du schéma.
// Ne jamais mettre de clé secrète d'administration dans ce fichier ni dans le site.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://qegyizzybqdxfeczeojh.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_pgE20zoB3VRJzq3H1NJnzQ_5cAR1xsj';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const PRODUCTS = ['mes-heures', 'snack', 'pc-doctor', 'valkyria',
  'atelier-business', 'boursikarre', 'cryptobot'];

export const PRODUCT_META = {
  'mes-heures': { name: 'Mes Heures', status: 'Accès réservé', notify: 'updates' },
  'snack': { name: 'Snack', status: 'Disponible', notify: 'updates' },
  'valkyria': { name: "VALKYR'IA", status: 'En développement', notify: 'launch' },
  'boursikarre': { name: 'Boursikarré Auto Trader', status: 'En développement', notify: 'launch' },
  'cryptobot': { name: 'Cryptobot Auto Trader', status: 'En développement', notify: 'launch' },
  'pc-doctor': { name: 'PC Doctor', status: 'En développement', notify: 'launch' },
  'atelier-business': { name: 'Atelier Business', status: 'Disponible', notify: 'updates' },
};

const SITE = 'https://willnvest.fr';

// ---------------------------------------------------------------------------
// État partagé
// ---------------------------------------------------------------------------
export const state = {
  ready: false,
  user: null,
  profile: null,
  favorites: [],        // slugs (compte si connecté, sinon cache local)
  installations: {},    // slug -> {version, source, installed_at}
  releases: [],         // lignes releases publiées, plus récentes d'abord
  news: [],             // lignes news publiées, plus récentes d'abord
  visibility: {},       // product_id -> bool (table product_visibility)
  promotions: [],       // promotions actives (table promotions)
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function readLocal(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function writeLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage plein/indisponible */ } }

function localFavorites() {
  let raw = null;
  try {
    raw = localStorage.getItem('wv-favorites');
    if (raw === null) {
      raw = localStorage.getItem('wv-followed');
      if (raw !== null) { localStorage.setItem('wv-favorites', raw); localStorage.removeItem('wv-followed'); }
    }
  } catch (e) { /* ignore */ }
  const v = readLocal('wv-favorites', []);
  return Array.isArray(v) ? v.filter(x => PRODUCTS.includes(x)) : [];
}
function localInstallations() {
  const v = readLocal('wv-installed', {});
  const out = {};
  if (v && typeof v === 'object') for (const id of PRODUCTS) if (v[id]) out[id] = v[id];
  return out;
}
function cacheLocal() {
  writeLocal('wv-favorites', state.favorites);
  const inst = {};
  for (const [id, r] of Object.entries(state.installations))
    inst[id] = { version: r.version || null, at: r.installed_at || r.at || null, source: r.source || 'manual' };
  writeLocal('wv-installed', inst);
}

// ---------------------------------------------------------------------------
// Erreurs traduites en français, messages neutres
// ---------------------------------------------------------------------------
export function frError(error) {
  const m = String((error && error.message) || error || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'Adresse e-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Votre adresse e-mail n’est pas encore confirmée : cliquez sur le lien reçu par e-mail (vérifiez aussi les courriers indésirables).';
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Si cette adresse peut être inscrite, un e-mail de confirmation vient d’être envoyé. Si vous avez déjà un compte, connectez-vous ou utilisez « Mot de passe oublié ? ».';
  if (m.includes('password') && (m.includes('weak') || m.includes('short') || m.includes('least')))
    return 'Mot de passe trop faible : 10 caractères minimum, avec majuscule, minuscule et chiffre.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('over_email_send_rate_limit'))
    return 'Trop de demandes en peu de temps : patientez quelques minutes avant de réessayer.';
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'Adresse e-mail invalide.';
  if (m.includes('duplicate key') || m.includes('unique')) return 'Cette version existe déjà dans le registre.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Connexion au serveur impossible : vérifiez votre connexion Internet, puis réessayez.';
  if (m.includes('row-level security') || m.includes('permission denied'))
    return 'Action non autorisée pour votre compte.';
  return 'Une erreur est survenue. Réessayez dans un instant ; si le problème persiste, écrivez à contact@willnvest.fr.';
}
function fail(error) { throw new Error(frError(error)); }

// ---------------------------------------------------------------------------
// API interne (plan §2)
// ---------------------------------------------------------------------------
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) fail(error);
  return data.session;
}
export function onAuthChange(cb) {
  return supabase.auth.onAuthStateChange((event, session) => cb(event, session));
}
export async function signUp({ name, email, password }) {
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { display_name: (name || '').trim() }, emailRedirectTo: SITE + '/abonnes.html' },
  });
  if (error) fail(error);
  return data;
}
export async function signIn({ email, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) fail(error);
  return data;
}
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) fail(error);
}
export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: SITE + '/abonnes.html#nouveau-mot-de-passe',
  });
  if (error) fail(error);
}
export async function updatePassword(newPassword) {
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) fail(error);
  return data;
}
export async function getProfile() {
  if (!state.user) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
  if (error) fail(error);
  return data;
}
const PREF_COLS = { news: 'pref_news', updates: 'pref_updates', favLaunch: 'pref_fav_launch',
  favUpdates: 'pref_fav_updates', dev: 'pref_dev', marketing: 'pref_marketing' };
export async function updateProfile(patch) {
  if (!state.user) throw new Error('Connectez-vous pour enregistrer vos préférences.');
  const row = {};
  if ('display_name' in patch) row.display_name = (patch.display_name || '').trim() || null;
  if ('update_pref' in patch) row.update_pref = patch.update_pref === 'auto' ? 'auto' : 'ask';
  for (const [k, col] of Object.entries(PREF_COLS)) if (k in patch) row[col] = !!patch[k];
  const { data, error } = await supabase.from('profiles').update(row)
    .eq('id', state.user.id).select().maybeSingle();
  if (error) fail(error);
  if (data) state.profile = data;
  return data;
}
export async function listFavorites() {
  if (!state.user) return localFavorites();
  const { data, error } = await supabase.from('favorites').select('product_id').eq('user_id', state.user.id);
  if (error) fail(error);
  return data.map(r => r.product_id).filter(id => PRODUCTS.includes(id));
}
export async function toggleFavorite(productId) {
  const was = state.favorites.includes(productId);
  state.favorites = was ? state.favorites.filter(x => x !== productId) : [...state.favorites, productId];
  cacheLocal(); paintAll();
  if (!state.user) return !was;
  try {
    if (was) {
      const { error } = await supabase.from('favorites').delete()
        .eq('user_id', state.user.id).eq('product_id', productId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('favorites')
        .insert({ user_id: state.user.id, product_id: productId });
      if (error && !String(error.message).toLowerCase().includes('duplicate')) throw error;
    }
  } catch (e) {
    state.favorites = was ? [...state.favorites, productId] : state.favorites.filter(x => x !== productId);
    cacheLocal(); paintAll();
    throw new Error(frError(e));
  }
  return !was;
}
export async function listInstallations() {
  if (!state.user) return localInstallations();
  const { data, error } = await supabase.from('installations').select('*').eq('user_id', state.user.id);
  if (error) fail(error);
  const out = {};
  for (const r of data) if (PRODUCTS.includes(r.product_id)) out[r.product_id] = r;
  return out;
}
export async function markInstalled(productId, version, source) {
  const src = ['site', 'manual', 'app'].includes(source) ? source : 'manual';
  const prev = state.installations[productId] || {};
  state.installations[productId] = { ...prev, product_id: productId,
    version: version || prev.version || null, source: src,
    installed_at: prev.installed_at || new Date().toISOString() };
  cacheLocal(); paintAll();
  if (!state.user) return;
  const { error } = await supabase.from('installations').upsert(
    { user_id: state.user.id, product_id: productId,
      version: state.installations[productId].version, source: src },
    { onConflict: 'user_id,product_id' });
  if (error) fail(error);
}
export async function listReleases() {
  const { data, error } = await supabase.from('releases').select('*')
    .order('published_at', { ascending: false }).limit(100);
  if (error) fail(error);
  return data || [];
}
export async function listNews() {
  const { data, error } = await supabase.from('news').select('*')
    .order('published_at', { ascending: false }).limit(50);
  if (error) fail(error);
  return data || [];
}
export function latestRelease(productId) {
  return state.releases.find(r => r.product_id === productId) || null;
}
export async function submitSupportMessage(payload) {
  if (state.profile && state.profile.status === 'restreint') throw new Error('Votre compte est restreint : l\'envoi de messages au support est désactivé.');
  if (!state.user) throw new Error('Connectez-vous pour envoyer votre message directement au support.');
  const { error } = await supabase.from('support_messages').insert({
    user_id: state.user.id,
    type: payload.type,
    product_id: payload.product_id,
    title: payload.title,
    description: payload.description,
    steps: payload.steps || null,
    reply_email: payload.reply_email,
  });
  if (error) fail(error);
}
// Admin uniquement (protégé par RLS : rôle admin requis côté serveur)
export async function publishRelease({ product_id, version, notes }) {
  const { data, error } = await supabase.from('releases')
    .insert({ product_id, version, notes: notes || null }).select().maybeSingle();
  if (error) fail(error);
  if (data) state.releases = [data, ...state.releases];
  return data;
}
export async function listSupportMessages() {
  const { data, error } = await supabase.from('support_messages').select('*')
    .order('created_at', { ascending: false }).limit(200);
  if (error) fail(error);
  return data || [];
}
export async function setSupportStatus(id, status) {
  const { error } = await supabase.from('support_messages').update({ status }).eq('id', id);
  if (error) fail(error);
}
async function countRows(table, filter) {
  let q = supabase.from(table).select('*', { count: 'exact', head: true });
  if (filter) q = filter(q);
  const { count, error } = await q;
  if (error) fail(error);
  return count ?? 0;
}
export async function listVisibility() {
  const { data, error } = await supabase.from('product_visibility').select('product_id,visible');
  if (error) throw error;
  const out = {};
  for (const r of data || []) out[r.product_id] = r.visible;
  return out;
}
export async function listPromotions() {
  const { data, error } = await supabase.from('promotions').select('*').eq('active', true).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
export async function adminListProfiles() {
  const { data, error } = await supabase.from('profiles')
    .select('id,display_name,email,role,status,created_at').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
export async function adminSetProfileStatus(id, status) {
  const { error } = await supabase.from('profiles').update({ status }).eq('id', id);
  if (error) throw error;
}
export async function adminSetVisibility(productId, visible) {
  const { error } = await supabase.from('product_visibility')
    .upsert({ product_id: productId, visible, updated_at: new Date().toISOString() });
  if (error) throw error;
}
export async function adminListPromotions() {
  const { data, error } = await supabase.from('promotions').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
export async function adminSavePromotion(row) {
  if (row.id) { const { error } = await supabase.from('promotions').update(row).eq('id', row.id); if (error) throw error; }
  else { const { error } = await supabase.from('promotions').insert(row); if (error) throw error; }
}
export async function adminDeletePromotion(id) {
  const { error } = await supabase.from('promotions').delete().eq('id', id);
  if (error) throw error;
}
export async function adminCounts() {
  const [profiles, favorites, installations, releases, supportNew, supportTotal] = await Promise.all([
    countRows('profiles'), countRows('favorites'), countRows('installations'),
    countRows('releases'),
    countRows('support_messages', q => q.eq('status', 'new')),
    countRows('support_messages'),
  ]);
  const byProduct = {};
  for (const id of PRODUCTS) {
    byProduct[id] = {
      favorites: await countRows('favorites', q => q.eq('product_id', id)),
      installations: await countRows('installations', q => q.eq('product_id', id)),
    };
  }
  const supportByType = {};
  for (const t of ['Bug', 'Problème', 'Idée de développement', 'Autre'])
    supportByType[t] = await countRows('support_messages', q => q.eq('type', t));
  const { data: recent } = await supabase.from('profiles')
    .select('display_name,email,created_at').order('created_at', { ascending: false }).limit(10);
  return { profiles, favorites, installations, releases, supportNew, supportTotal,
    byProduct, supportByType, recentProfiles: recent || [] };
}
export function compareVersions(a, b) {
  if (!a || !b) return 0;
  const x = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const y = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

// ---------------------------------------------------------------------------
// Migration des données locales à la première connexion (plan §5)
// wv-releases (anciennes données locales factices) n'est jamais migré.
// ---------------------------------------------------------------------------
export async function migrateLocalDataOnce(userId) {
  const marker = 'wv-migrated-' + userId;
  try { if (localStorage.getItem(marker)) return; } catch (e) { return; }
  const favs = localFavorites();
  if (favs.length) {
    const { error } = await supabase.from('favorites')
      .upsert(favs.map(id => ({ user_id: userId, product_id: id })),
        { onConflict: 'user_id,product_id', ignoreDuplicates: true });
    if (error) throw new Error(frError(error));
  }
  const inst = localInstallations();
  const rows = Object.entries(inst).map(([id, r]) => ({
    user_id: userId, product_id: id,
    version: r.version || null,
    source: ['site', 'manual', 'app'].includes(r.source) ? r.source : 'manual',
  }));
  if (rows.length) {
    const { error } = await supabase.from('installations')
      .upsert(rows, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
    if (error) throw new Error(frError(error));
  }
  // Préférences locales : seulement si le profil serveur n'a pas été personnalisé.
  const profile = state.profile;
  const prefs = readLocal('wv-prefs', null);
  const updatePref = (() => { try { return localStorage.getItem('wv-update-pref'); } catch (e) { return null; } })();
  if (profile && profile.created_at === profile.updated_at && (prefs || updatePref)) {
    const patch = { ...(prefs && typeof prefs === 'object' ? prefs : {}) };
    if (updatePref) patch.update_pref = updatePref;
    await updateProfile(patch);
  }
  try { localStorage.setItem(marker, new Date().toISOString()); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Interface commune : profil, favoris, cloche, cartes, applications
// ---------------------------------------------------------------------------
let toastTimer;
export function toast(msg) {
  let t = $('#wvFavToast') || document.querySelector('.wv-toast');
  if (!t) {
    t = document.createElement('div'); t.id = 'wvFavToast'; t.className = 'wv-toast';
    t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4500);
}

function displayName() {
  return (state.profile && state.profile.display_name) ||
    (state.user && state.user.user_metadata && state.user.user_metadata.display_name) ||
    (state.user && state.user.email) || '';
}

function paintProfileMenu() {
  const menu = $('#profileMenu');
  const avatar = $('#avatarBtn');
  const create = document.querySelector('.top-actions .btn.create');
  if (avatar) avatar.textContent = state.user ? (displayName()[0] || 'W').toUpperCase() : 'W';
  if (create) {
    create.textContent = state.user ? 'Mon espace' : 'Créer un compte';
    create.href = 'abonnes.html';
  }
  if (!menu) return;
  const head = state.user
    ? '<div class="menu-head"><b>' + esc(displayName()) + '</b><span>' + esc(state.user.email || '') + '</span></div>'
    : '<div class="menu-head"><b>Mon espace</b><span>Profil, favoris et réglages</span></div>';
  menu.innerHTML = head +
    '<a href="abonnes.html">Mon profil</a>' +
    '<a href="abonnes.html#favoris">Mes favoris</a>' +
    '<a href="abonnes.html#applications">Mes applications et mises à jour</a>' +
    '<a href="parametres.html">Paramètres</a>' +
    '<a href="support.html">Signaler un bug / une idée</a>' +
    (state.user
      ? '<a href="#" id="wvSignOut">Se déconnecter</a>'
      : '<a href="abonnes.html#connexion">Se connecter</a>');
  const out = $('#wvSignOut');
  if (out) out.addEventListener('click', async e => {
    e.preventDefault();
    try { await signOut(); toast('Vous êtes déconnecté. À bientôt !'); }
    catch (err) { toast(err.message); }
  });
  const nameEl = $('#profileName'), avatarEl = $('#profileAvatar');
  if (nameEl && state.user) nameEl.textContent = displayName();
  if (avatarEl && state.user) avatarEl.textContent = (displayName()[0] || 'W').toUpperCase();
}

function paintFavorites() {
  $$('[data-favorite]').forEach(b => {
    const id = b.dataset.favorite;
    const on = state.favorites.includes(id);
    const name = b.dataset.product || (PRODUCT_META[id] || {}).name || 'ce produit';
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', (on ? 'Retirer ' : 'Ajouter ') + name + (on ? ' des favoris' : ' aux favoris'));
    b.title = on ? 'Retirer des favoris' : 'Ajouter aux favoris';
    const label = b.querySelector('span');
    if (label) label.textContent = on ? 'Favori ✓' : 'Favori';
    b.onclick = async () => {
      try {
        const nowOn = await toggleFavorite(id);
        if (!nowOn) toast(name + ' retiré de vos favoris.');
        else if ((PRODUCT_META[id] || {}).notify === 'launch')
          toast('★ ' + name + ' ajouté à vos favoris — sa mise en ligne apparaîtra dans votre profil et vos notifications. Aucune date n’est annoncée.');
        else
          toast('★ ' + name + ' ajouté à vos favoris — ses mises à jour apparaîtront dans votre profil et vos notifications.');
        if (nowOn && !state.user)
          setTimeout(() => toast('Créez un compte gratuit pour retrouver vos favoris sur tous vos appareils.'), 4600);
      } catch (err) { toast(err.message); }
    };
  });
  ['#followCount', '#favoriteCount'].forEach(sel => {
    const c = $(sel);
    if (c) { c.textContent = state.favorites.length;
      c.title = state.favorites.length + ' favori' + (state.favorites.length > 1 ? 's' : ''); }
  });
  const list = $('#followedList');
  if (list) {
    list.innerHTML = state.favorites.length
      ? state.favorites.map(id => {
          const m = PRODUCT_META[id] || { name: id, status: '', notify: 'updates' };
          return '<div class="item"><div class="date">★ Favori</div><div><b>' + esc(m.name) + '</b><span>' +
            esc(m.status) + ' — suivi : ' + (m.notify === 'launch' ? 'mise en ligne' : 'mises à jour') +
            (state.user ? ' (enregistré sur votre compte)' : ' (enregistré sur cet appareil)') + '.</span></div>' +
            '<button class="btn ghost small" type="button" data-remove-favorite="' + id +
            '" aria-label="Retirer ' + esc(m.name) + ' des favoris">Retirer</button></div>';
        }).join('')
      : '<div class="item"><div class="date">—</div><div><b>Aucun favori</b><span>Touchez l’étoile « Favori » sur un produit du catalogue pour suivre sa mise en ligne ou ses mises à jour.</span></div></div>';
    list.querySelectorAll('[data-remove-favorite]').forEach(b =>
      b.addEventListener('click', async () => {
        try { await toggleFavorite(b.dataset.removeFavorite); } catch (err) { toast(err.message); }
      }));
  }
}

function concernedIds() {
  const s = new Set();
  state.favorites.forEach(id => { if (PRODUCT_META[id]) s.add(id); });
  Object.keys(state.installations).forEach(id => { if (PRODUCT_META[id]) s.add(id); });
  return [...s];
}

function paintBell() {
  const menu = $('#notifMenu');
  if (!menu) return;
  const items = [];
  if (state.user) {
    // Règle Willy : uniquement ses applications téléchargées et ses favoris.
    const ids = concernedIds();
    for (const id of ids) {
      const m = PRODUCT_META[id], latest = latestRelease(id), inst = state.installations[id];
      if (latest && inst && inst.version && compareVersions(inst.version, latest.version) < 0)
        items.push('<a class="item" href="abonnes.html#applications"><b>' + esc(m.name) +
          ' — mise à jour disponible</b><span>Version ' + esc(latest.version) +
          ' prête à installer, sans réinstallation.</span></a>');
      else if (latest && state.favorites.includes(id))
        items.push('<a class="item" href="abonnes.html#applications"><b>' + esc(m.name) +
          ' — version ' + esc(latest.version) + '</b><span>Dernière version publiée de votre favori.</span></a>');
      else if (m.status === 'En développement')
        items.push('<div class="item"><b>' + esc(m.name) +
          '</b><span>En développement : sa mise en ligne vous sera annoncée ici. Aucune date promise.</span></div>');
    }
    for (const n of state.news)
      if (n.product_id && ids.includes(n.product_id))
        items.push('<div class="item"><b>' + esc(n.title) + '</b><span>' + esc(n.body || '') + '</span></div>');
    menu.innerHTML = '<div class="menu-head"><b>Mes mises à jour</b><span>Uniquement vos applications téléchargées et vos favoris</span></div>' +
      (items.length ? items.join('')
        : '<div class="item"><b>Aucune notification</b><span>Ajoutez un favori ou une application déjà installée pour suivre ses mises à jour ici.</span></div>');
  } else {
    for (const n of state.news.slice(0, 5))
      items.push('<div class="item"><b>' + esc(n.title) + '</b><span>' + esc(n.body || '') + '</span></div>');
    for (const r of state.releases.slice(0, 5))
      items.push('<div class="item"><b>' + esc((PRODUCT_META[r.product_id] || {}).name || r.product_id) +
        ' — version ' + esc(r.version) + '</b><span>' + esc(r.notes || 'Nouvelle version publiée.') + '</span></div>');
    menu.innerHTML = '<div class="menu-head"><b>Nouveautés</b><span>Les dernières informations produits</span></div>' +
      (items.length ? items.join('') :
        '<div class="item"><b>Mes Heures</b><span>Accès réservé aux intérimaires Vernazza concernés.</span></div>' +
        '<div class="item"><b>Snack</b><span>Disponible et jouable dès maintenant.</span></div>' +
        '<div class="item"><b>Produits en développement</b><span>Aucune information publiée à ce stade.</span></div>');
  }
  const dot = document.querySelector('#bellBtn .dot');
  if (dot) dot.style.display = items.length ? '' : 'none';
}

function paintCards() {
  $$('[data-favorite="snack"],[data-favorite="mes-heures"],[data-favorite="atelier-business"]').forEach(btn => {
    const id = btn.dataset.favorite;
    const card = btn.closest('article') || btn.parentElement;
    if (!card) return;
    let b = card.querySelector('[data-have="' + id + '"]');
    if (!b) {
      b = document.createElement('button');
      b.className = 'wv-have-btn'; b.type = 'button'; b.setAttribute('data-have', id);
      const anchor = card.querySelector('.support-card-link') || card.querySelector('.foot');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(b, anchor);
      else card.appendChild(b);
    }
    const inst = state.installations[id];
    b.textContent = inst
      ? '✓ Application installée' + (inst.version ? ' (v' + inst.version + ')' : '') + ' — mises à jour dans mon profil'
      : 'J’ai déjà cette application';
    b.disabled = !!inst;
    b.onclick = async () => {
      try {
        const latest = latestRelease(id);
        await markInstalled(id, latest ? latest.version : null, 'manual');
        toast(PRODUCT_META[id].name + ' ajouté à vos applications. Ses mises à jour vous seront proposées dans votre profil, sans réinstallation.');
      } catch (err) { toast(err.message); }
    };
  });
  $$('a[href*="snack.willnvest.fr"],a[href*="mesheures.willnvest.fr"],a[href*="atelier.willnvest.fr"]').forEach(a => {
    if (a.dataset.wvInstall) return;
    a.dataset.wvInstall = '1';
    const id = a.href.includes('mesheures') ? 'mes-heures' : (a.href.includes('atelier') ? 'atelier-business' : 'snack');
    a.addEventListener('click', () => {
      if (!state.installations[id]) {
        const latest = latestRelease(id);
        markInstalled(id, latest ? latest.version : null, 'site').catch(() => { /* navigation prioritaire */ });
      }
    });
  });
}

function paintApps() {
  const el = $('#appsUpdatesList');
  if (!el) return;
  const ids = concernedIds();
  if (!ids.length) {
    el.innerHTML = '<p class="wv-upd-meta">Aucune application pour le moment. Ajoutez un produit en favori (★) ou indiquez « J’ai déjà cette application » sur sa carte : ses mises à jour apparaîtront ici, dans votre profil.</p>';
    return;
  }
  el.innerHTML = ids.map(id => {
    const m = PRODUCT_META[id], latest = latestRelease(id), inst = state.installations[id];
    const isFav = state.favorites.includes(id);
    let badge, meta, actions = '';
    if (m.status === 'En développement' && !latest) {
      badge = '<span class="wv-upd-badge ok">En développement</span>';
      meta = 'Sa mise en ligne vous sera annoncée ici dès qu’elle aura lieu. Aucune date n’est promise.';
    } else if (!latest) {
      badge = '<span class="wv-upd-badge ok">' + esc(m.status) + '</span>';
      meta = 'Aucune version n’est encore publiée dans le registre des versions : dès qu’une version y sera publiée, elle apparaîtra ici.' +
        (inst ? '' : ' Ouvrez l’application depuis le site, ou indiquez que vous l’avez déjà, pour la suivre ici.');
      if (!inst) actions = '<button class="wv-have-btn" type="button" data-have-app="' + id + '">J’ai déjà cette application</button>';
    } else if (!inst) {
      badge = '<span class="wv-upd-badge ok">' + esc(m.status) + '</span>';
      meta = 'Dernière version publiée : ' + esc(latest.version) +
        '. Ouvrez ou téléchargez l’application, ou indiquez que vous l’avez déjà, pour recevoir ses mises à jour ici.';
      actions = '<button class="wv-have-btn" type="button" data-have-app="' + id + '">J’ai déjà cette application</button>';
    } else if (inst.version && compareVersions(inst.version, latest.version) < 0) {
      badge = '<span class="wv-upd-badge">Mise à jour disponible</span>';
      meta = 'Version installée : ' + esc(inst.version) + ' · Dernière version : ' + esc(latest.version) +
        '. La mise à jour s’installe par-dessus l’ancienne version : aucune désinstallation, aucune réinstallation manuelle.';
      actions = '<button class="btn small" type="button" data-update-app="' + id + '">Mettre à jour vers ' + esc(latest.version) + '</button>';
    } else if (!inst.version) {
      badge = '<span class="wv-upd-badge">Mise à jour disponible</span>';
      meta = 'Version installée non précisée · Dernière version publiée : ' + esc(latest.version) +
        '. Touchez « Mettre à jour » : la nouvelle version s’installe par-dessus l’ancienne, sans réinstallation.';
      actions = '<button class="btn small" type="button" data-update-app="' + id + '">Mettre à jour vers ' + esc(latest.version) + '</button>';
    } else {
      badge = '<span class="wv-upd-badge ok">À jour</span>';
      meta = 'Version installée : ' + esc(inst.version) + ' · Dernière version : ' + esc(latest.version) + '.';
    }
    const history = state.releases.filter(r => r.product_id === id);
    const hist = history.length
      ? '<details class="wv-upd-history"><summary>Historique des nouveautés</summary><ul>' +
        history.map(r => '<li>Version ' + esc(r.version) +
          (r.notes ? ' : ' + esc(r.notes) : '') + '</li>').join('') + '</ul></details>'
      : '';
    return '<article class="wv-upd-row"><h3>' + esc(m.name) + ' ' + badge + '</h3>' +
      '<p class="wv-upd-meta">' + esc(m.status) + (isFav ? ' · ★ Favori' : '') +
      (inst ? ' · Installée' : '') + '<br>' + meta + '</p>' + hist +
      (actions ? '<div class="wv-upd-actions">' + actions + '</div>' : '') + '</article>';
  }).join('');
  el.querySelectorAll('[data-update-app]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.updateApp, latest = latestRelease(id);
    try {
      await markInstalled(id, latest ? latest.version : null, 'app');
      toast(PRODUCT_META[id].name + ' : version ' + (latest ? latest.version : '') +
        ' enregistrée dans votre profil. Ouvrez l’application pour terminer l’installation par-dessus l’ancienne version, sans réinstallation.');
    } catch (err) { toast(err.message); }
  }));
  el.querySelectorAll('[data-have-app]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.haveApp, latest = latestRelease(id);
    try {
      await markInstalled(id, latest ? latest.version : null, 'manual');
      toast(PRODUCT_META[id].name + ' ajouté à vos applications.');
    } catch (err) { toast(err.message); }
  }));
}

function paintNouveautes() {
  const head = $('#nouveautes');
  if (!head) return;
  const panel = head.nextElementSibling;
  if (!panel || !panel.classList.contains('panel')) return;
  const items = [];
  for (const n of state.news.slice(0, 6))
    items.push('<div class="item"><div class="date">' +
      esc(new Date(n.published_at).toLocaleDateString('fr-FR')) + '</div><div><b>' +
      esc(n.title) + '</b><span>' + esc(n.body || '') + '</span></div></div>');
  for (const r of state.releases.slice(0, 6))
    items.push('<div class="item"><div class="date">' +
      esc(new Date(r.published_at).toLocaleDateString('fr-FR')) + '</div><div><b>' +
      esc((PRODUCT_META[r.product_id] || {}).name || r.product_id) + ' — version ' + esc(r.version) +
      '</b><span>' + esc(r.notes || 'Nouvelle version publiée.') + '</span></div></div>');
  if (items.length) panel.innerHTML = items.join('');
  // Registre vide : le panneau statique (statuts réels) reste affiché, sans invention.
}

function paintUpdatePref() {
  const pref = (state.profile && state.profile.update_pref) ||
    (() => { try { return localStorage.getItem('wv-update-pref'); } catch (e) { return null; } })() || 'ask';
  $$('input[name="wvUpdatePref"]').forEach(r => {
    r.checked = r.value === pref;
    if (!r.dataset.wvBound) {
      r.dataset.wvBound = '1';
      r.addEventListener('change', async () => {
        try { localStorage.setItem('wv-update-pref', r.value); } catch (e) { /* ignore */ }
        if (state.user) {
          try { await updateProfile({ update_pref: r.value }); }
          catch (err) { toast(err.message); return; }
        }
        toast(r.value === 'auto'
          ? 'Mises à jour automatiques activées pour vos applications et favoris.'
          : 'Les mises à jour vous seront proposées avant installation.');
      });
    }
  });
}

function paintVisibilityPromos() {
  $$('[data-favorite]').forEach(b => {
    const card = b.closest('.card');
    if (card && state.visibility[b.dataset.favorite] === false) card.style.display = 'none';
  });
  $$('[data-wv-promos]').forEach(box => {
    if (!state.promotions.length) { box.innerHTML = ''; box.style.display = 'none'; return; }
    box.style.display = '';
    box.innerHTML = state.promotions.map(p =>
      '<div class="panel" style="border-color:rgba(240,192,64,.55);background:rgba(240,192,64,.08);margin:0 0 18px"><b style="font-size:1.05rem">' +
      esc(p.title) + '</b>' + (p.body ? '<p style="color:var(--muted);margin:6px 0 0">' + esc(p.body) + '</p>' : '') + '</div>').join('');
  });
}

export function paintAll() {
  paintProfileMenu();
  paintFavorites();
  paintBell();
  paintCards();
  paintApps();
  paintNouveautes();
  paintUpdatePref();
  paintVisibilityPromos();
  document.dispatchEvent(new CustomEvent('wv-favorites'));
}

// ---------------------------------------------------------------------------
// Chargement initial + suivi de session
// ---------------------------------------------------------------------------
async function loadUserData() {
  state.profile = await getProfile().catch(() => null);
  if (state.profile && (state.profile.status === 'suspendu' || state.profile.status === 'banni')) {
    const st = state.profile.status;
    try { await supabase.auth.signOut(); } catch (e) { /* session déjà fermée */ }
    toast(st === 'banni' ? 'Ce compte a été banni du site.' : 'Ce compte est suspendu. Contactez le support à contact@willnvest.fr.');
    state.profile = null;
    return;
  }
  await migrateLocalDataOnce(state.user.id).catch(() => { /* réessai à la prochaine connexion */ });
  state.profile = await getProfile().catch(() => state.profile);
  const [favs, inst] = await Promise.all([
    listFavorites().catch(() => localFavorites()),
    listInstallations().catch(() => localInstallations()),
  ]);
  state.favorites = favs;
  state.installations = inst;
  cacheLocal();
}

let currentUserId = undefined;
async function applySession(session, event) {
  const user = session ? session.user : null;
  const id = user ? user.id : null;
  if (id === currentUserId && event !== 'PASSWORD_RECOVERY') { paintAll(); return; }
  currentUserId = id;
  state.user = user;
  if (user) await loadUserData();
  else {
    state.profile = null;
    state.favorites = localFavorites();
    state.installations = localInstallations();
  }
  paintAll();
  document.dispatchEvent(new CustomEvent('wv-auth', { detail: { event, user } }));
}

export const ready = (async () => {
  state.favorites = localFavorites();
  state.installations = localInstallations();
  paintAll();
  const [releases, news, visibility, promotions] = await Promise.all([
    listReleases().catch(() => []),
    listNews().catch(() => []),
    listVisibility().catch(() => ({})),
    listPromotions().catch(() => []),
  ]);
  state.releases = releases;
  state.news = news;
  state.visibility = visibility;
  state.promotions = promotions;
  let session = null;
  try { session = await getSession(); } catch (e) { session = null; }
  await applySession(session, 'INITIAL_SESSION');
  onAuthChange((event, sess) => { applySession(sess, event); });
  window.addEventListener('storage', e => {
    if (!state.user && (e.key === 'wv-favorites' || e.key === 'wv-installed')) {
      state.favorites = localFavorites();
      state.installations = localInstallations();
      paintAll();
    }
  });
  state.ready = true;
  paintAll();
  return state;
})();

// Accès global pour les scripts de page non-module éventuels.
window.WV = { supabase, state, ready, signUp, signIn, signOut, requestPasswordReset,
  updatePassword, getProfile, updateProfile, toggleFavorite, markInstalled,
  submitSupportMessage, publishRelease, listSupportMessages, setSupportStatus,
  adminCounts, latestRelease, toast, esc, frError, paintAll, PRODUCT_META, PRODUCTS,
  listVisibility, listPromotions, adminListProfiles, adminSetProfileStatus,
  adminSetVisibility, adminListPromotions, adminSavePromotion, adminDeletePromotion };
