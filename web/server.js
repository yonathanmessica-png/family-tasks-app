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
const { createStore, createSaver } = require('./storage');

const PORT = process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });
const normLang = (l) => (l === 'he' ? 'he' : 'fr');

/* ---------------- Base de données persistante ----------------
   DATABASE_URL (Postgres gratuit Neon) : comptes, tâches, sessions,
   abonnements push et clés VAPID survivent aux redéploiements Render.
   Sans DATABASE_URL : fichier JSON local (tests), éphémère sur Render. */
const store = createStore({ databaseUrl: process.env.DATABASE_URL, dataDir: DATA_DIR });
let db = null;
const saver = createSaver(store, () => db);
function saveDb() { return saver.save(); }
async function loadDb() {
  let lastErr = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { db = await store.load(); lastErr = null; break; }
    catch (err) {
      lastErr = err;
      console.error(`Base ${store.kind} injoignable (tentative ${attempt}/5) :`, err.message);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
  if (lastErr) {
    /* Jamais de repli silencieux sur le disque éphémère : ce serait
       reperdre les comptes et réafficher « Crée ton compte admin ». */
    throw new Error(`Impossible de joindre la base persistante (${store.kind}) : ${lastErr.message}`);
  }
  if (!db || typeof db !== 'object') {
    db = { users: [], tasks: [], sessions: [], pushSubs: [], inviteCode: null, vapid: null };
  }
  db.users ||= []; db.tasks ||= []; db.sessions ||= []; db.pushSubs ||= []; db.translations ||= {}; db.pushLog ||= {}; db.activationLog ||= {};
  for (const u of db.users) u.language = normLang(u.language);
  if (!db.inviteCode) db.inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    db.vapid = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else if (!db.vapid) {
    db.vapid = webpush.generateVAPIDKeys();
  }
  /* Migration rappels : recalculer les rappels connus non envoyés en heure
     d'Israël (Asia/Jerusalem), quel que soit le fuseau du téléphone qui a
     créé la tâche ou celui du serveur (UTC sur Render). */
  let recomputed = 0;
  for (const task of db.tasks) {
    if (task.done) continue;
    for (const r of task.reminders || []) {
      if (!r.sent && REMINDER_KINDS.includes(r.kind)) {
        const at = reminderInstant(task.dueAt, r.kind);
        if (at && at !== r.at) { r.at = at; recomputed++; }
      }
    }
  }
  if (recomputed) console.log(`Rappels recalculés en heure d'Israël : ${recomputed}.`);
  await saveDb();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:famille@example.com',
    db.vapid.publicKey, db.vapid.privateKey
  );
  console.log(`Données : ${store.kind}${store.persistent ? ' (persistant)' : ' (fichier local, éphémère sur Render)'}, ${db.users.length} compte(s).`);
}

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
  return { id: u.id, name: u.name, username: u.username, role: u.role, color: u.color, language: normLang(u.language) };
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
/* Messages serveur / notifications dans la langue du destinataire. */
const STR = {
  fr: {
    invalidRequest: 'Requête invalide.', nameUserPw: 'Nom, identifiant et mot de passe (4 caractères min.) requis.',
    usernameTaken: 'Cet identifiant est déjà pris.', badInvite: "Code d'invitation famille incorrect. Demande-le à un admin.",
    badLogin: 'Identifiant ou mot de passe incorrect.', loginFirst: 'Connecte-toi d’abord.',
    adminAddMember: 'Seuls les admins peuvent ajouter un membre.', adminRoles: 'Seuls les admins peuvent changer les rôles.',
    memberNotFound: 'Membre introuvable.', lastAdmin: 'Impossible de retirer le dernier admin.',
    adminRemoveMember: 'Seuls les admins peuvent retirer un membre.', cantRemoveSelf: 'Tu ne peux pas te retirer toi-même.',
    taskFields: 'Titre, date et au moins un destinataire requis.', taskNotFound: 'Tâche introuvable.',
    adminDeleteTask: 'Seuls les admins (Papa et Maman) peuvent supprimer une tâche.',
    pushIncomplete: 'Abonnement push incomplet (endpoint ou clés manquants). Réessaie « Activer les notifications ».',
    notFound: 'Introuvable.', serverError: 'Erreur serveur.',
    reminderTitle: '🔔 Rappel famille', newTaskTitle: '📋 Nouvelle tâche famille',
    doneTitle: '✅ Tâche faite', testTitle: '🔔 Test famille',
    testBody: 'Les notifications marchent sur cet appareil. 🎉',
    forNames: (names) => `pour ${names || 'la famille'}`,
    doneBy: (name) => `fait par ${name}`,
  },
  he: {
    invalidRequest: 'בקשה לא תקינה.', nameUserPw: 'צריך שם, שם משתמש וסיסמה (לפחות 4 תווים).',
    usernameTaken: 'שם המשתמש הזה כבר תפוס.', badInvite: 'קוד ההזמנה של המשפחה לא נכון. בקש אותו ממנהל.',
    badLogin: 'שם המשתמש או הסיסמה לא נכונים.', loginFirst: 'קודם צריך להתחבר.',
    adminAddMember: 'רק מנהלים יכולים להוסיף חבר.', adminRoles: 'רק מנהלים יכולים לשנות תפקידים.',
    memberNotFound: 'החבר לא נמצא.', lastAdmin: 'אי אפשר להסיר את המנהל האחרון.',
    adminRemoveMember: 'רק מנהלים יכולים להסיר חבר.', cantRemoveSelf: 'אי אפשר להסיר את עצמך.',
    taskFields: 'צריך כותרת, תאריך ולפחות נמען אחד.', taskNotFound: 'המשימה לא נמצאה.',
    adminDeleteTask: 'רק מנהלים (אבא ואמא) יכולים למחוק משימה.',
    pushIncomplete: 'המנוי להתראות לא שלם (חסר endpoint או מפתחות). נסה שוב « הפעל התראות ».',
    notFound: 'לא נמצא.', serverError: 'שגיאת שרת.',
    reminderTitle: '🔔 תזכורת משפחתית', newTaskTitle: '📋 משימה משפחתית חדשה',
    doneTitle: '✅ המשימה בוצעה', testTitle: '🔔 בדיקת התראות',
    testBody: 'ההתראות עובדות במכשיר הזה. 🎉',
    forNames: (names) => `עבור ${names || 'המשפחה'}`,
    doneBy: (name) => `בוצע על ידי ${name}`,
  },
};
const t = (lang, key) => STR[normLang(lang)][key];
const errJson = (res, code, lang, key) => sendJson(res, code, { error: t(lang, key), errorKey: key });

