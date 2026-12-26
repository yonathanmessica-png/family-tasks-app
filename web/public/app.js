'use strict';
/* Famille — PWA. Onglets Tâches / Ajouter / Famille. */
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = localStorage.getItem('famille-token') || '';
let me = null, users = [], tasks = [], inviteCode = null;
let tab = 'taches', filterUser = 'all', message = null;
let authMode = 'login'; // 'login' | 'register'
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (me) render(); });

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (_) {
    throw new Error('Pas de connexion au serveur. Vérifie ton internet et réessaie. (Le serveur gratuit peut mettre ~1 minute à se réveiller la première fois.)');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erreur (' + res.status + ')');
  return data;
}
const userById = (id) => users.find((u) => u.id === id);
const isAdmin = () => me && me.role === 'admin';
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function avatar(u, sm) {
  if (!u) return '';
  return `<span class="avatar ${sm ? 'sm' : ''}" style="background:${esc(u.color)}">${esc(u.name.trim().charAt(0).toUpperCase())}</span>`;
}
function msgHtml() {
  return message ? `<div class="msg ${message.kind}" role="alert">${esc(message.text)}</div>` : '';
}
function setMsg(kind, text) { message = text ? { kind, text } : null; }

/* Bouton en cours : retour visible immédiat, jamais d'appui sans effet. */
function setBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) {
    btn.dataset.label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${esc(busyText || 'Un instant…')}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
  }
}
/* Erreur sous un champ précis, sans perdre ce qui a été tapé. */
function fieldError(inputId, text) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(inputId + '-err');
  if (input) input.classList.toggle('invalid', !!text);
  if (err) { err.textContent = text || ''; err.classList.toggle('show', !!text); }
  if (text && input) input.focus();
  return !text;
}
function clearFieldErrors(ids) { ids.forEach((id) => fieldError(id, '')); }

/* ---------------- Connexion / inscription ---------------- */
function authHeroHtml() {
  return `<div class="auth-hero">
      <img class="auth-logo" src="/icons/icon-192.png" alt="">
      <h1>Famille</h1>
      <p class="sub">Qui doit faire quoi, avec des rappels<br>pour tout le monde. 🏠</p>
    </div>`;
}
function passwordFieldHtml(id, autocomplete, placeholder) {
  return `<div class="pw-wrap">
      <input type="password" id="${id}" autocomplete="${autocomplete}" placeholder="${placeholder}">
      <button type="button" class="pw-eye" data-eye="${id}" aria-label="Voir le mot de passe">👁️</button>
    </div>
    <p class="field-error" id="${id}-err"></p>`;
}
function bindEyes() {
  document.querySelectorAll('[data-eye]').forEach((b) => b.addEventListener('click', () => {
    const input = document.getElementById(b.dataset.eye);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.textContent = show ? '🙈' : '👁️';
    input.focus();
  }));
}

