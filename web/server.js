'use strict';
/* Appli familiale de tâches — serveur PWA (Node, sans framework).
   Comptes famille, rôles admin/normal, tâches multi-destinataires,
   rappels multiples, Web Push (VAPID). Base : fichier JSON persistant. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const webpush = require('web-push');
const ICONS = require('./icons');

const PORT = process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------------- Base de données (fichier JSON atomique) ---------------- */
let db;
function loadDb() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { db = null; }
  if (!db || typeof db !== 'object') {
    db = { users: [], tasks: [], sessions: [], pushSubs: [], inviteCode: null, vapid: null };
  }
  db.users ||= []; db.tasks ||= []; db.sessions ||= []; db.pushSubs ||= [];
  if (!db.inviteCode) db.inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    db.vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else if (!db.vapid) {
    db.vapid = webpush.generateVAPIDKeys();
  }
  saveDb();
}
let saveTimer = null;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  }, 30);
}
loadDb();
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:famille@example.com',
  db.vapid.publicKey, db.vapid.privateKey
);

/* ---------------- Utilitaires ---------------- */
const uid = () => crypto.randomUUID();
const COLORS = ['#0f766e', '#be185d', '#b45309', '#1d4ed8', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f'];
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') };
}
function checkPassword(pw, user) {
  const { hash } = hashPassword(pw, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.passwordHash, 'hex'));
}
const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');
function publicUser(u) {
  return { id: u.id, name: u.name, username: u.username, role: u.role, color: u.color };
}
function authUser(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return null;
  const s = db.sessions.find((x) => x.tokenHash === tokenHash(m[1]));
  if (!s) return null;
  return db.users.find((u) => u.id === s.userId) || null;
}
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const isAdmin = (u) => u && u.role === 'admin';

/* ---------------- Notifications push ---------------- */
async function pushToUsers(userIds, payload) {
  const targets = db.pushSubs.filter((s) => userIds.includes(s.userId));
  const result = { sent: 0, failed: 0, devices: targets.length, removed: 0, errors: [] };
  for (const sub of targets) {
    try {
      await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 86400, urgency: 'high' });
      result.sent++;
    } catch (err) {
      result.failed++;
      const code = err.statusCode || null;
      result.errors.push({ statusCode: code, message: String(err.message || err).slice(0, 160) });
      /* 404/410 : abonnement mort. 400/401/403 : souvent ancienne clé VAPID
         (redéploiement Render, disque éphémère) — on nettoie pour forcer un
         réabonnement propre depuis l'appareil. */
      if ([400, 401, 403, 404, 410].includes(code)) {
        db.pushSubs = db.pushSubs.filter((x) => x !== sub);
        result.removed++; saveDb();
      } else {
        console.error('push error', code || err.message);
      }
    }
  }
  return result;
}
function taskPayload(task, title) {
  const names = task.assigneeIds
    .map((id) => db.users.find((u) => u.id === id)?.name).filter(Boolean).join(', ');
  const when = new Date(task.dueAt).toLocaleString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  });
  return { title, body: `${task.title} — pour ${names || 'la famille'}, ${when}`, url: '/', tag: 'task-' + task.id };
}