/* ---------------- Traduction automatique des tâches ----------------
   API gratuite sans clé : Google Translate (endpoint non officiel),
   repli MyMemory. Point de branchement : remplacer
   translateViaApi() par un autre fournisseur si les limites gratuites
   (quota quotidien par IP) deviennent un problème. Cache persistant,
   timeout court, repli sur le texte original : ne bloque jamais une tâche. */
async function fetchJson(url, ms = 2500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'family-tasks/1.0' } });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch (_) { return null; }
  finally { clearTimeout(timer); }
}
async function translateViaApi(text, from, to) {
  if (process.env.FAMILY_TRANSLATE_MOCK === '1') return `[${to}] ${text}`;
  const q = encodeURIComponent(text.slice(0, 450));
  /* 1) Endpoint gratuit sans clé de Google Translate (non officiel :
     peut changer ou limiter, d'où le repli ci-dessous + cache). */
  const g = await fetchJson(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${q}`);
  const gOut = Array.isArray(g?.[0]) ? g[0].map((seg) => seg?.[0] || '').join('').trim() : '';
  if (gOut) return gOut;
  /* 2) Repli MyMemory (gratuit sans clé, quota quotidien par IP). */
  const email = process.env.MYMEMORY_EMAIL ? `&de=${encodeURIComponent(process.env.MYMEMORY_EMAIL)}` : '';
  const m = await fetchJson(`https://api.mymemory.translated.net/get?q=${q}&langpair=${from}|${to}${email}`);
  const mOut = m?.responseData?.translatedText;
  if (mOut && typeof mOut === 'string' && !/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(mOut)) {
    return mOut.trim() || null;
  }
  return null;
}
async function translateText(text, from, to) {
  if (!text || from === to) return text;
  const key = `${from}|${to}|${text}`;
  if (db.translations[key]) return db.translations[key];
  const out = await translateViaApi(text, from, to);
  if (out) { db.translations[key] = out; await saveDb(); return out; }
  return text; // repli propre : texte original
}
async function localizedTitles(title, authorLang) {
  const [fr, he] = await Promise.all([
    translateText(title, authorLang, 'fr'),
    translateText(title, authorLang, 'he'),
  ]);
  return { fr, he };
}
function taskForUser(task, lang) {
  const titles = task.titles || { fr: task.title, he: task.title };
  return {
    ...task,
    title: titles[normLang(lang)] || task.title,
    titleOriginal: task.title,
    titleLang: task.titleLang || 'fr',
    titles,
  };
}

/* ---------------- Notifications push ---------------- */
/* Fuseau de la famille : toutes les heures murales (veille 20h, matin 7h)
   sont en heure d'Israël, même si le serveur Render tourne en UTC et même
   si le téléphone créateur est dans un autre fuseau. Le client envoie le
   type de rappel ; le serveur recalcule l'instant exact. */
const FAMILY_TZ = 'Asia/Jerusalem';
const REMINDER_KINDS = ['veille', 'matin', 'heure'];
const tzFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: FAMILY_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function tzParts(ts) {
  const parts = {};
  for (const part of tzFmt.formatToParts(new Date(ts))) parts[part.type] = Number(part.value);
  return parts; // {year, month, day, hour, minute, second} en heure d'Israël
}
/* Instant UTC correspondant à une heure murale Asia/Jerusalem. */
function jerusalemInstant(year, month, day, hour, minute = 0) {
  let guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 3; i++) {
    const p = tzParts(guess);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = Date.UTC(year, month - 1, day, hour, minute, 0) - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}
function reminderInstant(dueAt, kind) {
  if (!Number(dueAt)) return null;
  if (kind === 'heure') return Number(dueAt) - 3600000;
  const p = tzParts(Number(dueAt));
  if (kind === 'matin') return jerusalemInstant(p.year, p.month, p.day, 7, 0);
  if (kind === 'veille') {
    const prev = new Date(Date.UTC(p.year, p.month - 1, p.day) - 86400000);
    return jerusalemInstant(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), 20, 0);
  }
  return null;
}
function normalizeReminders(reminders, dueAt) {
  return (Array.isArray(reminders) ? reminders : [])
    .map((r) => {
      const kind = String(r?.kind || 'rappel');
      /* Types connus : instant recalculé côté serveur en heure d'Israël,
         on ignore l'instant envoyé par le téléphone. */
      const at = REMINDER_KINDS.includes(kind) ? reminderInstant(dueAt, kind) : Number(r?.at);
      return at > 0 ? { kind, at, sent: false, attempts: 0 } : null;
    })
    .filter(Boolean);
}

