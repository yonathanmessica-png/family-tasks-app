'use strict';
/* Famille — PWA. Onglets Tâches / Ajouter / Famille. */
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = localStorage.getItem('famille-token') || '';
let me = null, users = [], tasks = [], inviteCode = null;
let tab = 'taches', filterUser = 'all', message = null;
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (me) render(); });

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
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
  return message ? `<div class="msg ${message.kind}">${esc(message.text)}</div>` : '';
}
function setMsg(kind, text) { message = text ? { kind, text } : null; }

/* ---------------- Connexion / inscription ---------------- */
async function renderAuth() {
  let hasUsers = true;
  try { hasUsers = (await api('/api/bootstrap')).hasUsers; } catch (_) {}
  $app.innerHTML = `
    <div style="text-align:center;padding:34px 0 8px">
      <img src="/icons/icon-192.png" alt="" width="84" height="84" style="border-radius:22px">
      <h1 style="margin-top:14px">Famille</h1>
      <p class="sub">Qui doit faire quoi, avec des rappels<br>pour tout le monde. 🏠</p>
    </div>
    ${msgHtml()}
    <div class="card">
      <h2 style="margin-top:0">${hasUsers ? 'Se connecter' : 'Créer le compte famille'}</h2>
      ${hasUsers ? '' : '<p class="small-note">Tu seras le premier <b>admin</b> (Papa). Tu pourras ensuite ajouter Maman, Yair, Ella…</p>'}
      <form id="auth-form">
        ${hasUsers ? '' : '<label>Ton prénom</label><input type="text" id="f-name" autocomplete="name" placeholder="Ex. Yonathan" required>'}
        <label>Identifiant</label>
        <input type="text" id="f-username" autocomplete="username" autocapitalize="none" placeholder="Ex. papa" required>
        <label>Mot de passe</label>
        <input type="password" id="f-password" autocomplete="${hasUsers ? 'current-password' : 'new-password'}" required>
        ${hasUsers ? '<p class="small-note">Pas encore de compte ? Demande à un admin de te créer un compte, ou inscris-toi avec le code famille ci-dessous.</p><label>Code famille (inscription seulement)</label><input type="text" id="f-invite" autocapitalize="characters" placeholder="Si tu t’inscris">' : ''}
        ${hasUsers ? '<label>Ton prénom (inscription seulement)</label><input type="text" id="f-name" autocomplete="name" placeholder="Si tu t’inscris">' : ''}
        <div style="height:16px"></div>
        <button class="btn" type="submit">${hasUsers ? 'Se connecter' : 'Créer mon compte admin'}</button>
        ${hasUsers ? '<div style="height:10px"></div><button class="btn secondary" type="button" id="register-btn">S’inscrire avec le code famille</button>' : ''}
      </form>
    </div>
    ${installHelpHtml()}`;
  const submit = async (register) => {
    try {
      const body = {
        name: document.getElementById('f-name')?.value || '',
        username: document.getElementById('f-username').value,
        password: document.getElementById('f-password').value,
        inviteCode: document.getElementById('f-invite')?.value || '',
      };
      const data = await api(register || !hasUsers ? '/api/register' : '/api/login', { method: 'POST', body });
      token = data.token; localStorage.setItem('famille-token', token);
      setMsg('ok', `Bienvenue ${data.user.name} ! 🎉`);
      await loadAll();
    } catch (err) { setMsg('err', err.message); renderAuth(); }
  };
  document.getElementById('auth-form').addEventListener('submit', (e) => { e.preventDefault(); submit(false); });
  document.getElementById('register-btn')?.addEventListener('click', () => submit(true));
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
    ${deferredInstall ? '<button class="btn secondary" id="install-btn">Installer l’appli</button><div style="height:10px"></div>' : ''}
    <p class="small-note">Sur Android : menu <b>⋮</b> de Chrome → <b>« Installer l’application »</b> ou « Ajouter à l’écran d’accueil ». Ensuite ouvre l’appli depuis son icône et active les notifications dans l’onglet Famille.</p></div>`;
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
      <div style="text-align:center">${avatar(me)}<div class="small-note" style="font-weight:700;color:var(--ink)">${esc(me.name)}</div>
      <span class="badge ${isAdmin() ? '' : 'normal'}">${isAdmin() ? '★ Admin' : 'Normal'}</span></div>
    </header>
    ${msgHtml()}
    <main id="tab-content"></main>
    <nav class="tabs"><div class="inner">
      <button data-tab="taches" class="${tab === 'taches' ? 'on' : ''}"><span class="ico">📋</span>Tâches</button>
      <button data-tab="ajouter" class="${tab === 'ajouter' ? 'on' : ''}"><span class="ico">➕</span>Ajouter</button>
      <button data-tab="famille" class="${tab === 'famille' ? 'on' : ''}"><span class="ico">👨‍👩‍👧‍👦</span>Famille</button>
    </div></nav>`;
  document.querySelectorAll('nav.tabs button').forEach((b) =>
    b.addEventListener('click', () => { tab = b.dataset.tab; setMsg(null); render(); }));
  document.getElementById('install-btn')?.addEventListener('click', () => deferredInstall?.prompt());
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
  el.innerHTML = `
    <div class="chips">
      <button class="chip ${filterUser === 'all' ? 'on' : ''}" data-filter="all">👨‍👩‍👧‍👦 Tous</button>
      ${users.map((u) => `<button class="chip ${filterUser === u.id ? 'on' : ''}" data-filter="${u.id}">${avatar(u, true)} ${esc(u.name)}</button>`).join('')}
    </div>
    ${visible.length === 0 ? '<div class="empty">Rien ici pour le moment. 🎉<br>Ajoute une tâche avec l’onglet <b>Ajouter</b>.</div>' : ''}
    ${visible.map((t) => {
      const names = t.assigneeIds.map((id) => userById(id)?.name).filter(Boolean).join(', ');
      const reminders = (t.reminders || []).map((r) => REMINDER_LABELS[r.kind] || '🔔').join(' · ');
      return `<div class="card task ${t.done ? 'done' : ''}">
        <button class="donebox ${t.done ? 'on' : ''}" data-done="${t.id}" title="Marquer fait">${t.done ? '✓' : ''}</button>
        <div style="flex:1;min-width:0">
          <div class="title">${esc(t.title)}</div>
          <div class="meta">👤 ${esc(names)}<br>📅 ${esc(dayLabel(t.dueAt))}${reminders ? `<br>🔔 ${esc(reminders)}` : ''}
          ${t.done && t.doneBy ? `<br>✅ Fait par ${esc(userById(t.doneBy)?.name || '')}` : ''}</div>
        </div>
        ${isAdmin() ? `<button class="iconbtn" data-delete="${t.id}" title="Supprimer">🗑️</button>` : ''}
      </div>`;
    }).join('')}
    ${!isAdmin() ? '<div class="msg info">Tu peux cocher tes tâches « fait ». Seuls les admins (Papa et Maman) peuvent supprimer une tâche.</div>' : ''}`;
  el.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { filterUser = b.dataset.filter; render(); }));
  el.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', async () => {
    const t = tasks.find((x) => x.id === b.dataset.done);
    try { await api('/api/tasks/' + t.id, { method: 'PATCH', body: { done: !t.done } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Supprimer cette tâche ?')) return;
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
      <label style="margin-top:0">Quoi faire ?</label>
      <div class="title-row">
        <input type="text" id="t-title" placeholder="Ex. Devoirs de maths, sortir les poubelles…">
        <button class="mic" id="mic-btn" title="Dicter la tâche">🎙️</button>
      </div>
      <p class="small-note" id="voice-note"></p>
      <label>Pour qui ?</label>
      <div class="chips" id="assignees">
        <button type="button" class="chip" id="all-family">👨‍👩‍👧‍👦 Toute la famille</button>
        ${users.map((u) => `<button type="button" class="chip" data-user="${u.id}">${avatar(u, true)} ${esc(u.name)}</button>`).join('')}
      </div>
      <label>Quand ?</label>
      <input type="datetime-local" id="t-due" value="${local}">
      <label>Rappels (coche-en plusieurs si tu veux)</label>
      <label class="checkline on"><input type="checkbox" id="r-veille" checked> 🌙 La veille au soir · 20h</label>
      <label class="checkline on"><input type="checkbox" id="r-matin" checked> ☀️ Le matin même · 7h</label>
      <label class="checkline"><input type="checkbox" id="r-heure"> ⏰ 1 heure avant</label>
      <div style="height:14px"></div>
      <button class="btn" id="add-btn">➕ Ajouter la tâche</button>
      <p class="small-note">Les destinataires reçoivent une notification tout de suite, puis les rappels cochés.</p>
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

  document.getElementById('add-btn').addEventListener('click', async () => {
    const title = document.getElementById('t-title').value.trim();
    const due = new Date(document.getElementById('t-due').value);
    if (!title) { setMsg('err', 'Écris ou dicte la tâche d’abord.'); return render(); }
    if (isNaN(due)) { setMsg('err', 'Choisis une date et une heure.'); return render(); }
    if (!allFamily && selected.size === 0) { setMsg('err', 'Choisis pour qui est la tâche (une personne, plusieurs, ou toute la famille).'); return render(); }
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
    try {
      const data = await api('/api/tasks', {
        method: 'POST',
        body: { title, dueAt: due.getTime(), assigneeIds: [...selected], allFamily, reminders },
      });
      await refresh();
      tab = 'taches';
      setMsg('ok', `✅ Tâche ajoutée${data.pushed ? `, notification envoyée (${data.pushed} appareil${data.pushed > 1 ? 's' : ''})` : ''}.`);
      render();
    } catch (err) { setMsg('err', err.message); render(); }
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
        ${u.id !== me.id ? `<button class="iconbtn" data-remove="${u.id}" title="Retirer">🗑️</button>` : ''}`
      : `<span class="badge ${u.role === 'admin' ? '' : 'normal'}">${u.role === 'admin' ? '★ Admin' : 'Normal'}</span>`}
    </div>`).join('')}
    ${isAdmin() ? `
    <div class="card">
      <h3 style="margin-top:0">➕ Ajouter un membre</h3>
      <p class="small-note">Crée le compte pour Maman, Yair ou Ella, puis donne-lui son identifiant et son mot de passe.</p>
      <label>Prénom</label><input type="text" id="m-name" placeholder="Ex. Yair">
      <label>Identifiant</label><input type="text" id="m-username" autocapitalize="none" placeholder="Ex. yair">
      <label>Mot de passe</label><input type="text" id="m-password" placeholder="Simple à retenir pour lui/elle">
      <label>Rôle</label>
      <select id="m-role"><option value="normal">Normal (enfant)</option><option value="admin">★ Admin (parent)</option></select>
      <div style="height:14px"></div>
      <button class="btn" id="add-member">Ajouter le membre</button>
      ${inviteCode ? `<p class="small-note" style="margin-top:14px">Ou inscription libre avec le code famille : <code>${esc(inviteCode)}</code></p>` : ''}
    </div>` : '<div class="msg info">Seuls les admins peuvent ajouter des membres ou changer les rôles.</div>'}
    <div class="card">
      <h3 style="margin-top:0">🔔 Notifications sur cet appareil</h3>
      <p class="small-note" id="push-status">Vérification…</p>
      <button class="btn secondary" id="push-btn">Activer les notifications</button>
      <div style="height:10px"></div>
      <button class="btn ghost" id="push-test">Tester une notification</button>
    </div>
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">Se déconnecter (${esc(me.name)})</button>`;
  document.getElementById('install-btn')?.addEventListener('click', () => deferredInstall?.prompt());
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
  document.getElementById('add-member')?.addEventListener('click', async () => {
    try {
      await api('/api/users', {
        method: 'POST',
        body: {
          name: document.getElementById('m-name').value,
          username: document.getElementById('m-username').value,
          password: document.getElementById('m-password').value,
          role: document.getElementById('m-role').value,
        },
      });
      await refresh(); setMsg('ok', '✅ Membre ajouté. Donne-lui son identifiant et son mot de passe.'); render();
    } catch (err) { setMsg('err', err.message); render(); }
  });
  document.getElementById('logout').addEventListener('click', async () => {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (_) {}
    token = ''; localStorage.removeItem('famille-token'); me = null; setMsg(null); renderAuth();
  });
  updatePushStatus();
  document.getElementById('push-btn').addEventListener('click', enablePush);
  document.getElementById('push-test').addEventListener('click', async () => {
    try {
      const data = await api('/api/push/test', { method: 'POST', body: {} });
      setMsg(data.sent ? 'ok' : 'warn', data.sent
        ? '🔔 Notification de test envoyée, regarde ton écran !'
        : 'Aucun appareil abonné pour ton compte. Active d’abord les notifications ci-dessus.');
    } catch (err) { setMsg('err', err.message); }
    render();
  });
}

/* ---------------- Web Push côté client ---------------- */
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
async function updatePushStatus() {
  const el = document.getElementById('push-status');
  if (!el) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    el.textContent = isIOS && !isStandalone
      ? 'Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil (voir ci-dessous), ouvre-la depuis son icône, puis reviens ici.'
      : 'Ce navigateur ne gère pas les notifications push.';
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  el.textContent = sub
    ? '✅ Notifications activées sur cet appareil.'
    : (Notification.permission === 'denied'
      ? '🔕 Notifications refusées dans les réglages du navigateur/téléphone. Autorise-les pour ce site, puis réessaie.'
      : 'Pas encore activées sur cet appareil. Appuie sur le bouton ci-dessous.');
}
async function enablePush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setMsg('warn', isIOS && !isStandalone
        ? 'Sur iPhone : Partager ⬆️ → « Sur l’écran d’accueil », puis ouvre l’appli depuis son icône et réessaie.'
        : 'Ce navigateur ne gère pas les notifications push.');
      return render();
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setMsg('warn', 'Notifications refusées. Autorise-les dans les réglages, puis réessaie.');
      return render();
    }
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await api('/api/push/public-key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
    setMsg('ok', '🔔 Notifications activées sur cet appareil !');
  } catch (err) {
    setMsg('err', 'Impossible d’activer les notifications : ' + err.message);
  }
  render();
}

/* ---------------- Démarrage ---------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((e) => console.error('SW', e));
}
if (token) loadAll(); else renderAuth();