/* Rappels programmés : vérification périodique côté serveur. */
function checkReminders() {
  const now = Date.now();
  let changed = false;
  for (const task of db.tasks) {
    if (task.done) continue;
    for (const r of task.reminders || []) {
      if (!r.sent && r.at <= now && r.at > now - 24 * 3600 * 1000) {
        r.sent = true; changed = true;
        pushToUsers(task.assigneeIds, taskPayload(task, '🔔 Rappel famille'))
          .catch((e) => console.error(e));
      } else if (!r.sent && r.at <= now - 24 * 3600 * 1000) {
        r.sent = true; changed = true; // trop vieux : on ne spamme pas
      }
    }
  }
  if (changed) saveDb();
}
setInterval(checkReminders, 30000);
setTimeout(checkReminders, 3000);

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  const body = method === 'GET' ? {} : await readBody(req).catch(() => null);
  if (body === null) return sendJson(res, 400, { error: 'Requête invalide.' });

  if (p === '/api/health') return sendJson(res, 200, { ok: true, users: db.users.length });
  if (p === '/api/push/public-key') return sendJson(res, 200, { publicKey: db.vapid.publicKey });
  if (p === '/api/bootstrap') return sendJson(res, 200, { hasUsers: db.users.length > 0 });

  if (p === '/api/register' && method === 'POST') {
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !username || password.length < 4) {
      return sendJson(res, 400, { error: 'Nom, identifiant et mot de passe (4 caractères min.) requis.' });
    }
    if (db.users.some((u) => u.username === username)) {
      return sendJson(res, 409, { error: 'Cet identifiant est déjà pris.' });
    }
    const first = db.users.length === 0;
    if (!first && String(body.inviteCode || '').trim().toUpperCase() !== db.inviteCode) {
      return sendJson(res, 403, { error: "Code d'invitation famille incorrect. Demande-le à un admin." });
    }
    const { salt, hash } = hashPassword(password);
    const user = {
      id: uid(), name, username, salt, passwordHash: hash,
      role: first ? 'admin' : 'normal',
      color: COLORS[db.users.length % COLORS.length],
      createdAt: Date.now(),
    };
    db.users.push(user); saveDb();
    return sendJson(res, 201, { token: makeSession(user), user: publicUser(user), first });
  }

  if (p === '/api/login' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const user = db.users.find((u) => u.username === username);
    if (!user || !checkPassword(body.password || '', user)) {
      return sendJson(res, 401, { error: 'Identifiant ou mot de passe incorrect.' });
    }
    return sendJson(res, 200, { token: makeSession(user), user: publicUser(user) });
  }

  const me = authUser(req);
  if (!me) return sendJson(res, 401, { error: 'Connecte-toi d’abord.' });

  if (p === '/api/me') return sendJson(res, 200, { user: publicUser(me) });
  if (p === '/api/logout' && method === 'POST') {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (m) db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash(m[1]));
    saveDb(); return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/users' && method === 'GET') {
    return sendJson(res, 200, {
      users: db.users.map(publicUser),
      inviteCode: isAdmin(me) ? db.inviteCode : null,
    });
  }
  /* Admin crée directement un compte membre (pratique pour les enfants). */
  if (p === '/api/users' && method === 'POST') {
    if (!isAdmin(me)) return sendJson(res, 403, { error: 'Seuls les admins peuvent ajouter un membre.' });
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !username || password.length < 4) {
      return sendJson(res, 400, { error: 'Nom, identifiant et mot de passe (4 caractères min.) requis.' });
    }
    if (db.users.some((u) => u.username === username)) {
      return sendJson(res, 409, { error: 'Cet identifiant est déjà pris.' });
    }
    const { salt, hash } = hashPassword(password);
    const user = {
      id: uid(), name, username, salt, passwordHash: hash,
      role: body.role === 'admin' ? 'admin' : 'normal',
      color: COLORS[db.users.length % COLORS.length], createdAt: Date.now(),
    };
    db.users.push(user); saveDb();
    return sendJson(res, 201, { user: publicUser(user) });
  }
  const userMatch = /^\/api\/users\/([^/]+)$/.exec(p);
  if (userMatch && method === 'PATCH') {
    if (!isAdmin(me)) return sendJson(res, 403, { error: 'Seuls les admins peuvent changer les rôles.' });
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return sendJson(res, 404, { error: 'Membre introuvable.' });
    if (body.role === 'admin' || body.role === 'normal') {
      if (target.role === 'admin' && body.role === 'normal' &&
          db.users.filter((u) => u.role === 'admin').length <= 1) {
        return sendJson(res, 400, { error: 'Impossible de retirer le dernier admin.' });
      }
      target.role = body.role; saveDb();
    }
    return sendJson(res, 200, { user: publicUser(target) });
  }
  if (userMatch && method === 'DELETE') {
    if (!isAdmin(me)) return sendJson(res, 403, { error: 'Seuls les admins peuvent retirer un membre.' });
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return sendJson(res, 404, { error: 'Membre introuvable.' });
    if (target.id === me.id) return sendJson(res, 400, { error: 'Tu ne peux pas te retirer toi-même.' });
    if (target.role === 'admin' && db.users.filter((u) => u.role === 'admin').length <= 1) {
      return sendJson(res, 400, { error: 'Impossible de retirer le dernier admin.' });
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    db.pushSubs = db.pushSubs.filter((s) => s.userId !== target.id);
    saveDb(); return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/tasks' && method === 'GET') {
    const tasks = [...db.tasks].sort((a, b) => a.dueAt - b.dueAt);
    return sendJson(res, 200, { tasks });
  }
  if (p === '/api/tasks' && method === 'POST') {
    const title = String(body.title || '').trim();
    const dueAt = Number(body.dueAt);
    let assigneeIds = Array.isArray(body.assigneeIds) ? body.assigneeIds.filter((id) => db.users.some((u) => u.id === id)) : [];
    if (body.allFamily) assigneeIds = db.users.map((u) => u.id);
    if (!title || !dueAt || assigneeIds.length === 0) {
      return sendJson(res, 400, { error: 'Titre, date et au moins un destinataire requis.' });
    }
    const reminders = (Array.isArray(body.reminders) ? body.reminders : [])
      .filter((r) => r && Number(r.at) > 0)
      .map((r) => ({ kind: String(r.kind || 'rappel'), at: Number(r.at), sent: false }));
    const task = {
      id: uid(), title, dueAt, assigneeIds, reminders,
      done: false, doneBy: null, createdBy: me.id, createdAt: Date.now(),
    };
    db.tasks.push(task); saveDb();
    const recipients = assigneeIds.filter((id) => id !== me.id);
    const push = recipients.length
      ? await pushToUsers(recipients, taskPayload(task, '📋 Nouvelle tâche famille'))
      : { sent: 0, failed: 0, devices: 0, removed: 0, errors: [] };
    return sendJson(res, 201, { task, pushed: push.sent, push });
  }
  const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(p);
  if (taskMatch && method === 'PATCH') {
    const task = db.tasks.find((t) => t.id === taskMatch[1]);
    if (!task) return sendJson(res, 404, { error: 'Tâche introuvable.' });
    if (typeof body.done === 'boolean') {
      task.done = body.done;
      task.doneBy = body.done ? me.id : null;
      if (body.done) {
        const others = task.assigneeIds.filter((id) => id !== me.id);
        const admins = db.users.filter((u) => u.role === 'admin' && u.id !== me.id).map((u) => u.id);
        pushToUsers([...new Set([...others, ...admins])],
          { title: '✅ Tâche faite', body: `${task.title} — fait par ${me.name}`, url: '/', tag: 'task-' + task.id })
          .catch((e) => console.error(e));
      }
    }
    saveDb(); return sendJson(res, 200, { task });
  }
  if (taskMatch && method === 'DELETE') {
    if (!isAdmin(me)) {
      return sendJson(res, 403, { error: 'Seuls les admins (Papa et Maman) peuvent supprimer une tâche.' });
    }
    const before = db.tasks.length;
    db.tasks = db.tasks.filter((t) => t.id !== taskMatch[1]);
    if (db.tasks.length === before) return sendJson(res, 404, { error: 'Tâche introuvable.' });
    saveDb(); return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/push/status' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      devices: db.pushSubs.filter((s) => s.userId === me.id).length,
      publicKey: db.vapid.publicKey,
    });
  }
  if (p === '/api/push/subscribe' && method === 'POST') {
    const sub = body.subscription;
    if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
      return sendJson(res, 400, { error: 'Abonnement push incomplet (endpoint ou clés manquants). Réessaie « Activer les notifications ».' });
    }
    db.pushSubs = db.pushSubs.filter((s) => s.subscription.endpoint !== sub.endpoint);
    db.pushSubs.push({
      userId: me.id, subscription: sub,
      vapidPublicKey: String(body.vapidPublicKey || ''),
      createdAt: Date.now(),
    });
    saveDb();
    return sendJson(res, 200, { ok: true, devices: db.pushSubs.filter((s) => s.userId === me.id).length });
  }
  if (p === '/api/push/test' && method === 'POST') {
    const result = await pushToUsers([me.id], {
      title: '🔔 Test famille', body: 'Les notifications marchent sur cet appareil. 🎉', url: '/', tag: 'test-' + Date.now(),
    });
    return sendJson(res, 200, { ok: true, sent: result.sent, ...result });
  }
  return sendJson(res, 404, { error: 'Introuvable.' });
}
function makeSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions.push({ tokenHash: tokenHash(token), userId: user.id, createdAt: Date.now() });
  saveDb();
  return token;
}

/* ---------------- Fichiers statiques PWA ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const iconMatch = /^\/icons\/icon-(192|512|180)\.png$/.exec(url.pathname);
    if (iconMatch) {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
      return res.end(Buffer.from(ICONS[iconMatch[1]], 'base64'));
    }
    let file = url.pathname === '/' ? '/index.html' : url.pathname;
    const full = path.normalize(path.join(PUBLIC_DIR, file));
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      file = '/index.html';
    }
    const target = path.join(PUBLIC_DIR, file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target)] || 'application/octet-stream',
      'Cache-Control': file === '/sw.js' ? 'no-cache' : 'public, max-age=300',
    });
    fs.createReadStream(target).pipe(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Erreur serveur.' });
  }
});
server.listen(PORT, () => console.log(`Family Tasks PWA sur http://localhost:${PORT}`));