/* Diagnostic par membre : dernier envoi tenté (succès / échec / aucun
   appareil), visible par les admins dans l'onglet Famille. */
function recordPushAttempt(userId, context, entry) {
  const user = db.users.find((u) => u.id === userId);
  db.pushLog[userId] = { at: Date.now(), context, ...entry };
  const when = new Date().toISOString();
  if (entry.status === 'no-device') {
    console.log(`[push] ${when} ${context} -> ${user?.username || userId} : AUCUN appareil abonné, rien envoyé.`);
  } else {
    console.log(`[push] ${when} ${context} -> ${user?.username || userId} : ${entry.status}, ${entry.sent}/${entry.devices} appareil(s)${entry.errors?.length ? ', erreurs ' + entry.errors.map((e) => e.statusCode || e.message).join(',') : ''}.`);
  }
}
function recordActivation(user, entry) {
  db.activationLog[user.id] = { at: Date.now(), ...entry };
  console.log(`[activation] ${new Date().toISOString()} ${user.username} étape=${entry.step} statut=${entry.status}` +
    (entry.errorName ? ` erreur=${entry.errorName}: ${entry.errorMessage || ''}` : '') +
    (entry.permission ? ` permission=${entry.permission}` : '') +
    (entry.devices !== undefined ? ` appareils=${entry.devices}` : ''));
}
async function pushToUsers(userIds, payload, context = 'push') {
  const result = { sent: 0, failed: 0, devices: 0, removed: 0, errors: [], perUser: {} };
  for (const userId of [...new Set(userIds)]) {
    const targets = db.pushSubs.filter((sub) => sub.userId === userId);
    const mine = { sent: 0, failed: 0, devices: targets.length, removed: 0, errors: [] };
    for (const sub of targets) {
      try {
        const recipient = db.users.find((u) => u.id === sub.userId);
        const body = typeof payload === 'function' ? payload(recipient) : payload;
        await webpush.sendNotification(sub.subscription, JSON.stringify(body), { TTL: 86400, urgency: 'high' });
        mine.sent++;
      } catch (err) {
        mine.failed++;
        const code = err.statusCode || null;
        mine.errors.push({ statusCode: code, message: String(err.message || err).slice(0, 160) });
        /* 404/410 : abonnement mort. 400/401/403 : souvent ancienne clé VAPID
           — on nettoie pour forcer un réabonnement propre depuis l'appareil. */
        if ([400, 401, 403, 404, 410].includes(code)) {
          db.pushSubs = db.pushSubs.filter((x) => x !== sub);
          mine.removed++;
        }
      }
    }
    mine.status = mine.devices === 0 ? 'no-device' : (mine.sent > 0 ? 'sent' : 'failed');
    recordPushAttempt(userId, context, mine);
    result.perUser[userId] = mine;
    result.sent += mine.sent; result.failed += mine.failed;
    result.devices += mine.devices; result.removed += mine.removed;
    result.errors.push(...mine.errors);
  }
  await saveDb().catch((e) => console.error('pushLog save', e.message));
  return result;
}
function taskPayload(task, kind) {
  return (recipient) => {
    const lang = normLang(recipient?.language);
    const names = task.assigneeIds
      .map((id) => db.users.find((u) => u.id === id)?.name).filter(Boolean).join(', ');
    const when = new Date(task.dueAt).toLocaleString(lang === 'he' ? 'he-IL' : 'fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Jerusalem',
    });
    const shown = (task.titles && task.titles[lang]) || task.title;
    return { title: t(lang, kind), body: `${shown} — ${STR[lang].forNames(names)}, ${when}`, url: '/', tag: 'task-' + task.id };
  };
}