async function renderAuth() {
  $app.innerHTML = `<div class="loading"><div class="spinner"></div>Chargement de l’appli famille…</div>`;
  let hasUsers = true, bootstrapOk = true;
  try { hasUsers = (await api('/api/bootstrap')).hasUsers; }
  catch (_) { bootstrapOk = false; }

  /* Premier lancement : aucun compte -> création admin, simple, sans code. */
  if (bootstrapOk && !hasUsers) {
    $app.innerHTML = `
      ${authHeroHtml()}
      ${msgHtml()}
      <div class="card auth-card">
        <div class="auth-title">Crée ton compte admin ⭐</div>
        <p class="auth-sub">C’est la première fois : tu deviens l’<b>admin</b> de la famille. Tu ajouteras ensuite Maman, Yair, Ella… depuis l’onglet Famille.</p>
        <form id="auth-form" novalidate>
          <label for="f-name">Ton prénom</label>
          <input type="text" id="f-name" autocomplete="name" placeholder="Ex. Yonathan">
          <p class="field-error" id="f-name-err"></p>
          <label for="f-username">Identifiant</label>
          <input type="text" id="f-username" autocomplete="username" autocapitalize="none" autocorrect="off" placeholder="Ex. papa">
          <p class="hint">Simple, sans espaces. C’est ce que tu taperas pour te connecter.</p>
          <p class="field-error" id="f-username-err"></p>
          <label for="f-password">Mot de passe</label>
          ${passwordFieldHtml('f-password', 'new-password', '4 caractères minimum')}
          <div class="spacer"></div>
          <button class="btn" type="submit" id="auth-submit">Créer mon compte</button>
        </form>
      </div>
      ${installHelpHtml()}`;
    bindEyes();
    document.getElementById('f-name').focus();
    document.getElementById('auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth(true, true); });
    bindInstallBtn();
    return;
  }

  /* Comptes existants : deux onglets clairs, un seul formulaire à la fois. */
  const register = authMode === 'register';
  $app.innerHTML = `
    ${authHeroHtml()}
    ${msgHtml()}
    <div class="card auth-card">
      <div class="seg-auth" role="tablist">
        <button type="button" data-auth="login" class="${register ? '' : 'on'}">Se connecter</button>
        <button type="button" data-auth="register" class="${register ? 'on' : ''}">S’inscrire</button>
      </div>
      ${register
        ? `<div class="auth-title">Rejoindre la famille</div>
           <p class="auth-sub">Il te faut le <b>code famille</b> donné par un admin (Papa ou Maman).</p>`
        : `<div class="auth-title">Bon retour 👋</div>
           <p class="auth-sub">Connecte-toi avec ton identifiant et ton mot de passe.</p>`}
      <form id="auth-form" novalidate>
        ${register ? `<label for="f-name">Ton prénom</label>
          <input type="text" id="f-name" autocomplete="name" placeholder="Ex. Yair">
          <p class="field-error" id="f-name-err"></p>` : ''}
        <label for="f-username">Identifiant</label>
        <input type="text" id="f-username" autocomplete="username" autocapitalize="none" autocorrect="off" placeholder="Ex. papa">
        <p class="field-error" id="f-username-err"></p>
        <label for="f-password">Mot de passe</label>
        ${passwordFieldHtml('f-password', register ? 'new-password' : 'current-password', register ? '4 caractères minimum' : 'Ton mot de passe')}
        ${register ? `<label for="f-invite">Code famille</label>
          <input type="text" id="f-invite" autocapitalize="characters" autocorrect="off" placeholder="Le code donné par un admin">
          <p class="field-error" id="f-invite-err"></p>` : ''}
        <div class="spacer"></div>
        <button class="btn" type="submit" id="auth-submit">${register ? 'Créer mon compte' : 'Se connecter'}</button>
      </form>
      <p class="auth-foot">${register
        ? 'Tu as déjà un compte ? <button type="button" data-auth="login">Se connecter</button>'
        : 'Pas encore de compte ? <button type="button" data-auth="register">S’inscrire avec le code famille</button>'}</p>
    </div>
    ${installHelpHtml()}`;
  bindEyes();
  document.querySelectorAll('[data-auth]').forEach((b) => b.addEventListener('click', () => {
    authMode = b.dataset.auth; setMsg(null); renderAuth();
  }));
  document.getElementById('auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth(register, false); });
  bindInstallBtn();
}

async function submitAuth(register, firstAdmin) {
  const ids = ['f-name', 'f-username', 'f-password', 'f-invite'].filter((id) => document.getElementById(id));
  clearFieldErrors(ids);
  setMsg(null);
  const name = document.getElementById('f-name')?.value.trim() || '';
  const username = document.getElementById('f-username').value.trim().toLowerCase();
  const password = document.getElementById('f-password').value;
  const inviteCode = document.getElementById('f-invite')?.value.trim() || '';

  /* Validation avant envoi, message sous le champ concerné. */
  if (register && !name) return fieldError('f-name', 'Écris ton prénom.');
  if (!username) return fieldError('f-username', 'Écris ton identifiant.');
  if (/\s/.test(username)) return fieldError('f-username', 'L’identifiant ne doit pas contenir d’espace. Ex. papa');
  if (!password) return fieldError('f-password', 'Écris ton mot de passe.');
  if (register && password.length < 4) return fieldError('f-password', 'Mot de passe trop court : 4 caractères minimum.');
  if (register && !firstAdmin && !inviteCode) return fieldError('f-invite', 'Écris le code famille donné par un admin.');

  const btn = document.getElementById('auth-submit');
  setBusy(btn, true, register ? 'Création du compte…' : 'Connexion…');
  try {
    const data = await api(register ? '/api/register' : '/api/login', {
      method: 'POST',
      body: register ? { name, username, password, inviteCode } : { username, password },
    });
    token = data.token; localStorage.setItem('famille-token', token);
    setMsg('ok', register
      ? `🎉 Compte créé, bienvenue ${data.user.name} !${firstAdmin ? ' Tu es admin : ajoute la famille dans l’onglet Famille.' : ''}`
      : `Bienvenue ${data.user.name} ! 🎉`);
    await loadAll();
  } catch (err) {
    setBusy(btn, false);
    /* Erreur claire, formulaire conservé tel quel. */
    let text = err.message;
    if (!register && /incorrect/i.test(text)) {
      text = 'Identifiant ou mot de passe incorrect. Vérifie-les, ou si tu n’as pas encore de compte, appuie sur « S’inscrire » en haut.';
    }
    if (register && /code/i.test(text)) {
      fieldError('f-invite', 'Code famille incorrect. Demande le bon code à un admin (Papa ou Maman).');
      return;
    }
    if (register && /déjà pris/i.test(text)) {
      fieldError('f-username', 'Cet identifiant est déjà pris. Choisis-en un autre, ou connecte-toi si c’est ton compte.');
      return;
    }
    const msg = document.createElement('div');
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = text;
    document.querySelector('.auth-card').before(msg);
    msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function installHelpHtml() {
  if (isStandalone) return '';
  if (isIOS) {
    return `<div class="card"><h3 style="margin-top:0">📱 Installer sur iPhone (important pour les notifications)</h3>
      <ol class="steps">
        <li>Ouvre ce lien dans <b>Safari</b>.</li>
        <li>Appuie sur <b>Partager</b> ⬆️ en bas.</li>
        <li>Choisis <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.</li>
        <li>Ouvre l’appli depuis la nouvelle icône, connecte-toi, puis active les notifications dans l’onglet Famille.</li>
      </ol>
      <p class="small-note">Sur iPhone, les notifications ne marchent que depuis l’icône ajoutée à l’écran d’accueil (iOS 16.4 ou plus récent).</p></div>`;
  }
  return `<div class="card"><h3 style="margin-top:0">📱 Installer sur le téléphone</h3>
    ${deferredInstall ? '<button class="btn secondary" id="install-btn">Installer l’appli</button><div class="spacer"></div>' : ''}
    <p class="small-note">Sur Android : menu <b>⋮</b> de Chrome → <b>« Installer l’application »</b> ou « Ajouter à l’écran d’accueil ». Ensuite ouvre l’appli depuis son icône et active les notifications dans l’onglet Famille.</p></div>`;
}
function bindInstallBtn() {
  document.getElementById('install-btn')?.addEventListener('click', () => deferredInstall?.prompt());
}

/* ---------------- Données ---------------- */
async function loadAll() {
  try {
    me = (await api('/api/me')).user;
    const u = await api('/api/users'); users = u.users; inviteCode = u.inviteCode;
    tasks = (await api('/api/tasks')).tasks;
    render();
  } catch (_) {
    token = ''; localStorage.removeItem('famille-token'); me = null;
    renderAuth();
  }
}
async function refresh() {
  const u = await api('/api/users'); users = u.users; inviteCode = u.inviteCode;
  tasks = (await api('/api/tasks')).tasks;
  me = userById(me.id) || me;
}

/* ---------------- Rendu principal ---------------- */
function render() {
  if (!me) return renderAuth();
  $app.innerHTML = `
    <header class="top">
      <div><h1>Famille 🏠</h1><p class="sub">Qui doit faire quoi, et quand.</p></div>
      <div class="me-chip">${avatar(me)}
        <div><div class="me-name">${esc(me.name)}</div>
        <span class="badge ${isAdmin() ? '' : 'normal'}">${isAdmin() ? '★ Admin' : 'Normal'}</span></div>
      </div>
    </header>
    ${msgHtml()}
    <main id="tab-content"></main>
    <nav class="tabs"><div class="inner">
      <button data-tab="taches" class="${tab === 'taches' ? 'on' : ''}"><span class="ico">📋</span>Tâches</button>
      <button data-tab="ajouter" class="${tab === 'ajouter' ? 'on' : ''}"><span class="ico">➕</span>Ajouter</button>
      <button data-tab="famille" class="${tab === 'famille' ? 'on' : ''}"><span class="ico">👨‍👩‍👧‍👦</span>Famille</button>
    </div></nav>`;
  document.querySelectorAll('nav.tabs button').forEach((b) =>
    b.addEventListener('click', () => { tab = b.dataset.tab; setMsg(null); render(); window.scrollTo(0, 0); }));
  if (tab === 'taches') renderTasks();
  else if (tab === 'ajouter') renderAdd();
  else renderFamily();
}

function dayLabel(ts) {
  const d = new Date(ts), today = new Date(), tomorrow = new Date(Date.now() + 86400000);
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Aujourd’hui · ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Demain · ${time}`;
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} · ${time}`;
}
const REMINDER_LABELS = { veille: '🌙 Veille 20h', matin: '☀️ Matin 7h', heure: '⏰ 1h avant' };

function renderTasks() {
  const el = document.getElementById('tab-content');
  const visible = tasks.filter((t) => filterUser === 'all' || t.assigneeIds.includes(filterUser));
  const todo = visible.filter((t) => !t.done).length;
  el.innerHTML = `
    <h2>Les tâches ${visible.length ? `<span class="badge">${todo} à faire</span>` : ''}</h2>
    <div class="chips">
      <button class="chip ${filterUser === 'all' ? 'on' : ''}" data-filter="all">👨‍👩‍👧‍👦 Tous</button>
      ${users.map((u) => `<button class="chip ${filterUser === u.id ? 'on' : ''}" data-filter="${u.id}">${avatar(u, true)} ${esc(u.name)}</button>`).join('')}
    </div>
    ${visible.length === 0 ? '<div class="empty"><span class="big">🎉</span>Rien ici pour le moment.<br>Ajoute une tâche avec l’onglet <b>Ajouter</b> en bas.</div>' : ''}
    ${visible.map((t) => {
      const names = t.assigneeIds.map((id) => userById(id)?.name).filter(Boolean).join(', ');
      const reminders = (t.reminders || []).map((r) => REMINDER_LABELS[r.kind] || '🔔').join(' · ');
      return `<div class="card task ${t.done ? 'done' : ''}">
        <button class="donebox ${t.done ? 'on' : ''}" data-done="${t.id}" title="Marquer fait" aria-label="Marquer fait">${t.done ? '✓' : ''}</button>
        <div style="flex:1;min-width:0">
          <div class="title">${esc(t.title)}</div>
          <div class="meta">👤 ${esc(names)}<br>📅 ${esc(dayLabel(t.dueAt))}${reminders ? `<br>🔔 ${esc(reminders)}` : ''}
          ${t.done && t.doneBy ? `<br>✅ Fait par ${esc(userById(t.doneBy)?.name || '')}` : ''}</div>
        </div>
        ${isAdmin() ? `<button class="iconbtn" data-delete="${t.id}" title="Supprimer" aria-label="Supprimer">🗑️</button>` : ''}
      </div>`;
    }).join('')}
    ${!isAdmin() ? '<div class="msg info">Tu peux cocher tes tâches « fait » avec le rond à gauche. Seuls les admins (Papa et Maman) peuvent supprimer une tâche.</div>' : ''}`;
  el.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { filterUser = b.dataset.filter; render(); }));
  el.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', async () => {
    const t = tasks.find((x) => x.id === b.dataset.done);
    b.disabled = true;
    try { await api('/api/tasks/' + t.id, { method: 'PATCH', body: { done: !t.done } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Supprimer cette tâche ?')) return;
    b.disabled = true;
    try { await api('/api/tasks/' + b.dataset.delete, { method: 'DELETE' }); await refresh(); setMsg('ok', 'Tâche supprimée.'); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
}

/* ---------------- Ajouter ---------------- */
function renderAdd() {
  const el = document.getElementById('tab-content');
  const tomorrow = new Date(Date.now() + 86400000); tomorrow.setHours(8, 0, 0, 0);
  const local = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  el.innerHTML = `
    <h2>Nouvelle tâche</h2>
    <div class="card">
      <label for="t-title" style="margin-top:0">Quoi faire ?</label>
      <div class="title-row">
        <input type="text" id="t-title" placeholder="Ex. Devoirs de maths, sortir les poubelles…">
        <button class="mic" id="mic-btn" title="Dicter la tâche" aria-label="Dicter la tâche">🎙️</button>
      </div>
      <p class="field-error" id="t-title-err"></p>
      <p class="small-note" id="voice-note"></p>
      <label>Pour qui ?</label>
      <div class="chips" id="assignees">
        <button type="button" class="chip" id="all-family">👨‍👩‍👧‍👦 Toute la famille</button>
        ${users.map((u) => `<button type="button" class="chip" data-user="${u.id}">${avatar(u, true)} ${esc(u.name)}</button>`).join('')}
      </div>
      <p class="field-error" id="assignees-err"></p>
      <label for="t-due">Quand ?</label>
      <input type="datetime-local" id="t-due" value="${local}">
      <p class="field-error" id="t-due-err"></p>
      <label>Rappels (coche-en plusieurs si tu veux)</label>
      <label class="checkline on"><input type="checkbox" id="r-veille" checked> 🌙 La veille au soir · 20h</label>
      <label class="checkline on"><input type="checkbox" id="r-matin" checked> ☀️ Le matin même · 7h</label>
      <label class="checkline"><input type="checkbox" id="r-heure"> ⏰ 1 heure avant</label>
      <div class="spacer"></div>
      <button class="btn" id="add-btn">➕ Ajouter la tâche</button>
      <p class="small-note" style="text-align:center">Les destinataires reçoivent une notification tout de suite, puis les rappels cochés.</p>
    </div>`;
  const selected = new Set();
  let allFamily = false;
  const syncChips = () => {
    document.getElementById('all-family').classList.toggle('on', allFamily);
    el.querySelectorAll('[data-user]').forEach((c) => c.classList.toggle('on', !allFamily && selected.has(c.dataset.user)));
  };
  document.getElementById('all-family').addEventListener('click', () => { allFamily = !allFamily; syncChips(); });
  el.querySelectorAll('[data-user]').forEach((c) => c.addEventListener('click', () => {
    allFamily = false;
    selected.has(c.dataset.user) ? selected.delete(c.dataset.user) : selected.add(c.dataset.user);
    syncChips();
  }));
  el.querySelectorAll('.checkline input').forEach((cb) =>
    cb.addEventListener('change', () => cb.closest('.checkline').classList.toggle('on', cb.checked)));

  /* Voix : Web Speech API (Chrome Android), sinon micro du clavier. */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceNote = document.getElementById('voice-note');
  voiceNote.textContent = SR
    ? 'Appuie sur le micro et dicte la tâche en français.'
    : 'Dictée directe non disponible dans ce navigateur : utilise le micro 🎙️ de ton clavier dans le champ ci-dessus.';
  document.getElementById('mic-btn').addEventListener('click', () => {
    if (!SR) { document.getElementById('t-title').focus(); return; }
    const rec = new SR();
    rec.lang = 'fr-FR'; rec.interimResults = false;
    const btn = document.getElementById('mic-btn');
    btn.classList.add('listening'); voiceNote.textContent = 'Je t’écoute… parle maintenant 🎙️';
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      const input = document.getElementById('t-title');
      input.value = (input.value ? input.value + ' ' : '') + text;
      voiceNote.textContent = 'Noté ! Tu peux corriger le texte si besoin.';
    };
    rec.onerror = () => { voiceNote.textContent = 'Je n’ai pas entendu. Réessaie, ou utilise le micro du clavier.'; };
    rec.onend = () => btn.classList.remove('listening');
    rec.start();
  });

  document.getElementById('add-btn').addEventListener('click', async (e) => {
    clearFieldErrors(['t-title', 't-due']);
    document.getElementById('assignees-err').classList.remove('show');
    const title = document.getElementById('t-title').value.trim();
    const due = new Date(document.getElementById('t-due').value);
    if (!title) return fieldError('t-title', 'Écris ou dicte la tâche d’abord.');
    if (!allFamily && selected.size === 0) {
      const err = document.getElementById('assignees-err');
      err.textContent = 'Choisis pour qui est la tâche : une personne, plusieurs, ou toute la famille.';
      err.classList.add('show'); err.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (isNaN(due)) return fieldError('t-due', 'Choisis une date et une heure.');
    const reminders = [];
    if (document.getElementById('r-veille').checked) {
      const d = new Date(due); d.setDate(d.getDate() - 1); d.setHours(20, 0, 0, 0);
      reminders.push({ kind: 'veille', at: d.getTime() });
    }
    if (document.getElementById('r-matin').checked) {
      const d = new Date(due); d.setHours(7, 0, 0, 0);
      reminders.push({ kind: 'matin', at: d.getTime() });
    }
    if (document.getElementById('r-heure').checked) {
      reminders.push({ kind: 'heure', at: due.getTime() - 3600000 });
    }
    const btn = e.currentTarget;
    setBusy(btn, true, 'Ajout en cours…');
    try {
      const data = await api('/api/tasks', {
        method: 'POST',
        body: { title, dueAt: due.getTime(), assigneeIds: [...selected], allFamily, reminders },
      });
      await refresh();
      tab = 'taches';
      setMsg('ok', `✅ Tâche ajoutée${data.pushed ? `, notification envoyée (${data.pushed} appareil${data.pushed > 1 ? 's' : ''})` : ''}.`);
      render(); window.scrollTo(0, 0);
    } catch (err) {
      setBusy(btn, false);
      const msg = document.createElement('div');
      msg.className = 'msg err'; msg.textContent = err.message;
      el.prepend(msg); msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

/* ---------------- Famille ---------------- */
function renderFamily() {
  const el = document.getElementById('tab-content');
  el.innerHTML = `
    <h2>La famille</h2>
    ${users.map((u) => `<div class="card member">
      ${avatar(u)}
      <div class="grow"><div class="name">${esc(u.name)} ${u.id === me.id ? '(toi)' : ''}</div>
      <div class="user">@${esc(u.username)}</div></div>
      ${isAdmin() ? `<div class="seg">
        <button data-role="${u.id}:admin" class="${u.role === 'admin' ? 'on' : ''}">★ Admin</button>
        <button data-role="${u.id}:normal" class="${u.role === 'normal' ? 'on' : ''}">Normal</button></div>
        ${u.id !== me.id ? `<button class="iconbtn" data-remove="${u.id}" title="Retirer" aria-label="Retirer">🗑️</button>` : ''}`
      : `<span class="badge ${u.role === 'admin' ? '' : 'normal'}">${u.role === 'admin' ? '★ Admin' : 'Normal'}</span>`}
    </div>`).join('')}
    ${isAdmin() ? `
    <div class="card">
      <h3 style="margin-top:0">➕ Ajouter un membre</h3>
      <p class="small-note">Crée le compte pour Maman, Yair ou Ella, puis donne-lui son identifiant et son mot de passe.</p>
      <label for="m-name">Prénom</label><input type="text" id="m-name" placeholder="Ex. Yair">
      <p class="field-error" id="m-name-err"></p>
      <label for="m-username">Identifiant</label><input type="text" id="m-username" autocapitalize="none" autocorrect="off" placeholder="Ex. yair">
      <p class="field-error" id="m-username-err"></p>
      <label for="m-password">Mot de passe</label>
      ${passwordFieldHtml('m-password', 'new-password', 'Simple à retenir pour lui/elle')}
      <label for="m-role">Rôle</label>
      <select id="m-role"><option value="normal">Normal (enfant)</option><option value="admin">★ Admin (parent)</option></select>
      <div class="spacer"></div>
      <button class="btn" id="add-member">Ajouter le membre</button>
      ${inviteCode ? `<p class="small-note" style="margin-top:16px;text-align:center">Ou inscription libre avec le code famille : <code>${esc(inviteCode)}</code></p>` : ''}
    </div>` : '<div class="msg info">Seuls les admins peuvent ajouter des membres ou changer les rôles.</div>'}
    <div class="card">
      <h3 style="margin-top:0">🔔 Notifications sur cet appareil</h3>
      <p class="small-note" id="push-status">Vérification…</p>
      <div id="push-steps"></div>
      <button class="btn secondary" id="push-btn">Activer / réparer les notifications</button>
      <div style="height:10px"></div>
      <button class="btn ghost" id="push-test">Tester une notification</button>
      <p class="small-note" style="margin-top:12px">${isStandalone
        ? '✅ Appli installée sur cet appareil.'
        : (isIOS
          ? '⚠️ Sur iPhone, installe d’abord l’appli sur l’écran d’accueil, puis ouvre-la depuis son icône.'
          : 'ℹ️ Sur Android, les notifications marchent aussi dans Chrome, mais installer l’appli (menu ⋮ → « Installer l’application ») est plus fiable.')}</p>
    </div>
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">Se déconnecter (${esc(me.name)})</button>`;
  bindEyes(); bindInstallBtn();
  el.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', async () => {
    const [id, role] = b.dataset.role.split(':');
    try { await api('/api/users/' + id, { method: 'PATCH', body: { role } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Retirer ce membre de la famille ?')) return;
    try { await api('/api/users/' + b.dataset.remove, { method: 'DELETE' }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  document.getElementById('add-member')?.addEventListener('click', async (e) => {
    clearFieldErrors(['m-name', 'm-username', 'm-password']);
    const name = document.getElementById('m-name').value.trim();
    const username = document.getElementById('m-username').value.trim().toLowerCase();
    const password = document.getElementById('m-password').value;
    if (!name) return fieldError('m-name', 'Écris son prénom.');
    if (!username) return fieldError('m-username', 'Écris un identifiant, ex. yair.');
    if (/\s/.test(username)) return fieldError('m-username', 'Pas d’espace dans l’identifiant.');
    if (password.length < 4) return fieldError('m-password', 'Mot de passe : 4 caractères minimum.');
    const btn = e.currentTarget;
    setBusy(btn, true, 'Ajout en cours…');
    try {
      await api('/api/users', {
        method: 'POST',
        body: { name, username, password, role: document.getElementById('m-role').value },
      });
      await refresh(); setMsg('ok', `✅ ${name} ajouté(e). Donne-lui son identifiant « ${username} » et son mot de passe.`); render();
    } catch (err) {
      setBusy(btn, false);
      if (/déjà pris/i.test(err.message)) return fieldError('m-username', 'Cet identifiant est déjà pris.');
      const msg = document.createElement('div');
      msg.className = 'msg err'; msg.textContent = err.message;
      el.prepend(msg); msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  document.getElementById('logout').addEventListener('click', async () => {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (_) {}
    token = ''; localStorage.removeItem('famille-token'); me = null; authMode = 'login'; setMsg(null); renderAuth();
  });
  updatePushStatus();
  document.getElementById('push-btn').addEventListener('click', enablePush);
  document.getElementById('push-test').addEventListener('click', testPush);
}

/* ---------------- Web Push côté client ---------------- */
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
function keyMatches(sub, publicKey) {
  try {
    const current = sub?.options?.applicationServerKey;
    if (!current) return false;
    const a = new Uint8Array(current);
    const b = urlBase64ToUint8Array(publicKey);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  } catch (_) { return false; }
}
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const deniedHelp = () => isIOS
  ? 'Notifications refusées. Sur iPhone : Réglages → Notifications → Famille → Autoriser, puis reviens ici et réessaie.'
  : 'Notifications refusées pour ce site. Dans Chrome Android : appuie sur le cadenas 🔒 à côté de l’adresse → Autorisations → Notifications → Autoriser. Si l’appli est installée : Réglages Android → Applications → Famille (ou Chrome) → Notifications → Autoriser. Puis reviens ici et réessaie.';

function pushStep(text, kind = 'info') {
  const box = document.getElementById('push-steps');
  if (!box) return;
  const line = document.createElement('div');
  line.className = 'msg ' + kind;
  line.style.margin = '8px 0';
  line.textContent = text;
  box.appendChild(line);
  line.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function clearPushSteps() {
  const box = document.getElementById('push-steps');
  if (box) box.innerHTML = '';
}
async function swReady() {
  /* Enregistrer explicitement puis attendre l'activation : au premier
     chargement, serviceWorker.ready peut attendre un SW pas encore actif. */
  const reg = await navigator.serviceWorker.register('/sw.js');
  try { await reg.update(); } catch (_) {}
  const ready = await navigator.serviceWorker.ready;
  if (!ready.active) {
    await new Promise((resolve) => {
      const worker = ready.installing || ready.waiting;
      if (!worker) return resolve();
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve();
      });
      setTimeout(resolve, 5000);
    });
  }
  return ready;
}
async function syncSubscription(reg, publicKey) {
  let sub = await reg.pushManager.getSubscription();
  if (sub && !keyMatches(sub, publicKey)) {
    /* Clé VAPID changée (redéploiement Render) : l'ancien abonnement est
       inutilisable, on le jette et on se réabonne avec la clé actuelle. */
    pushStep('♻️ Ancien abonnement détecté (clé du serveur changée après redéploiement) : je le remplace…', 'warn');
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    } catch (err) {
      if (err.name === 'InvalidStateError') {
        const old = await reg.pushManager.getSubscription();
        if (old) await old.unsubscribe().catch(() => {});
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      } else throw err;
    }
  }
  const data = await api('/api/push/subscribe', {
    method: 'POST', body: { subscription: sub.toJSON(), vapidPublicKey: publicKey },
  });
  return { sub, devices: data.devices };
}
function describePushResult(data) {
  if (data.sent > 0) {
    return `🔔 Test envoyé par le serveur à ${data.sent} appareil${data.sent > 1 ? 's' : ''}. La notification doit apparaître d’ici quelques secondes — sors de l’appli ou verrouille l’écran pour la voir.`;
  }
  if (!data.devices) {
    return '⚠️ Le serveur n’a aucun appareil abonné pour ton compte. Appuie d’abord sur « Activer / réparer les notifications » ci-dessus.';
  }
  const codes = (data.errors || []).map((e) => e.statusCode).filter(Boolean).join(', ');
  return `⚠️ Le serveur a essayé ${data.devices} appareil${data.devices > 1 ? 's' : ''} mais l’envoi a échoué${codes ? ` (erreur ${codes})` : ''}${data.removed ? ', et il a nettoyé l’ancien abonnement' : ''}. Appuie sur « Activer / réparer les notifications » pour refaire l’abonnement, puis reteste.`;
}
async function updatePushStatus() {
  const el = document.getElementById('push-status');
  if (!el) return;
  if (!pushSupported()) {
    el.textContent = isIOS && !isStandalone
      ? 'Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil (voir ci-dessous), ouvre-la depuis son icône, puis reviens ici.'
      : 'Ce navigateur ne gère pas les notifications push. Essaie avec Chrome sur Android.';
    return;
  }
  try {
    const reg = await swReady();
    const sub = await reg.pushManager.getSubscription();
    const status = await api('/api/push/status').catch(() => null);
    if (Notification.permission === 'denied') {
      el.textContent = '🔕 ' + deniedHelp();
    } else if (sub && status && !keyMatches(sub, status.publicKey)) {
      el.textContent = '⚠️ Abonnement périmé sur cet appareil (le serveur a changé de clé après un redéploiement). Appuie sur « Activer / réparer » : ça refait l’abonnement proprement.';
    } else if (sub && status?.devices > 0) {
      el.textContent = `✅ Notifications activées : cet appareil est abonné et le serveur connaît ${status.devices} appareil${status.devices > 1 ? 's' : ''} pour ton compte.`;
    } else if (sub) {
      el.textContent = '⚠️ Cet appareil est abonné dans le navigateur, mais le serveur ne le connaît pas encore. Appuie sur « Activer / réparer » pour l’enregistrer.';
    } else {
      el.textContent = 'Pas encore activées sur cet appareil. Appuie sur le bouton ci-dessous et choisis « Autoriser ».';
    }
  } catch (err) {
    el.textContent = 'Vérification impossible : ' + err.message;
  }
}
async function enablePush(e) {
  const btn = e?.currentTarget;
  clearPushSteps();
  setBusy(btn, true, 'Activation en cours…');
  try {
    if (!pushSupported()) {
      pushStep(isIOS && !isStandalone
        ? 'Sur iPhone : Partager ⬆️ → « Sur l’écran d’accueil », puis ouvre l’appli depuis son icône et réessaie ici.'
        : 'Ce navigateur ne gère pas les notifications push. Essaie avec Chrome sur Android.', 'warn');
      return;
    }
    pushStep('1/4 Demande d’autorisation au téléphone…');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      pushStep('🔕 ' + deniedHelp(), 'warn');
      return;
    }
    pushStep('✅ 1/4 Autorisation accordée.', 'ok');
    pushStep('2/4 Préparation de l’appli en arrière-plan (service worker)…');
    const reg = await swReady();
    pushStep('✅ 2/4 Prêt.', 'ok');
    pushStep('3/4 Abonnement de cet appareil auprès du serveur…');
    const { publicKey } = await api('/api/push/public-key');
    const { devices } = await syncSubscription(reg, publicKey);
    pushStep(`✅ 3/4 Appareil enregistré sur le serveur (${devices} appareil${devices > 1 ? 's' : ''} pour ton compte).`, 'ok');
    pushStep('4/4 Envoi d’une notification de test…');
    const data = await api('/api/push/test', { method: 'POST', body: {} });
    pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
  } catch (err) {
    pushStep('❌ Échec : ' + err.message + ' — vérifie ta connexion, puis réessaie. Si ça persiste, envoie une capture de ce message.', 'err');
  } finally {
    setBusy(btn, false);
    updatePushStatus();
  }
}
async function testPush(e) {
  const btn = e?.currentTarget;
  clearPushSteps();
  setBusy(btn, true, 'Envoi du test…');
  try {
    if (!pushSupported()) {
      pushStep(isIOS && !isStandalone
        ? 'Sur iPhone, installe d’abord l’appli sur l’écran d’accueil et ouvre-la depuis son icône.'
        : 'Ce navigateur ne gère pas les notifications push.', 'warn');
      return;
    }
    if (Notification.permission === 'denied') {
      pushStep('🔕 ' + deniedHelp(), 'warn');
      return;
    }
    /* Re-synchroniser l'abonnement local avant le test : couvre le cas où le
       serveur a perdu les abonnements (redéploiement) mais pas le téléphone. */
    const reg = await swReady();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const { publicKey } = await api('/api/push/public-key');
      if (keyMatches(sub, publicKey)) {
        await api('/api/push/subscribe', {
          method: 'POST', body: { subscription: sub.toJSON(), vapidPublicKey: publicKey },
        });
      } else {
        pushStep('⚠️ Abonnement périmé (clé du serveur changée). Appuie sur « Activer / réparer les notifications », ça refait tout proprement.', 'warn');
        return;
      }
    }
    const data = await api('/api/push/test', { method: 'POST', body: {} });
    pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
  } catch (err) {
    pushStep('❌ Test impossible : ' + err.message, 'err');
  } finally {
    setBusy(btn, false);
    updatePushStatus();
  }
}

/* ---------------- Démarrage ---------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((e) => console.error('SW', e));
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data?.type === 'push-subscription-changed' && e.data.subscription && token) {
      try {
        const { publicKey } = await api('/api/push/public-key');
        await api('/api/push/subscribe', {
          method: 'POST', body: { subscription: e.data.subscription, vapidPublicKey: publicKey },
        });
        updatePushStatus();
      } catch (_) {}
    }
  });
}
if (token) loadAll(); else renderAuth();