/* Rappels programmés : vérification périodique côté serveur.
   Un rappel n'est marqué envoyé que si au moins un appareil l'a reçu.
   Sans appareil abonné ou en cas d'échec, on réessaie avec un délai
   croissant (5, 15, 30, 60 min) pendant 24 h : si Ella active les
   notifications après l'heure prévue, le rappel part quand même,
   au lieu d'être perdu en silence. */
let checkingReminders = false;
async function checkReminders() {
  if (checkingReminders || !db) return;
  checkingReminders = true;
  try {
    const now = Date.now();
    let changed = false;
    for (const task of db.tasks) {
      if (task.done) continue;
      for (const r of task.reminders || []) {
        if (r.sent || r.at > now) continue;
        if (r.at <= now - 24 * 3600 * 1000) {
          r.sent = true; r.expired = true; changed = true; // trop vieux : on ne spamme pas
          console.log(`[push] rappel expiré (>24 h) tâche ${task.id} type ${r.kind}, abandonné.`);
          continue;
        }
        if (r.nextRetryAt && r.nextRetryAt > now) continue;
        const result = await pushToUsers(task.assigneeIds, taskPayload(task, 'reminderTitle'), `rappel-${r.kind}`);
        r.attempts = (r.attempts || 0) + 1;
        r.lastAttemptAt = now;
        if (result.sent > 0) {
          r.sent = true; r.sentAt = now; delete r.nextRetryAt;
        } else {
          const backoffMin = [5, 15, 30, 60][Math.min(r.attempts - 1, 3)];
          r.nextRetryAt = now + backoffMin * 60000;
          console.log(`[push] rappel ${r.kind} tâche ${task.id} non livré (tentative ${r.attempts}), nouvel essai dans ${backoffMin} min.`);
        }
        changed = true;
      }
    }
    if (changed) await saveDb().catch((e) => console.error(e));
  } catch (e) {
    console.error('checkReminders', e);
  } finally {
    checkingReminders = false;
  }
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;
  const body = method === 'GET' ? {} : await readBody(req).catch(() => null);
  const reqLang = normLang(body?.language);
  if (body === null) return errJson(res, 400, 'fr', 'invalidRequest');

  if (p === '/api/health') return sendJson(res, 200, { ok: true, users: db.users.length, storage: store.kind, persistent: store.persistent });
  if (p === '/api/push/public-key') return sendJson(res, 200, { publicKey: db.vapid.publicKey });
  if (p === '/api/bootstrap') return sendJson(res, 200, { hasUsers: db.users.length > 0, storage: store.kind, persistent: store.persistent });

  if (p === '/api/register' && method === 'POST') {
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !username || password.length < 4) {
      return errJson(res, 400, reqLang, 'nameUserPw');
    }
    if (db.users.some((u) => u.username === username)) {
      return errJson(res, 409, reqLang, 'usernameTaken');
    }
    const first = db.users.length === 0;
    if (!first && String(body.inviteCode || '').trim().toUpperCase() !== db.inviteCode) {
      return errJson(res, 403, reqLang, 'badInvite');
    }
    const { salt, hash } = hashPassword(password);
    const user = {
      id: uid(), name, username, salt, passwordHash: hash,
      role: first ? 'admin' : 'normal', language: normLang(body.language),
      color: COLORS[db.users.length % COLORS.length],
      createdAt: Date.now(),
    };
    db.users.push(user); await saveDb();
    return sendJson(res, 201, { token: await makeSession(user), user: publicUser(user), first });
  }

  if (p === '/api/login' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const user = db.users.find((u) => u.username === username);
    if (!user || !checkPassword(body.password || '', user)) {
      return errJson(res, 401, reqLang, 'badLogin');
    }
    return sendJson(res, 200, { token: await makeSession(user), user: publicUser(user) });
  }

  const me = authUser(req);
  if (!me) return errJson(res, 401, reqLang, 'loginFirst');
  const lang = normLang(me.language);

  if (p === '/api/me') return sendJson(res, 200, { user: publicUser(me) });
  if (p === '/api/logout' && method === 'POST') {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (m) db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash(m[1]));
    await saveDb(); return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/users' && method === 'GET') {
    return sendJson(res, 200, {
      users: db.users.map((u) => {
        const base = publicUser(u);
        /* Diagnostic notifications : admins pour tout le monde, chacun pour soi. */
        if (isAdmin(me) || u.id === me.id) {
          base.pushDevices = db.pushSubs.filter((sub) => sub.userId === u.id).length;
          base.lastPush = db.pushLog[u.id] || null;
          base.lastActivation = db.activationLog[u.id] || null;
        }
        return base;
      }),
      inviteCode: isAdmin(me) ? db.inviteCode : null,
    });
  }
  /* Admin crée directement un compte membre (pratique pour les enfants). */
  if (p === '/api/users' && method === 'POST') {
    if (!isAdmin(me)) return errJson(res, 403, lang, 'adminAddMember');
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !username || password.length < 4) {
      return errJson(res, 400, lang, 'nameUserPw');
    }
    if (db.users.some((u) => u.username === username)) {
      return errJson(res, 409, lang, 'usernameTaken');
    }
    const { salt, hash } = hashPassword(password);
    const user = {
      id: uid(), name, username, salt, passwordHash: hash,
      role: body.role === 'admin' ? 'admin' : 'normal', language: normLang(body.language),
      color: COLORS[db.users.length % COLORS.length], createdAt: Date.now(),
    };
    db.users.push(user); await saveDb();
    return sendJson(res, 201, { user: publicUser(user) });
  }
  const userMatch = /^\/api\/users\/([^/]+)$/.exec(p);
  if (userMatch && method === 'PATCH') {
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return errJson(res, 404, lang, 'memberNotFound');
    const wantsRole = body.role === 'admin' || body.role === 'normal';
    const wantsLanguage = body.language === 'fr' || body.language === 'he';
    /* Rôle : admins seulement. Langue : admin pour les autres, chacun pour soi. */
    if (wantsRole && !isAdmin(me)) return errJson(res, 403, lang, 'adminRoles');
    if (wantsLanguage && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (!wantsRole && !wantsLanguage && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (wantsRole) {
      if (target.role === 'admin' && body.role === 'normal' &&
          db.users.filter((u) => u.role === 'admin').length <= 1) {
        return errJson(res, 400, lang, 'lastAdmin');
      }
      target.role = body.role;
    }
    if (wantsLanguage) target.language = normLang(body.language);
    await saveDb();
    return sendJson(res, 200, { user: publicUser(target) });
  }
  if (userMatch && method === 'DELETE') {
    if (!isAdmin(me)) return errJson(res, 403, lang, 'adminRemoveMember');
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return errJson(res, 404, lang, 'memberNotFound');
    if (target.id === me.id) return errJson(res, 400, lang, 'cantRemoveSelf');
    if (target.role === 'admin' && db.users.filter((u) => u.role === 'admin').length <= 1) {
      return errJson(res, 400, lang, 'lastAdmin');
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    db.pushSubs = db.pushSubs.filter((s) => s.userId !== target.id);
    delete db.pushLog[target.id];
    delete db.activationLog[target.id];
    await saveDb(); return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/tasks' && method === 'GET') {
    const tasks = [...db.tasks].sort((a, b) => a.dueAt - b.dueAt).map((task) => taskForUser(task, lang));
    return sendJson(res, 200, { tasks });
  }
  if (p === '/api/tasks' && method === 'POST') {
    const title = String(body.title || '').trim();
    const dueAt = Number(body.dueAt);
    let assigneeIds = Array.isArray(body.assigneeIds) ? body.assigneeIds.filter((id) => db.users.some((u) => u.id === id)) : [];
    if (body.allFamily) assigneeIds = db.users.map((u) => u.id);
    if (!title || !dueAt || assigneeIds.length === 0) {
      return errJson(res, 400, lang, 'taskFields');
    }
    const reminders = normalizeReminders(body.reminders, dueAt);
    const titleLang = normLang(me.language);
    const titles = await localizedTitles(title, titleLang);
    const task = {
      id: uid(), title, titleLang, titles, dueAt, assigneeIds, reminders,
      done: false, doneBy: null, createdBy: me.id, createdAt: Date.now(),
    };
    db.tasks.push(task); await saveDb();
    const recipients = assigneeIds.filter((id) => id !== me.id);
    const push = recipients.length
      ? await pushToUsers(recipients, taskPayload(task, 'newTaskTitle'), 'nouvelle-tache')
      : { sent: 0, failed: 0, devices: 0, removed: 0, errors: [] };
    return sendJson(res, 201, { task: taskForUser(task, lang), pushed: push.sent, push });
  }
  const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(p);
  if (taskMatch && method === 'PATCH') {
    const task = db.tasks.find((t) => t.id === taskMatch[1]);
    if (!task) return errJson(res, 404, lang, 'taskNotFound');
    if (typeof body.done === 'boolean') {
      task.done = body.done;
      task.doneBy = body.done ? me.id : null;
      if (body.done) {
        const others = task.assigneeIds.filter((id) => id !== me.id);
        const admins = db.users.filter((u) => u.role === 'admin' && u.id !== me.id).map((u) => u.id);
        pushToUsers([...new Set([...others, ...admins])],
          (recipient) => { const l = normLang(recipient?.language);
            return { title: t(l, 'doneTitle'), body: `${(task.titles && task.titles[l]) || task.title} — ${STR[l].doneBy(me.name)}`, url: '/', tag: 'task-' + task.id }; }, 'tache-faite')
          .catch((e) => console.error(e));
      }
    }
    await saveDb(); return sendJson(res, 200, { task: taskForUser(task, lang) });
  }
  if (taskMatch && method === 'DELETE') {
    if (!isAdmin(me)) {
      return errJson(res, 403, lang, 'adminDeleteTask');
    }
    const before = db.tasks.length;
    db.tasks = db.tasks.filter((t) => t.id !== taskMatch[1]);
    if (db.tasks.length === before) return errJson(res, 404, lang, 'taskNotFound');
    await saveDb(); return sendJson(res, 200, { ok: true });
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
      return errJson(res, 400, lang, 'pushIncomplete');
    }
    db.pushSubs = db.pushSubs.filter((s) => s.subscription.endpoint !== sub.endpoint);
    db.pushSubs.push({
      userId: me.id, subscription: sub,
      vapidPublicKey: String(body.vapidPublicKey || ''),
      createdAt: Date.now(),
    });
    const devices = db.pushSubs.filter((s) => s.userId === me.id).length;
    recordActivation(me, { step: 'subscribe-server', status: 'ok', devices });
    await saveDb();
    return sendJson(res, 200, { ok: true, devices });
  }
  /* Journal d'activation : le téléphone rapporte chaque étape de
     « Activer / réparer les notifications » (succès ou échec + nom
     d'erreur), visible par les admins dans l'onglet Famille. Sans ça,
     un échec sur le téléphone d'Ella restait invisible côté serveur. */
  if (p === '/api/push/activation-log' && method === 'POST') {
    recordActivation(me, {
      step: String(body.step || 'inconnu').slice(0, 40),
      status: body.status === 'ok' ? 'ok' : 'error',
      errorName: String(body.errorName || '').slice(0, 60) || null,
      errorMessage: String(body.errorMessage || '').slice(0, 240) || null,
      permission: String(body.permission || '').slice(0, 20) || null,
      standalone: body.standalone === true,
    });
    await saveDb();
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/push/test' && method === 'POST') {
    const result = await pushToUsers([me.id], (recipient) => {
      const l = normLang(recipient?.language);
      return { title: t(l, 'testTitle'), body: t(l, 'testBody'), url: '/', tag: 'test-' + Date.now() };
    }, 'test');
    return sendJson(res, 200, { ok: true, sent: result.sent, ...result });
  }
  return errJson(res, 404, lang, 'notFound');
}
async function makeSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions.push({ tokenHash: tokenHash(token), userId: user.id, createdAt: Date.now() });
  await saveDb();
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
loadDb()
  .then(() => {
    setInterval(checkReminders, Number(process.env.REMINDER_CHECK_MS) || 30000);
    setTimeout(checkReminders, 3000);
    server.listen(PORT, () => console.log(`Family Tasks PWA sur http://localhost:${PORT}`));
  })
  .catch((err) => { console.error(err.message); process.exit(1); });
