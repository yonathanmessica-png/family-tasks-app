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
const APP_VERSION = '2027-01-02-200';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });
const normLang = (l) => (l === 'he' ? 'he' : 'fr');
/* Langue réellement écrite (יונתן, 2026-12-26 23:42) : même en
   interface hébreu, écrire en français doit être compris et traduit
   en hébreu, et inversement. On détecte l'écriture du texte lui-même,
   jamais seulement la langue de l'interface de l'auteur. Vaut pour
   les tâches, les contrôles/devoirs et les courses (noms + quantités).
   Texte mixte : l'écriture majoritaire gagne ; aucun lettre : repli
   sur la langue de l'interface. */
function detectTextLang(text, fallback = 'fr') {
  const str = String(text || '');
  const he = (str.match(/[\u0590-\u05FF]/g) || []).length;
  const latin = (str.match(/[A-Za-z\u00C0-\u00FF]/g) || []).length;
  if (!he && !latin) return normLang(fallback);
  return he > latin ? 'he' : 'fr';
}
/* Confort visuel personnel (יונתן, 2026-12-26 23:14) : chaque membre
   règle pour lui seul taille du texte, contraste et mode soir. */
const VISUAL_TEXT_SIZES = ['xsmall', 'small', 'normal', 'large', 'xlarge'];
const VISUAL_CONTRASTS = ['normal', 'high'];
const VISUAL_THEMES = ['auto', 'light', 'dark'];
function normVisual(v) {
  const src = v && typeof v === 'object' ? v : {};
  return {
    textSize: VISUAL_TEXT_SIZES.includes(src.textSize) ? src.textSize : 'normal',
    contrast: VISUAL_CONTRASTS.includes(src.contrast) ? src.contrast : 'normal',
    theme: VISUAL_THEMES.includes(src.theme) ? src.theme : 'auto',
  };
}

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
  db.users ||= []; db.tasks ||= []; db.shopping ||= []; db.exams ||= []; db.grades ||= []; db.sessions ||= []; db.pushSubs ||= []; db.translations ||= {}; db.pushLog ||= {}; db.activationLog ||= {}; db.locations ||= {}; db.locationRequests ||= []; db.weatherAlerts ||= {}; db.homeworkLateAlerts ||= {}; db.productPhotoCache ||= {};
  for (const u of db.users) u.language = normLang(u.language);
  migrateUserOrderAndColors();
  restoreOwnerAdmin(db);
  ensureAdminExists(db);
  seedWeekEllaYair(db);
  seedYairDoctor(db);
  seedYairMedicines(db);
  seedYonathanHapoalim(db);
  seedEllaMathsRetake(db);
  seedWeddingPassportReminders(db);
  seedMeitarWorkshops(db);
  seedLiamBirthday(db);
  seedSelectedBirthdays(db);
  ensureSuperAdmin(db);
  seedYairGrades(db);
  fixSeededBidiTitles(db);
  fixMilkyShopping(db);
  backfillShoppingCatalogNames(db);
  repairWrittenLanguage(db);
  backfillShoppingPhotos(db);
  for (const [k, v] of Object.entries(db.translations || {})) {
    const parts = k.split('|');
    if (parts.length >= 3) db.translations[k] = correctTranslation(v, parts.slice(2).join('|'), parts[0], parts[1]);
  }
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
    /* Migration récurrence/rappels flexibles : les anciennes tâches
       deviennent non récurrentes, leurs kinds deviennent les specs. */
    task.recurrence = normalizeRecurrence(task.recurrence);
    task.location = normalizeTaskLocation(task.location);
    if (!('claim' in task)) task.claim = null;
    if (task.claim && task.claim.occurrenceDueAt !== task.dueAt) task.claim = null;
    /* Migration traduction : anciennes tâches sans statut dont le titre
       « traduit » est identique à l'original dans la mauvaise écriture
       (ex. français stocké comme hébreu après un échec d'API) → en attente
       de réessai automatique. */
    if (!Array.isArray(task.translationPending)) task.translationPending = [];
    {
      const authorLang = normLang(task.titleLang);
      const other = authorLang === 'he' ? 'fr' : 'he';
      const otherTitle = task.titles?.[other];
      const original = task.title || '';
      const scriptMismatch = other === 'he'
        ? !/[\u0590-\u05FF]/.test(original)
        : /[\u0590-\u05FF]/.test(original) && !/[A-Za-zÀ-ÿ]/.test(original);
      if (otherTitle && otherTitle === original && /\p{L}{3,}/u.test(original) && scriptMismatch) {
        if (!task.translationPending.includes(other)) task.translationPending.push(other);
        task.translationStatus = { [authorLang]: 'ok', [other]: 'failed' };
        console.log(`[translation] tâche ${task.id} : titre ${other} suspect (identique à l'original), réessai programmé.`);
      }
    }

    /* Migration correction מחלים -> לאסוף (tâche basket de לירוי) +
       respect des titres corrigés manuellement par l'admin. */
    task.manualTitles = task.manualTitles || {};
    if (task.titles?.he && !task.manualTitles.he) {
      const fixedHe = correctTranslation(task.titles.he, task.title || '', normLang(task.titleLang), 'he');
      if (fixedHe !== task.titles.he) {
        console.log(`[translation] migration titre hébreu tâche ${task.id} : « ${task.titles.he} » -> « ${fixedHe} »`);
        task.titles.he = fixedHe;
        task.translationPending = (task.translationPending || []).filter((l) => l !== 'he');
        task.translationStatus = { ...(task.translationStatus || {}), he: 'ok' };
      }
    }
    if (task.translationPending?.length) {
      task.translationPending = task.translationPending.filter((l) => !task.manualTitles[l]);
    }
    if (!Array.isArray(task.reminderSpecs)) {
      task.reminderSpecs = normalizeReminderSpecs(task.reminders);
    }
    task.reminders = Array.isArray(task.reminders) ? task.reminders : [];
    for (const r of task.reminders) if (!r.occurrenceDueAt) r.occurrenceDueAt = task.dueAt;
    if (task.done && !task.recurrence) continue;
    for (const r of task.reminders) {
      if (!r.sent && REMINDER_KINDS.includes(r.kind)) {
        const at = reminderInstant(r.occurrenceDueAt || task.dueAt, r.kind);
        if (at && at !== r.at) { r.at = at; recomputed++; }
      }
    }
    if (task.recurrence) ensureOccurrenceReminders(task);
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
/* Avatars : teintes pastel claires, même famille de saturation/luminosité
   (dérivées des couleurs du logo + bleu), lettres foncées lisibles,
   façon contacts Google. Jamais de fond saturé. */
const COLORS = ['#cfe8fa', '#ffd6dd', '#ffe0b8', '#c8ece7', '#e6ddf5', '#d7ecec', '#f7dbe8', '#e2ecd4'];
/* Ordre famille explicite demandé par יונתן : Yonathan, Deborah, Yair, Ella.
   sortOrder persistant par membre (pas le rôle : Deborah n'est pas forcément
   admin). Les autres membres passent après, par ancienneté du compte. */
const FAMILY_ORDER = { yonathan: 0, yonatan: 0, jonathan: 0, deborah: 1, yair: 2, ella: 3 };
/* Couleurs stables par personne (celles déjà vues à l'écran), jamais
   recalculées selon la position : réordonner ne mélange pas les couleurs. */
const FAMILY_COLORS = { yonathan: '#cfe8fa', yonatan: '#cfe8fa', jonathan: '#cfe8fa',
  deborah: '#ffe0b8', yair: '#ffd6dd', ella: '#c8ece7' };
const FAMILY_NAMES = { yonathan:{fr:'Yonathan',he:'יונתן'}, yonatan:{fr:'Yonathan',he:'יונתן'}, jonathan:{fr:'Yonathan',he:'יונתן'}, deborah:{fr:'Deborah',he:'דבורה'}, yair:{fr:'Yair',he:'יאיר'}, ella:{fr:'Ella',he:'אלה'} };
function normName(name) {
  return String(name || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function knownOrder(u) { const v = FAMILY_ORDER[normName(u.name)]; return v === undefined ? null : v; }
function knownColor(u) { return FAMILY_COLORS[normName(u.name)] || null; }
function knownNames(u) { return FAMILY_NAMES[normName(u.name)] || FAMILY_NAMES[normName(u.nameFr)] || null; }
function isNamedUser(u, latin, hebrew) {
  if (!u) return false;
  const names = [u.username, u.name, u.nameFr].map(normName);
  return names.some((n) => latin.includes(n)) || hebrew.includes(u.nameHe) || hebrew.includes(u.name);
}
const isFatherUser = (u) => isNamedUser(u, ['yonathan','yonatan','jonathan'], ['יונתן']);
const isMotherUser = (u) => isNamedUser(u, ['deborah','maman'], ['דבורה','אמא']);
const isChildViewer = (u) => isNamedUser(u, ['yair','ella','liroy'], ['יאיר','אלה','לירוי']);
/* Genre hébreu (יונתן 2026-12-27 21:44) : garçons מטפל, filles מטפלת. */
function defaultGender(u) {
  if (isNamedUser(u, ['yonathan','yonatan','jonathan','papa','yair','liroy'], ['יונתן','אבא','יאיר','לירוי'])) return 'm';
  if (isNamedUser(u, ['deborah','maman','ella'], ['דבורה','אמא','אלה'])) return 'f';
  return null;
}
const normGender = (g) => g === 'm' || g === 'f' ? g : null;
function genderOf(u) { return normGender(u?.gender) || defaultGender(u); }
const heVerb = (u, m, f) => genderOf(u) === 'f' ? f : genderOf(u) === 'm' ? m : `${m}/${f.slice(m.length)}`;
/* Noms selon le destinataire/spectateur (יונתן 2026-12-26 21:21 + 21:24) :
   chacun voit אני / Moi à la place de son propre nom ; Ella/Yair
   voient אבא/אמא (Papa/Maman en français) pour leurs parents dans
   les notifications et avertissements ; Yonathan/Deborah voient les
   vrais prénoms des autres. Sans viewer, vrai prénom. */
function displayName(u, lang, viewer) {
  if (!u) return '';
  if (viewer && u.id === viewer.id) return lang === 'he' ? 'אני' : 'Moi';
  if (isChildViewer(viewer)) {
    if (isFatherUser(u)) return lang === 'he' ? 'אבא' : 'Papa';
    if (isMotherUser(u)) return lang === 'he' ? 'אמא' : 'Maman';
  }
  const k=knownNames(u); return (lang==='he' ? (u.nameHe||k?.he) : (u.nameFr||k?.fr)) || u.name;
}
/* Filet de sécurité : si plus aucun admin n'existe (rétrogradation
   accidentelle), la famille serait verrouillée hors de l'onglet
   Famille (membres, photos, rôles). On promeut le compte le plus
   ancien. Si un admin existe (ex. Deborah), on ne touche à rien :
   c'est à cet admin de promouvoir les autres. */
/* Migration demandée explicitement par יונתן (propriétaire de l'appli,
   2026-12-26) : son compte était repassé Normal, il ne voyait plus les
   membres dans Paramètres pour gérer photos/ajouts/suppressions.
   On le restaure admin. Deborah garde son rôle, Yair/Ella restent
   normaux : on ne touche qu'au compte Yonathan/יונתן. */
function restoreOwnerAdmin(state) {
  if (!state?.users?.length) return false;
  const owner = state.users.find((u) =>
    ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.username))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.name))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן' || u.name === 'יונתן');
  if (!owner || owner.role === 'admin' || owner.role === 'superadmin') return false;
  owner.role = 'admin';
  console.log(`[admin] migration propriétaire : ${owner.username} restauré admin (demande explicite de יונתן).`);
  return true;
}
function ensureAdminExists(state) {
  if (!state?.users?.length) return false;
  if (state.users.some((u) => u.role === 'admin' || u.role === 'superadmin')) return false;
  const oldest = [...state.users].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
  oldest.role = 'admin';
  console.log(`[admin] aucun admin dans la base : ${oldest.username} (compte le plus ancien) promu admin.`);
  return true;
}
/* Super admin (יונתן, 2027-01-01) : uniquement Yonathan. Deborah
   reste admin normale. La migration marque aussi les anniversaires
   comme gérés par le Super admin : les anciens seeds ne doivent plus
   réimposer un titre ni recréer un anniversaire supprimé/modifié. */
function isYonathanUser(u) {
  return !!u && (['yonathan','yonatan','jonathan'].includes(normName(u.username))
    || ['yonathan','yonatan','jonathan'].includes(normName(u.name))
    || ['yonathan','yonatan','jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן' || u.name === 'יונתן');
}
function ensureSuperAdmin(state) {
  if (!state?.users?.length) return false;
  let changed = false;
  const owner = state.users.find(isYonathanUser);
  for (const u of state.users) {
    if (owner && u.id === owner.id) {
      if (u.role !== 'superadmin') { u.role = 'superadmin'; changed = true; }
    } else if (u.role === 'superadmin') {
      u.role = 'admin'; changed = true;
    }
  }
  if (state.birthdaysManagedBySuperAdmin !== true) {
    state.birthdaysManagedBySuperAdmin = true; changed = true;
  }
  if (changed) console.log('[superadmin] Yonathan Super admin, Deborah admin normale, anniversaires gérés par le Super admin.');
  return changed;
}
function migrateUserOrderAndColors() {
  const byCreation = [...db.users].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  byCreation.forEach((u, i) => {
    if (!Number.isInteger(u.sortOrder)) {
      const k = knownOrder(u);
      u.sortOrder = k === null ? 100 + i : k;
    }
    const kn = knownNames(u); if (kn) { u.nameFr ||= kn.fr; u.nameHe ||= kn.he; }
    if (!normGender(u.gender)) u.gender = defaultGender(u);
    const kc = knownColor(u);
    if (kc) u.color = kc;
    else if (!u.color) u.color = COLORS[i % COLORS.length];
  });
}
function newUserOrderAndColor(name) {
  const probe = { name };
  const k = knownOrder(probe);
  const max = db.users.reduce((m, u) => Math.max(m, Number.isInteger(u.sortOrder) ? u.sortOrder : -1), -1);
  return {
    sortOrder: k === null ? max + 1 : k,
    color: knownColor(probe) || COLORS[db.users.length % COLORS.length],
  };
}
function sortedUsers() {
  return [...db.users].sort((a, b) =>
    ((Number.isInteger(a.sortOrder) ? a.sortOrder : 999) - (Number.isInteger(b.sortOrder) ? b.sortOrder : 999))
    || ((a.createdAt || 0) - (b.createdAt || 0)));
}
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') };
}
function checkPassword(pw, user) {
  const { hash } = hashPassword(pw, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.passwordHash, 'hex'));
}
const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');
function publicUser(u, includeVisual = false) {
  const out = { id: u.id, name: u.name, nameFr: u.nameFr || knownNames(u)?.fr || u.name, nameHe: u.nameHe || knownNames(u)?.he || u.name, username: u.username, role: u.role,
    sortOrder: Number.isInteger(u.sortOrder) ? u.sortOrder : 999,
    color: u.color || knownColor(u) || COLORS[0], language: normLang(u.language), gender: genderOf(u), photo: u.photo || null };
  /* Réglages visuels : exposés seulement au membre lui-même. */
  if (includeVisual) out.visual = normVisual(u.visual);
  return out;
}
function authToken(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (m) return m[1];
  const cookie = /(?:^|;\s*)famille-token=([^;]+)/.exec(req.headers.cookie || '');
  return cookie ? decodeURIComponent(cookie[1]) : null;
}
function authUser(req) {
  /* Un ancien token localStorage périmé ne doit jamais masquer le
     cookie de session encore valide : sinon l'enfant se retrouve
     déconnecté alors que son téléphone avait une session valable
     (demande יונתן 2026-12-27 17:28 : enfants jamais déconnectés). */
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const cookie = /(?:^|;\s*)famille-token=([^;]+)/.exec(req.headers.cookie || '');
  const candidates = [bearer?.[1], cookie ? decodeURIComponent(cookie[1]) : null].filter(Boolean);
  for (const token of candidates) {
    const s = db.sessions.find((x) => x.tokenHash === tokenHash(token));
    if (s) return db.users.find((u) => u.id === s.userId) || null;
  }
  return null;
}
function sendJson(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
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
const isAdmin = (u) => !!u && (u.role === 'admin' || u.role === 'superadmin');
const isSuperAdmin = (u) => !!u && u.role === 'superadmin' && isYonathanUser(u);
/* Parents : Yonathan et Deborah (Deborah peut être non-admin). */
function isParent(u) {
  if (!u) return false;
  if (isAdmin(u)) return true;
  const names = [u.username, u.name, u.nameFr].map(normName);
  return names.some((n) => ['yonathan','yonatan','jonathan','deborah','papa','maman'].includes(n))
    || ['יונתן','דבורה','אבא','אמא'].includes(u.nameHe) || ['יונתן','דבורה','אבא','אמא'].includes(u.name);
}
/* Visibilité (demande יונתן 2026-12-26 19:59, clarifiée 20:00) :
   les admins (Yonathan et Deborah, mis admins par יונתן) voient tout.
   Un enfant ne voit que ce qui le concerne : ses contrôles/devoirs,
   les tâches où il est destinataire ou créateur, PLUS les tâches à
   plusieurs destinataires pas encore prises (« je m'en occupe » libre,
   ex. récupérer לירוי) qu'il peut prendre. Dès qu'un autre l'a prise,
   elle disparaît de chez lui : plus simple et plus propre pour eux.
   Le calendrier utilise ces mêmes listes filtrées côté serveur.
   Les courses restent partagées par toute la famille. */
/* Adresse / lieu optionnel d'une tâche (validé par יונתן le
   2027-01-01, maquette Waze parents / Moovit enfants). Forme stockée :
   { name, address, lat, lng } ou null. Champ vide = null, aucune
   icône côté client. Coordonnées seulement si les deux sont valides. */
function normalizeTaskLocation(input) {
  if (!input) return null;
  const raw = typeof input === 'string' ? { address: input } : input;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = String(raw.name || raw.placeName || raw.place || '').trim().slice(0, 200);
  const address = String(raw.address || '').trim().slice(0, 300);
  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.lon ?? raw.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  if (!name && !address && !hasCoords) return null;
  return { name, address, lat: hasCoords ? lat : null, lng: hasCoords ? lng : null };
}
function taskLocationFromBody(body) {
  if (!body || typeof body !== 'object') return null;
  if ('location' in body) return normalizeTaskLocation(body.location);
  if (['address', 'placeName', 'place', 'lat', 'lng', 'latitude', 'longitude'].some((k) => k in body)) {
    return normalizeTaskLocation(body);
  }
  return null;
}
function hasTaskLocationInput(body) {
  return !!body && typeof body === 'object'
    && ['location', 'address', 'placeName', 'place', 'lat', 'lng', 'latitude', 'longitude']
      .some((k) => k in body);
}
function isNotificationOnlyTask(task) {
  return !!task && task.notificationOnly === true;
}
/* Anniversaire (יונתן 2026-12-30 17:09-17:10) : pas une tâche à
   prendre, juste une notification pour toute la famille. Titre strict
   « Anniversaire de … » / « יום הולדת ל… » pour ne pas transformer
   « acheter un cadeau d'anniversaire » en notification seule. */
function isBirthdayTitle(title) {
  return /^\s*(anniversaire de\s|יום הולדת (?:ל|של\s))/i.test(String(title || ''));
}
/* Anniversaires dans l'agenda seulement (יונתן 2026-12-30 20:48) :
   point vert au Calendrier, notification à toute la famille, mais
   jamais dans la liste Tâches ni ses compteurs. L'API les envoie
   donc au téléphone pour l'agenda ; le client les exclut de
   l'écran Tâches (displayTasks) et n'affiche aucun bouton dessus. */
function isBirthdayTask(task) {
  if (!isNotificationOnlyTask(task)) return false;
  const titles = [task.title, task.titles?.fr, task.titles?.he];
  return titles.some((title) => isBirthdayTitle(title));
}
/* Affiché dans la liste Tâches (l'agenda, lui, montre aussi les
   anniversaires en vert). */
function isTaskDisplayed(task) {
  return !isBirthdayTask(task);
}
/* Anniversaires gérés par le Super admin : stockés comme tâches
   notification seule annuelles 15:00 Asia/Jerusalem, famille entière,
   agenda vert, hors liste Tâches. Aucune notification à la création,
   modification ou suppression. */
function birthdayTitles(nameFr, nameHe) {
  const frName = String(nameFr || '').trim();
  const heName = String(nameHe || '').trim();
  const fr = /^[aeiouyàâéèêëîïôöùûü]/i.test(frName)
    ? `Anniversaire d'${frName} aujourd'hui`
    : `Anniversaire de ${frName} aujourd'hui`;
  const he = /^(סבא|סבתא|דוד|דודה)\s/.test(heName)
    ? `יום הולדת ל${heName} היום`
    : `יום הולדת של ${heName} היום`;
  return { fr, he };
}
function birthdayNameFromTitle(title, lang) {
  const text = String(title || '').trim();
  if (lang === 'fr') {
    return text.replace(/^Anniversaire\s+(?:de\s+|d')/i, '').replace(/\s+aujourd'hui$/i, '').trim();
  }
  return text.replace(/^יום הולדת\s+(?:של\s+|ל)/, '').replace(/\s+היום$/, '').trim();
}
function birthdaySummary(task) {
  const rec = normalizeRecurrence(task?.recurrence);
  const p = tzParts(task?.dueAt || Date.now());
  return {
    id: task.id,
    nameFr: birthdayNameFromTitle(task.titles?.fr || task.title, 'fr'),
    nameHe: birthdayNameFromTitle(task.titles?.he || '', 'he'),
    month: rec?.type === 'yearly' ? rec.month : p.month,
    day: rec?.type === 'yearly' ? rec.day : p.day,
    dueAt: task.dueAt,
    notificationOnly: true,
  };
}
function validBirthdayInput(body) {
  const nameFr = String(body?.nameFr || '').trim().slice(0, 60);
  const nameHe = String(body?.nameHe || '').trim().slice(0, 60);
  const month = Number(body?.month);
  const day = Number(body?.day);
  const maxDay = [31,29,31,30,31,30,31,31,30,31,30,31][month - 1] || 0;
  if (!nameFr || !nameHe || !Number.isInteger(month) || month < 1 || month > 12
      || !Number.isInteger(day) || day < 1 || day > maxDay) return null;
  return { nameFr, nameHe, month, day };
}
function nextBirthdayDue(month, day, now = Date.now()) {
  const recurrence = { type: 'yearly', month, day };
  return firstOccurrence(jerusalemInstant(tzParts(now).year, month, Math.min(day, daysInMonth(tzParts(now).year, month)), 15, 0), recurrence);
}
function applyBirthdayToTask(task, input, creatorId, now = Date.now()) {
  const titles = birthdayTitles(input.nameFr, input.nameHe);
  const recurrence = { type: 'yearly', month: input.month, day: input.day };
  const dueAt = nextBirthdayDue(input.month, input.day, now);
  task.title = titles.fr;
  task.titleLang = 'fr';
  task.titles = titles;
  task.translationPending = [];
  task.translationStatus = { fr: 'ok', he: 'ok' };
  task.manualTitles = { fr: true, he: true };
  task.dueAt = dueAt;
  task.startAt = dueAt;
  task.recurrence = recurrence;
  task.reminderSpecs = ['exact'];
  task.reminders = buildReminders(['exact'], dueAt);
  ensureOccurrenceReminders(task);
  task.notificationOnly = true;
  task.done = false;
  task.doneBy = null;
  delete task.doneAt;
  task.claim = null;
  task.location = null;
  task.assigneeIds = sortedUsers().map((u) => u.id);
  if (!task.createdBy) task.createdBy = creatorId;
  task.updatedAt = now;
  return task;
}
function birthdayDuplicate(input, exceptId = null) {
  return db.tasks.some((task) => task.id !== exceptId && isBirthdayTask(task)
    && task.recurrence?.type === 'yearly'
    && task.recurrence.month === input.month && task.recurrence.day === input.day
    && normName(birthdayNameFromTitle(task.titles?.fr || task.title, 'fr')) === normName(input.nameFr));
}
function notificationHealth() {
  return sortedUsers().map((u) => {
    const last = db.pushLog[u.id] || null;
    return {
      ...publicUser(u),
      pushDevices: db.pushSubs.filter((sub) => sub.userId === u.id).length,
      lastPush: last ? {
        at: last.at || null, context: last.context || null, status: last.status || null,
        sent: last.sent || 0, devices: last.devices || 0, failed: last.failed || 0,
      } : null,
      lastActivation: db.activationLog[u.id] ? {
        at: db.activationLog[u.id].at || null,
        step: db.activationLog[u.id].step || null,
        status: db.activationLog[u.id].status || null,
      } : null,
    };
  });
}
const EXPORT_SENSITIVE_KEYS = new Set([
  'password', 'passwordHash', 'salt', 'token', 'tokenHash', 'session', 'sessions',
  'subscription', 'subscriptions', 'pushSubs', 'endpoint', 'keys', 'p256dh', 'auth',
  'vapid', 'privateKey', 'publicKey', 'inviteCode', 'automationKey', 'secret',
]);
function sanitizeExport(value) {
  if (Array.isArray(value)) return value.map(sanitizeExport);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (EXPORT_SENSITIVE_KEYS.has(key)) continue;
    out[key] = sanitizeExport(val);
  }
  return out;
}
function familyExport() {
  return sanitizeExport({
    app: 'HomeFlow',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    timezone: 'Asia/Jerusalem',
    members: sortedUsers().map((u) => publicUser(u)),
    tasks: db.tasks || [],
    birthdays: (db.tasks || []).filter(isBirthdayTask).map(birthdaySummary),
    school: {
      examsAndHomework: db.exams || [],
      grades: db.grades || [],
      timetables: TIMETABLES,
      contacts: SCHOOL_CONTACTS,
    },
    shopping: db.shopping || [],
    placesAndAddresses: (db.tasks || []).filter((task) => task.location)
      .map((task) => ({ taskId: task.id, titleFr: task.titles?.fr || task.title, titleHe: task.titles?.he || null, location: task.location })),
  });
}
function taskClaimerId(task) {
  if (isNotificationOnlyTask(task)) return null;
  return (task.claim && task.claim.occurrenceDueAt === task.dueAt) ? task.claim.userId : null;
}
function canSeeTask(task, u) {
  if (!u) return false;
  if (isAdmin(u)) return true;
  const assignees = task.assigneeIds || [];
  if (isNotificationOnlyTask(task)) return assignees.includes(u.id) || task.createdBy === u.id;
  const claimer = taskClaimerId(task);
  if (claimer === u.id) return true;
  if (task.createdBy === u.id) return true;
  if (assignees.length > 1) return !claimer; // libre : visible, à prendre
  return assignees.includes(u.id);
}
function canSeeExam(exam, u) {
  return !!u && (isAdmin(u) || exam.childId === u.id);
}
/* Notes (יונתן 2026-12-27 23:54) : visibles seulement par l'enfant
   lui-même ou par les admins. Jamais par un frère/une sœur. */
function canSeeGrade(grade, u) {
  return !!u && (isAdmin(u) || grade.childId === u.id);
}

/* Emplois du temps (יונתן 2026-12-29, maquette validée) : onglet
   École / בית ספר, collapse sous les notes. Admins voient les trois,
   chaque enfant seulement le sien (filtré ici, côté serveur, jamais
   envoyé aux frères/sœurs). Vendredi de Yair : pas encore reçu. */
function timetableChildKey(u) {
  if (!u) return null;
  const names = [u.username, u.name, u.nameFr].map(normName);
  if (names.includes('yair') || u.nameHe === 'יאיר' || u.name === 'יאיר') return 'yair';
  if (names.includes('ella') || u.nameHe === 'אלה' || u.name === 'אלה') return 'ella';
  if (names.includes('liroy') || u.nameHe === 'לירוי' || u.name === 'לירוי') return 'liroy';
  return null;
}
const TT_YAIR_TIMES = {1:['08:30','09:15'],2:['09:15','10:00'],3:['10:15','11:00'],4:['11:00','11:45'],5:['12:15','13:00'],6:['13:00','13:45'],7:['14:00','14:45'],8:['14:45','15:30']};
const ttLesson = (n, he, fr, teacher, room) => ({ n, subjects:{he,fr}, teacher: teacher||'', room: room||'' });
const TIMETABLES = {
  yair: { classLabel:{fr:'Shamir · כיתה י',he:'שמיר · כיתה י'}, days: {
    0:[ttLesson(1,'תנ"ך','Tanakh','בראון אימרי','227'),ttLesson(2,'תנ"ך','Tanakh','בראון אימרי','227'),ttLesson(3,'אנגלית','Anglais','שמריהו תמר','409'),ttLesson(4,'אנגלית','Anglais','שמריהו תמר','409'),ttLesson(5,'קבוצות חונכות','Tutorat','זילברמן עומר','227'),ttLesson(6,'מגמת פיזיקה','Physique','רוזנברג אריק','חמד"ע'),ttLesson(7,'מגמת פיזיקה','Physique','רוזנברג אריק','חמד"ע')],
    1:[ttLesson(1,'חינוך גופני','Sport','גיטל אלי','מגרש ספורט'),ttLesson(2,'מתמטיקה','Maths','חלבי עמיר','231'),ttLesson(3,'היסטוריה','Histoire','כץ בועז','227'),ttLesson(4,'היסטוריה','Histoire','כץ בועז','227'),ttLesson(5,'תנ"ך','Tanakh','בראון אימרי','227'),ttLesson(6,'אזרחות','Éducation civique','שרון ענת','227'),ttLesson(7,'אנגלית','Anglais','שמריהו תמר','401'),ttLesson(8,'חינוך','Vie de classe','זילברמן עומר','227')],
    2:[ttLesson(1,'מגמת פיזיקה','Physique','רוזנברג אריק','חמד"ע'),ttLesson(2,'מגמת פיזיקה','Physique','רוזנברג אריק','חמד"ע'),ttLesson(3,'עברית','Hébreu','בן דוד אלה','227'),ttLesson(4,'מגמת מדעי המחשב','Informatique','כהן דורית','134 מעבדת מחשבים'),ttLesson(5,'מגמת מדעי המחשב','Informatique','כהן דורית','134 מעבדת מחשבים')],
    3:[ttLesson(1,'אנגלית','Anglais','שמריהו תמר','401'),ttLesson(2,'אנגלית','Anglais','שמריהו תמר','401'),ttLesson(3,'מתמטיקה','Maths','חלבי עמיר','231'),ttLesson(4,'מתמטיקה','Maths','חלבי עמיר','231'),ttLesson(5,'אזרחות','Éducation civique','שרון ענת','227'),ttLesson(6,'היסטוריה','Histoire','כץ בועז','227'),ttLesson(7,'היסטוריה','Histoire','כץ בועז','227'),ttLesson(8,'מתמטיקה','Maths','חלבי עמיר','231')],
    4:[ttLesson(1,'מגמת מדעי המחשב','Informatique','כהן דורית','134 מעבדת מחשבים'),ttLesson(2,'מגמת מדעי המחשב','Informatique','כהן דורית','134 מעבדת מחשבים'),ttLesson(3,'מתמטיקה','Maths','חלבי עמיר','231'),ttLesson(4,'מתמטיקה','Maths','חלבי עמיר','231'),ttLesson(5,'אזרחות','Éducation civique','שרון ענת','227'),ttLesson(6,'חינוך גופני','Sport','גיטל אלי','מגרש ספורט'),ttLesson(7,'עברית','Hébreu','בן דוד אלה','227'),ttLesson(8,'עברית','Hébreu','בן דוד אלה','227')],
    5:null,
  }},
  ella: { classLabel:{fr:"ו'1",he:"ו'1"}, days: {
    0:[ttLesson(1,'מתמטיקה','Maths','אוחיון רז רזיאל'),ttLesson(2,'מדעים','Sciences','מזרחי שרה עדי'),ttLesson(3,'מקרא','Mikra','אוחיון רז רזיאל'),ttLesson(4,'אנגלית','Anglais','בן משה שקד'),ttLesson(5,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(6,'אנגלית','Anglais','בן משה שקד')],
    1:[ttLesson(1,'מתמטיקה','Maths','אוחיון רז רזיאל'),ttLesson(2,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(3,'אנגלית','Anglais','בן משה שקד'),ttLesson(4,'מדעים','Sciences','מזרחי שרה עדי'),ttLesson(5,'גיאוגרפיה','Géographie','אוחיון רז רזיאל'),ttLesson(6,'כישורי שפה','Compétences de langue','צוקרל רונית')],
    2:[ttLesson(1,'מדעים','Sciences','מזרחי שרה עדי'),ttLesson(2,'מדעים','Sciences','מזרחי שרה עדי'),ttLesson(3,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(4,'חנ"ג','Sport','שחף דניאל'),ttLesson(5,'מתמטיקה','Maths','אוחיון רז רזיאל'),ttLesson(6,'כישורי חיים','Compétences de vie','אוחיון רז רזיאל')],
    3:[ttLesson(1,'אנגלית','Anglais','בן משה שקד'),ttLesson(2,'אנגלית','Anglais','בן משה שקד'),ttLesson(3,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(4,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(5,'חנ"ג','Sport','שחף דניאל')],
    4:[ttLesson(2,'תיאטרון','Théâtre','עמר סיון מלכה'),ttLesson(3,'היסטוריה','Histoire','אוחיון רז רזיאל'),ttLesson(4,'מתמטיקה','Maths','אוחיון רז רזיאל'),ttLesson(5,'מפתח הלב','Miftach Halev','אוחיון רז רזיאל'),ttLesson(6,'חנ"ג','Sport','שחף דניאל')],
    5:[ttLesson(1,'כישורי שפה','Compétences de langue','צוקרל רונית'),ttLesson(2,'גיאומטריה','Géométrie','אוחיון רז רזיאל'),ttLesson(3,'מקרא','Mikra','אוחיון רז רזיאל'),ttLesson(4,'שבילי מורשת','Patrimoine','אוחיון רז רזיאל')],
  }},
  liroy: { classLabel:{fr:"ב'2",he:"ב'2"}, days: {
    0:[ttLesson(1,'שפה','Hébreu','מיתר אללוף'),ttLesson(2,'שפה','Hébreu','מיתר אללוף'),ttLesson(3,'חינוך גופני','Sport','דניאל שחף'),ttLesson(4,'אנגלית','Anglais','אודליה בוזגלו'),ttLesson(5,'מדעים','Sciences','מעיין סייג'),ttLesson(6,'כישורי חיים','Compétences de vie','מיתר אללוף')],
    1:[ttLesson(1,'חשבון','Maths','מיתר אללוף'),ttLesson(2,'חשבון','Maths','מיתר אללוף'),ttLesson(3,'גאומטריה','Géométrie','מיתר אללוף'),ttLesson(4,'תיאטרון','Théâtre','רועי יטיב'),ttLesson(5,'מקרא','Mikra','מיתר אללוף')],
    2:[ttLesson(1,'מקרא','Mikra','מיתר אללוף'),ttLesson(2,'אנגלית','Anglais','אודליה בוזגלו'),ttLesson(3,'חשבון','Maths','מיתר אללוף'),ttLesson(4,'מולדת','Moledet','מיתר אללוף'),ttLesson(5,'שפה','Hébreu','מיתר אללוף'),ttLesson(6,'שפה','Hébreu','מיתר אללוף')],
    3:[ttLesson(1,'שפה','Hébreu','מיתר אללוף'),ttLesson(2,'שפה','Hébreu','מיתר אללוף'),ttLesson(3,'מולדת','Moledet','מיתר אללוף'),ttLesson(4,'מדעים','Sciences','מעיין סייג'),ttLesson(5,'מחשבים','Informatique','תל"ן'),ttLesson(6,'שבילי המורשת','Patrimoine','הילה קונטנטו')],
    4:[ttLesson(1,'חינוך גופני','Sport','דניאל שחף'),ttLesson(2,'טכנו- לגו','Techno-Lego','תל"ן'),ttLesson(3,'אמנות','Arts plastiques','לירון שליו'),ttLesson(4,'מדעים','Sciences','מעיין סייג'),ttLesson(5,'מוסיקה','Musique','תל"ן')],
    5:[ttLesson(1,'חשבון','Maths','מיתר אללוף'),ttLesson(2,'שפה','Hébreu','מיתר אללוף'),ttLesson(3,'שפה','Hébreu','מיתר אללוף'),ttLesson(4,'מפתח הלב','Miftach Halev','מיתר אללוף')],
  }},
};
function timetablesForUser(users, me, lang) {
  const order = ['yair','ella','liroy'];
  const myKey = timetableChildKey(me);
  return order.filter((key) => isAdmin(me) || key === myKey).map((key) => {
    const child = (users || []).find((u) => timetableChildKey(u) === key);
    if (!child) return null;
    const tt = TIMETABLES[key];
    const days = {};
    for (const [day, lessons] of Object.entries(tt.days)) {
      days[day] = lessons === null ? null : lessons.map((l) => ({
        n: l.n, subject: l.subjects[normLang(lang)] || l.subjects.he, teacher: l.teacher, room: l.room,
        start: key === 'yair' && TT_YAIR_TIMES[l.n] ? TT_YAIR_TIMES[l.n][0] : null,
        end: key === 'yair' && TT_YAIR_TIMES[l.n] ? TT_YAIR_TIMES[l.n][1] : null,
      }));
    }
    return { childId: child.id, key, classLabel: tt.classLabel[normLang(lang)] || tt.classLabel.he, days };
  }).filter(Boolean);
}
/* Contacts école (יונתן 2026-12-29) : fiches מורות + צהרון + mail
   אישור שחרור שמיר, zone collapse dans École / בית ספר. Admins
   voient tout, chaque enfant seulement ses contacts (filtré ici,
   côté serveur : le numéro d'une autre מורה n'est jamais envoyé
   à un enfant). Bouton téléphone vert = appel direct (tel:),
   bouton Gmail = mail direct (mailto:). */
const SCHOOL_CONTACTS = [
  { key:'yair', type:'phone', name:{fr:'Anat',he:'ענת'}, role:{fr:'Enseignante de Yair',he:'מורה של יאיר'}, phone:'+972546389081', phoneDisplay:'054-638-9081' },
  { key:'ella', type:'phone', name:{fr:'Raz',he:'רז'}, role:{fr:"Enseignante d'Ella",he:'מורה של אלה'}, phone:'+972542445471', phoneDisplay:'054-244-5471' },
  { key:'liroy', type:'phone', name:{fr:'Meitar',he:'מיתר'}, role:{fr:'Enseignante de Liroy',he:'מורה של לירוי'}, phone:'+972505727504', phoneDisplay:'050-572-7504' },
  { key:'liroy', type:'phone', name:{fr:'Rotem',he:'רותם'}, role:{fr:'Périscolaire de Liroy',he:'צהרון של לירוי'}, phone:'+972546644698', phoneDisplay:'054-664-4698' },
  { key:'yair', type:'email', adminOnly:true, name:{fr:'Autorisation de sortie · Shamir',he:'אישור שחרור · שמיר'}, role:{fr:'Mail pour autoriser Yair à sortir',he:'מייל לשחרור יאיר מבית הספר'}, email:'dismiss@shamir.school',
    mailSubject:'אישור שחרור מבית הספר – יאיר',
    mailBody:'שלום רב,\n\nאני אבא של יאיר. אני מאשר לבני יאיר לצאת מבית הספר עכשיו.\nאודה לכם אם תשחררו אותו בהקדם.\n\nתודה רבה מראש,\nיונתן' },
];
function schoolContactsForUser(users, me, lang) {
  const myKey = timetableChildKey(me);
  return SCHOOL_CONTACTS.filter((c) => isAdmin(me) || (!c.adminOnly && c.key === myKey)).map((c) => {
    const child = (users || []).find((u) => timetableChildKey(u) === c.key);
    if (!child) return null;
    const l = normLang(lang);
    return { childId: child.id, key: c.key, type: c.type, name: c.name[l] || c.name.he,
      role: c.role[l] || c.role.he, phone: c.phone || null,
      phoneDisplay: c.phoneDisplay || null, email: c.email || null,
      mailSubject: c.mailSubject || null, mailBody: c.mailBody || null };
  }).filter(Boolean);
}
/* Contrôles : pour Yair, Ella et לירוי (ajouté au filtre מבחנים
   le 2026-12-27 21:38), jamais les parents. Deborah peut être
   non-admin : le rôle ne suffit pas, on exclut explicitement
   Yonathan et Deborah par nom/identifiant. L'import automatique
   des e-mails d'école reste Yair/Ella seulement (findExamChild). */
function isExamChild(u) {
  if (!u) return false;
  const names = [u.username, u.name, u.nameFr].map(normName);
  if (names.some((n) => ['yonathan','yonatan','jonathan','deborah','papa','maman'].includes(n))) return false;
  if (['יונתן','דבורה','אבא','אמא'].includes(u.nameHe) || ['יונתן','דבורה','אבא','אמא'].includes(u.name)) return false;
  return names.some((n) => ['yair','ella','liroy'].includes(n)) || ['יאיר','אלה','לירוי'].includes(u.nameHe) || ['יאיר','אלה','לירוי'].includes(u.name);
}
/* Localisation famille (יונתן 2026-12-27 19:08, élargie 19:19) :
   tout le monde voit où est tout le monde dans le cercle Papa/Maman/
   Yair/Ella, frères et sœur inclus, et chacun peut demander la
   position de n'importe quel autre membre du cercle. Pas de suivi
   permanent, pas d'historique : seule la dernière position partagée
   par chacun est gardée. לירוי et les autres membres sont hors cercle. */
const isLocationChild = (u) => !!u && (isNamedUser(u, ['yair','ella'], ['יאיר','אלה']));
const isLocationParent = (u) => !!u && !isLocationChild(u) && isParent(u);
const isLocationFamily = (u) => isLocationParent(u) || isLocationChild(u);
const canRequestLocation = (from, to) => !!from && !!to && from.id !== to.id
  && isLocationFamily(from) && isLocationFamily(to);

/* Messages serveur / notifications dans la langue du destinataire. */
const STR = {
  fr: {
    invalidRequest: 'Requête invalide.', nameUserPw: 'Nom, identifiant et mot de passe (4 caractères min.) requis.',
    usernameTaken: 'Cet identifiant est déjà pris.', badInvite: "Code d'invitation famille incorrect. Demande-le à un admin.",
    badLogin: 'Identifiant ou mot de passe incorrect.', loginFirst: 'Connecte-toi d’abord.',
    adminAddMember: 'Seuls les admins peuvent ajouter un membre.', adminRoles: 'Seuls les admins peuvent changer les rôles.',
    superAdminOnly: 'Réservé au Super admin.', birthdayInvalid: 'Vérifie le prénom et la date d’anniversaire.', birthdayDuplicate: 'Cet anniversaire existe déjà.',
    cantDemoteSelf: 'Tu ne peux pas retirer ton propre rôle admin. Demande à un autre admin.',
    memberNotFound: 'Membre introuvable.', lastAdmin: 'Impossible de retirer le dernier admin.',
    adminRemoveMember: 'Seuls les admins peuvent retirer un membre.', cantRemoveSelf: 'Tu ne peux pas te retirer toi-même.',
    taskFields: 'Titre, date et au moins un destinataire requis.', taskNotFound: 'Tâche introuvable.',
    adminDeleteTask: 'Seuls les admins peuvent supprimer une tâche.',
    cantEditTask: 'Tu ne peux modifier que tes propres tâches. Demande à un admin pour celle-ci.', cantDoneTask: 'Seuls les destinataires peuvent cocher cette tâche.',
    cantClaimTask: 'Seuls les destinataires peuvent dire « je m’en occupe ».', claimSingleTask: 'Cette tâche n’a qu’un destinataire, pas besoin de la prendre.',
    alreadyClaimed: 'Cette tâche est déjà prise par {name}.', cantReleaseClaim: 'Seul celui qui s’en occupe (ou un admin) peut la libérer.',
    adminReassignClaim: 'Seuls les admins peuvent réassigner cette tâche.', claimTitle: '🙋 HomeFlow', assignedTitle: '📌 HomeFlow',
    claimBody: (name, title) => `${title} — ${name} s’en occupe.`,
    assignedBody: (title) => `On t’a assigné : ${title}`,
    pushIncomplete: 'Abonnement push incomplet (endpoint ou clés manquants). Réessaie « Activer les notifications ».',
    notFound: 'Introuvable.', serverError: 'Erreur serveur.',
    reminderTitle: '⏰ HomeFlow',
    doneTitle: '🎉 Tâche faite, bravo !', examDoneTitle: '🏆 Tâche faite, bravo !', testTitle: '🔔 HomeFlow — test',
    testBody: 'Parfait, les notifications marchent sur cet appareil.',
    shoppingFields: 'Écris ce qui manque à la maison.', shoppingNotFound: 'Article introuvable.', shoppingQtyInvalid: 'La quantité doit être un nombre de 1 à 100.',
    shoppingAddedTitle: '🛒 HomeFlow — Courses',
    shoppingAddedBody: (name, item, store) => `${name} a ajouté : ${item} — ${store}`,
    storeNames: { carrefour: 'Carrefour', rami: 'Rami Levy', other: 'Autre magasin' },
    cantDeleteShopping: 'Seul celui qui a ajouté cet article (ou un admin) peut le supprimer.',
    examFields: 'Type, enfant, matière et jour requis.', examNotFound: 'Contrôle introuvable.',
    cantEditExam: 'Tu ne peux modifier que tes propres contrôles. Demande à un admin pour celui-ci.',
    cantAddExamForOther: 'Tu peux ajouter un contrôle seulement pour toi.',
    examForChildOnly: 'Un contrôle est pour un enfant (Yair, Ella ou Liroy), jamais pour un parent.',
    examTitle: '📝 HomeFlow — Contrôles', homeworkTitle: '📚 HomeFlow — Contrôles',
    examTypeNames: { exam: 'Contrôle', homework: 'Devoir important' },
    examReminderBody: (type, subject, name, when, days) => `${type} de ${subject} pour ${name} — ${when}${days}. Commence à réviser !`,
    examInDays: (n) => n === 0 ? ' (aujourd’hui)' : n === 1 ? ' (demain)' : ` (dans ${n} jours)`,
    adminClearShopping: 'Seuls les admins peuvent vider les articles achetés.',
    photoInvalid: 'Photo invalide ou trop lourde. Choisis une autre image.',
    cantPhoto: 'Tu ne peux changer que ta propre photo de profil.',
    locFamilyOnly: 'Seuls les parents, Ella et Yair peuvent utiliser la localisation famille.',
    locTargetOnly: 'Tu peux demander la position à un autre membre de la famille : Papa, Maman, Yair ou Ella.',
    locInvalid: 'Position invalide. Réessaie dehors ou près d’une fenêtre.',
    locTitle: '📍 HomeFlow — Localisation', locSharedTitle: '🗺️ HomeFlow — Localisation',
    locRequestBody: (name) => `${name} te demande où tu es. Ouvre HomeFlow et appuie sur « Partager ma position ».`,
    locSharedBody: (name) => `${name} a partagé sa position. Ouvre HomeFlow pour la voir sur la carte.`,
    weatherTitle: '☔ HomeFlow — Pluie aujourd’hui',
    weatherBody: () => 'Il va pleuvoir aujourd’hui à Tel Aviv. Prends un parapluie !',
    lateHomeworkTitle: '⚠️ HomeFlow — Devoir urgent pas encore fait',
    lateHomeworkBody: (name, subject, when) => `${name} n’a pas encore coché fait son devoir urgent de ${subject} pour ${when}.`,
    lateHomeworkWhen: (days) => days === 0 ? 'aujourd’hui' : 'demain',
    pickupTitle: '🎒 HomeFlow — Récupérer Liroy', pickupRepeatTitle: '🔁 HomeFlow — Récupérer Liroy',
    pickupQuestion: (title, time) => `Tu vas chercher Liroy ?\n${title} · ${time}`,
    pickupYes: '✅ Oui, je m’en occupe', pickupNo: '❌ Non, pas aujourd’hui',
    pickupMine: 'Parfait, c’est toi qui récupères Liroy.',
    pickupOther: (name) => `${name} s’en occupe, pas besoin.`,
    pickupNoted: 'Noté, merci.',
    pickupAlertTitle: '🚨 HomeFlow — Liroy à récupérer',
    pickupAlertBody: (title, time) => `Personne n’a encore dit oui pour récupérer Liroy.\n${title} · ${time}`,
    forNames: (names) => `pour ${names || 'la famille'}`,
    doneBy: (name) => `fait par ${name}`,
  },
  he: {
    invalidRequest: 'בקשה לא תקינה.', nameUserPw: 'צריך שם, שם משתמש וסיסמה (לפחות 4 תווים).',
    usernameTaken: 'שם המשתמש הזה כבר תפוס.', badInvite: 'קוד ההזמנה של המשפחה לא נכון. בקש אותו ממנהל.',
    badLogin: 'שם המשתמש או הסיסמה לא נכונים.', loginFirst: 'קודם צריך להתחבר.',
    adminAddMember: 'רק מנהלים יכולים להוסיף חבר.', adminRoles: 'רק מנהלים יכולים לשנות תפקידים.',
    superAdminOnly: 'מיועד למנהל העל בלבד.', birthdayInvalid: 'בדוק את השם ואת תאריך יום ההולדת.', birthdayDuplicate: 'יום ההולדת הזה כבר קיים.',
    cantDemoteSelf: 'אי אפשר להסיר את תפקיד המנהל של עצמך. בקש ממנהל אחר.',
    memberNotFound: 'החבר לא נמצא.', lastAdmin: 'אי אפשר להסיר את המנהל האחרון.',
    adminRemoveMember: 'רק מנהלים יכולים להסיר חבר.', cantRemoveSelf: 'אי אפשר להסיר את עצמך.',
    taskFields: 'צריך כותרת, תאריך ולפחות נמען אחד.', taskNotFound: 'המשימה לא נמצאה.',
    adminDeleteTask: 'רק מנהלים יכולים למחוק משימה.',
    cantEditTask: 'אפשר לערוך רק משימות שיצרת. בקש ממנהל לערוך את זו.', cantDoneTask: 'רק הנמענים יכולים לסמן את המשימה הזו.',
    cantClaimTask: 'רק הנמענים יכולים להגיד « אני מטפל בזה ».', claimSingleTask: 'למשימה הזו יש נמען אחד בלבד, אין צורך לקחת אותה.',
    alreadyClaimed: 'המשימה הזו כבר נלקחה על ידי {name}.', cantReleaseClaim: 'רק מי שמטפל בזה (או מנהל) יכול לשחרר אותה.',
    adminReassignClaim: 'רק מנהלים יכולים להעביר את המשימה הזו למישהו אחר.', claimTitle: '🙋 HomeFlow', assignedTitle: '📌 HomeFlow',
    claimBody: (name, title, claimer) => `${title} — ${name} ${heVerb(claimer, 'מטפל', 'מטפלת')} בזה.`,
    assignedBody: (title) => `הועבר אליך: ${title}`,
    pushIncomplete: 'המנוי להתראות לא שלם (חסר endpoint או מפתחות). נסה שוב « הפעל התראות ».',
    notFound: 'לא נמצא.', serverError: 'שגיאת שרת.',
    reminderTitle: '⏰ HomeFlow',
    doneTitle: '🎉 המשימה בוצעה, כל הכבוד!', examDoneTitle: '🏆 המשימה בוצעה, כל הכבוד!', testTitle: '🔔 HomeFlow — בדיקה',
    testBody: 'מעולה, ההתראות עובדות במכשיר הזה.',
    shoppingFields: 'כתוב מה חסר בבית.', shoppingNotFound: 'המוצר לא נמצא.', shoppingQtyInvalid: 'הכמות חייבת להיות מספר מ־1 עד 100.',
    shoppingAddedTitle: '🛒 HomeFlow — קניות',
    shoppingAddedBody: (name, item, store, actor) => `${name} ${heVerb(actor, 'הוסיף', 'הוסיפה')}: ${item} — ${store}`,
    storeNames: { carrefour: 'קרפור', rami: 'רמי לוי', other: 'חנות אחרת' },
    cantDeleteShopping: 'רק מי שהוסיף את המוצר הזה (או מנהל) יכול למחוק אותו.',
    examFields: 'צריך סוג, ילד, מקצוע ויום.', examNotFound: 'המבחן לא נמצא.',
    cantEditExam: 'אפשר לערוך רק מבחנים שיצרת. בקש ממנהל לערוך את זה.',
    cantAddExamForOther: 'אפשר להוסיף מבחן רק לעצמך.',
    examForChildOnly: 'מבחן הוא לילד (יאיר, אלה או לירוי), אף פעם לא להורה.',
    examTitle: '📝 HomeFlow — מבחנים', homeworkTitle: '📚 HomeFlow — מבחנים',
    examTypeNames: { exam: 'מבחן', homework: 'עבודת בית להגשה' },
    examReminderBody: (type, subject, name, when, days, child) => `${type} ב${subject} עבור ${name} — ${when}${days}. ${genderOf(child) === 'f' ? 'התחילי' : genderOf(child) === 'm' ? 'התחל' : 'התחל/י'} ללמוד!`,
    examInDays: (n) => n === 0 ? ' (היום)' : n === 1 ? ' (מחר)' : ` (בעוד ${n} ימים)`,
    adminClearShopping: 'רק מנהלים יכולים לרוקן את המוצרים שנקנו.',
    photoInvalid: 'תמונה לא תקינה או כבדה מדי. בחר תמונה אחרת.',
    cantPhoto: 'אפשר לשנות רק את תמונת הפרופיל שלך.',
    locFamilyOnly: 'רק ההורים, אלה ויאיר יכולים להשתמש במיקום המשפחתי.',
    locTargetOnly: 'אפשר לבקש מיקום מחבר אחר במשפחה: אבא, אמא, יאיר או אלה.',
    locInvalid: 'מיקום לא תקין. נסה שוב בחוץ או ליד חלון.',
    locTitle: '📍 HomeFlow — מיקום', locSharedTitle: '🗺️ HomeFlow — מיקום',
    locRequestBody: (name, requester, recipient) => `${name} ${heVerb(requester, 'שואל', 'שואלת')} איפה ${genderOf(recipient) === 'f' ? 'את' : genderOf(recipient) === 'm' ? 'אתה' : 'אתה/את'}. ${genderOf(recipient) === 'f' ? 'פתחי' : genderOf(recipient) === 'm' ? 'פתח' : 'פתח/י'} את HomeFlow ו${genderOf(recipient) === 'f' ? 'לחצי' : genderOf(recipient) === 'm' ? 'לחץ' : 'לחץ/י'} על « שתף את המיקום שלי ».`,
    locSharedBody: (name, actor, recipient) => `${name} ${heVerb(actor, 'שיתף', 'שיתפה')} את המיקום. ${genderOf(recipient) === 'f' ? 'פתחי' : genderOf(recipient) === 'm' ? 'פתח' : 'פתח/י'} את HomeFlow כדי לראות אותו על המפה.`,
    weatherTitle: '☔ HomeFlow — גשם היום',
    weatherBody: (recipient) => `היום צפוי גשם בתל אביב. ${genderOf(recipient) === 'f' ? 'קחי' : genderOf(recipient) === 'm' ? 'קח' : 'קח/י'} מטרייה!`,
    lateHomeworkTitle: '⚠️ HomeFlow — עבודת בית דחופה עוד לא בוצעה',
    lateHomeworkBody: (name, subject, when, child) => `${name} עוד לא ${heVerb(child, 'סימן', 'סימנה')} שבוצעה עבודת הבית הדחופה ב${subject} ל${when}.`,
    lateHomeworkWhen: (days) => days === 0 ? 'היום' : 'מחר',
    pickupTitle: '🎒 HomeFlow — לאסוף את לירוי', pickupRepeatTitle: '🔁 HomeFlow — לאסוף את לירוי',
    pickupQuestion: (title, time, recipient) => `${genderOf(recipient) === 'f' ? 'את הולכת' : genderOf(recipient) === 'm' ? 'אתה הולך' : 'אתה/את הולך/ת'} לאסוף את לירוי?\n${title} · ${time}`,
    pickupYes: (recipient) => `✅ כן, אני ${heVerb(recipient, 'מטפל', 'מטפלת')} בזה`,
    pickupNo: (recipient) => '❌ ' + (genderOf(recipient) === 'f' ? 'לא יכולה היום' : genderOf(recipient) === 'm' ? 'לא יכול היום' : 'לא יכול/ה היום'),
    pickupMine: (recipient) => `מעולה, ${genderOf(recipient) === 'f' ? 'את מטפלת' : genderOf(recipient) === 'm' ? 'אתה מטפל' : 'אתה/את מטפל/ת'} בזה.`,
    pickupOther: (name, holder) => `${name} ${heVerb(holder, 'מטפל', 'מטפלת')} בזה, לא צריך.`,
    pickupNoted: 'נרשם, תודה.',
    pickupAlertTitle: '🚨 HomeFlow — לאסוף את לירוי',
    pickupAlertBody: (title, time) => `עוד לא נמצא מי שיאסוף את לירוי.\n${title} · ${time}`,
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

/* Glossaire famille : « récupérer / aller chercher un enfant » se dit
   לאסוף en hébreu, jamais להחלים/מחלים (guérir, signalé par יונתן :
   « Recuperer Liroy du basket » -> « מחלים את לירוי מכדורסל », faux).
   On guide l'API (récupérer -> aller chercher) puis on corrige la
   sortie, côté serveur comme côté téléphone. */
function glossarySource(text, from, to) {
  if (from !== 'fr' || to !== 'he') return text;
  return String(text)
    .replace(/\br[ée]cup[ée]rer\b/gi, 'aller chercher')
    .replace(/\br[ée]cup[èe]re\b/gi, 'va chercher')
    .replace(/\bramener\b/gi, 'aller chercher');
}
function fixMilkyShopping(db) {
  for (const item of db.shopping || []) {
    const all = [item.name, item.names?.fr, item.names?.he].join(' ');
    if (/milky|מילקי|lait\s+(?:en\s+)?différentes saveurs/i.test(all)) {
      item.names = { ...(item.names || {}), fr: 'Milky différentes saveurs', he: 'מילקי בטעמים שונים' };
      item.category = 'dairy'; item.translationPending = [];
    }
  }
}
function correctTranslation(translated, source, from, to) {
  let out = String(translated || '').trim();
  if (!out) return out;
  if (from === 'fr' && to === 'he' && /r[ée]cup[ée]r|aller chercher|chercher|ramener/i.test(source || '')) {
    out = out
      .replace(/^(?:להחלים|מחלים|מחלימים|להבריא|מבריא)\s+את\s+/, 'לאסוף את ')
      .replace(/\s(?:להחלים|מחלים)\s+את\s+/, ' לאסוף את ')
      .replace(/מכדורסל/g, 'מהכדורסל')
      .replace(/מבית הספר/g, 'מבית הספר');
    if (/לירוי/.test(out) && /כדורסל/.test(out) && /^לאסוף את לירוי/.test(out)) {
      out = 'לאסוף את לירוי מהכדורסל';
    }
  }
  if (from === 'he' && to === 'fr' && /לאסוף/.test(source || '')) {
    out = out.replace(/^(?:Ramasser|Guérir|Soigner)\b/i, 'Récupérer');
  }
  /* Milky est une marque : jamais traduit par lait / חלב. */
  if (/milky|מילקי/i.test(source || '') || /מילקי/.test(out)) {
    if (to === 'fr') out = out.replace(/מילקי/g, 'Milky').replace(/\blait\b(?=\s+(?:en\s+)?différentes saveurs)/gi, 'Milky')
      .replace(/Milky\s+en différentes saveurs/gi, 'Milky différentes saveurs');
    if (to === 'he') out = out.replace(/\bMilky\b/gi, 'מילקי').replace(/בטעמים שונים/g, 'בטעמים שונים');
    if (/différentes saveurs|טעמים שונים/i.test(source || '')) out = to === 'fr' ? 'Milky différentes saveurs' : 'מילקי בטעמים שונים';
  }
  /* Glossaire école (demande יונתן : pas de mélange FR/HE à l'écran).
     En français tout en français, en hébreu tout en hébreu. */
  if (from === 'he' && to === 'fr') {
    out = out
      .replace(/שיעורי בית/g, 'devoirs')
      .replace(/מקרא/g, 'Mikra')
      .replace(/מזכירות/g, 'secrétariat')
      .replace(/אישור/g, 'autorisation')
      .replace(/שבירת שורש כף היד/g, 'fracture du poignet')
      .replace(/שורש כף היד/g, 'poignet')
      .replace(/מכבי/g, 'Maccabi')
      .replace(/מדעי המחשב|מדעי מחשב/g, 'Informatique')
      .replace(/פיזיקה/g, 'Physique')
      .replace(/כישורי שפה/g, 'Compétences de langue')
      .replace(/כישורי חיים/g, 'Compétences de vie')
      .replace(/חנ"ג|חנ״ג|חינוך גופני/g, 'Sport')
      .replace(/תיאטרון/g, 'Théâtre')
      .replace(/מפתח הלב/g, 'Miftach Halev')
      .replace(/שבילי מורשת/g, 'Patrimoine')
      .replace(/מולדת/g, 'Moledet')
      .replace(/מתמטיקה/g, 'Maths')
      .replace(/אנגלית/g, 'Anglais')
      .replace(/היסטוריה/g, 'Histoire')
      .replace(/גיאוגרפיה|גאוגרפיה/g, 'Géographie')
      .replace(/גיאומטריה|גאומטריה/g, 'Géométrie')
      .replace(/מדעים/g, 'Sciences')
      .replace(/מבחן/g, 'contrôle');
  }
  if (from === 'fr' && to === 'he' && /[\u0590-\u05FF]/.test(out)) {
    out = out
      .replace(/\bMikra\b/g, 'מקרא')
      .replace(/\bsecrétariat\b/gi, 'מזכירות')
      .replace(/\bautorisation\b/gi, 'אישור')
      .replace(/fracture du poignet/gi, 'שבירת שורש כף היד')
      .replace(/\bpoignet\b/gi, 'שורש כף היד')
      .replace(/\bMaccabi\b/g, 'מכבי')
      .replace(/\bInformatique\b/gi, 'מדעי המחשב')
      .replace(/\bPhysique\b/gi, 'פיזיקה')
      .replace(/Compétences de langue/gi, 'כישורי שפה')
      .replace(/Compétences de vie/gi, 'כישורי חיים')
      .replace(/\bSport\b/gi, 'חנ"ג')
      .replace(/\bThéâtre\b/gi, 'תיאטרון')
      .replace(/Miftach Halev/gi, 'מפתח הלב')
      .replace(/\bPatrimoine\b/gi, 'שבילי מורשת')
      .replace(/\bMoledet\b/gi, 'מולדת')
      .replace(/\bcontrôle\b/gi, 'מבחן')
      .replace(/\bdevoirs\b/gi, 'שיעורי בית');
  }
  return out;
}
async function translateViaApi(text, from, to) {
  /* Mock de test pilotable par fichier ('ok' / 'fail') pour tester
     l'échec de traduction puis sa récupération automatique. */
  if (process.env.FAMILY_TRANSLATE_MOCK_FILE) {
    try {
      const mode = fs.readFileSync(process.env.FAMILY_TRANSLATE_MOCK_FILE, 'utf8').trim();
      return mode === 'fail' ? null : `[${to}] ${text}`;
    } catch (_) { return `[${to}] ${text}`; }
  }
  if (process.env.FAMILY_TRANSLATE_MOCK === 'fail') return null;
  if (process.env.FAMILY_TRANSLATE_MOCK === '1') return `[${to}] ${text}`;
  const q = encodeURIComponent(glossarySource(text, from, to).slice(0, 450));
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
/* Renvoie {text, ok}. ok=false = API en échec/quota : le texte original
   sert de repli temporaire, mais la traduction reste « en attente » et
   sera réessayée, au lieu de rester en français pour toujours chez un
   destinataire hébreu (bug signalé par יונתן le 2026-12-26). */
async function translateTextDetailed(text, from, to) {
  if (!text || from === to) return { text, ok: true };
  const key = `${from}|${to}|${text}`;
  if (db.translations[key]) {
    const fixed = correctTranslation(db.translations[key], text, from, to);
    if (fixed !== db.translations[key]) { db.translations[key] = fixed; await saveDb(); }
    return { text: fixed, ok: true };
  }
  const raw = await translateViaApi(text, from, to);
  const out = raw ? correctTranslation(raw, text, from, to) : null;
  if (out) { db.translations[key] = out; await saveDb(); return { text: out, ok: true }; }
  console.log(`[translation] échec ${from}->${to} pour « ${String(text).slice(0, 60)} » : repli original, réessai automatique prévu.`);
  return { text, ok: false };
}
async function localizedTitles(title, authorLang) {
  const sourceLang = detectTextLang(title, authorLang);
  const [fr, he] = await Promise.all([
    translateTextDetailed(title, sourceLang, 'fr'),
    translateTextDetailed(title, sourceLang, 'he'),
  ]);
  const pending = [];
  if (!fr.ok) pending.push('fr');
  if (!he.ok) pending.push('he');
  return {
    titles: { fr: fr.text, he: he.text },
    pending,
    status: { fr: fr.ok ? 'ok' : 'failed', he: he.ok ? 'ok' : 'failed' },
  };
}
/* Réessaie les traductions en attente d'une tâche. Appelé avant l'envoi
   d'un rappel (force) et en arrière-plan avec délai entre tentatives. */
async function ensureTaskTranslations(task, { force = false, minIntervalMs = 5 * 60000 } = {}) {
  const pending = Array.isArray(task.translationPending) ? task.translationPending : [];
  if (!pending.length) return false;
  const now = Date.now();
  if (!force && task.translationLastAttemptAt && now - task.translationLastAttemptAt < minIntervalMs) return false;
  task.translationLastAttemptAt = now;
  task.titles = task.titles || { fr: task.title, he: task.title };
  task.translationStatus = task.translationStatus || {};
  const stillPending = [];
  let changed = false;
  for (const lang of pending) {
    if (task.manualTitles?.[lang]) continue; // correction manuelle admin : jamais écrasée
    const result = await translateTextDetailed(task.title, detectTextLang(task.title, task.titleLang || 'fr'), lang);
    if (result.ok) {
      task.titles[lang] = result.text;
      task.translationStatus[lang] = 'ok';
      changed = true;
      console.log(`[translation] récupérée ${task.titleLang || 'fr'}->${lang} pour tâche ${task.id} : « ${result.text.slice(0, 60)} »`);
    } else {
      task.translationStatus[lang] = 'failed';
      stillPending.push(lang);
    }
  }
  task.translationPending = stillPending.filter((l) => !task.manualTitles?.[l]);
  return changed;
}
function taskForUser(task, lang) {
  const titles = task.titles || { fr: task.title, he: task.title };
  return {
    ...task,
    location: normalizeTaskLocation(task.location),
    title: titles[normLang(lang)] || task.title,
    titleOriginal: task.title,
    titleLang: task.titleLang || 'fr',
    titles,
  };
}

/* ---------------- Liste de courses ----------------
   Onglet Courses pour tout le monde : chacun ajoute ce qui manque,
   יונתן vérifie au magasin. Listes séparées Carrefour / Rami Levy /
   Autre. NOUVEL ordre Rami Levy demandé par יונתן le 2026-12-27
   17:17 IST (remplace l'ancien boissons d'abord) : fruits et
   légumes, pain, conserves et sauces (sauce tomate, ketchup,
   mayonnaise...), sec (riz, huile, vinaigre, gâteau, pâtes,
   couscous...), congelé, viande et charcuterie, fromage / lait /
   yaourts, et les œufs TOUT À LA FIN. Boissons, snacks, maison et
   autre (non cités) passent entre le sec et le congelé, pour que
   les œufs restent vraiment derniers. Cet ordre ne vaut QUE pour
   Rami Levy : Carrefour et Autre gardent l'ancien ordre/rayons. */
const SHOP_STORES = ['carrefour', 'rami', 'other'];
const SHOP_CATEGORIES = ['drinks', 'produce', 'snacks', 'dry', 'meat', 'household', 'other', 'dairy'];
const RAMI_CATEGORIES = ['produce', 'bread', 'canned', 'dry', 'drinks', 'snacks', 'household', 'other', 'frozen', 'meat', 'dairy', 'eggs'];
const SHOP_KEYWORDS = [
  ['dairy', /milky|מילקי|lait|fromage|cottage|yaourt|yogourt|beurre|crème|creme|גבינה|חלב|קוטג|יוגורט|חמאה|שמנת/],
  ['drinks', /coca|cola|eau|jus|soda|savane|boisson|café|cafe|thé|the\b|vin|bière|biere|מים|מיץ|קולה|קפה|תה|יין|בירה|שתייה|משקה/],
  ['produce', /pomme|banane|orange|clémentine|clementine|fraise|tomate|concombre|poivron|oignon|pomme de terre|patate|carotte|salade|menthe|citron|avocat|raisin|poire|pêche|peche|melon|pastèque|pasteque|תפוח|בננה|תפוז|קלמנטינה|תות|עגבני|מלפפון|פלפל|בצל|תפוח אדמה|גזר|חסה|נענע|לימון|אבוקדו|ענב|אגס|אפרסק|מלון|אבטיח|ירק|פרי|פירות/],
  ['snacks', /chips|cacahu|peanut|noix|amande|biscuit|gâteau|gateau|chocolat|bonbon|popcorn|apéro|apero|חטיף|בוטנ|אגוז|שקד|עוגי|עוגה|שוקולד|ממתק|פופקורן|במבה|ביסלי/],
  ['meat', /poulet|viande|boeuf|bœuf|steak|escalope|חזה עוף|עוף|בשר|סטייק|שניצל|הודו/],
  ['dry', /thon|pâte|pate|riz|couscous|semoule|boulgour|quinoa|lentille|pois chiche|haricot|farine|sucre|sel|huile|conserve|céréale|cereale|pain|baguette|טונה|פסטה|אורז|קוסקוס|סולת|בורגול|קינואה|עדשים|חומוס|שעועית|קמח|סוכר|מלח|שמן|שימורים|דגני|לחם|בגט|שום/],
  ['household', /papier|savon|lessive|détergent|detergent|shampoing|dentifrice|sac poubelle|נייר|סבון|כביסה|שמפו|משחת שיניים|שקיות אשפה|ניקוי/],
];
function shopCategory(name, requested) {
  if (SHOP_CATEGORIES.includes(requested)) return requested;
  const n = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const raw = String(name || '').toLowerCase();
  for (const [cat, re] of SHOP_KEYWORDS) if (re.test(n) || re.test(raw)) return cat;
  return 'other';
}
/* Rayon Rami Levy de chaque produit du catalogue (340 produits,
   classés un par un par blocs du catalogue + exceptions nommées).
   Le catalogue est groupé : 0-60 fruits/légumes, 61-90 frais,
   91-114 viande/poisson, 115-191 sec/conserves/pain, 192-205
   boissons, 206-223 snacks, 224-235 congelé, 236-299 maison/
   hygiène/bébé/animaux, 300-339 ajouts. Les exceptions ci-dessous
   priment sur les blocs (glace = congelé, œufs = derniers, thon =
   conserve, tahini/ketchup/mayo = sauces, gâteau = sec...). */
const RAMI_CATALOG_EXCEPTIONS = {
  glace: 'frozen', 'œufs': 'eggs', tahini: 'canned', thon: 'canned',
  harissa: 'canned', 'sardines en boîte': 'canned', maquereau: 'canned',
  'anchois en boîte': 'canned', salsa: 'canned', 'olives vertes': 'canned',
  'olives noires': 'canned', cornichons: 'canned', 'câpres': 'canned',
  'lait concentré': 'canned', 'crème de coco': 'canned', 'lait de coco': 'canned',
  pancakes: 'frozen', gaufres: 'frozen', guacamole: 'dairy',
};
function ramiCategoryForCatalogEntry(entry) {
  if (!entry) return null;
  if (entry[3]) return entry[3];
  if (RAMI_CATALOG_EXCEPTIONS[entry[0]]) return RAMI_CATALOG_EXCEPTIONS[entry[0]];
  const i = PRODUCT_CATALOG.indexOf(entry);
  if (i < 0) return null;
  if (i <= 60) return 'produce';
  if (i <= 90) return 'dairy';
  if (i <= 114) return 'meat';
  if (i <= 140) return 'dry';
  if (i <= 145) return 'canned';
  if (i <= 174) return 'dry';
  if (i <= 179) return 'canned';
  if (i <= 188) return 'bread';
  if (i <= 191) return 'dry';
  if (i <= 205) return 'drinks';
  if (i <= 223) return 'snacks';
  if (i <= 235) return 'frozen';
  if (i <= 299) return 'household';
  if (i <= 311) return 'produce';
  if (i === 314 || i === 315) return 'meat';
  if (i <= 318) return 'dairy';
  return 'dry';
}
/* Hors catalogue : mots-clés FR/HE, dans un ordre qui évite les faux
   amis (lait démaquillant = maison, sauce tomate = conserve,
   poisson pané = congelé, pain hamburger = pain, gâteau = sec). */
const RAMI_KEYWORDS = [
  ['eggs', /œuf|oeuf|ביצ/],
  ['frozen', /surgel|congel|קפוא|גלידה|glace/],
  ['household', /demaquillant|creme solaire|creme visage|creme hydratante|creme pour les mains|lait infantile|couche|papier|savon|lessive|shampoing|dentifrice|maquillage|mascara|coton|lingette|nettoyant|javel|desinfectant|eponge|rasoir|tampon|serviette hygienique|protege-slip|croquette|litiere|pile|ampoule|bougie|allumette|briquet|נייר|סבון|כביסה|שמפו|משחת שיניים|איפור|מסקרה|צמר גפן|מגבונ|חיתול|ניקוי|אקונומיקה|ספוג|חיתולים|תמל|אוכל לכלב|אוכל לחתול|חול חתולים|סוללות|נורות|נרות|גפרורים|מצית/],
  ['bread', /pain|baguette|pita|tortilla|croissant|brioche|לחם|בגט|פיתה|טורטיה|קרואסון|בריוש/],
  ['canned', /conserve|en boite|sauce|ketchup|mayonnaise|moutarde|tahini|salsa|concentr|concass|שימורים|רוטב|קטשופ|מיונז|חרדל|טחינה|רסק/],
  ['drinks', /coca|cola|jus|soda|boisson|limonade|קולה|מיץ|שתייה|משקה/],
  ['dry', /huile|vinaigre|gateau|biscuit|cracker|riz|pate|couscous|semoule|boulgour|quinoa|lentille|pois chiche|haricot|farine|sucre|sel|cereale|cafe|the\b|tisane|cacao|miel|confiture|nutella|chocolat|שמן|חומץ|עוגה|עוגי|קרקר|אורז|פסטה|קוסקוס|סולת|בורגול|קינואה|עדשים|שעועית|קמח|סוכר|מלח|דגני|קפה|תה|קקאו|דבש|ריבה|נוטלה|שוקולד/],
  ['canned', /thon|sardine|anchois|maquereau|olive|cornichon|capre|טונה|סרדינ|אנשובי|מקרל|זית|מלפפונים חמוצים|צלפים/],
  ['produce', /pomme|banane|orange|clementine|fraise|tomate|concombre|poivron|oignon|patate|carotte|salade|menthe|citron|avocat|raisin|poire|peche|melon|pasteque|fenouil|legume|fruit|תפוח|בננה|תפוז|קלמנטינה|תות|עגבני|מלפפון|פלפל|בצל|גזר|חסה|נענע|לימון|אבוקדו|ענב|אגס|אפרסק|מלון|אבטיח|שומר|ירק|פרי|פירות/],
  ['meat', /poulet|viande|boeuf|steak|escalope|dinde|agneau|sauciss|saucisson|salami|pastrami|jambon|poisson|saumon|dorade|crevette|calamar|charcuterie|עוף|בשר|סטייק|שניצל|הודו|כבש|נקניק|סלמי|פסטרמה|שינקן|דג|סלמון|דניס|שרימפס|קלמרי/],
  ['dairy', /milky|lait|fromage|cottage|yaourt|yogourt|beurre|creme|houmous|labneh|tofu|מילקי|גבינה|חלב|קוטג|יוגורט|חמאה|שמנת|חומוס|לאבנה|טופו/],
  ['drinks', /coca|cola|eau|jus|soda|boisson|vin|biere|limonade|sirop|מים|מיץ|קולה|יין|בירה|שתייה|משקה/],
  ['dry', /epice|poivre|paprika|curcuma|cumin|תבלין|פלפל שחור|פפריקה|כורכום|כמון/],
  ['snacks', /chips|cacahu|peanut|noix|amande|bonbon|popcorn|apero|bamba|bissli|חטיף|בוטנ|אגוז|שקד|ממתק|פופקורן|במבה|ביסלי/],
];
function ramiCategoryForItem(item) {
  if (item && RAMI_CATEGORIES.includes(item.ramiCategory)) return item.ramiCategory;
  /* Modificateurs forts avant le catalogue : « sauce tomate » est
     une conserve/sauce, pas un légume ; « poulet surgelé » est au
     congelé ; « pain au chocolat » au pain. */
  const rawText = [item?.name, item?.names?.fr, item?.names?.he].filter(Boolean).join(' ').toLowerCase();
  const normText = rawText.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/surgel|congel|קפוא/.test(normText) || /קפוא/.test(rawText)) return 'frozen';
  if (/conserve|en boite|sauce|ketchup|mayonnaise|שימורים|רוטב|קטשופ|מיונז/.test(normText) || /שימורים|רוטב|קטשופ|מיונז/.test(rawText)) return 'canned';
  if (/\bpain\b|baguette|לחם|בגט/.test(normText) || /לחם|בגט/.test(rawText)) return 'bread';
  const entry = catalogProduct(item || {});
  const fromCatalog = ramiCategoryForCatalogEntry(entry);
  if (fromCatalog) return fromCatalog;
  const text = [item?.name, item?.names?.fr, item?.names?.he].filter(Boolean).join(' ');
  const n = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const raw = text.toLowerCase();
  for (const [cat, re] of RAMI_KEYWORDS) if (re.test(n) || re.test(raw)) return cat;
  return 'other';
}
/* Rayon effectif d'un article selon son magasin : Rami Levy suit le
   nouvel ordre de יונתן, les autres magasins l'ancien. */
function shopEffectiveCategory(item) {
  return item?.store === 'rami' ? ramiCategoryForItem(item) : (item?.category || 'other');
}
function shopCategoryRank(item) {
  const order = item?.store === 'rami' ? RAMI_CATEGORIES : SHOP_CATEGORIES;
  const rank = order.indexOf(shopEffectiveCategory(item));
  return rank < 0 ? order.length : rank;
}
/* Choix manuel de rayon (formulaire) : accepte les rayons Rami
   (pain/conserves/congelé/œufs) et les traduit en rayon historique
   pour Carrefour/Autre, sans changer leur ordre. */
const RAMI_TO_LEGACY_CATEGORY = { bread: 'dry', canned: 'dry', frozen: 'other', eggs: 'dairy' };
function requestedShopCategories(requested, item) {
  if (RAMI_CATEGORIES.includes(requested)) {
    return { category: RAMI_TO_LEGACY_CATEGORY[requested] || requested, ramiCategory: requested };
  }
  if (SHOP_CATEGORIES.includes(requested)) return { category: requested, ramiCategory: requested };
  return { category: shopCategory(item?.name, requested), ramiCategory: ramiCategoryForItem(item || {}) };
}
/* Photos produits (יונתן 2026-12-26 22:40, maquette petites vignettes
   validée ; 22:44 fond blanc TOUJOURS, fraises catastrophiques remplacées ;
   22:48 pain hamburger doré au sésame bien visible, pas blanc sur blanc) :
   uniquement des packshots / photos sur fond blanc, affichés en
   object-fit:contain sur fond blanc. On ne stocke JAMAIS l'image en base, seulement une petite
   URL https. Dictionnaire produits connus d'abord (dont les 5 articles
   actuels), puis recherche sûre Open Food Facts (domaine d'images en
   liste blanche, correspondance de nom exigée), cache borné d'URL,
   repli sans photo si rien de fiable.
   Produits vendus en Israël UNIQUEMENT (יונתן, 2026-12-27 17:26 :
   le couscous venait d'un site français). Recherche automatique :
   candidat accepté seulement si vendu en Israël (countries_tags
   en:israel ou code-barres 729 israélien), sinon rejeté même si le
   nom correspond ; mieux vaut pas de photo qu'un produit étranger.
   Les anciennes photos étrangères déjà en liste sont effacées et
   recherchées à nouveau (backfillShoppingPhotos). */
const PRODUCT_PHOTO_DICT = [
  /* Nutella + cotons-tiges (יונתן, 2026-12-26 23:41) : photos
     garanties fond blanc vérifiées visuellement. « coton tige » au
     singulier retombait avant sur « coton » et recevait une photo
     Mocca fausse ; Nutella, absent du catalogue, n'avait aucune photo. */
  [/nutella|נוטלה/, 'https://bf1af2.akinoncloudcdn.com/products/2026/04/29/66533/7298973e-ce5c-465d-b6d4-75eb2734883f_size1080x1319_cropCenter.jpg'],
  [/מקלוני\s*אוזניים|מקלון\s*אוזניים|cotons?[-\s]*tiges?|cotton\s*(swabs|buds)/, 'https://bf1af2.akinoncloudcdn.com/products/2024/12/26/59440/a11ada68-fb0b-4e52-9efb-4d994208b2c0_size1200x1124_cropCenter.jpg'],
  [/קוסקוס|couscous/, 'https://m.pricez.co.il/ProductPictures/7290002040064.jpg'],
  [/לחם\s*(ה)?מבורגר|hamburger\s*bun|pain\s*(à|a)?\s*hamburger|burger\s*bun/, 'https://m.pricez.co.il/ProductPictures/7290017947921.jpg'],
  [/milky|מילקי/, 'https://d25t2285lxl5rf.cloudfront.net/images/dishes/a435e12d-08c9-40af-91a6-ea07bf9cf8c5.jpg'],
  [/קוטג|cottage/, 'https://m.pricez.co.il/ProductPictures/7290004127077.jpg'],
  [/בננה|banane|banana/, 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1c/Bananas_white_background.jpg/960px-Bananas_white_background.jpg'],
  [/תותים|תות|fraise|strawberr/, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Three_Strawberries_on_White.jpg/120px-Three_Strawberries_on_White.jpg?utm_source=commons.wikimedia.org&utm_campaign=gallery&utm_content=thumbnail'],
  /* Fond blanc vérifié par mesure des bords (יונתן, 2026-12-26 23:46 :
     le ketchup cherché automatiquement avait un fond rivière/table
     carré et moche, même histoire que les fraises). Ces packshots
     courants sont garantis fond blanc ; toute photo cherchée
     automatiquement est en plus vérifiée pixel par pixel avant
     affichage (voir isWhiteBackgroundPhoto), sinon rejetée. */
  [/מיונז|mayonnaise/, 'https://images.openfoodfacts.org/images/products/729/011/460/0941/front_en.15.400.jpg'],
  [/קולה|\bcoca\b|\bcola\b/, 'https://images.openfoodfacts.org/images/products/729/000/028/4316/front_he.16.400.jpg'],
  [/טחינה|tahini/, 'https://images.openfoodfacts.org/images/products/729/607/353/0381/front_he.3.400.jpg'],
  [/ציפס(?!\s*קפוא)|(?<!tortillas )\bchips\b/, 'https://m.pricez.co.il/ProductPictures/7290008753111.jpg'],
  /* Cahier école (יונתן, 2026-12-29) : חוברת חצי חלקה A4 ajoutée
     sans photo. מחברת חכמה A4 חצי/חצי vendue en Israël
     (toysandpop.co.il), fond blanc vérifié pixel par pixel
     (100 % bords blancs, 4 coins blancs). */
  [/חוברת|מחברת|\bcahier\b|notebook/, 'https://cdn.cashcow.co.il/images/5e1b229a-256d-4ee7-aae9-d8c8f0e32dec.png'],
];
/* Basiques garantis fond blanc, par entrée catalogue exacte (יונתן
   2026-12-27 17:03 : le lait ajouté n'avait pas de photo). Cause :
   lait n'était pas dans le dictionnaire garanti, et les photos
   Open Food Facts du lait israélien sont recadrées plein cadre
   (0 % de blanc sur les bords mesuré) -> rejetées par la règle fond
   blanc du 2026-12-26 23:46, puis cache négatif 1 h. Packshot
   israélien fond blanc vérifié pixel par pixel (100 % bords blancs).
   Par catalogue, pas par regex : « chocolat au lait », « lait
   démaquillant », « lait de soja » ne reçoivent pas la brique de lait. */
const PRODUCT_PHOTO_BY_CATALOG = {
  lait: 'https://m.pricez.co.il/ProductPictures/7290004131074.jpg',
  'lait écrémé': 'https://m.pricez.co.il/ProductPictures/7290000042435.jpg',
  /* Audit basiques similaires (2026-12-27) : œufs/concombre/pâtes/
     huile sans aucun candidat fond blanc, et faux matches génériques
     (beurre -> beurre de cacahuète, tomate -> ketchup, riz -> Rice
     Krispies, café -> boisson café au lait). Packshots corrects
     fond blanc vérifiés pixel par pixel (81-100 % bords blancs). */
  'œufs': 'https://m.pricez.co.il/ProductPictures/7290000604022.jpg',
  pain: 'https://m.pricez.co.il/ProductPictures/7290000379104.jpg',
  fromage: 'https://m.pricez.co.il/ProductPictures/7290102394821.jpg',
  /* גבינה לבנה ajoutée par Ella sans photo (יונתן, 2026-12-29) :
     גבינה לבנה תנובה 5% 250 גרם vendue en Israël (code-barres
     7290000048185), fond blanc vérifié pixel par pixel
     (100 % bords blancs, 4 coins blancs). Par catalogue exact :
     « fromage » générique garde son packshot, « fromage blanc »
     reçoit le pot גבינה לבנה, FR = HE. */
  'fromage blanc': 'https://m.pricez.co.il/ProductPictures/7290000048185.jpg',
  yaourt: 'https://m.pricez.co.il/ProductPictures/7290110558284.jpg',
  beurre: 'https://m.pricez.co.il/ProductPictures/7290116932033.jpg',
  tomate: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/960px-Tomato_je.jpg',
  concombre: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Cucumber_from_Denmark.jpg/1280px-Cucumber_from_Denmark.jpg',
  'pâtes': 'https://m.pricez.co.il/ProductPictures/7290000060781.jpg',
  riz: 'https://m.pricez.co.il/ProductPictures/7290003643004.jpg',
  thon: 'https://m.pricez.co.il/ProductPictures/7290017617824.jpg',
  eau: 'https://m.pricez.co.il/ProductPictures/7290110115777.jpg',
  'café': 'https://m.pricez.co.il/ProductPictures/7290000176420.jpg',
  sucre: 'https://m.pricez.co.il/ProductPictures/7290003643387.jpg',
  huile: 'https://m.pricez.co.il/ProductPictures/7290005437632.jpg',
  miel: 'https://m.pricez.co.il/ProductPictures/7290002130581.jpg',
  sel: 'https://m.pricez.co.il/ProductPictures/7290000523804.jpg',
  /* Ketchup disparu (יונתן 2026-12-27 17:35) : la garantie
     étrangère 871 avait été retirée sans remplacement israélien,
     et les photos Open Food Facts des ketchups israéliens sont
     recadrées plein cadre (0 % blanc) -> rejetées. Packshots
     israéliens fond blanc vérifiés pixel par pixel (97-100 %
     bords blancs) + visuellement, restaurés pour les garanties
     retirées : ketchup Osem, confiture, papier toilette Lily,
     essuie-tout Sano, shampoing ecoLove, gel douche Crema,
     démaquillant Garnier étiquette hébreu vendu en Israël,
     crème solaire Dr Fischer Ultrasol. Lessive, disques de
     coton, mascara, rouge à lèvres : aucun packshot israélien
     fond blanc vérifié trouvé, recherche Israël uniquement
     seulement, pas de photo étrangère. */
  ketchup: 'https://m.pricez.co.il/ProductPictures/7290000072623.jpg',
  confiture: 'https://m.pricez.co.il/ProductPictures/7290019926320.jpg',
  'papier toilette': 'https://m.pricez.co.il/ProductPictures/7290000187938.jpg',
  'essuie-tout': 'https://m.pricez.co.il/ProductPictures/7290004731816.jpg',
  shampoing: 'https://m.pricez.co.il/ProductPictures/7290015284189.jpg',
  'gel douche': 'https://m.pricez.co.il/ProductPictures/7290108358087.jpg',
  'démaquillant': 'https://m.pricez.co.il/ProductPictures/3600541029323.jpg',
  'crème solaire': 'https://m.pricez.co.il/ProductPictures/7290015848862.jpg',
  /* Pesto encore sans photo (יונתן, 2026-12-30 21:59) : il n'était
     même pas au catalogue, donc ni nom FR/HE normalisé, ni photo
     garantie, et la recherche auto ne trouvait aucun candidat
     israélien fond blanc. Pot de pesto vendu chez Rami Levy en
     Israël (code-barres 7290002862468), fond blanc vérifié pixel
     par pixel (100 % bords blancs, 4 coins blancs). Par catalogue
     exact : pesto = פסטו, FR = HE, backfill de l'article déjà en
     liste. */
  pesto: 'https://img.rami-levy.co.il/product/7290002862468/large.jpg',
};
const PRODUCT_SEARCH_TERMS = [
  [/חלב|\blait\b|\bmilk\b/, 'milk'], [/ביצים|oeufs|œufs|\beggs?\b/, 'eggs'],
  [/גבינה|fromage|cheese/, 'cheese'], [/יוגורט|yaourt|yogourt|yogurt/, 'yogurt'],
  [/חמאה|beurre|butter/, 'butter'], [/לחם|\bpain\b|bread/, 'bread'],
  [/עגבני|tomate|tomato/, 'tomato'], [/מלפפון|concombre|cucumber/, 'cucumber'],
  [/תפוח אדמה|pomme de terre|patate|potato/, 'potato'],
  [/תפוח|\bpomme\b|apple/, 'apple'], [/תפוז|orange/, 'orange'],
  [/בצל|oignon|onion/, 'onion'], [/גזר|carotte|carrot/, 'carrot'],
  [/פסטה|pates|pasta/, 'pasta'], [/אורז|\briz\b|rice/, 'rice'],
  [/טונה|\bthon\b|tuna/, 'tuna'], [/קולה|\bcoca\b|\bcola\b/, 'coca cola'],
  [/שוקולד|chocolat|chocolate/, 'chocolate'], [/עוף|poulet|chicken/, 'chicken'],
  [/מים|\beau\b|water/, 'mineral water'], [/מיץ|\bjus\b|juice/, 'juice'],
  [/קפה|cafe|coffee/, 'coffee'], [/סוכר|sucre|sugar/, 'sugar'],
  [/קמח|farine|flour/, 'flour'], [/שמן|huile|\boil\b/, 'oil'],
  [/קוסקוס|couscous/, ['קוסקוס', 'couscous']],
  [/פתיתים|ptitim/, ['פתיתים', 'ptitim']],
  [/סולת|semoule|semolina/, ['סולת', 'semoule']],
  [/בורגול|boulgour|bulgur/, ['בורגול', 'boulgour']],
  [/קינואה|quinoa/, ['קינואה', 'quinoa']],
  [/עדשים|lentille|lentil/, ['עדשים', 'lentilles']],
  [/חומוס|pois chiche|chickpea/, ['חומוס', 'pois chiches']],
  [/שעועית|haricot|beans/, ['שעועית', 'haricots']],
  [/במבה|bamba/, ['במבה', 'bamba']], [/ביסלי|bissli/, ['ביסלי', 'bissli']],
];
function normalizeProductName(text) {
  return String(text || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[׳'’`"]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function productNamesText(item) {
  return normalizeProductName([item?.name, item?.names?.fr, item?.names?.he].filter(Boolean).join(' '));
}
/* Catalogue supermarché FR/HE (יונתן 23:37 : 300-500 produits, ses courses,
   pâtes/tomate/concombre/fenouil, coton et maquillage de sa femme...) :
   340 produits avec nom français, hébreu et terme de recherche.
   La photo est cherchée automatiquement (packshot fond blanc du
   dictionnaire direct quand connu, sinon Open Food Facts, affichage
   contain sur fond blanc), seule l'URL est stockée. */
const PRODUCT_CATALOG = [["banane","בננה","banana"],["fraise","תות","strawberry"],["pomme","תפוח","apple"],["poire","אגס","pear"],["orange","תפוז","orange"],["citron","לימון","lemon"],["clémentine","קלמנטינה","clementine"],["pamplemousse","אשכולית","grapefruit"],["raisin","ענבים","grapes"],["pastèque","אבטיח","watermelon"],["melon","מלון","melon"],["pêche","אפרסק","peach"],["abricot","משמש","apricot"],["prune","שזיף","plum"],["cerise","דובדבן","cherry"],["kiwi","קיווי","kiwi"],["mangue","מנגו","mango"],["ananas","אננס","pineapple"],["avocat","אבוקדו","avocado"],["grenade","רימון","pomegranate"],["figue","תאנה","fig"],["datte","תמר","dates"],["tomate","עגבניה","tomato"],["tomate cerise","עגבניות שרי","cherry tomato"],["concombre","מלפפון","cucumber"],["poivron","פלפל","bell pepper"],["poivron rouge","פלפל אדום","red pepper"],["oignon","בצל","onion"],["oignon rouge","בצל סגול","red onion"],["ail","שום","garlic"],["pomme de terre","תפוח אדמה","potato"],["patate douce","בטטה","sweet potato"],["carotte","גזר","carrot"],["courgette","קישוא","zucchini"],["aubergine","חציל","eggplant"],["fenouil","שומר","fennel"],["céleri","סלרי","celery"],["poireau","כרישה","leek"],["chou","כרוב","cabbage"],["chou-fleur","כרובית","cauliflower"],["brocoli","ברוקולי","broccoli"],["laitue","חסה","lettuce"],["salade","סלט","salad"],["épinards","תרד","spinach"],["persil","פטרוזיליה","parsley"],["coriandre","כוסברה","coriander"],["menthe","נענע","mint"],["basilic","בזיליקום","basil"],["aneth","שמיר","dill"],["champignon","פטריות","mushroom"],["maïs","תירס","corn"],["petits pois","אפונה","peas"],["haricots verts","שעועית ירוקה","green beans"],["betterave","סלק","beetroot"],["radis","צנון","radish"],["navet","לפת","turnip"],["courge","דלעת","pumpkin"],["potiron","דלעת","pumpkin"],["gingembre","גינגר","ginger"],["piment","פלפל חריף","chili pepper"],["olive","זיתים","olives"],["lait","חלב","milk"],["lait écrémé","חלב דל שומן","skim milk"],["yaourt","יוגורט","yogurt"],["yaourt grec","יוגורט יווני","greek yogurt"],["fromage","גבינה","cheese"],["fromage blanc","גבינה לבנה","white cheese"],["cottage","קוטג","cottage cheese"],["mozzarella","מוצרלה","mozzarella"],["parmesan","פרמזן","parmesan"],["emmental","אמנטל","emmental"],["gouda","גאודה","gouda"],["feta","פטה","feta"],["chèvre","גבינת עיזים","goat cheese"],["beurre","חמאה","butter"],["crème fraîche","שמנת חמוצה","sour cream"],["crème liquide","שמנת מתוקה","cream"],["milky","מילקי","milky"],["danette","דניאלה","chocolate pudding"],["pudding","פודינג","pudding"],["glace","גלידה","ice cream"],["œufs","ביצים","eggs"],["houmous","חומוס","hummus"],["tahini","טחינה","tahini"],["labneh","לאבנה","labneh"],["ricotta","ריקוטה","ricotta"],["mascarpone","מסקרפונה","mascarpone"],["margarine","מרגרינה","margarine"],["lait de soja","חלב סויה","soy milk"],["lait d'avoine","חלב שיבולת שועל","oat milk"],["tofu","טופו","tofu"],["poulet","עוף","chicken"],["blanc de poulet","חזה עוף","chicken breast"],["cuisses de poulet","כרעיים","chicken thighs"],["ailes de poulet","כנפיים","chicken wings"],["dinde","הודו","turkey"],["escalope","שניצל","schnitzel"],["viande hachée","בשר טחון","ground beef"],["bœuf","בשר בקר","beef"],["steak","סטייק","steak"],["agneau","כבש","lamb"],["saucisses","נקניקיות","sausages"],["saucisson","סלמי","salami"],["pastrami","פסטרמה","pastrami"],["jambon","שינקן","ham"],["poisson","דג","fish"],["saumon","סלמון","salmon"],["thon","טונה","canned tuna"],["thon frais","טונה טריה","fresh tuna"],["dorade","דניס","sea bream"],["bar","לברק","sea bass"],["sardines","סרדינים","sardines"],["anchois","אנשובי","anchovies"],["crevettes","שרימפס","shrimp"],["calamar","קלמרי","squid"],["couscous","קוסקוס","couscous"],["ptitim","פתיתים","ptitim"],["pâtes","פסטה","pasta"],["spaghetti","ספגטי","spaghetti"],["penne","פנה","penne"],["macaroni","מקרוני","macaroni"],["nouilles","אטריות","noodles"],["riz","אורז","rice"],["riz basmati","אורז בסמטי","basmati rice"],["riz complet","אורז מלא","brown rice"],["semoule","סולת","semolina"],["boulgour","בורגול","bulgur"],["quinoa","קינואה","quinoa"],["lentilles","עדשים","lentils"],["pois chiches","חומוס","chickpeas"],["haricots blancs","שעועית לבנה","white beans"],["haricots rouges","שעועית אדומה","red beans"],["farine","קמח","flour"],["sucre","סוכר","sugar"],["sucre roux","סוכר חום","brown sugar"],["sel","מלח","salt"],["huile","שמן","oil"],["huile d'olive","שמן זית","olive oil"],["huile de tournesol","שמן חמניות","sunflower oil"],["huile de canola","שמן קנולה","canola oil"],["vinaigre","חומץ","vinegar"],["thon en boîte","טונה בשימורים","canned tuna"],["maïs en boîte","תירס בשימורים","canned corn"],["tomates concassées","עגבניות מרוסקות","crushed tomatoes"],["concentré de tomate","רסק עגבניות","tomato paste"],["pois chiches en boîte","חומוס בשימורים","canned chickpeas"],["céréales","דגני בוקר","cereal"],["corn flakes","קורנפלקס","corn flakes"],["avoine","שיבולת שועל","oats"],["muesli","מוזלי","muesli"],["granola","גרנולה","granola"],["miel","דבש","honey"],["confiture","ריבה","jam"],["pâte à tartiner","ממרח שוקולד","chocolate spread"],["nutella","נוטלה","nutella"],["beurre de cacahuète","חמאת בוטנים","peanut butter"],["café","קפה","coffee"],["café soluble","קפה נמס","instant coffee"],["thé","תה","tea"],["tisane","תה צמחים","herbal tea"],["cacao","קקאו","cocoa"],["levure","שמרים","yeast"],["levure chimique","אבקת אפיה","baking powder"],["vanille","וניל","vanilla"],["cannelle","קינמון","cinnamon"],["paprika","פפריקה","paprika"],["curcuma","כורכום","turmeric"],["cumin","כמון","cumin"],["poivre noir","פלפל שחור","black pepper"],["origan","אורגנו","oregano"],["thym","טימין","thyme"],["romarin","רוזמרין","rosemary"],["laurier","עלי דפנה","bay leaves"],["curry","קארי","curry"],["harissa","אריסה","harissa"],["ketchup","קטשופ","ketchup"],["mayonnaise","מיונז","mayonnaise"],["moutarde","חרדל","mustard"],["sauce soja","רוטב סויה","soy sauce"],["sauce piquante","רוטב חריף","hot sauce"],["pain","לחם","bread"],["pain complet","לחם מלא","whole wheat bread"],["baguette","בגט","baguette"],["pain hamburger","לחם המבורגר","hamburger bun"],["pain de mie","לחם פרוס","sliced bread"],["pita","פיתה","pita"],["tortilla","טורטיה","tortilla"],["croissant","קרואסון","croissant"],["brioche","בריוש","brioche"],["gâteau","עוגה","cake"],["biscuits","עוגיות","cookies"],["crackers","קרקרים","crackers"],["eau","מים","water"],["eau gazeuse","מים מוגזים","sparkling water"],["soda","סודה","soda"],["coca","קולה","coca cola"],["coca zéro","קולה זירו","coke zero"],["jus d'orange","מיץ תפוזים","orange juice"],["jus de pomme","מיץ תפוחים","apple juice"],["limonade","לימונדה","lemonade"],["bière","בירה","beer"],["vin rouge","יין אדום","red wine"],["vin blanc","יין לבן","white wine"],["champagne","שמפניה","champagne"],["boisson énergisante","משקה אנרגיה","energy drink"],["sirop","סירופ","syrup"],["chips","ציפס","chips"],["bamba","במבה","bamba"],["bissli","ביסלי","bissli"],["cacahuètes","בוטנים","peanuts"],["noix","אגוזים","walnuts"],["amandes","שקדים","almonds"],["noisettes","אגוזי לוז","hazelnuts"],["pistaches","פיסטוקים","pistachios"],["noix de cajou","קשיו","cashews"],["graines de tournesol","גרעינים","sunflower seeds"],["popcorn","פופקורן","popcorn"],["chocolat","שוקולד","chocolate"],["chocolat noir","שוקולד מריר","dark chocolate"],["chocolat au lait","שוקולד חלב","milk chocolate"],["bonbons","ממתקים","candy"],["chewing-gum","מסטיק","chewing gum"],["gaufrettes","ופלים","wafers"],["barres de céréales","חטיפי דגנים","cereal bars"],["frites surgelées","ציפס קפוא","frozen fries"],["pizza surgelée","פיצה קפואה","frozen pizza"],["légumes surgelés","ירקות קפואים","frozen vegetables"],["petits pois surgelés","אפונה קפואה","frozen peas"],["maïs surgelé","תירס קפוא","frozen corn"],["brocoli surgelé","ברוקולי קפוא","frozen broccoli"],["poisson pané","דג מצופה","breaded fish"],["boulettes","קציצות","meatballs"],["falafel","פלאפל","falafel"],["burekas","בורקס","burekas"],["malawach","מלאווח","malawach"],["jachnun","גחנון","jachnun"],["papier toilette","נייר טואלט","toilet paper"],["essuie-tout","מגבות נייר","paper towels"],["mouchoirs","טישו","tissues"],["lingettes","מגבונים","wipes"],["sacs poubelle","שקיות אשפה","trash bags"],["papier aluminium","נייר אלומיניום","aluminum foil"],["film alimentaire","ניילון נצמד","plastic wrap"],["papier cuisson","נייר אפיה","baking paper"],["lessive","אבקת כביסה","laundry detergent"],["adoucissant","מרכך כביסה","fabric softener"],["liquide vaisselle","נוזל כלים","dish soap"],["pastilles lave-vaisselle","טבליות מדיח","dishwasher tablets"],["nettoyant sol","חומר ניקוי רצפה","floor cleaner"],["eau de javel","אקונומיקה","bleach"],["désinfectant","חומר חיטוי","disinfectant"],["éponges","ספוגים","sponges"],["savon","סבון","soap"],["savon liquide","סבון נוזלי","liquid soap"],["shampoing","שמפו","shampoo"],["après-shampoing","מרכך שיער","conditioner"],["gel douche","ג׳ל רחצה","shower gel"],["dentifrice","משחת שיניים","toothpaste"],["brosse à dents","מברשת שיניים","toothbrush"],["fil dentaire","חוט דנטלי","dental floss"],["bain de bouche","מי פה","mouthwash"],["déodorant","דאודורנט","deodorant"],["parfum","בושם","perfume"],["crème visage","קרם פנים","face cream"],["crème hydratante","קרם לחות","moisturizer"],["crème solaire","קרם הגנה","sunscreen"],["lait démaquillant","חלב פנים","cleansing milk"],["démaquillant","מסיר איפור","makeup remover"],["lingettes démaquillantes","מגבוני איפור","makeup wipes"],["coton","צמר גפן","cotton"],["disques de coton","פדים להסרת איפור","cotton pads"],["coton-tiges","מקלוני אוזניים","cotton swabs"],["maquillage","איפור","makeup"],["mascara","מסקרה","mascara"],["rouge à lèvres","שפתון","lipstick"],["fond de teint","מייקאפ","foundation"],["poudre","פודרה","face powder"],["fard à paupières","צללית","eyeshadow"],["eyeliner","אייליינר","eyeliner"],["vernis à ongles","לק","nail polish"],["dissolvant","מסיר לק","nail polish remover"],["crème pour les mains","קרם ידיים","hand cream"],["baume à lèvres","שפתון לחות","lip balm"],["rasoirs","סכיני גילוח","razors"],["mousse à raser","קצף גילוח","shaving foam"],["serviettes hygiéniques","תחבושות","sanitary pads"],["tampons","טמפונים","tampons"],["protège-slips","תחתוניות","panty liners"],["couches bébé","חיתולים","diapers"],["lingettes bébé","מגבוני תינוק","baby wipes"],["lait infantile","תמ״ל","baby formula"],["petits pots bébé","מחית תינוקות","baby food"],["croquettes chien","אוכל לכלבים","dog food"],["croquettes chat","אוכל לחתולים","cat food"],["litière chat","חול חתולים","cat litter"],["piles","סוללות","batteries"],["ampoules","נורות","light bulbs"],["bougies","נרות","candles"],["allumettes","גפרורים","matches"],["briquet","מצית","lighter"],["chou rouge","כרוב אדום","red cabbage"],["artichaut","ארטישוק","artichoke"],["asperges","אספרגוס","asparagus"],["chou de Bruxelles","כרוב ניצנים","brussels sprouts"],["endive","אנדיב","endive"],["roquette","רוקט","arugula"],["kaki","אפרסמון","persimmon"],["litchi","ליצי","lychee"],["myrtilles","אוכמניות","blueberries"],["framboises","פטל","raspberries"],["mûres","אוסנה","blackberries"],["noix de coco","קוקוס","coconut"],["sardines en boîte","סרדינים בשימורים","canned sardines"],["maquereau","מקרל","mackerel"],["foie de volaille","כבד עוף","chicken liver"],["salami","סלמי","salami"],["fromage râpé","גבינה מגורדת","grated cheese"],["crème dessert","מעדן","dessert cream"],["yaourt à boire","משקה יוגורט","drinking yogurt"],["pancakes","פנקייק","pancakes"],["gaufres","וופל","waffles"],["bouillon cube","קוביות מרק","stock cubes"],["soupe en sachet","מרק נמס","instant soup"],["nouilles instantanées","מנה חמה","instant noodles"],["riz soufflé","פצפוצי אורז","puffed rice"],["tortillas chips","נאצוס","nachos"],["salsa","סלסה","salsa"],["guacamole","גואקמולי","guacamole"],["olives vertes","זיתים ירוקים","green olives"],["olives noires","זיתים שחורים","black olives"],["cornichons","מלפפונים חמוצים","pickles"],["câpres","צלפים","capers"],["anchois en boîte","אנשובי בשימורים","canned anchovies"],["lait concentré","חלב מרוכז","condensed milk"],["crème de coco","קרם קוקוס","coconut cream"],["lait de coco","חלב קוקוס","coconut milk"],["farine complète","קמח מלא","whole wheat flour"],["semoule fine","סולת דקה","fine semolina"],["couscous complet","קוסקוס מלא","whole wheat couscous"],["petits écoliers","פטיט אקולייר","petit ecolier chocolate biscuits"],["pâtes complètes","פסטה מלאה","whole wheat pasta"]];

/* Extension catalogue (יונתן, 2026-12-30 21:59 : « encore le pesto
   sans photo, tu ne peux pas ajouter tous les produits du super ? »).
   Un supermarché compte des dizaines de milliers de références :
   impossible de garantir un packshot par référence. On fait les
   deux choses utiles : (1) catalogue générique porté de 341 à 500
   produits FR/HE couvrant les rayons entiers (sauces dont pesto,
   conserves, frais, viande/poisson, congelé, pain, sec, boissons,
   snacks, maison/école), chacun avec son rayon Rami Levy en 4e
   élément ; (2) tout autre nom tapé part en recherche automatique
   Israël + fond blanc vérifié (voir searchProductPhoto). */
PRODUCT_CATALOG.push(
  ["pesto","פסטו","pesto","canned"],["sauce tomate","רוטב עגבניות","tomato sauce","canned"],
  ["sauce pizza","רוטב פיצה","pizza sauce","canned"],["sauce pour pâtes","רוטב לפסטה","pasta sauce","canned"],
  ["sauce barbecue","רוטב ברביקיו","barbecue sauce","canned"],["sauce teriyaki","רוטב טריאקי","teriyaki sauce","canned"],
  ["sauce chili douce","רוטב צילי מתוק","sweet chili sauce","canned"],["sriracha","סריראצה","sriracha","canned"],
  ["tabasco","טבסקו","tabasco","canned"],["vinaigrette","רוטב לסלט","salad dressing","canned"],
  ["pâte de curry","מחית קארי","curry paste","canned"],["tapenade","ממרח זיתים","olive tapenade","canned"],
  ["chutney","צאטני","chutney","canned"],["sauce aux champignons","רוטב פטריות","mushroom sauce","canned"],
  ["sauce à l'ail","רוטב שום","garlic sauce","canned"],["sauce tartare","רוטב טרטר","tartar sauce","canned"],
  ["sauce cocktail","רוטב קוקטייל","cocktail sauce","canned"],["sauce hollandaise","רוטב הולנדייז","hollandaise sauce","canned"],
  ["sauce béchamel","רוטב בשמל","bechamel sauce","canned"],["sauce fromagère","רוטב גבינה","cheese sauce","canned"],
  ["champignons en boîte","פטריות בשימורים","canned mushrooms","canned"],["haricots verts en boîte","שעועית ירוקה בשימורים","canned green beans","canned"],
  ["petits pois en boîte","אפונה בשימורים","canned peas","canned"],["olives dénoyautées","זיתים מגולענים","pitted olives","canned"],
  ["thon à l'huile d'olive","טונה בשמן זית","tuna in olive oil","canned"],["sardines à l'huile","סרדינים בשמן","sardines in oil","canned"],
  ["ananas en boîte","אננס בשימורים","canned pineapple","canned"],["pêches en boîte","אפרסקים בשימורים","canned peaches","canned"],
  ["poivrons grillés","פלפלים קלויים","roasted peppers","canned"],["aubergine grillée","חציל קלוי","roasted eggplant","canned"],
  ["matbucha","מטבוחה","matbucha","canned"],["salade d'aubergines","סלט חצילים","eggplant salad","canned"],
  ["citron vert","ליים","lime","produce"],["mandarine","מנדרינה","mandarin","produce"],
  ["nectarine","נקטרינה","nectarine","produce"],["oignon nouveau","בצל ירוק","spring onion","produce"],
  ["poivron jaune","פלפל צהוב","yellow pepper","produce"],["poivron vert","פלפל ירוק","green pepper","produce"],
  ["potimarron","דלעת ערמונים","red kuri squash","produce"],["chou blanc","כרוב לבן","white cabbage","produce"],
  ["chou chinois","כרוב סיני","chinese cabbage","produce"],["kale","קייל","kale","produce"],
  ["mâche","חסת טלה","lambs lettuce","produce"],["ciboulette","עירית","chives","produce"],
  ["sauge","מרווה","sage","produce"],["estragon","טרגון","tarragon","produce"],
  ["champignons portobello","פטריות פורטובלו","portobello mushrooms","produce"],["pleurotes","פטריות אויסטר","oyster mushrooms","produce"],
  ["shiitake","שיטאקי","shiitake","produce"],["concombre libanais","מלפפון לבנוני","lebanese cucumber","produce"],
  ["laitue romaine","חסה רומית","romaine lettuce","produce"],["citronnelle","למון גראס","lemongrass","produce"],
  ["lait entier","חלב מלא","whole milk","dairy"],["lait sans lactose","חלב ללא לקטוז","lactose free milk","dairy"],
  ["yaourt nature","יוגורט טבעי","plain yogurt","dairy"],["yaourt aux fruits","יוגורט פירות","fruit yogurt","dairy"],
  ["skyr","סקיר","skyr","dairy"],["fromage jaune","גבינה צהובה","yellow cheese","dairy"],
  ["fromage bulgare","גבינה בולגרית","bulgarian cheese","dairy"],["halloumi","חלומי","halloumi","dairy"],
  ["camembert","קממבר","camembert","dairy"],["brie","ברי","brie","dairy"],
  ["fromage bleu","גבינה כחולה","blue cheese","dairy"],["cheddar","צדר","cheddar","dairy"],
  ["crème chantilly","קצפת","whipped cream","dairy"],["kéfir","קפיר","kefir","dairy"],
  ["beurre salé","חמאה מלוחה","salted butter","dairy"],["lait chocolaté","שוקו","chocolate milk","dairy"],
  ["flan","פלאן","flan","dairy"],["riz au lait","אורז בחלב","rice pudding","dairy"],
  ["poulet entier","עוף שלם","whole chicken","meat"],["filets de poulet","פילה עוף","chicken fillets","meat"],
  ["nuggets de poulet","נאגטס עוף","chicken nuggets","meat"],["hamburger de bœuf","המבורגר בקר","beef burger","meat"],
  ["entrecôte","אנטריקוט","entrecote","meat"],["veau","עגל","veal","meat"],
  ["porc","חזיר","pork","meat"],["bacon","בייקון","bacon","meat"],
  ["pepperoni","פפרוני","pepperoni","meat"],["mortadelle","מורטדלה","mortadella","meat"],
  ["dinde fumée","הודו מעושן","smoked turkey","meat"],["saumon fumé","סלמון מעושן","smoked salmon","meat"],
  ["truite","פורל","trout","meat"],["cabillaud","קוד","cod","meat"],
  ["merlu","בקלה","hake","meat"],["sole","סול","sole fish","meat"],
  ["tilapia","אמנון","tilapia","meat"],["fruits de mer","פירות ים","seafood","meat"],
  ["bâtonnets glacés","ארטיקים","ice pops","frozen"],["sorbet","סורבה","sorbet","frozen"],
  ["épinards surgelés","תרד קפוא","frozen spinach","frozen"],["haricots verts surgelés","שעועית ירוקה קפואה","frozen green beans","frozen"],
  ["fruits rouges surgelés","פירות יער קפואים","frozen berries","frozen"],["pâte feuilletée","בצק עלים","puff pastry","frozen"],
  ["pâte brisée","בצק פריך","shortcrust pastry","frozen"],["pâte à pizza","בצק פיצה","pizza dough","frozen"],
  ["schnitzel surgelé","שניצל קפוא","frozen schnitzel","frozen"],["edamame","אדממה","edamame","frozen"],
  ["bourekas au fromage","בורקס גבינה","cheese bourekas","frozen"],["glace à la vanille","גלידת וניל","vanilla ice cream","frozen"],
  ["pain de seigle","לחם שיפון","rye bread","bread"],["pain aux céréales","לחם דגנים","multigrain bread","bread"],
  ["lafa","לאפה","lafa","bread"],["bagel","בייגל","bagel","bread"],
  ["pain au chocolat","מאפה שוקולד","chocolate pastry","bread"],["donut","דונאט","donut","bread"],
  ["cheesecake","עוגת גבינה","cheesecake","bread"],["brownie","בראוני","brownie","bread"],
  ["biscottes","צנימים","rusks","bread"],["muffin au chocolat","מאפין שוקולד","chocolate muffin","bread"],
  ["fécule de maïs","קורנפלור","cornstarch","dry"],["chapelure","פירורי לחם","breadcrumbs","dry"],
  ["flocons d'avoine","שיבולת שועל","rolled oats","dry"],["graines de chia","זרעי ציה","chia seeds","dry"],
  ["graines de lin","זרעי פשתן","flax seeds","dry"],["graines de courge","גרעיני דלעת","pumpkin seeds","dry"],
  ["sésame","שומשום","sesame","dry"],["noix de pécan","אגוזי פקאן","pecans","dry"],
  ["fruits secs","פירות יבשים","dried fruit","dry"],["compote de pommes","רסק תפוחים","apple sauce","dry"],
  ["nouilles de riz","אטריות אורז","rice noodles","dry"],["nouilles udon","אטריות אודון","udon noodles","dry"],
  ["lasagnes","לזניה","lasagna sheets","dry"],["gnocchi","ניוקי","gnocchi","dry"],
  ["raviolis","רביולי","ravioli","dry"],["tortellini","טורטליני","tortellini","dry"],
  ["orge","גריסים","barley","dry"],["sarrasin","כוסמת","buckwheat","dry"],
  ["jus de raisin","מיץ ענבים","grape juice","drinks"],["jus de mangue","מיץ מנגו","mango juice","drinks"],
  ["jus multifruits","מיץ פירות","mixed fruit juice","drinks"],["thé glacé","תה קר","iced tea","drinks"],
  ["café glacé","קפה קר","iced coffee","drinks"],["boisson à l'amande","משקה שקדים","almond drink","drinks"],
  ["tonic","טוניק","tonic water","drinks"],["bière sans alcool","בירה ללא אלכוהול","non alcoholic beer","drinks"],
  ["vin rosé","יין רוזה","rose wine","drinks"],["arak","ערק","arak","drinks"],
  ["pretzels","בייגלה","pretzels","snacks"],["marshmallow","מרשמלו","marshmallow","snacks"],
  ["réglisse","ליקריץ","licorice","snacks"],["sucettes","סוכריות על מקל","lollipops","snacks"],
  ["chocolat blanc","שוקולד לבן","white chocolate","snacks"],["dragées","סוכריות שקדים","sugared almonds","snacks"],
  ["cacahuètes grillées","בוטנים קלויים","roasted peanuts","snacks"],["barres chocolatées","חטיפי שוקולד","chocolate bars","snacks"],
  ["nettoyant vitres","מנקה חלונות","glass cleaner","household"],["nettoyant salle de bain","מנקה אמבטיה","bathroom cleaner","household"],
  ["sacs congélation","שקיות הקפאה","freezer bags","household"],["pansements","פלסטרים","bandages","household"],
  ["brosse à cheveux","מברשת שיער","hair brush","household"],["serviettes en papier","מפיות","paper napkins","household"],
  ["assiettes jetables","צלחות חד פעמיות","disposable plates","household"],["gobelets jetables","כוסות חד פעמיות","disposable cups","household"],
  ["cahier","מחברת","notebook","household"],["stylos","עטים","pens","household"],
  ["crayons","עפרונות","pencils","household"],["feutres","טושים","markers","household"],
  ["colle","דבק","glue","household"]
);
/* Correspondance catalogue auditée (יונתן, 2026-12-26 23:41) :
   l'ancien matching par sous-chaîne donnait de faux produits
   (« coton tige » -> « coton » -> photo Mocca, « veau » -> « eau »,
   « barbecue » -> « bar »...). Maintenant : mots entiers seulement,
   singulier/pluriel FR et HE tolérés, alias explicites FR/HE
   (coton tige, œuf, shampooing, תותים, עגבניות...), et la
   correspondance la plus longue gagne (pomme de terre > pomme,
   lait démaquillant > lait, disques de coton > coton). */
const PRODUCT_ALIASES = [
  // [alias écrit par la famille, nom FR de l'entrée catalogue]
  ['coton tige', 'coton-tiges'], ['cotons tiges', 'coton-tiges'], ['coton-tige', 'coton-tiges'],
  ['מקלון אוזניים', 'coton-tiges'], ['מקלוני אוזן', 'coton-tiges'], ['צמרוני אוזניים', 'coton-tiges'],
  ['disques coton', 'disques de coton'], ['coton disque', 'disques de coton'],
  ['פדי איפור', 'disques de coton'], ['פדים', 'disques de coton'],
  ['œuf', 'œufs'], ['oeuf', 'œufs'], ['ביצה', 'œufs'],
  ['shampooing', 'shampoing'], ['couches', 'couches bébé'], ['חיתול', 'couches bébé'],
  ['pâte tartiner', 'pâte à tartiner'], ['pate a tartiner', 'pâte à tartiner'],
  ['coca cola', 'coca'], ['coke', 'coca'], ['קוקה קולה', 'coca'],
  ['תותים', 'fraise'], ['עגבניות', 'tomate'], ['מלפפונים', 'concombre'],
  ['בננות', 'banane'], ['תפוחים', 'pomme'], ['תפוחי אדמה', 'pomme de terre'],
  ['תפוזים', 'orange'], ['בצלים', 'oignon'], ['גזרים', 'carotte'],
  ['לימונים', 'citron'], ['אבוקדו', 'avocat'], ['ענב', 'raisin'],
  ['שוקולד למריחה', 'pâte à tartiner'], ['ממרח נוטלה', 'nutella'],
  ['papier wc', 'papier toilette'], ['נייר שירותים', 'papier toilette'],
  ['liquide vaisselle', 'liquide vaisselle'], ['סבון כלים', 'liquide vaisselle'],
  ['fromage rape', 'fromage râpé'], ['ממרח פסטו', 'pesto'], ['רוטב פסטו', 'pesto'], ['sauce pesto', 'pesto'], ['barbecue', 'sauce barbecue'],
];
function productTokens(text) {
  return normalizeProductName(text).split(' ').filter(Boolean).map((tok) => {
    if (/[\u0590-\u05FF]/.test(tok)) {
      // Pluriels hébreux courants : תותים->תות, עגבניות->עגבני (=עגבניה sans ה)
      let t = tok;
      if (t.length > 3 && /(?:ים|ות)$/.test(t)) t = t.slice(0, -2);
      if (t.length > 3 && t.endsWith('ה')) t = t.slice(0, -1);
      return t;
    }
    // Pluriels français : tomates->tomate, œufs->oeuf, tiges->tige
    return tok.length > 3 ? tok.replace(/[sx]$/, '') : tok;
  });
}
function phraseInTokens(phraseTokens, textTokens) {
  if (!phraseTokens.length || phraseTokens.length > textTokens.length) return false;
  for (let i = 0; i + phraseTokens.length <= textTokens.length; i++) {
    if (phraseTokens.every((t, j) => textTokens[i + j] === t)) return true;
  }
  return false;
}
const PRODUCT_CATALOG_INDEX = PRODUCT_CATALOG.map((entry, order) => ({
  entry, order,
  frTokens: productTokens(entry[0]), heTokens: productTokens(entry[1]),
}));
const PRODUCT_ALIAS_INDEX = PRODUCT_ALIASES.map(([alias, fr]) => ({
  tokens: productTokens(alias),
  entry: PRODUCT_CATALOG.find((e) => e[0] === fr) || null,
})).filter((a) => a.entry);
function catalogMatchInText(text) {
  const tokens = productTokens(text);
  if (!tokens.length) return null;
  let best = null;
  const consider = (entry, phraseTokens, order) => {
    if (!phraseInTokens(phraseTokens, tokens)) return;
    const exact = phraseTokens.length === tokens.length;
    const score = (exact ? 10000 : 0) + phraseTokens.length * 100
      + phraseTokens.join(' ').length - order / 10000;
    if (!best || score > best.score) best = { entry, exact, score };
  };
  for (const { entry, order, frTokens, heTokens } of PRODUCT_CATALOG_INDEX) {
    consider(entry, frTokens, order);
    consider(entry, heTokens, order);
  }
  for (const { tokens: aliasTokens, entry } of PRODUCT_ALIAS_INDEX) {
    consider(entry, aliasTokens, 0);
  }
  return best;
}
function catalogProduct(item) {
  const fields = [item?.name, item?.names?.fr, item?.names?.he].filter(Boolean);
  let best = null;
  for (const field of fields) {
    const m = catalogMatchInText(field);
    if (m && (!best || m.score > best.score)) best = m;
  }
  return best ? best.entry : null;
}
/* Nom exact du catalogue (ou alias/singulier/pluriel) : les noms FR/HE
   viennent du catalogue, donc « nutella » écrit en interface hébreu
   s'affiche נוטלה, et « coton tige » מקלוני אוזניים. Un nom plus long
   (« Milky différentes saveurs ») n'est jamais écrasé. */
function catalogExactNames(item) {
  const fields = [item?.name, item?.names?.fr, item?.names?.he].filter(Boolean);
  for (const field of fields) {
    const m = catalogMatchInText(field);
    if (m?.exact) {
      const fr = m.entry[0].charAt(0).toUpperCase() + m.entry[0].slice(1);
      return { fr: fr === 'Nutella' ? 'Nutella' : fr, he: m.entry[1], entry: m.entry };
    }
  }
  return null;
}
function backfillShoppingCatalogNames(database) {
  let changed = 0;
  for (const item of database.shopping || []) {
    if (item.manualNames) continue;
    const exact = catalogExactNames(item);
    if (!exact) continue;
    const names = { fr: exact.fr, he: exact.he };
    if (item.names?.fr !== names.fr || item.names?.he !== names.he
        || (item.translationPending || []).length) {
      item.names = names; item.translationPending = []; changed++;
    }
    item.nameLang = detectTextLang(item.name, item.nameLang || 'fr');
  }
  return changed;
}
/* Réparation des anciens articles/tâches/contrôles créés avec la
   langue de l'interface au lieu de la langue écrite : on redétecte,
   et si le titre « traduit » est resté dans la mauvaise écriture,
   on le remet en attente de traduction automatique. */
function repairWrittenLanguage(database) {
  let changed = 0;
  const repair = (obj, text, langKey, titlesKey, manualKey) => {
    if (!text) return;
    const detected = detectTextLang(text, obj[langKey] || 'fr');
    if (obj[langKey] !== detected) { obj[langKey] = detected; changed++; }
    const other = detected === 'he' ? 'fr' : 'he';
    obj[titlesKey] = obj[titlesKey] || { fr: text, he: text };
    if (!obj[manualKey]?.[detected] && obj[titlesKey][detected] !== text
        && catalogExactNames({ name: text }) === null && !subjectDictLookup(text)) {
      // Le titre dans sa propre langue = le texte écrit, sauf nom
      // catalogue/matière déjà normalisé (Nutella, Maths...).
      if (detectTextLang(obj[titlesKey][detected], detected) !== detected) {
        obj[titlesKey][detected] = text; changed++;
      }
    }
    const otherText = obj[titlesKey][other] || '';
    if (!obj[manualKey]?.[other] && otherText === text && /\p{L}{3,}/u.test(text)
        && detectTextLang(text, detected) === detected) {
      obj.translationPending = [...new Set([...(obj.translationPending || []), other])];
    }
  };
  for (const task of database.tasks || []) repair(task, task.title, 'titleLang', 'titles', 'manualTitles');
  for (const item of database.shopping || []) {
    if (!item.manualNames) repair(item, item.name, 'nameLang', 'names', 'manualNames');
  }
  for (const exam of database.exams || []) {
    const hit = subjectDictLookup(exam.subject);
    if (hit) {
      if (exam.subjects?.fr !== hit.fr || exam.subjects?.he !== hit.he) {
        exam.subjects = { fr: hit.fr, he: hit.he }; exam.translationPending = []; changed++;
      }
      exam.subjectLang = detectTextLang(exam.subject, exam.subjectLang || 'fr');
    } else repair(exam, exam.subject, 'subjectLang', 'subjects', 'manualSubjects');
  }
  return changed;
}
const PRODUCT_SYNONYMS = {
  couscous: ['couscous', 'קוסקוס'], 'קוסקוס': ['קוסקוס', 'couscous'],
  ptitim: ['ptitim', 'פתיתים'], 'פתיתים': ['פתיתים', 'ptitim'],
  semoule: ['semoule', 'סולת', 'semolina'], 'סולת': ['סולת', 'semoule'],
  boulgour: ['boulgour', 'בורגול', 'bulgur'], 'בורגול': ['בורגול', 'boulgour'],
  quinoa: ['quinoa', 'קינואה'], 'קינואה': ['קינואה', 'quinoa'],
  lentilles: ['lentilles', 'lentille', 'עדשים'], 'עדשים': ['עדשים', 'lentilles'],
  bamba: ['bamba', 'במבה'], 'במבה': ['במבה', 'bamba'],
  bissli: ['bissli', 'ביסלי'], 'ביסלי': ['ביסלי', 'bissli'],
};
function productSearchQueries(item) {
  const text = productNamesText(item);
  const queries = [];
  const cat = catalogProduct(item);
  /* Liste Carrefour (יונתן 2026-12-27 17:28) : produits marque
     Carrefour vendus chez Carrefour Israël d'abord (ex. Petits
     Écoliers -> petit beurre tablette chocolat Carrefour, couscous
     Carrefour). Autres magasins : produit israélien uniquement. */
  if (item?.store === 'carrefour') {
    if (/petits? [eé]coliers?|פטיט אקולייר/.test(text)) {
      queries.push('petit beurre tablette chocolat carrefour', 'biscuits chocolat carrefour', 'קרפור ביסקוויטים שוקולד');
    } else if (cat) {
      queries.push('carrefour ' + cat[0], 'קרפור ' + cat[1]);
    } else if (item?.name) queries.push('carrefour ' + item.name);
  }
  if (cat) queries.push(cat[1], cat[2], cat[0]);
  for (const [re, q] of PRODUCT_SEARCH_TERMS) if (re.test(text)) { queries.push(...[].concat(q)); break; }
  if (item?.names?.he) queries.push(item.names.he);
  if (item?.names?.fr) queries.push(item.names.fr);
  if (item?.name) queries.push(item.name);
  return [...new Set(queries.map((q) => String(q).trim()).filter(Boolean))].slice(0, 5);
}
function isCarrefourBrandCandidate(prod) {
  return /carrefour|קרפור/i.test([prod?.brands, prod?.product_name, prod?.generic_name].filter(Boolean).join(' '));
}
function isProductCandidateForStore(prod, store) {
  if (isIsraeliProductCandidate(prod)) return true;
  /* Marque Carrefour : acceptée seulement pour la liste Carrefour,
     ce sont les produits importés/vendus chez Carrefour Israël. */
  return store === 'carrefour' && isCarrefourBrandCandidate(prod);
}
function validProductImageUrl(url) {
  if (typeof url !== 'string' || url.length > 500 || /^data:/i.test(url)) return null;
  try { const u = new URL(url); return u.protocol === 'https:' ? url : null; } catch (_) { return null; }
}
function dictionaryProductPhoto(item) {
  const cat = catalogProduct(item);
  if (cat && PRODUCT_PHOTO_BY_CATALOG[cat[0]]) return PRODUCT_PHOTO_BY_CATALOG[cat[0]];
  const text = productNamesText(item);
  for (const [re, url] of PRODUCT_PHOTO_DICT) if (re.test(text)) return url;
  return null;
}
/* Photo déjà en liste mais produit non israélien : URL Open*Facts
   dont le code-barres (chemin /products/871/570/...) ne commence
   pas par 729, ou ancienne photo garantie étrangère retirée du
   dictionnaire (couscous cafe-pascal.fr, pain hamburger étranger,
   yaourt français...). On l'efface pour relancer une recherche
   Israël uniquement ; les produits frais génériques fond blanc
   (banane, fraises, tomate, concombre, vendus en Israël sans
   emballage étranger) et les packshots israéliens restent. */
const FOREIGN_PHOTO_URL = /cafe-pascal\.fr|hamburgerbrodje|302\/329\/112\/2005|871\/570\/040\/7760|317\/568\/185\/4475|506\/004\/264\/1000|313\/320\/009\/4856|003\/077\/216\/7748|073\/291\/322\/7808|357\/466\/153\/7467|590\/051\/640\/0033|000\/003\/016\/6967|360\/053\/151\/3429|400\/590\/063\/9523|333\/787\/594\/5622|871\/256\/196\/7037/;
function isForeignProductPhotoUrl(url) {
  if (!validProductImageUrl(url)) return false;
  if (FOREIGN_PHOTO_URL.test(url)) return true;
  const m = url.match(/images\.open(?:food|beauty|products)facts\.org\/images\/products\/(\d{3})\//);
  return !!m && m[1] !== '729';
}
function backfillShoppingPhotos(database) {
  let changed = 0;
  for (const item of database.shopping || []) {
    const url = dictionaryProductPhoto(item);
    if (item.photoStore && item.photoStore !== item.store) {
      // Magasin changé : la photo doit suivre (Carrefour <-> Rami Levy).
      item.imageUrl = null; item.photoLookupAt = 0; item.photoWhiteCheckedUrl = null; item.photoStore = null; changed++;
    } else if (item.store === 'carrefour' && !item.photoStore && validProductImageUrl(item.imageUrl)) {
      // Ancienne photo sans magasin connu : on relance une recherche
      // marque Carrefour Israël plutôt que garder un produit générique.
      item.imageUrl = null; item.photoLookupAt = 0; item.photoWhiteCheckedUrl = null; changed++;
    }
    else if (url && item.store !== 'carrefour' && item.imageUrl !== url) { item.imageUrl = url; item.photoWhiteCheckedUrl = url; item.photoStore = item.store; changed++; }
    else if (!url && /729\/000\/028\/4316/.test(item.imageUrl || '')
        && !['coca', 'coca zéro'].includes(catalogProduct(item)?.[0])) {
      // Ancienne fausse photo Coca sur « chocolat » (cho-COLA-t,
      // corrigé 2026-12-30) : effacée, recherche relancée.
      item.imageUrl = null; item.photoLookupAt = 0; item.photoWhiteCheckedUrl = null; changed++;
    }
    else if (!url && /7290008753111/.test(item.imageUrl || '')
        && catalogProduct(item)?.[0] !== 'chips') {
      // Ancienne photo chips sur tortillas chips / frites surgelées.
      item.imageUrl = null; item.photoLookupAt = 0; item.photoWhiteCheckedUrl = null; changed++;
    }
    else if (!validProductImageUrl(item.imageUrl)) item.imageUrl = null;
    else if (!url && item.store !== 'carrefour' && isForeignProductPhotoUrl(item.imageUrl)) {
      // Produit étranger (ex. couscous français, ketchup 871) :
      // effacé, recherche Israël uniquement relancée tout de suite.
      item.imageUrl = null; item.photoLookupAt = 0; item.photoWhiteCheckedUrl = null; changed++;
    }
    else if (!url && productSearchHost(item) !== 'world.openfoodfacts.org'
        && /images\.openfoodfacts\.org/.test(item.imageUrl)) {
      // Photo alimentaire sur un produit hygiène/maison : suspecte
      // (cas Mocca), on l'efface et on recherchera dans la bonne base.
      item.imageUrl = null; item.photoLookupAt = 0; changed++;
    }
  }
  return changed;
}
/* Hygiène/maquillage/maison ne se cherchent pas dans Open Food Facts
   (alimentaire) : c'est comme ça qu'un « coton » a reçu une photo
   Mocca. Beauté -> Open Beauty Facts, maison -> Open Products Facts,
   alimentaire -> Open Food Facts. */
const BEAUTY_PRODUCTS = new Set(['savon','savon liquide','shampoing','après-shampoing','gel douche','dentifrice','brosse à dents','fil dentaire','bain de bouche','déodorant','parfum','crème visage','crème hydratante','crème solaire','lait démaquillant','démaquillant','lingettes démaquillantes','coton','disques de coton','coton-tiges','maquillage','mascara','rouge à lèvres','fond de teint','poudre','fard à paupières','eyeliner','vernis à ongles','dissolvant','crème pour les mains','baume à lèvres','rasoirs','mousse à raser','serviettes hygiéniques','tampons','protège-slips']);
const HOUSEHOLD_PRODUCTS = new Set(['papier toilette','essuie-tout','mouchoirs','lingettes','sacs poubelle','papier aluminium','film alimentaire','papier cuisson','lessive','adoucissant','liquide vaisselle','pastilles lave-vaisselle','nettoyant sol','eau de javel','désinfectant','éponges','couches bébé','lingettes bébé','croquettes chien','croquettes chat','litière chat','piles','ampoules','bougies','allumettes','briquet']);
function productSearchHost(item) {
  const cat = catalogProduct(item);
  if (cat && BEAUTY_PRODUCTS.has(cat[0])) return 'world.openbeautyfacts.org';
  if (cat && HOUSEHOLD_PRODUCTS.has(cat[0])) return 'world.openproductsfacts.org';
  return 'world.openfoodfacts.org';
}
/* Fond blanc TOUJOURS, vérifié pixel par pixel (יונתן, 2026-12-26
   23:46 : ketchup avec fond rivière carré et moche, même histoire
   que les fraises). Une photo cherchée automatiquement n'est
   affichée que si ses bords et ses coins sont quasi blancs
   (packshot) ; sinon elle est rejetée et on essaie le candidat
   suivant, puis repli sans photo plutôt qu'une photo moche.
   Décodage JPEG/PNG en JS pur (jpeg-js/pngjs), image jamais stockée. */
let jpegDecode = null; let pngDecode = null;
try { jpegDecode = require('jpeg-js').decode; } catch (_) {}
try { pngDecode = require('pngjs').PNG.sync.read; } catch (_) {}
function decodeProductImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 100 || buffer.length > 2500000) return null;
  try {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && jpegDecode) {
      const img = jpegDecode(buffer, { useTArray: true, maxResolutionInMP: 4 });
      return img?.width && img?.height ? img : null;
    }
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && pngDecode) {
      const img = pngDecode(buffer);
      return img?.width && img?.height ? img : null;
    }
  } catch (_) { return null; }
  return null;
}
function whiteBackgroundStats(img) {
  const { width: w, height: h, data } = img || {};
  if (!w || !h || w < 40 || h < 40 || !data) return null;
  const px = (x, y) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  const nearWhite = ([r, g, b, a]) => a < 16 || (r >= 235 && g >= 235 && b >= 235);
  let total = 0; let white = 0;
  const stepX = Math.max(1, Math.floor(w / 40)); const stepY = Math.max(1, Math.floor(h / 40));
  for (let x = 0; x < w; x += stepX) { for (const y of [0, h - 1]) { total++; if (nearWhite(px(x, y))) white++; } }
  for (let y = 0; y < h; y += stepY) { for (const x of [0, w - 1]) { total++; if (nearWhite(px(x, y))) white++; } }
  const corners = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)];
  const whiteCorners = corners.filter(([r, g, b, a]) => a < 16 || (r >= 240 && g >= 240 && b >= 240)).length;
  return { borderWhitePct: Math.round(100 * white / total), whiteCorners };
}
function isWhiteBackgroundPhotoBuffer(buffer) {
  const stats = whiteBackgroundStats(decodeProductImage(buffer));
  // Packshot : coins blancs et majorité des bords blancs (le produit
  // peut toucher un bord, ex. boîte de couscous, bouteille de ketchup).
  return !!stats && stats.whiteCorners >= 3 && stats.borderWhitePct >= 55;
}
const whitePhotoVerdicts = new Map();
async function isWhiteBackgroundPhotoUrl(url) {
  if (!validProductImageUrl(url)) return false;
  if (whitePhotoVerdicts.has(url)) return whitePhotoVerdicts.get(url);
  let ok = false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'family-tasks/1.0' } });
    if (res.ok) {
      const buffer = Buffer.from(await res.arrayBuffer());
      ok = isWhiteBackgroundPhotoBuffer(buffer);
    }
  } catch (_) { ok = false; }
  finally { clearTimeout(timer); }
  if (whitePhotoVerdicts.size > 400) whitePhotoVerdicts.clear();
  whitePhotoVerdicts.set(url, ok);
  return ok;
}
/* Produit vendu en Israël : pays de vente Israël dans Open*Facts,
   ou code-barres GS1 israélien 729 (ex. תפוצ'יפס עלית vendu en
   Israël même si la fiche ne liste que la France). Un nom en
   hébreu seul ne suffit pas. */
function isIsraeliProductCandidate(prod) {
  if (!prod) return false;
  if (Array.isArray(prod.countries_tags) && prod.countries_tags.includes('en:israel')) return true;
  return /^729\d{10}$/.test(String(prod.code || '').trim());
}
async function searchProductPhoto(item) {
  if (process.env.FAMILY_PRODUCT_SEARCH_MOCK === 'off') return null;
  const host = productSearchHost(item);
  for (const query of productSearchQueries(item)) {
    const url = 'https://' + host + '/cgi/search.pl?search_terms=' + encodeURIComponent(query.slice(0, 80))
      + '&search_simple=1&action=process&json=1&page_size=50'
      + '&fields=code,product_name,generic_name,brands,image_front_small_url,image_url,countries_tags';
    let data = await fetchJson(url, 2200);
    if (!data) data = await fetchJson(url, 2200); // les bases Open*Facts renvoient parfois 503, un retry suffit souvent
    const products = Array.isArray(data?.products) ? data.products : [];
    const tokens = productTokens(query).filter((w) => w.length > 2 || /[\u0590-\u05FF]/.test(w));
    const candidates = [];
    for (const prod of products) {
      const img = validProductImageUrl(prod.image_front_small_url || prod.image_url);
      if (!img) continue;
      try {
        if (!/^images\.open(food|beauty|products)facts\.org$/.test(new URL(img).hostname)) continue;
      } catch (_) { continue; }
      /* Mots entiers exigés dans le nom du produit trouvé : « cotton
         swabs » ne doit pas matcher un produit « cotton pads » Mocca. */
      const labelTokens = productTokens([prod.product_name, prod.generic_name, prod.brands].filter(Boolean).join(' '));
      const hits = tokens.filter((tok) => (PRODUCT_SYNONYMS[tok] || [tok])
        .some((syn) => labelTokens.includes(productTokens(syn)[0] || syn))).length;
      if (!tokens.length || hits < tokens.length) continue; // correspondance exigée, pas de photo au hasard
      if (!isProductCandidateForStore(prod, item?.store)) continue; // Israël, ou marque Carrefour pour la liste Carrefour
      const score = hits * 10 + (item?.store === 'carrefour' && isCarrefourBrandCandidate(prod) ? 50 : 0)
        + (Array.isArray(prod.countries_tags) && prod.countries_tags.includes('en:israel') ? 5 : 0)
        + (prod.image_front_small_url ? 1 : 0);
      candidates.push({ url: img.replace(/\.200\.jpg$/, '.400.jpg'), score });
    }
    candidates.sort((a, b) => b.score - a.score);
    // Fond blanc vérifié : on essaie les meilleurs candidats, le
    // premier packshot fond blanc gagne ; aucun fond coloré/rivière.
    for (const cand of candidates.slice(0, 12)) {
      if (await isWhiteBackgroundPhotoUrl(cand.url)) return cand.url;
    }
  }
  return null;
}
async function findProductPhoto(item) {
  const dict = dictionaryProductPhoto(item);
  // Liste Carrefour : marque Carrefour d'abord, packshot israélien
  // seulement en repli si aucun produit Carrefour fond blanc trouvé.
  if (dict && item?.store !== 'carrefour') return dict;
  if (!db) return (await searchProductPhoto(item)) || dict;
  db.productPhotoCache ||= {};
  const key = ('v6-' + (item?.store || 'other') + ':' + productNamesText(item)).slice(0, 120);
  if (!key) return null;
  const cached = db.productPhotoCache[key];
  const ttl = cached?.url ? 30 * 86400000 : 3600000; // échec réseau : réessayer dans 1 h, pas demain
  if (cached && Date.now() - Number(cached.at || 0) < ttl) return validProductImageUrl(cached.url) || dict;
  const url = (await searchProductPhoto(item).catch(() => null)) || dict;
  db.productPhotoCache[key] = { url: validProductImageUrl(url), at: Date.now() };
  const keys = Object.keys(db.productPhotoCache);
  if (keys.length > 200) {
    keys.sort((a, b) => Number(db.productPhotoCache[a].at || 0) - Number(db.productPhotoCache[b].at || 0))
      .slice(0, keys.length - 200).forEach((k) => delete db.productPhotoCache[k]);
  }
  return db.productPhotoCache[key].url;
}
const productPhotoInFlight = new Set();
function backfillMissingShoppingPhotosAsync() {
  for (const item of db.shopping || []) {
    if (productPhotoInFlight.has(item.id)) continue;
    const dictUrl = dictionaryProductPhoto(item);
    if (dictUrl && item.store !== 'carrefour') continue; // packshot garanti fond blanc, déjà appliqué
    if (validProductImageUrl(item.imageUrl) && item.photoWhiteCheckedUrl === item.imageUrl) continue;
    if (!dictUrl && !validProductImageUrl(item.imageUrl)
        && item.photoLookupAt && Date.now() - item.photoLookupAt < 3600000) continue;
    productPhotoInFlight.add(item.id);
    (async () => {
      // Article existant avec photo non vérifiée (ex. ketchup fond
      // rivière) : on la vérifie, si fond non blanc on la remplace
      // par un packshot fond blanc ou par rien.
      if (validProductImageUrl(item.imageUrl)
          && !(await isWhiteBackgroundPhotoUrl(item.imageUrl))) {
        item.imageUrl = null; item.photoLookupAt = 0;
      }
      if (!validProductImageUrl(item.imageUrl)) {
        item.imageUrl = validProductImageUrl(await findProductPhoto(item).catch(() => null));
        item.photoLookupAt = Date.now();
      }
      item.photoWhiteCheckedUrl = item.imageUrl || null;
      item.photoStore = item.store;
      await saveDb();
    })().catch(() => {}).finally(() => productPhotoInFlight.delete(item.id));
  }
}
/* Quantités courses FR <-> HE (יונתן, 2026-12-26 23:38) : la quantité
   est saisie en texte libre (« 1 boite », « 2 חבילות », « 1 kg ») et
   doit s'afficher dans la langue de chacun, jamais « boite 1 » en
   interface hébreu. On traduit les unités et les petits nombres en
   lettres, dans les deux sens, singulier/pluriel selon le nombre.
   Le texte original reste stocké tel quel en base. */
const QUANTITY_UNITS = [
  // [fr singulier, fr pluriel, he singulier, he pluriel, alias FR, alias HE]
  ['boîte', 'boîtes', 'קופסה', 'קופסאות', ['boite', 'boites', 'boîte', 'boîtes'], ['קופסא', 'קופסאות']],
  ['paquet', 'paquets', 'חבילה', 'חבילות', ['paquet', 'paquets'], ['חבילות']],
  ['sachet', 'sachets', 'שקית', 'שקיות', ['sachet', 'sachets'], ['שקיות']],
  ['sac', 'sacs', 'שק', 'שקים', ['sac', 'sacs'], ['שקים']],
  ['bouteille', 'bouteilles', 'בקבוק', 'בקבוקים', ['bouteille', 'bouteilles'], ['בקבוקים']],
  ['pot', 'pots', 'מיכל', 'מיכלים', ['pot', 'pots'], ['מיכלים']],
  ['bocal', 'bocaux', 'צנצנת', 'צנצנות', ['bocal', 'bocaux'], ['צנצנות']],
  ['conserve', 'conserves', 'שימורים', 'שימורים', ['conserve', 'conserves'], []],
  ['pack', 'packs', 'מארז', 'מארזים', ['pack', 'packs'], ['מארזים']],
  ['rouleau', 'rouleaux', 'גליל', 'גלילים', ['rouleau', 'rouleaux'], ['גלילים']],
  ['pièce', 'pièces', 'יחידה', 'יחידות', ['piece', 'pieces', 'pièce', 'pièces'], ['יחידות']],
  ['tranche', 'tranches', 'פרוסה', 'פרוסות', ['tranche', 'tranches'], ['פרוסות']],
  ['douzaine', 'douzaines', 'תריסר', 'תריסרים', ['douzaine', 'douzaines'], ['תריסרים']],
  ['kg', 'kg', 'קילו', 'קילו', ['kg', 'kilo', 'kilos', 'kilogramme', 'kilogrammes'], ['ק״ג', 'קג', 'קילוגרם']],
  ['g', 'g', 'גרם', 'גרם', ['g', 'gr', 'gramme', 'grammes'], ['גרמים']],
  ['litre', 'litres', 'ליטר', 'ליטר', ['l', 'litre', 'litres'], ['ליטרים']],
  ['ml', 'ml', 'מ״ל', 'מ״ל', ['ml', 'millilitre', 'millilitres'], ['מל', 'מיליליטר']],
  ['cl', 'cl', 'ס״ל', 'ס״ל', ['cl', 'centilitre', 'centilitres'], []],
];
const QUANTITY_NUMBERS = {
  fr: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, demi: 'חצי', demie: 'חצי' },
  he: { 'אחד': 1, 'אחת': 1, 'שניים': 2, 'שתיים': 2, 'שתי': 2, 'שני': 2, 'שלושה': 3, 'שלוש': 3, 'ארבעה': 4, 'ארבע': 4, 'חמישה': 5, 'חמש': 5, 'שישה': 6, 'שש': 6, 'שבעה': 7, 'שבע': 7, 'שמונה': 8, 'תשעה': 9, 'תשע': 9, 'עשרה': 10, 'עשר': 10, 'חצי': 'demi' },
};
function translateShoppingQuantity(quantity, lang) {
  const target = normLang(lang);
  let text = String(quantity || '').trim();
  if (!text) return text;
  // Phrases naturelles du singulier : « une boîte » <-> « קופסה אחת ».
  if (target === 'he') {
    text = text
      .replace(/\bune\s+(bo[iî]te|sachet|bouteille|tranche|pi[eè]ce|douzaine)\b/gi, (m, u) => {
        const unit = QUANTITY_UNITS.find((x) => x[4].includes(u.toLowerCase()));
        return unit ? `${unit[2]} אחת` : m;
      })
      .replace(/\bun\s+(paquet|sac|pot|bocal|pack|rouleau|kilo|litre)\b/gi, (m, u) => {
        const unit = QUANTITY_UNITS.find((x) => x[4].includes(u.toLowerCase()));
        return unit ? `${unit[2]} אחד` : m;
      });
  } else {
    text = text.replace(/(קופסה|חבילה|שקית|צנצנת|יחידה|פרוסה)\s+אחת/g, '1 $1')
      .replace(/(שק|בקבוק|מיכל|מארז|גליל|תריסר)\s+אחד/g, '1 $1');
  }
  // Nombre de référence pour le singulier/pluriel (chiffre ou lettres).
  let amount = null;
  const digit = text.match(/\d+(?:[.,]\d+)?/);
  if (digit) amount = parseFloat(digit[0].replace(',', '.'));
  else {
    const words = QUANTITY_NUMBERS[target === 'he' ? 'fr' : 'he'];
    for (const [w, v] of Object.entries(words)) {
      if (new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, 'iu').test(text)) { amount = typeof v === 'number' ? v : null; break; }
    }
  }
  const plural = amount !== null ? amount > 1 : null;
  // Petits nombres en lettres -> chiffres (sauf demi/חצי, traduit en mot).
  const numbers = QUANTITY_NUMBERS[target === 'he' ? 'fr' : 'he'];
  for (const [w, v] of Object.entries(numbers)) {
    text = text.replace(new RegExp(`(^|[^\\p{L}])${w}(?=[^\\p{L}]|$)`, 'giu'), `$1${v}`);
  }
  // Unités, plus longues d'abord, collées ou non au nombre (1kg, 500g).
  const forms = [];
  for (const [frS, frP, heS, heP, aliasFr, aliasHe] of QUANTITY_UNITS) {
    if (target === 'he') {
      for (const a of new Set([frS, frP, ...aliasFr])) forms.push([a, plural === null ? (a === frP || a.endsWith('s') ? heP : heS) : (plural ? heP : heS)]);
    } else {
      for (const a of new Set([heS, heP, ...aliasHe])) forms.push([a, plural === null ? (a === heP ? frP : frS) : (plural ? frP : frS)]);
    }
  }
  forms.sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of forms) {
    const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`(^|[^\\p{L}])${escaped}(?=[^\\p{L}]|$)`, 'giu'), (m, pre) => `${pre}${/\d/.test(pre) ? ' ' : ''}${to}`);
  }
  return text.replace(/\s+/g, ' ').trim();
}
/* Quantité nombre seulement 1-100, sans unité/paquet (יונתן 2026-12-29).
   Les anciennes quantités texte (« 1 boite », « 2 חבילות ») sont
   converties en simple nombre à la lecture de la liste. */
function normalizeShoppingQuantity(value, allowEmpty = false) {
  if (value === undefined || value === null || String(value).trim() === '') return allowEmpty ? '' : null;
  const text = String(value).trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const n = Number(text);
  return n >= 1 && n <= 100 ? String(n) : null;
}
function legacyShoppingQuantity(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const digit = text.match(/\d+/);
  if (digit) return String(Math.min(100, Math.max(1, Number(digit[0]))));
  if (/^(un|une|אחד|אחת)\b/i.test(text) || /(אחד|אחת)$/.test(text)) return '1';
  return '';
}
function backfillShoppingQuantities(database) {
  let changed = 0;
  for (const item of database.shopping || []) {
    const next = legacyShoppingQuantity(item.quantity);
    if ((item.quantity || '') !== next) { item.quantity = next; changed++; }
  }
  return changed;
}
function shoppingForUser(item, lang) {
  const names = item.names || { fr: item.name, he: item.name };
  return { ...item, ramiCategory: ramiCategoryForItem(item), name: names[normLang(lang)] || item.name, nameOriginal: item.name, names,
    quantity: legacyShoppingQuantity(item.quantity), quantityOriginal: legacyShoppingQuantity(item.quantity),
    imageUrl: validProductImageUrl(item.imageUrl) };
}
function sortShopping(items) {
  return [...items].sort((a, b) =>
    (SHOP_STORES.indexOf(a.store) - SHOP_STORES.indexOf(b.store)) ||
    ((a.bought ? 1 : 0) - (b.bought ? 1 : 0)) ||
    (shopCategoryRank(a) - shopCategoryRank(b)) ||
    (a.createdAt - b.createdAt));
}

/* ---------------- Notifications push ---------------- */
/* Fuseau de la famille : toutes les heures murales (veille 20h, matin 7h)
   sont en heure d'Israël, même si le serveur Render tourne en UTC et même
   si le téléphone créateur est dans un autre fuseau. Le client envoie le
   type de rappel ; le serveur recalcule l'instant exact. */
const FAMILY_TZ = 'Asia/Jerusalem';
/* Rappels anticipés flexibles : à l'heure même, 10/15/20/30 min avant,
   1 h / 3 h avant, veille 20 h, matin 7 h. Multi-sélection possible.
   Aucune notification n'est envoyée à la création de la tâche :
   seuls ces rappels (et test / tâche faite) partent. */
const REMINDER_KINDS = ['exact', 'm10', 'm15', 'm20', 'm30', 'heure', 'h3', 'd2', 'veille', 'matin'];
const REMINDER_OFFSET_MIN = { exact: 0, m10: 10, m15: 15, m20: 20, m30: 30, heure: 60, h3: 180 };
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
/* Liste de courses : vidage chaque vendredi à 00:00 Asia/Jerusalem.
   Dernier vendredi 00:00 (heure d'Israël) <= now, DST géré par
   jerusalemInstant. */
function lastFridayMidnightJerusalem(now = Date.now()) {
  const p = tzParts(now);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); // 5 = vendredi
  const sinceFriday = (dow - 5 + 7) % 7;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day - sinceFriday));
  return jerusalemInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0);
}
/* Idempotent : supprime les articles créés avant le dernier vendredi
   00:00, garde ceux ajoutés depuis. Migration : au premier passage on
   pose le marqueur sans rien supprimer (pas de surprise au déploiement),
   le prochain vendredi vide tout. Retourne true si la base a changé. */
function clearShoppingOnFriday(now = Date.now()) {
  if (!db) return false;
  const boundary = lastFridayMidnightJerusalem(now);
  if (!Number(db.shoppingClearedAt)) { db.shoppingClearedAt = boundary; return true; }
  if (db.shoppingClearedAt >= boundary) return false;
  const before = db.shopping.length;
  db.shopping = db.shopping.filter((i) => Number(i.createdAt) >= boundary);
  db.shoppingClearedAt = boundary;
  if (before !== db.shopping.length) {
    console.log(`[courses] vidage du vendredi 00:00 Asia/Jerusalem : ${before - db.shopping.length} article(s) supprimé(s).`);
  }
  return true;
}
function reminderInstant(dueAt, kind) {
  if (!Number(dueAt)) return null;
  if (kind in REMINDER_OFFSET_MIN) return Number(dueAt) - REMINDER_OFFSET_MIN[kind] * 60000;
  const p = tzParts(Number(dueAt));
  if (kind === 'matin') {
    const at = jerusalemInstant(p.year, p.month, p.day, 7, 0);
    return at < Number(dueAt) ? at : null; // pas de « matin 7 h » après l'heure de la tâche
  }
  if (kind === 'veille' || kind === 'd2') {
    const days = kind === 'd2' ? 2 : 1;
    const prev = new Date(Date.UTC(p.year, p.month - 1, p.day) - days * 86400000);
    return jerusalemInstant(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), 20, 0);
  }
  return null;
}
/* Types de rappel demandés : accepte [{kind}, …] (ancien et nouveau client)
   ou une simple liste de kinds. Types inconnus ignorés, doublons retirés. */
function normalizeReminderSpecs(reminders) {
  const kinds = (Array.isArray(reminders) ? reminders : [])
    .map((r) => String(typeof r === 'string' ? r : r?.kind || ''))
    .filter((kind) => REMINDER_KINDS.includes(kind));
  return [...new Set(kinds)];
}
function buildReminders(specs, occurrenceDueAt) {
  return specs
    .map((kind) => {
      const at = reminderInstant(occurrenceDueAt, kind);
      return at > 0 ? { kind, at, sent: false, attempts: 0, occurrenceDueAt } : null;
    })
    .filter(Boolean);
}
function normalizeReminders(reminders, dueAt) {
  /* Compatibilité : anciens rappels libres {kind:'rappel', at} des tests /
     anciennes données. Les kinds connus sont recalculés côté serveur. */
  const specs = normalizeReminderSpecs(reminders);
  const built = buildReminders(specs, dueAt);
  for (const r of Array.isArray(reminders) ? reminders : []) {
    const kind = String(r?.kind || '');
    if (!REMINDER_KINDS.includes(kind) && Number(r?.at) > 0) {
      built.push({ kind: kind || 'rappel', at: Number(r.at), sent: false, attempts: 0, occurrenceDueAt: dueAt });
    }
  }
  return built;
}

/* ---------------- Récurrence ----------------
   recurrence = null
     | { type:'daily' }
     | { type:'weekly', days:[0..6] }   (0 = dimanche … 6 = samedi)
     | { type:'monthly', day:1..31 }    (mois courts : dernier jour du mois)
   dueAt = occurrence courante/prochaine, heure murale Asia/Jerusalem.
   Les rappels sont générés pour l'occurrence courante ET la suivante,
   pour qu'un rappel « 15 min avant » de demain existe déjà aujourd'hui
   même si l'occurrence d'aujourd'hui n'est pas encore cochée faite. */
function normalizeRecurrence(rec) {
  if (!rec || typeof rec !== 'object') return null;
  if (rec.type === 'daily') return { type: 'daily' };
  if (rec.type === 'weekly') {
    const days = [...new Set((Array.isArray(rec.days) ? rec.days : [])
      .map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    return days.length ? { type: 'weekly', days } : null;
  }
  if (rec.type === 'monthly') {
    const day = Number(rec.day);
    return Number.isInteger(day) && day >= 1 && day <= 31 ? { type: 'monthly', day } : null;
  }
  if (rec.type === 'yearly') {
    const month = Number(rec.month); const day = Number(rec.day);
    return Number.isInteger(month) && month >= 1 && month <= 12
      && Number.isInteger(day) && day >= 1 && day <= 31 ? { type: 'yearly', month, day } : null;
  }
  return null;
}
const ymdWeekday = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
function addDaysYmd(y, m, d, n) {
  const dt = new Date(Date.UTC(y, m - 1, d) + n * 86400000);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}
/* Première occurrence à partir de l'instant de départ (inclus), à la même
   heure murale. Ex. hebdo lun+jeu avec départ un mercredi → jeudi. */
function firstOccurrence(startAt, recurrence) {
  if (!recurrence) return startAt;
  const p = tzParts(startAt);
  if (recurrence.type === 'daily') return startAt;
  if (recurrence.type === 'weekly') {
    for (let i = 0; i < 8; i++) {
      const d = addDaysYmd(p.year, p.month, p.day, i);
      if (recurrence.days.includes(ymdWeekday(d.year, d.month, d.day))) {
        const at = jerusalemInstant(d.year, d.month, d.day, p.hour, p.minute);
        if (at >= startAt) return at;
      }
    }
    return startAt;
  }
  if (recurrence.type === 'monthly') {
    let { year, month } = p;
    for (let i = 0; i < 3; i++) {
      const day = Math.min(recurrence.day, daysInMonth(year, month));
      const at = jerusalemInstant(year, month, day, p.hour, p.minute);
      if (at >= startAt) return at;
      month++; if (month > 12) { month = 1; year++; }
    }
    return startAt;
  }
  if (recurrence.type === 'yearly') {
    for (let i = 0; i < 3; i++) {
      const year = p.year + i;
      const day = Math.min(recurrence.day, daysInMonth(year, recurrence.month));
      const at = jerusalemInstant(year, recurrence.month, day, p.hour, p.minute);
      if (at >= startAt) return at;
    }
    return startAt;
  }
  return startAt;
}
/* Occurrence strictement après celle donnée, même heure murale (DST géré). */
function nextOccurrence(dueAt, recurrence) {
  if (!recurrence) return null;
  const p = tzParts(dueAt);
  if (recurrence.type === 'daily') {
    const d = addDaysYmd(p.year, p.month, p.day, 1);
    return jerusalemInstant(d.year, d.month, d.day, p.hour, p.minute);
  }
  if (recurrence.type === 'weekly') {
    for (let i = 1; i <= 7; i++) {
      const d = addDaysYmd(p.year, p.month, p.day, i);
      if (recurrence.days.includes(ymdWeekday(d.year, d.month, d.day))) {
        return jerusalemInstant(d.year, d.month, d.day, p.hour, p.minute);
      }
    }
    return null;
  }
  if (recurrence.type === 'monthly') {
    let year = p.year, month = p.month + 1;
    if (month > 12) { month = 1; year++; }
    const day = Math.min(recurrence.day, daysInMonth(year, month));
    return jerusalemInstant(year, month, day, p.hour, p.minute);
  }
  if (recurrence.type === 'yearly') {
    const year = p.year + 1;
    const day = Math.min(recurrence.day, daysInMonth(year, recurrence.month));
    return jerusalemInstant(year, recurrence.month, day, p.hour, p.minute);
  }
  return null;
}
/* S'assure que les rappels existent pour l'occurrence courante et la
   suivante, sans écraser ceux déjà envoyés / en cours de réessai. */
function ensureOccurrenceReminders(task) {
  if (!Array.isArray(task.reminderSpecs)) {
    task.reminderSpecs = normalizeReminderSpecs(task.reminders);
  }
  task.reminders = Array.isArray(task.reminders) ? task.reminders : [];
  const occurrences = [task.dueAt];
  const next = nextOccurrence(task.dueAt, task.recurrence);
  if (next) occurrences.push(next);
  for (const occ of occurrences) {
    for (const built of buildReminders(task.reminderSpecs, occ)) {
      const exists = task.reminders.some((r) => r.kind === built.kind &&
        (r.occurrenceDueAt === occ || (!r.occurrenceDueAt && occ === task.dueAt)));
      if (!exists) task.reminders.push(built);
    }
  }
  for (const r of task.reminders) if (!r.occurrenceDueAt) r.occurrenceDueAt = task.dueAt;
  task.reminders.sort((a, b) => a.at - b.at);
}
/* Reset quotidien du « je m'en occupe » à 20:00 Asia/Jerusalem
   (demande יונתן 2026-12-27 18:27-18:28 : Ella a récupéré לירוי à
   16:30, à quelle heure disparaît-elle ? Réponse retenue : 20:00).
   Le reset est le premier 20:00 STRICTEMENT APRÈS l'heure de
   l'occurrence, jamais un 20:00 aveugle : un claim pris le matin
   pour une tâche de 16:30 n'est pas effacé avant la tâche, il
   disparaît à 20:00 le soir même ; une tâche de 21:00 garde son
   claim jusqu'au lendemain 20:00. Avant ce correctif, le claim
   restait jusqu'à l'occurrence suivante (dimanche 16:30 -> mardi
   16:30 pour récupérer לירוי) sauf appui sur « בוצע ». */
/* יונתן 2026-12-27 18:29-18:32 : sur une tâche à plusieurs, un seul
   bouton, « אני מטפל/ת בזה », pas de « בוצע » séparé, et l'appui vaut
   aussi « fait » : la tâche passe en faites / à l'occurrence
   suivante. Garde-fou : seulement à partir de l'heure de la tâche.
   Appuyer avant (Ella réserve récupérer לירוי à 15:00 pour 16:30)
   réserve sans marquer fait avant l'heure ; appuyer à/après 16:30
   confirme fait. Sans confirmation, le reset de 20:00 ci-dessous
   libère quand même le claim et avance la série. */
function claimCompletesTask(task, now = Date.now()) {
  return !!task && !task.done && now >= task.dueAt;
}
function recurringClaimResetAt(dueAt) {
  const p = tzParts(dueAt);
  const sameDay = jerusalemInstant(p.year, p.month, p.day, 20, 0);
  if (sameDay > dueAt) return sameDay;
  const d = addDaysYmd(p.year, p.month, p.day, 1);
  return jerusalemInstant(d.year, d.month, d.day, 20, 0);
}
/* Fait avancer une tâche récurrente : occurrence cochée faite, ou
   reset de 20:00 passé (l'occurrence du jour, faite ou non, laisse
   la place à la suivante et le claim repart à zéro). Renvoie true
   si dueAt a changé. */
function advanceRecurringTask(task, now = Date.now(), { completed = false } = {}) {
  const recurrence = normalizeRecurrence(task.recurrence);
  if (!recurrence) return false;
  task.recurrence = recurrence;
  let due = task.dueAt;
  if (completed || task.done) {
    due = nextOccurrence(due, recurrence);
    while (due && due <= now) due = nextOccurrence(due, recurrence); // sauter les occurrences manquées
  } else {
    let next = nextOccurrence(due, recurrence);
    while (next && recurringClaimResetAt(due) <= now) { due = next; next = nextOccurrence(due, recurrence); }
  }
  if (!due || due === task.dueAt) { ensureOccurrenceReminders(task); return false; }
  const previousDue = task.dueAt;
  task.dueAt = due;
  task.done = false;
  task.doneBy = null;
  delete task.doneAt;
  task.claim = null; // « je m'en occupe » repart à zéro à chaque occurrence
  delete task.pickupPrompt; // question T-30 repart à zéro aussi
  task.lastOccurrenceDueAt = previousDue;
  /* Retirer les rappels des occurrences passées/complétées, garder ceux
     de la nouvelle occurrence courante et générer la suivante. */
  task.reminders = (task.reminders || []).filter((r) => (r.occurrenceDueAt || previousDue) >= due);
  ensureOccurrenceReminders(task);
  return true;
}
function rollRecurringTasks(now = Date.now()) {
  let changed = false;
  for (const task of db.tasks) {
    if (task.recurrence && advanceRecurringTask(task, now)) changed = true;
    else if (task.recurrence) {
      const before = (task.reminders || []).length;
      ensureOccurrenceReminders(task);
      if ((task.reminders || []).length !== before) changed = true;
    }
  }
  return changed;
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
    const recipient0 = db.users.find((u) => u.id === userId);
    const payload0 = typeof payload === 'function' ? payload(recipient0) : payload;
    const mine = {
      sent: 0, failed: 0, devices: targets.length, removed: 0, errors: [],
      /* Diagnostic admin : langue et texte réellement envoyés à ce membre. */
      payloadTitle: payload0?.title || null, payloadBody: payload0?.body || null,
      payloadLang: normLang(recipient0?.language),
    };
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
        /* 404/410 seulement : abonnement mort. 400/401/403 peuvent être
           transitoires (clé, payload, service push) : ne jamais supprimer
           un abonnement qui marchait sur une erreur temporaire. */
        if ([404, 410].includes(code)) {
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

/* Emoji du rappel selon le titre de la tâche (validé par יונתן le
   2026-12-29) : on cherche dans les titres FR et HE, le premier
   thème reconnu gagne, sinon ⏰. */
function taskReminderEmoji(task) {
  const text = [task.title, task.titles?.fr, task.titles?.he].filter(Boolean).join(' ').toLowerCase();
  const rules = [
    ['🎂', /anniversaire|יום הולדת/],
    ['🛂', /passeport|דרכון/],
    ['💍', /mariage|חתונה/],
    ['🏦', /banque|hapoalim|בנק|הפועלים/],
    ['💊', /médicament|medicament|תרופה|תרופות/],
    ['🩺', /docteur|médecin|medecin|rendez-vous médical|רופא|רופאה|מכבי/],
    ['🏀', /basket|כדורסל/],
    ['🛒', /courses|קניות|supermarché|supermarche/],
    ['📚', /révision|revision|réviser|reviser|לימודים|ללמוד|חזרה/],
    ['🎒', /récupérer|recuperer|aller chercher|école|ecole|לאסוף|בית ספר|צהרון/],
  ];
  for (const [emoji, re] of rules) if (re.test(text)) return emoji;
  return '⏰';
}
function taskPayload(task, kind, occurrenceDueAt = task.dueAt) {
  return (recipient) => {
    const lang = normLang(recipient?.language);
    const names = task.assigneeIds
      .map((id) => displayName(db.users.find((u) => u.id === id), lang, recipient)).filter(Boolean).join(', ');
    const when = new Date(occurrenceDueAt).toLocaleString(lang === 'he' ? 'he-IL' : 'fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Jerusalem',
    });
    const shown = (task.titles && task.titles[lang]) || task.title;
    return { title: kind === 'reminderTitle' ? `${taskReminderEmoji(task)} HomeFlow` : t(lang, kind), body: `${shown} — ${STR[lang].forNames(names)}, ${when}`, url: '/', tag: 'task-' + task.id + '-' + occurrenceDueAt };
  };
}


/* ---------------- Contrôles / מבחנים + devoirs importants ----------------
   Juste le jour et la matière (pas de pages/chapitres, trop lourd :
   demande de יונתן). Rappels à l'enfant + aux admins : 7 jours,
   3 jours, 2 jours et veille, toujours à 20:00 Asia/Jerusalem,
   dans la langue de chacun. */
const EXAM_TYPES = ['exam', 'homework'];
/* Rappels configurables par contrôle (demande יונתן) :
   7 / 6 / 5 / 4 / 3 / 2 / 1 jour avant, toujours à 20h ;
   « veille » = 1 jour avant 20h (pas de doublon, pas de matin même).
   Aucun défaut pré-coché : l'utilisateur choisit. */
const EXAM_REMINDER_SPECS = ['d7', 'd6', 'd5', 'd4', 'd3', 'd2', 'veille', 'daily1430'];
const EXAM_REMINDER_DEFAULT = []; // aucun rappel pré-choisi (demande יונתן) : l'utilisateur coche
const EXAM_REMINDER_DAYS = [7, 3, 2, 1];
function normalizeExamReminderSpecs(specs) {
  if (!Array.isArray(specs)) return [...EXAM_REMINDER_DEFAULT];
  const clean = EXAM_REMINDER_SPECS.filter((s) => specs.includes(s));
  return clean;
}
const SUBJECT_DICT = [
  { fr: 'Maths', he: 'מתמטיקה', aliases: ['maths','math','mathématiques','mathematiques','מתמטיקה','חשבון'] },
  { fr: 'Hébreu', he: 'עברית', aliases: ['hébreu','hebreu','עברית','לשון'] },
  { fr: 'Anglais', he: 'אנגלית', aliases: ['anglais','english','אנגלית'] },
  { fr: 'Mikra', he: 'מקרא', aliases: ['mikra','מקרא','bible','tanakh','תנ"ך','תנך'] },
  { fr: 'Sciences', he: 'מדעים', aliases: ['sciences','science','מדעים','מדע'] },
  { fr: 'Histoire', he: 'היסטוריה', aliases: ['histoire','היסטוריה','הסטוריה'] },
  { fr: 'Géographie', he: 'גאוגרפיה', aliases: ['géographie','geographie','גאוגרפיה','גיאוגרפיה'] },
  { fr: 'Géométrie', he: 'גאומטריה', aliases: ['géométrie','geometrie','גאומטריה','הנדסה'] },
  { fr: 'Informatique', he: 'מדעי המחשב', aliases: ['informatique','מדעי המחשב','מדעי מחשב','מחשבים'] },
  { fr: 'Physique', he: 'פיזיקה', aliases: ['physique','פיזיקה','פיסיקה'] },
  { fr: 'Compétences de langue', he: 'כישורי שפה', aliases: ['compétences de langue','competences de langue','כישורי שפה'] },
  { fr: 'Sport', he: 'חנ"ג', aliases: ['sport','éducation physique','education physique','חנ"ג','חנ״ג','חינוך גופני'] },
  { fr: 'Théâtre', he: 'תיאטרון', aliases: ['théâtre','theatre','תיאטרון'] },
  { fr: 'Compétences de vie', he: 'כישורי חיים', aliases: ['compétences de vie','competences de vie','כישורי חיים'] },
  { fr: 'Miftach Halev', he: 'מפתח הלב', aliases: ['miftach halev','מפתח הלב'] },
  { fr: 'Patrimoine', he: 'שבילי מורשת', aliases: ['patrimoine','שבילי מורשת','מורשת'] },
  { fr: 'Moledet', he: 'מולדת', aliases: ['moledet','מולדת','patrie'] },
];
function subjectDictLookup(subject) {
  const n = normName(subject);
  return SUBJECT_DICT.find((e) => e.aliases.some((a) => normName(a) === n)) || null;
}
async function localizedSubject(subject, authorLang) {
  const hit = subjectDictLookup(subject);
  if (hit) return { subjects: { fr: hit.fr, he: hit.he }, pending: [] };
  const localized = await localizedTitles(subject, authorLang);
  return { subjects: localized.titles, pending: localized.pending };
}
function parseExamDate(dateStr, timeStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || ''));
  const hour = tm ? Number(tm[1]) : 8;   // heure optionnelle, matin par défaut
  const minute = tm ? Number(tm[2]) : 0;
  if (hour > 23 || minute > 59) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: tm ? `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}` : null,
    dueAt: jerusalemInstant(y, mo, d, hour, minute), y, mo, d };
}
/* Instants de rappel selon les specs choisies : jours avant à 20:00
   Asia/Jerusalem, veille = 1 jour avant 20:00. DST géré. */
function examReminderInstants(dueAt, specs) {
  const p = tzParts(Number(dueAt));
  const chosen = normalizeExamReminderSpecs(specs);
  return chosen.flatMap((spec) => {
    if (spec === 'daily1430') {
      /* Demande יונתן 2026-12-29 : rappel de révision chaque jour à
         14:30 Asia/Jerusalem pendant la semaine avant le מבחן,
         sauf le samedi (Shabbat), dernier rappel la veille. */
      return [7, 6, 5, 4, 3, 2, 1].flatMap((days) => {
        const d = addDaysYmd(p.year, p.month, p.day, -days);
        if (ymdWeekday(d.year, d.month, d.day) === 6) return [];
        return [{ kind: `exam-daily1430-d${days}`, spec, days,
          at: jerusalemInstant(d.year, d.month, d.day, 14, 30),
          sent: false, attempts: 0, occurrenceDueAt: Number(dueAt) }];
      });
    }
    const days = spec === 'veille' ? 1 : Number(spec.slice(1));
    const d = addDaysYmd(p.year, p.month, p.day, -days);
    return [{ kind: `exam-d${days}`, spec, days,
      at: jerusalemInstant(d.year, d.month, d.day, 20, 0),
      sent: false, attempts: 0, occurrenceDueAt: Number(dueAt) }];
  }).filter((r) => r.at < Number(dueAt)).sort((a, b) => a.at - b.at);
}

/* Automatisation e-mails école -> HomeFlow (demande יונתן 2026-12-26) :
   endpoint d'import protégé par clé privée (seul son SHA-256 est ici,
   dépôt public). Dédoublonnage sémantique enfant+type+date+matière
   normalisée FR/HE + clé source Gmail : aucun doublon au réimport. */
const AUTOMATION_KEY_SHA256 = '7b3370ff25a3bb49916477e55e2e3c2755ad6f8de4b54742ec41220883051dc9';
function automationAuthorized(req) {
  const key = String(req.headers['x-homeflow-automation-key'] || '');
  if (!key) return false;
  const digest = crypto.createHash('sha256').update(key).digest();
  const expected = Buffer.from(process.env.HOMEFLOW_AUTOMATION_KEY_SHA256 || AUTOMATION_KEY_SHA256, 'hex');
  return digest.length === expected.length && crypto.timingSafeEqual(digest, expected);
}
function normalizedSubjectKey(subject) {
  const hit = subjectDictLookup(subject);
  return normName(hit ? hit.fr : subject).replace(/\s+/g, ' ').trim();
}
function examDuplicate(existing, candidate) {
  if (!existing || existing.childId !== candidate.childId || existing.type !== candidate.type
      || existing.date !== candidate.date) return false;
  if (candidate.sourceKey && existing.sourceKey === candidate.sourceKey) return true;
  const keys = [existing.subject, existing.subjects?.fr, existing.subjects?.he]
    .filter(Boolean).map(normalizedSubjectKey);
  return keys.includes(normalizedSubjectKey(candidate.subject));
}
function findExamChild(users, child) {
  const c = normName(child);
  const names = c === 'yair' || child === 'יאיר' ? ['yair','יאיר']
    : c === 'ella' || child === 'אלה' ? ['ella','אלה'] : null;
  if (!names) return null;
  return (users || []).find((u) => isExamChild(u) && (
    names.includes(normName(u.username)) || names.includes(normName(u.name))
    || names.includes(normName(u.nameFr)) || names.includes(u.nameHe) || names.includes(u.name))) || null;
}


/* Tâches dictées par יונתן via Muse : création/lecture automatisée
   protégée par la même clé privée que l'import école. Idempotent par
   sourceKey, et aussi par échéance + destinataires exacts + titre
   FR/HE, pour ne jamais créer deux fois la même tâche dictée.
   Aucune notification à la création : seuls les rappels choisis
   partiront, aux destinataires exacts de la tâche. */
function automationTaskUser(users, key) {
  const aliases = {
    yonathan: [['yonathan','yonatan','jonathan','papa'], ['יונתן','אבא']],
    deborah: [['deborah','maman'], ['דבורה','אמא']],
    yair: [['yair'], ['יאיר']],
    ella: [['ella'], ['אלה']],
    liroy: [['liroy','leroy'], ['לירוי']],
  }[normName(key)];
  if (!aliases) return null;
  return (users || []).find((u) => isNamedUser(u, aliases[0], aliases[1])) || null;
}
function automationTaskSummary(task) {
  const assignees = (task.assigneeIds || []).map((id) => {
    const u = db.users.find((x) => x.id === id);
    return {
      nameFr: u?.nameFr || knownNames(u)?.fr || u?.name || null,
      nameHe: u?.nameHe || knownNames(u)?.he || u?.name || null,
      pushDevices: db.pushSubs.filter((sub) => sub.userId === id).length,
    };
  });
  return {
    id: task.id,
    titleFr: task.titles?.fr || task.title,
    titleHe: task.titles?.he || task.title,
    dueAt: task.dueAt,
    dueAtIso: new Date(task.dueAt).toISOString(),
    assignees,
    reminderSpecs: task.reminderSpecs || [],
    reminders: (task.reminders || []).map((r) => ({
      kind: r.kind, at: r.at, atIso: new Date(r.at).toISOString(),
      sent: !!r.sent, attempts: r.attempts || 0,
      occurrenceDueAt: r.occurrenceDueAt || task.dueAt,
    })).sort((a, b) => a.at - b.at),
    done: !!task.done,
    location: normalizeTaskLocation(task.location),
    recurrence: task.recurrence || null,
    sourceKey: task.sourceKey || task.seedKey || null,
    createdAt: task.createdAt || null,
  };
}
function automationTaskMeta() {
  return {
    version: APP_VERSION,
    users: db.users.length,
    sessions: db.sessions.length,
    pushSubscriptions: db.pushSubs.length,
    storage: store.kind,
    persistent: store.persistent,
  };
}
function automationExamSummary(exam) {
  const child = db.users.find((u) => u.id === exam.childId);
  return {
    id: exam.id,
    type: exam.type,
    child: {
      nameFr: child?.nameFr || knownNames(child)?.fr || child?.name || null,
      nameHe: child?.nameHe || knownNames(child)?.he || child?.name || null,
      pushDevices: db.pushSubs.filter((sub) => sub.userId === exam.childId).length,
    },
    subject: exam.subject,
    subjectFr: exam.subjects?.fr || exam.subject,
    subjectHe: exam.subjects?.he || exam.subject,
    date: exam.date,
    time: exam.time || null,
    dueAt: exam.dueAt,
    dueAtIso: new Date(exam.dueAt).toISOString(),
    reminderSpecs: exam.reminderSpecs || [],
    reminders: (exam.reminders || []).map((r) => ({
      kind: r.kind, spec: r.spec || null, days: r.days || null,
      at: r.at, atIso: new Date(r.at).toISOString(),
      sent: !!r.sent, attempts: r.attempts || 0,
      occurrenceDueAt: r.occurrenceDueAt || exam.dueAt,
    })).sort((a, b) => a.at - b.at),
    done: !!exam.done,
    source: exam.source || null,
    sourceKey: exam.sourceKey || null,
    createdAt: exam.createdAt || null,
  };
}

/* Seed ponctuel approuvé par יונתן le 2026-12-26 : tâches + contrôles
   d'Ella et Yair pour la semaine du 27/12/2026. Idempotent : marqueur
   persistant + déduplication par titre/date/destinataire, aucun doublon
   au redéploiement. Pas de concours d'orthographe (participation
   inconnue), pas de récupération de לירוי (parents). */
const SEED_WEEK_KEY = 'semaine-2026-12-27-ella-yair-v1';
function seedWeekEllaYair(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.exams ||= []; state.seeds ||= {};
  if (state.seeds[SEED_WEEK_KEY]) return false;
  const find = (...names) => state.users.find((u) =>
    names.includes(normName(u.username)) || names.includes(normName(u.name))
    || names.includes(normName(u.nameFr)) || names.includes(u.nameHe));
  const yonathan = find('yonathan', 'yonatan', 'jonathan', 'יונתן');
  const ella = find('ella', 'אלה');
  const yair = find('yair', 'יאיר');
  if (!yonathan || !ella || !yair) return false; // réessai au prochain démarrage
  const at = (d, h, m = 0) => jerusalemInstant(2026, 12, d, h, m);
  const taskDefs = [
    { who: ella, dueAt: at(27, 8), specs: ['veille', 'matin'],
      fr: 'Devoirs de Mikra : 5 questions dans le cahier',
      he: 'שיעורי בית במקרא: 5 שאלות במחברת' },
    { who: yair, dueAt: at(27, 8, 20), specs: ['m15', 'exact'],
      fr: "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école",
      he: 'ללכת למזכירות לקחת אישור למכבי על שבירת שורש כף היד בבית הספר' },
    { who: ella, dueAt: at(28, 8), specs: ['veille', 'matin'],
      fr: 'Devoirs de géographie pages 78-84',
      he: 'שיעורי בית בגאוגרפיה, עמודים 78-84' },
    { who: yair, dueAt: at(28, 12, 15), specs: ['veille', 'heure'],
      fr: 'Examen de rattrapage à Shamir', he: 'מבחן חוזר בתיכון שמיר' },
    { who: yair, dueAt: at(31, 12, 15), specs: ['veille', 'heure'],
      fr: 'Examen de rattrapage à Shamir', he: 'מבחן חוזר בתיכון שמיר' },
  ];
  const created = { tasks: [], exams: [] };
  for (const def of taskDefs) {
    const exists = state.tasks.some((t) => t.dueAt === def.dueAt
      && (t.assigneeIds || []).includes(def.who.id)
      && (t.title === def.fr || t.titles?.fr === def.fr));
    if (exists) continue;
    const task = {
      id: uid(), title: def.fr, titleLang: 'fr',
      titles: { fr: def.fr, he: def.he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt: def.dueAt, startAt: def.dueAt, recurrence: null,
      reminderSpecs: [...def.specs], reminders: buildReminders(def.specs, def.dueAt),
      done: false, doneBy: null, claim: null,
      assigneeIds: [def.who.id], createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_WEEK_KEY,
    };
    state.tasks.push(task); created.tasks.push(task.id);
  }
  const examDefs = [
    { type: 'homework', date: '2026-12-27', dueAt: at(27, 8), specs: ['veille'],
      subject: 'Mikra', subjects: { fr: 'Mikra', he: 'מקרא' } },
    { type: 'exam', date: '2026-12-28', dueAt: at(28, 8), specs: ['d2', 'veille'],
      subject: 'Maths', subjects: { fr: 'Maths', he: 'מתמטיקה' } },
    { type: 'homework', date: '2026-12-28', dueAt: at(28, 8), specs: ['d2', 'veille'],
      subject: 'Géographie', subjects: { fr: 'Géographie', he: 'גאוגרפיה' } },
  ];
  for (const def of examDefs) {
    const exists = state.exams.some((e) => e.childId === ella.id && e.type === def.type
      && e.date === def.date && (e.subject === def.subject || e.subjects?.fr === def.subjects.fr));
    if (exists) continue;
    const exam = {
      id: uid(), type: def.type, childId: ella.id,
      subject: def.subject, subjectLang: 'fr', subjects: { ...def.subjects },
      translationPending: [], date: def.date, time: null, dueAt: def.dueAt,
      reminderSpecs: [...def.specs],
      reminders: examReminderInstants(def.dueAt, def.specs),
      createdBy: yonathan.id, createdAt: now, seedKey: SEED_WEEK_KEY,
    };
    state.exams.push(exam); created.exams.push(exam.id);
  }
  state.seeds[SEED_WEEK_KEY] = { at: now, ...created };
  console.log(`[seed] semaine Ella/Yair : ${created.tasks.length} tâche(s), ${created.exams.length} contrôle(s)/devoir(s) ajoutés.`);
  return true;
}



/* Notes de Yair (captures Mashov envoyées par יונתן le 2026-12-27
   23:48, validées 23:54) : matière, date et note seulement, 27 notes.
   Zone repliable dans Contrôles, aucun nouvel onglet, visible par
   Yair lui-même et les admins seulement. Idempotent : marqueur +
   déduplication matière/date/note/occurrence, aucun doublon. */
const SEED_YAIR_GRADES_KEY = 'yair-notes-mashov-2026-12-27-v1';
const YAIR_GRADE_SUBJECTS = {
  'עברית': 'Hébreu', 'מבוא למדעים': 'Introduction aux sciences', 'תנ"ך': 'Tanakh',
  'מדעי המחשב': 'Informatique', 'אנגלית': 'Anglais', 'היסטוריה': 'Histoire',
  'מתמטיקה': 'Maths', 'פיזיקה': 'Physique', 'חינוך גופני': 'Sport',
};
const YAIR_GRADES = [
  ['עברית','2026-12-20',66],['מבוא למדעים','2026-11-29',85],['תנ"ך','2026-11-29',100],
  ['מדעי המחשב','2026-11-26',80],['אנגלית','2026-11-24',70],['אנגלית','2026-11-24',51],
  ['היסטוריה','2026-11-23',46],['מתמטיקה','2026-11-08',68],['מתמטיקה','2026-11-08',45],
  ['עברית','2026-11-02',69],['מדעי המחשב','2026-10-29',90],['אנגלית','2026-10-28',80],
  ['אנגלית','2026-10-28',0],['פיזיקה','2026-10-20',27],['היסטוריה','2026-10-18',100],
  ['חינוך גופני','2026-10-13',85],['חינוך גופני','2026-10-13',85],['חינוך גופני','2026-10-13',100],
  ['חינוך גופני','2026-10-13',72],['חינוך גופני','2026-10-13',90],['חינוך גופני','2026-10-13',1],
  ['אנגלית','2026-10-08',64],['אנגלית','2026-10-08',41],['אנגלית','2026-10-08',53],
  ['מדעי המחשב','2026-10-08',68],['מתמטיקה','2026-09-16',80],['מתמטיקה','2026-09-16',90],
];
const SEED_YAIR_GRADES_CORRECTION_KEY = 'yair-notes-mashov-2027-01-01-correction-v1';
function seedYairGrades(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.grades ||= []; state.seeds ||= {};
  if (state.seeds[SEED_YAIR_GRADES_KEY]) {
    if (state.seeds[SEED_YAIR_GRADES_CORRECTION_KEY]) return false;
    const existing = state.grades.find((g) => g.date === '2026-12-20'
      && (g.subjects?.he === 'עברית' || g.subject === 'עברית') && g.grade === 65);
    if (existing) existing.grade = 66;
    state.seeds[SEED_YAIR_GRADES_CORRECTION_KEY] = { at: now, corrected: existing ? 1 : 0 };
    console.log(`[seed] correction note hébreu Yair 20/12/2026 : ${existing ? '65 -> 66' : 'déjà corrigée/absente'}.`);
    return true;
  }
  const yair = state.users.find((u) =>
    ['yair','יאיר'].includes(normName(u.username)) || ['yair','יאיר'].includes(normName(u.name))
    || ['yair','יאיר'].includes(normName(u.nameFr)) || u.nameHe === 'יאיר' || u.name === 'יאיר');
  if (!yair) return false; // réessai au prochain démarrage
  const seen = new Map();
  let created = 0;
  for (const [subjectHe, date, grade] of YAIR_GRADES) {
    const base = `${subjectHe}|${date}|${grade}`;
    const occurrence = (seen.get(base) || 0) + 1; seen.set(base, occurrence);
    const seedKey = `${SEED_YAIR_GRADES_KEY}|${base}|${occurrence}`;
    if (state.grades.some((g) => g.seedKey === seedKey)) continue;
    state.grades.push({
      id: uid(), childId: yair.id, date, grade,
      subjects: { fr: YAIR_GRADE_SUBJECTS[subjectHe] || subjectHe, he: subjectHe },
      seedKey, createdAt: now,
    });
    created++;
  }
  state.seeds[SEED_YAIR_GRADES_KEY] = { at: now, childId: yair.id, count: YAIR_GRADES.length, created };
  console.log(`[seed] notes de Yair : ${created} note(s) ajoutée(s), ${YAIR_GRADES.length} au total.`);
  return true;
}
function gradeForUser(grade, lang) {
  const subjects = grade.subjects || { fr: grade.subject || '', he: grade.subject || '' };
  return { id: grade.id, childId: grade.childId, date: grade.date, grade: grade.grade,
    subject: subjects[normLang(lang)] || subjects.he || subjects.fr, subjects };
}

/* Seed ponctuel approuvé par יונתן le 2026-12-26 19:52 : rendez-vous
   médecin de Yair le 2027-01-03 18:10, pour Yonathan, Yair et Deborah,
   rappels 2 jours et 1 jour avant (20:00 Asia/Jerusalem). Idempotent :
   marqueur persistant + déduplication titre/date, aucun doublon. */
const SEED_YAIR_DOCTOR_KEY = 'yair-docteur-2027-01-03-v1';
function seedYairDoctor(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.seeds ||= {};
  if (state.seeds[SEED_YAIR_DOCTOR_KEY]) return false;
  const find = (...names) => state.users.find((u) =>
    names.includes(normName(u.username)) || names.includes(normName(u.name))
    || names.includes(normName(u.nameFr)) || names.includes(u.nameHe));
  const yonathan = find('yonathan', 'yonatan', 'jonathan', 'יונתן');
  const yair = find('yair', 'יאיר');
  const deborah = find('deborah', 'דבורה');
  if (!yonathan || !yair || !deborah) return false;
  const fr = 'Rendez-vous de Yair chez le docteur Bar, 3 rue Hanetzah, Ramat Hasharon';
  const he = 'תור ליאיר אצל ד״ר באר, הנצח 3, רמת השרון';
  const dueAt = jerusalemInstant(2027, 1, 3, 18, 10);
  const specs = ['d2', 'veille'];
  const exists = state.tasks.some((t) => t.dueAt === dueAt
    && (t.title === fr || t.titles?.fr === fr || t.titles?.he === he));
  const created = [];
  if (!exists) {
    const task = {
      id: uid(), title: fr, titleLang: 'fr',
      titles: { fr, he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence: null,
      reminderSpecs: [...specs], reminders: buildReminders(specs, dueAt),
      done: false, doneBy: null, claim: null,
      assigneeIds: [yonathan.id, yair.id, deborah.id],
      createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_YAIR_DOCTOR_KEY,
    };
    state.tasks.push(task); created.push(task.id);
  }
  state.seeds[SEED_YAIR_DOCTOR_KEY] = { at: now, tasks: created };
  console.log(`[seed] rendez-vous docteur Yair : ${created.length} tâche ajoutée.`);
  return true;
}


/* Seed ponctuel demandé par יונתן le 2026-12-27 18:13 : aller chercher
   les médicaments de Yair, vendredi 2027-01-01 08:00, tâche pour
   Yonathan seul, rappels 30 min avant (07:30) et à l'heure (08:00).
   Idempotent : marqueur persistant + déduplication titre/date. */
const SEED_YAIR_MEDICINES_KEY = 'yair-medicaments-2027-01-01-v1';
function seedYairMedicines(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.seeds ||= {};
  if (state.seeds[SEED_YAIR_MEDICINES_KEY]) return false;
  const yonathan = state.users.find((u) =>
    ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.username))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.name))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן');
  if (!yonathan) return false;
  const fr = 'Aller chercher les médicaments de Yair';
  const he = 'ללכת לקחת את התרופות של יאיר';
  const dueAt = jerusalemInstant(2027, 1, 1, 8, 0);
  const specs = ['m30', 'exact'];
  const exists = state.tasks.some((t) => t.dueAt === dueAt
    && (t.assigneeIds || []).includes(yonathan.id)
    && (t.title === fr || t.titles?.fr === fr || t.titles?.he === he));
  const created = [];
  if (!exists) {
    const task = {
      id: uid(), title: fr, titleLang: 'fr',
      titles: { fr, he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence: null,
      reminderSpecs: [...specs], reminders: buildReminders(specs, dueAt),
      done: false, doneBy: null, claim: null,
      assigneeIds: [yonathan.id],
      createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_YAIR_MEDICINES_KEY,
    };
    state.tasks.push(task); created.push(task.id);
  }
  state.seeds[SEED_YAIR_MEDICINES_KEY] = { at: now, tasks: created };
  console.log(`[seed] médicaments Yair : ${created.length} tâche ajoutée.`);
  return true;
}


/* Seed ponctuel demandé par יונתן le 2026-12-28 21:29 : retrait
   d'argent à la banque Hapoalim, tâche pour Yonathan seul, échéance
   2027-01-04 12:00, rappels 2026-12-29 12:00 et 2027-01-04 12:00
   (Asia/Jerusalem). Idempotent : marqueur + déduplication titre/date. */
const SEED_YONATHAN_HAPOALIM_KEY = 'yonathan-hapoalim-2027-01-04-v1';
function seedYonathanHapoalim(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.seeds ||= {};
  if (state.seeds[SEED_YONATHAN_HAPOALIM_KEY]) return false;
  const yonathan = state.users.find((u) =>
    ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.username))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.name))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן');
  if (!yonathan) return false;
  const fr = "Retrait d'argent à la banque Hapoalim";
  const he = 'משיכת כסף מבנק הפועלים';
  const dueAt = jerusalemInstant(2027, 1, 4, 12, 0);
  const reminders = [
    { kind: 'rappel-2026-12-29-midi', at: jerusalemInstant(2026, 12, 29, 12, 0), sent: false, attempts: 0, occurrenceDueAt: dueAt },
    { kind: 'exact', at: dueAt, sent: false, attempts: 0, occurrenceDueAt: dueAt },
  ];
  const exists = state.tasks.some((t) => t.dueAt === dueAt
    && (t.assigneeIds || []).includes(yonathan.id)
    && (t.title === fr || t.titles?.fr === fr || t.titles?.he === he));
  const created = [];
  if (!exists) {
    const task = {
      id: uid(), title: fr, titleLang: 'fr',
      titles: { fr, he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence: null,
      reminderSpecs: ['exact'], reminders,
      done: false, doneBy: null, claim: null,
      assigneeIds: [yonathan.id],
      createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_YONATHAN_HAPOALIM_KEY,
    };
    state.tasks.push(task); created.push(task.id);
  }
  state.seeds[SEED_YONATHAN_HAPOALIM_KEY] = { at: now, tasks: created };
  console.log(`[seed] retrait Hapoalim Yonathan : ${created.length} tâche ajoutée.`);
  return true;
}


/* Seed ponctuel demandé par יונתן le 2026-12-29 08:41 : rattrapage
   du מבחן de maths d'Ella le mardi 2027-01-05 (la maîtresse teste
   ו'2 ce jour-là et veut qu'Ella le repasse après avoir révisé).
   Rappels de révision chaque jour à 14:30 Asia/Jerusalem, sauf
   Shabbat (samedi 2027-01-02) : 29, 30, 31 déc., 1er, 3 et 4 janv.
   Idempotent : marqueur persistant + déduplication enfant/date/
   matière ; si le contrôle existe déjà, on lui ajoute ces rappels
   sans doublon au lieu d'en créer un deuxième. */
const SEED_ELLA_MATHS_RETAKE_KEY = 'ella-maths-retake-2027-01-05-v1';
function seedEllaMathsRetake(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.exams ||= []; state.seeds ||= {};
  if (state.seeds[SEED_ELLA_MATHS_RETAKE_KEY]) return false;
  const find = (...names) => state.users.find((u) =>
    names.includes(normName(u.username)) || names.includes(normName(u.name))
    || names.includes(normName(u.nameFr)) || names.includes(u.nameHe));
  const yonathan = find('yonathan', 'yonatan', 'jonathan', 'יונתן');
  const ella = find('ella', 'אלה');
  if (!yonathan || !ella) return false;
  const dueAt = jerusalemInstant(2027, 1, 5, 8, 0);
  const specs = ['daily1430'];
  const generated = examReminderInstants(dueAt, specs);
  const exists = state.exams.find((e) => e.childId === ella.id && e.type === 'exam'
    && e.date === '2027-01-05'
    && [e.subject, e.subjects?.fr, e.subjects?.he].filter(Boolean)
      .map(normalizedSubjectKey).includes('maths'));
  const created = [];
  if (exists) {
    exists.reminderSpecs = normalizeExamReminderSpecs(
      [...(exists.reminderSpecs || []), ...specs]);
    exists.reminders = Array.isArray(exists.reminders) ? exists.reminders : [];
    for (const reminder of generated) {
      if (!exists.reminders.some((r) => r.at === reminder.at)) exists.reminders.push(reminder);
    }
    exists.reminders.sort((a, b) => a.at - b.at);
    created.push(exists.id);
  } else {
    const exam = {
      id: uid(), type: 'exam', childId: ella.id,
      subject: 'Maths', subjectLang: 'fr',
      subjects: { fr: 'Maths', he: 'מתמטיקה' },
      translationPending: [], date: '2027-01-05', time: null, dueAt,
      reminderSpecs: [...specs], reminders: generated,
      done: false, doneBy: null, doneAt: null,
      createdBy: yonathan.id, createdAt: now,
      source: 'yonathan-request-2026-12-29', seedKey: SEED_ELLA_MATHS_RETAKE_KEY,
    };
    state.exams.push(exam); created.push(exam.id);
  }
  state.seeds[SEED_ELLA_MATHS_RETAKE_KEY] = { at: now, exams: created };
  console.log(`[seed] rattrapage maths Ella 5 janv. : ${created.length} contrôle prêt, rappels 14:30 sauf Shabbat.`);
  return true;
}

/* Seed ponctuel demandé par יונתן le 2026-12-29 12:35 : déplacer
   dans HomeFlow les rappels Muse du mariage de Déborah (fille de sa
   cousine, il y va seul, 2027-01-20 09:00) et du passeport de לירוי
   (payer l'agra en ligne au tarif réduit le 2027-03-11 09:32, puis
   rendez-vous le 2027-03-18 11:48 à Bnei Brak rappelé le
   2027-03-17 09:32). Tâches pour Yonathan seul, mêmes horaires de
   rappel qu'avant. Idempotent : marqueur + déduplication titre/date. */
const SEED_WEDDING_PASSPORT_KEY = 'deborah-wedding-liroy-passport-2027-v1';
function seedWeddingPassportReminders(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.seeds ||= {};
  if (state.seeds[SEED_WEDDING_PASSPORT_KEY]) return false;
  const yonathan = state.users.find((u) =>
    ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.username))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.name))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן');
  if (!yonathan) return false;
  const defs = [
    {
      fr: "Mariage de Déborah, fille de ma cousine, aujourd'hui (j'y vais seul)",
      he: 'החתונה של דבורה, הבת של בת הדודה שלי, היום (אני הולך לבד)',
      dueAt: jerusalemInstant(2027, 1, 20, 9, 0),
      reminderSpecs: ['exact'],
      reminders: null,
    },
    {
      fr: "Payer l'agra du passeport de Liroy en ligne (tarif réduit)",
      he: 'לשלם את אגרת הדרכון של לירוי באינטרנט (מחיר מופחת)',
      dueAt: jerusalemInstant(2027, 3, 11, 9, 32),
      reminderSpecs: ['exact'],
      reminders: null,
    },
    {
      fr: 'Rendez-vous passeport de Liroy à Bnei Brak, 168 rue Zeev Jabotinsky (préparer les documents)',
      he: "תור לדרכון של לירוי בבני ברק, זאב ז'בוטינסקי 168 (להכין את המסמכים)",
      dueAt: jerusalemInstant(2027, 3, 18, 11, 48),
      reminderSpecs: [],
      reminders: [
        { kind: 'rappel-2027-03-17-matin', at: jerusalemInstant(2027, 3, 17, 9, 32), sent: false, attempts: 0, occurrenceDueAt: jerusalemInstant(2027, 3, 18, 11, 48) },
      ],
    },
  ];
  const created = [];
  for (const def of defs) {
    const exists = state.tasks.some((t) => t.dueAt === def.dueAt
      && (t.assigneeIds || []).includes(yonathan.id)
      && (t.title === def.fr || t.titles?.fr === def.fr || t.titles?.he === def.he));
    if (exists) continue;
    const task = {
      id: uid(), title: def.fr, titleLang: 'fr',
      titles: { fr: def.fr, he: def.he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt: def.dueAt, startAt: def.dueAt, recurrence: null,
      reminderSpecs: [...def.reminderSpecs],
      reminders: def.reminders || buildReminders(def.reminderSpecs, def.dueAt),
      done: false, doneBy: null, claim: null,
      assigneeIds: [yonathan.id],
      createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_WEDDING_PASSPORT_KEY,
    };
    state.tasks.push(task); created.push(task.id);
  }
  state.seeds[SEED_WEDDING_PASSPORT_KEY] = { at: now, tasks: created };
  console.log(`[seed] mariage Déborah + passeport לירוי : ${created.length} tâche(s) ajoutée(s).`);
  return true;
}

/* Seed ponctuel demandé par יונתן le 2026-12-29 13:44 : les
   3 ateliers parents de Meitar (climat de classe de לירוי, animés
   par שלי חרמץ), lundis 2027-01-18, 2027-01-25 et 2027-02-01 de
   20:00 à 21:30, dans HomeFlow pour Yonathan seul, rappel la veille
   à 20:00 Asia/Jerusalem. Idempotent : marqueur + déduplication
   titre/date. */
const SEED_MEITAR_WORKSHOPS_KEY = 'meitar-parent-workshops-2027-v1';
function seedMeitarWorkshops(state, now = Date.now()) {
  if (!state?.users?.length) return false;
  state.tasks ||= []; state.seeds ||= {};
  if (state.seeds[SEED_MEITAR_WORKSHOPS_KEY]) return false;
  const yonathan = state.users.find((u) =>
    ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.username))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.name))
    || ['yonathan', 'yonatan', 'jonathan'].includes(normName(u.nameFr))
    || u.nameHe === 'יונתן');
  if (!yonathan) return false;
  const fr = 'Atelier parents sur le climat de classe avec Meitar (20:00-21:30)';
  const he = 'סדנת הורים לאקלים כיתתי עם מיתר בהנחיית שלי חרמץ (20:00-21:30)';
  const dueAts = [
    jerusalemInstant(2027, 1, 18, 20, 0),
    jerusalemInstant(2027, 1, 25, 20, 0),
    jerusalemInstant(2027, 2, 1, 20, 0),
  ];
  const created = [];
  for (const dueAt of dueAts) {
    const exists = state.tasks.some((t) => t.dueAt === dueAt
      && (t.assigneeIds || []).includes(yonathan.id)
      && (t.title === fr || t.titles?.fr === fr || t.titles?.he === he));
    if (exists) continue;
    const task = {
      id: uid(), title: fr, titleLang: 'fr',
      titles: { fr, he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence: null,
      reminderSpecs: ['veille'],
      reminders: buildReminders(['veille'], dueAt),
      done: false, doneBy: null, claim: null,
      assigneeIds: [yonathan.id],
      createdBy: yonathan.id, createdAt: now,
      seedKey: SEED_MEITAR_WORKSHOPS_KEY,
    };
    state.tasks.push(task); created.push(task.id);
  }
  state.seeds[SEED_MEITAR_WORKSHOPS_KEY] = { at: now, tasks: created };
  console.log(`[seed] ateliers parents Meitar : ${created.length} tâche(s) ajoutée(s).`);
  return true;
}


/* Seed demandé par יונתן le 2026-12-30 17:06 : anniversaire de
   Liam / ליאם le 2 janvier, rappel le jour même à 15:00
   Asia/Jerusalem pour toute la famille, chaque année (récurrence
   annuelle). Idempotent : marqueur + déduplication titre/date. */
const SEED_LIAM_BIRTHDAY_KEY = 'liam-birthday-jan2-v1';
function seedLiamBirthday(state, now = Date.now()) {
  if (!state?.users?.length || state.birthdaysManagedBySuperAdmin) return false;
  state.tasks ||= []; state.seeds ||= {};
  const fr = "Anniversaire de Liam aujourd'hui";
  const he = 'יום הולדת לליאם היום';
  const recurrence = { type: 'yearly', month: 1, day: 2 };
  const dueAt = firstOccurrence(jerusalemInstant(2027, 1, 2, 15, 0), recurrence);
  const assigneeIds = state.users.map((u) => u.id);
  const existing = state.tasks.find((t) => t.seedKey === SEED_LIAM_BIRTHDAY_KEY
    || (t.dueAt === dueAt && (t.title === fr || t.titles?.fr === fr || t.titles?.he === he)));
  if (existing) {
    /* Migration v162 : Liam déjà en ligne devient notification seule
       (aucun bouton « je m'en occupe », aucun « fait »), récurrence
       annuelle conservée, claim éventuel effacé. */
    let changed = false;
    if (!existing.seedKey) { existing.seedKey = SEED_LIAM_BIRTHDAY_KEY; changed = true; }
    if (existing.notificationOnly !== true) { existing.notificationOnly = true; changed = true; }
    if (existing.claim) { existing.claim = null; changed = true; }
    if (JSON.stringify(existing.recurrence) !== JSON.stringify(recurrence)) {
      existing.recurrence = recurrence; changed = true;
    }
    if (!state.seeds[SEED_LIAM_BIRTHDAY_KEY]) {
      state.seeds[SEED_LIAM_BIRTHDAY_KEY] = { at: now, tasks: [] }; changed = true;
    }
    return changed;
  }
  if (state.seeds[SEED_LIAM_BIRTHDAY_KEY]) return false;
  const task = {
    id: uid(), title: fr, titleLang: 'fr',
    titles: { fr, he },
    translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
    manualTitles: { fr: true, he: true },
    dueAt, startAt: dueAt, recurrence,
    reminderSpecs: ['exact'],
    reminders: buildReminders(['exact'], dueAt),
    done: false, doneBy: null, claim: null,
    notificationOnly: true,
    assigneeIds,
    createdBy: assigneeIds[0], createdAt: now,
    seedKey: SEED_LIAM_BIRTHDAY_KEY,
  };
  ensureOccurrenceReminders(task);
  state.tasks.push(task);
  state.seeds[SEED_LIAM_BIRTHDAY_KEY] = { at: now, tasks: [task.id] };
  console.log('[seed] anniversaire Liam 2 janv. 15:00 famille : 1 tâche ajoutée.');
  return true;
}


/* Seed demandé par יונתן le 2026-12-30 21:02-22:16 : anniversaires
   choisis dans son agenda contacts, rappel le jour même à 15:00
   Asia/Jerusalem pour toute la famille, chaque année, notification
   seule (agenda vert, hors liste Tâches, aucun bouton). Idempotent :
   marqueur + déduplication titre/date par anniversaire. */
const SEED_SELECTED_BIRTHDAYS_KEY = 'selected-birthdays-20261230-v5';
const SELECTED_BIRTHDAYS = [
  { fr: "Anniversaire de Papy Freddy aujourd'hui", he: 'יום הולדת לסבא פרדי היום', month: 2, day: 12 },
  { fr: "Anniversaire de Ruben aujourd'hui", he: 'יום הולדת לרובן היום', month: 2, day: 16 },
  { fr: "Anniversaire d'Eliel aujourd'hui", he: 'יום הולדת לאליאל היום', month: 3, day: 9 },
  { fr: "Anniversaire de Tata Vava aujourd'hui", he: 'יום הולדת לדודה וונשה היום', month: 3, day: 18 },
  { fr: "Anniversaire de Yona aujourd'hui", he: 'יום הולדת של יונה היום', month: 6, day: 14 },
  { fr: "Anniversaire de Sarah aujourd'hui", he: 'יום הולדת לשרה היום', month: 7, day: 30 },
  { fr: "Anniversaire de tonton Mika aujourd'hui", he: 'יום הולדת לדוד מיקה היום', month: 8, day: 2 },
  { fr: "Anniversaire de Lirane aujourd'hui", he: 'יום הולדת ללירן היום', month: 9, day: 3 },
  { fr: "Anniversaire de tonton Arié aujourd'hui", he: 'יום הולדת לדוד אריה היום', month: 11, day: 4 },
  { fr: "Anniversaire de Tata Dalia aujourd'hui", he: 'יום הולדת לדודה דליה היום', month: 11, day: 28 },
  { fr: "Anniversaire de Mamie Babette aujourd'hui", he: 'יום הולדת לסבתא בבט היום', month: 12, day: 8 },
  { fr: "Anniversaire de Mamie Jojo aujourd'hui", he: "יום הולדת לסבתא ג'וג'ו היום", month: 12, day: 10 },
  { fr: "Anniversaire de Yaron aujourd'hui", he: 'יום הולדת של ירון היום', month: 12, day: 15 },
  { fr: "Anniversaire d'Elie aujourd'hui", he: 'יום הולדת לאלי היום', month: 12, day: 21 },
];
function seedSelectedBirthdays(state, now = Date.now()) {
  if (!state?.users?.length || state.birthdaysManagedBySuperAdmin) return false;
  state.tasks ||= []; state.seeds ||= {};
  const assigneeIds = state.users.map((u) => u.id);
  const created = [];
  let changed = false;
  for (const b of SELECTED_BIRTHDAYS) {
    const recurrence = { type: 'yearly', month: b.month, day: b.day };
    const dueAt = firstOccurrence(jerusalemInstant(2027, b.month, b.day, 15, 0), recurrence);
    /* Retrouver aussi les anciennes entrées déjà en ligne dont le
       titre contenait le nom de famille (Messica/Zion, מסיקה/ציון,
       retirés le 2026-12-30) : même seed + même date annuelle. */
    /* Les entrées créées par les versions précédentes portent un
       ancien seedKey (v1/v2/v3) : les retrouver par préfixe + date
       annuelle, sinon la migration des titres ne les atteint jamais
       (bug signalé le 2026-12-30 : Elie/Ruben gardaient « Messica »).
       Repli : même échéance exacte + titre d'anniversaire. */
    const existing = state.tasks.find((t) => typeof t.seedKey === 'string'
      && t.seedKey.startsWith('selected-birthdays-20261230')
      && t.recurrence?.type === 'yearly' && t.recurrence.month === b.month && t.recurrence.day === b.day)
      || state.tasks.find((t) => t.dueAt === dueAt && isBirthdayTask(t));
    if (existing) {
      /* Correction 2026-12-30 : 15 déc. = Yaron / ירון, pas Liron.
         « לירון » (ל + ירון) se lisait comme Liron ; la forme
         « יום הולדת של ירון היום » rend le nom sans ambiguïté.
         On réimpose les titres exacts FR/HE sur l'entrée déjà en ligne. */
      if (existing.title !== b.fr || existing.titles?.fr !== b.fr || existing.titles?.he !== b.he) {
        existing.title = b.fr; existing.titleLang = 'fr';
        existing.titles = { fr: b.fr, he: b.he };
        existing.manualTitles = { fr: true, he: true };
        existing.translationPending = [];
        existing.translationStatus = { fr: 'ok', he: 'ok' };
        changed = true;
      }
      if (existing.seedKey !== SEED_SELECTED_BIRTHDAYS_KEY) { existing.seedKey = SEED_SELECTED_BIRTHDAYS_KEY; changed = true; }
      if (existing.notificationOnly !== true) { existing.notificationOnly = true; changed = true; }
      if (existing.claim) { existing.claim = null; changed = true; }
      if (JSON.stringify(existing.recurrence) !== JSON.stringify(recurrence)) {
        existing.recurrence = recurrence; changed = true;
      }
      if (JSON.stringify(existing.assigneeIds || []) !== JSON.stringify(assigneeIds)) {
        existing.assigneeIds = assigneeIds; changed = true;
      }
      continue;
    }
    if (state.seeds[SEED_SELECTED_BIRTHDAYS_KEY]) continue;
    const task = {
      id: uid(), title: b.fr, titleLang: 'fr',
      titles: { fr: b.fr, he: b.he },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence,
      reminderSpecs: ['exact'],
      reminders: buildReminders(['exact'], dueAt),
      done: false, doneBy: null, claim: null,
      notificationOnly: true,
      assigneeIds,
      createdBy: assigneeIds[0], createdAt: now,
      seedKey: SEED_SELECTED_BIRTHDAYS_KEY,
    };
    ensureOccurrenceReminders(task);
    state.tasks.push(task); created.push(task.id); changed = true;
  }
  if (!state.seeds[SEED_SELECTED_BIRTHDAYS_KEY]) {
    state.seeds[SEED_SELECTED_BIRTHDAYS_KEY] = { at: now, tasks: created };
    changed = true;
  }
  if (created.length) console.log(`[seed] anniversaires choisis 15:00 famille : ${created.length} tâche(s) ajoutée(s).`);
  return changed;
}

/* Titres seedés : pas de mélange français/hébreu (demande יונתן
   2026-12-26). En français tout en français (Mikra, secrétariat,
   autorisation), en hébreu tout en hébreu. Corrige aussi l'ancienne
   forme réordonnée (« Devoirs de 5 : מקרא questions… »). */
const SEEDED_FR_FIXES = [
  ['Devoirs de 5 : מקרא questions dans le cahier',
   'Devoirs de Mikra : 5 questions dans le cahier'],
  ['Devoirs de מקרא : 5 questions dans le cahier',
   'Devoirs de Mikra : 5 questions dans le cahier'],
  ["Aller à la מזכירות chercher l'אישור",
   "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école"],
  ["Aller au secrétariat chercher l'autorisation",
   "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école"],
];
const SEEDED_HE_FIXES = [
  ['ללכת למזכירות לקחת את האישור',
   'ללכת למזכירות לקחת אישור למכבי על שבירת שורש כף היד בבית הספר'],
];
function fixSeededBidiTitles(state) {
  let changed = false;
  const fix = (v) => {
    if (typeof v !== 'string') return v;
    const hit = SEEDED_FR_FIXES.find(([from]) => from === v);
    return hit ? hit[1] : v;
  };
  for (const task of state?.tasks || []) {
    const f = fix(task.title);
    if (f !== task.title) { task.title = f; changed = true; }
    if (task.titles?.fr) {
      const f2 = fix(task.titles.fr);
      if (f2 !== task.titles.fr) { task.titles.fr = f2; changed = true; }
    }
    if (task.titles?.he) {
      let he = task.titles.he;
      const heHit = SEEDED_HE_FIXES.find(([from]) => from === he); if (heHit) he = heHit[1];
      if (he !== task.titles.he) { task.titles.he = he; changed = true; }
    }
  }
  for (const exam of state?.exams || []) {
    if (exam.subject === 'מקרא') { exam.subject = 'Mikra'; changed = true; }
    if (exam.subjects?.fr === 'מקרא') { exam.subjects.fr = 'Mikra'; changed = true; }
  }
  if (changed) console.log('[migration] titres seedés clarifiés (Mikra, secrétariat, autorisation Maccabi / poignet).');
  return changed;
}

function examForUser(exam, lang) {
  const subjects = exam.subjects || { fr: exam.subject, he: exam.subject };
  return { ...exam, subject: subjects[normLang(lang)] || exam.subject,
    subjectOriginal: exam.subject, subjects,
    reminderSpecs: normalizeExamReminderSpecs(exam.reminderSpecs) };
}
async function ensureExamTranslations(exam, { force = false } = {}) {
  const pending = Array.isArray(exam.translationPending) ? exam.translationPending : [];
  if (!pending.length) return false;
  const now = Date.now();
  if (!force && exam.translationLastAttemptAt && now - exam.translationLastAttemptAt < 60000) return false;
  exam.translationLastAttemptAt = now;
  exam.subjects = exam.subjects || { fr: exam.subject, he: exam.subject };
  const still = [];
  let changed = false;
  for (const l of pending) {
    const hit = subjectDictLookup(exam.subject);
    if (hit) { exam.subjects = { fr: hit.fr, he: hit.he }; changed = true; continue; }
    const r = await translateTextDetailed(exam.subject, detectTextLang(exam.subject, exam.subjectLang || 'fr'), l);
    if (r.ok) { exam.subjects[l] = r.text; changed = true; } else still.push(l);
  }
  exam.translationPending = still;
  return changed;
}
function examPayload(exam, reminder) {
  return (recipient) => {
    const l = normLang(recipient?.language);
    const child = db.users.find((u) => u.id === exam.childId);
    const when = new Date(exam.dueAt).toLocaleDateString(l === 'he' ? 'he-IL' : 'fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem',
    });
    const subject = (exam.subjects && exam.subjects[l]) || exam.subject;
    return { title: t(l, exam.type === 'homework' ? 'homeworkTitle' : 'examTitle'),
      body: STR[l].examReminderBody(STR[l].examTypeNames[exam.type] || exam.type, subject,
        displayName(child, l, recipient), when, STR[l].examInDays(reminder.days), child),
      url: '/', tag: 'exam-' + exam.id + '-' + reminder.kind };
  };
}


/* ---------------- Alerte pluie / parapluie (demande יונתן 2026-12-26) ----------------
   Aucun onglet : chaque jour à 07:30 Asia/Jerusalem, le serveur regarde
   la météo de Tel Aviv et, seulement si de la pluie est prévue dans la
   journée, envoie un push « prends un parapluie » aux enfants
   non-admins (Ella, Yair, לירוי si abonné) — jamais aux parents/admins.
   Source gratuite sans clé : MET Norway (api.met.no), repli Open-Meteo.
   Dédoublonnage persistant par date dans db.weatherAlerts. */
const WEATHER_LAT = 32.0853;
const WEATHER_LON = 34.7818;
function weatherDateKey(now = Date.now()) {
  const p = tzParts(now);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
/* Fenêtre 07:30–09:30 : si le serveur dormait à 07:30 pile, l'alerte
   part au réveil le matin même, mais jamais l'après-midi. */
function isWeatherAlertDue(now = Date.now()) {
  const p = tzParts(now);
  const mins = p.hour * 60 + p.minute;
  return mins >= 7 * 60 + 30 && mins <= 9 * 60 + 30;
}
function weatherRecipients(users) {
  return (users || []).filter((u) => u && !isAdmin(u) && !isParent(u));
}
const RAIN_SYMBOL = /(rain|showers|thunder|sleet)/i;
function evaluateMetWeather(data, dateKey) {
  const series = data?.properties?.timeseries;
  if (!Array.isArray(series)) return null;
  let precipMm = 0; let rainHours = 0; let heavy = false; let seen = 0;
  for (const entry of series) {
    const ts = Date.parse(entry?.time || '');
    if (!Number.isFinite(ts)) continue;
    const p = tzParts(ts);
    const key = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    if (key !== dateKey || p.hour < 7) continue;
    const next1 = entry?.data?.next_1_hours;
    if (!next1) continue;
    seen++;
    const amount = Number(next1.details?.precipitation_amount) || 0;
    precipMm += amount;
    const symbol = String(next1.summary?.symbol_code || '');
    if (RAIN_SYMBOL.test(symbol) && amount > 0) rainHours++;
    if (/(heavyrain|thunder)/i.test(symbol)) heavy = true;
  }
  if (!seen) return null;
  precipMm = Math.round(precipMm * 10) / 10;
  return { rain: precipMm >= 0.2 || rainHours >= 2 || heavy, precipMm, rainHours, source: 'met.no' };
}
function evaluateOpenMeteoWeather(data, dateKey) {
  const daily = data?.daily;
  if (!daily || !Array.isArray(daily.time)) return null;
  const i = daily.time.indexOf(dateKey);
  if (i < 0) return null;
  const precipMm = Number(daily.precipitation_sum?.[i]) || 0;
  const probability = Number(daily.precipitation_probability_max?.[i]) || 0;
  const code = Number(daily.weather_code?.[i]);
  const rainCode = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code);
  return { rain: precipMm >= 0.2 || probability >= 50 || (rainCode && probability >= 40),
    precipMm, probability, source: 'open-meteo' };
}
async function fetchTelAvivWeather(dateKey) {
  if (process.env.FAMILY_WEATHER_MOCK === 'rain') return { rain: true, precipMm: 2.4, rainHours: 3, source: 'mock' };
  if (process.env.FAMILY_WEATHER_MOCK === 'dry') return { rain: false, precipMm: 0, rainHours: 0, source: 'mock' };
  const met = await fetchJson(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${WEATHER_LAT}&lon=${WEATHER_LON}`, 6000);
  const fromMet = evaluateMetWeather(met, dateKey);
  if (fromMet) return fromMet;
  const om = await fetchJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LAT}&longitude=${WEATHER_LON}` +
    '&daily=weather_code,precipitation_sum,precipitation_probability_max&timezone=Asia%2FJerusalem&forecast_days=2', 6000);
  return evaluateOpenMeteoWeather(om, dateKey);
}
let checkingWeather = false;
async function checkWeatherAlert(now = Date.now()) {
  if (checkingWeather || !db || !isWeatherAlertDue(now)) return false;
  db.weatherAlerts ||= {}; db.homeworkLateAlerts ||= {}; db.productPhotoCache ||= {};
  const dateKey = weatherDateKey(now);
  const state = db.weatherAlerts[dateKey] || {};
  if (state.done) return false;
  if (state.nextRetryAt && state.nextRetryAt > now) return false;
  checkingWeather = true;
  try {
    const weather = await fetchTelAvivWeather(dateKey);
    if (!weather) {
      db.weatherAlerts[dateKey] = { ...state, attempts: (state.attempts || 0) + 1,
        lastAttemptAt: now, nextRetryAt: now + 10 * 60000, error: 'weather-unavailable' };
      console.log(`[meteo] ${dateKey} météo Tel Aviv indisponible, nouvel essai dans 10 min.`);
      return true;
    }
    if (!weather.rain) {
      db.weatherAlerts[dateKey] = { done: true, checkedAt: now, rain: false, ...weather };
      console.log(`[meteo] ${dateKey} pas de pluie prévue à Tel Aviv (${weather.precipMm} mm, ${weather.source}), aucune notification.`);
      return true;
    }
    const targets = weatherRecipients(db.users).map((u) => u.id);
    const result = await pushToUsers(targets, (recipient) => {
      const l = normLang(recipient?.language);
      return { title: t(l, 'weatherTitle'), body: STR[l].weatherBody(recipient),
        url: '/', tag: 'weather-umbrella-' + dateKey };
    }, 'meteo-parapluie');
    const attempts = (state.attempts || 0) + 1;
    if (result.sent > 0 || attempts >= 3) {
      db.weatherAlerts[dateKey] = { done: true, checkedAt: now, rain: true, ...weather,
        sent: result.sent, devices: result.devices, attempts };
      console.log(`[meteo] ${dateKey} pluie prévue à Tel Aviv (${weather.precipMm} mm, ${weather.source}) : ` +
        `parapluie envoyé à ${result.sent}/${result.devices} appareil(s) enfant(s), parents exclus.`);
    } else {
      db.weatherAlerts[dateKey] = { ...state, rain: true, ...weather, attempts,
        lastAttemptAt: now, nextRetryAt: now + 20 * 60000, sent: 0, devices: result.devices };
      console.log(`[meteo] ${dateKey} pluie prévue mais aucun appareil enfant joignable, nouvel essai dans 20 min.`);
    }
    return true;
  } catch (e) {
    console.error('checkWeatherAlert', e);
    return false;
  } finally {
    checkingWeather = false;
  }
}


/* ---------------- Alerte retard devoirs urgents (demande יונתן 2026-12-26) ----------------
   Aucun onglet : chaque jour à 19:00 Asia/Jerusalem, si un devoir
   urgent à rendre (עבודת בית להגשה, type homework — jamais un
   contrôle) pour aujourd'hui ou demain n'est pas coché « fait »,
   les admins (Yonathan et Deborah) reçoivent une alerte push dans
   leur langue. Dédoublonnage persistant par devoir et par jour dans
   db.homeworkLateAlerts : une seule alerte par devoir par soir. */
function isHomeworkLateAlertDue(now = Date.now()) {
  const p = tzParts(now);
  const mins = p.hour * 60 + p.minute;
  /* Fenêtre 19:00–21:30 : rattrapage si le serveur dormait à 19:00,
     mais jamais tard le soir / la nuit. */
  return mins >= 19 * 60 && mins <= 21 * 60 + 30;
}
function homeworkLateRecipients(users) {
  return (users || []).filter((u) => u && isAdmin(u));
}
/* Candidats : type homework seulement, pas fait, date = aujourd'hui
   ou demain (heure d'Israël). Retourne {exam, days} (0 ou 1). */
function lateHomeworkCandidates(exams, now = Date.now()) {
  const p = tzParts(now);
  const key = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const today = key(p.year, p.month, p.day);
  const t = addDaysYmd(p.year, p.month, p.day, 1);
  const tomorrow = key(t.year, t.month, t.day);
  const out = [];
  for (const exam of exams || []) {
    if (!exam || exam.type !== 'homework' || exam.done) continue;
    if (exam.date === today) out.push({ exam, days: 0 });
    else if (exam.date === tomorrow) out.push({ exam, days: 1 });
  }
  return out;
}
let checkingHomeworkLate = false;
async function checkHomeworkLateAlert(now = Date.now()) {
  if (checkingHomeworkLate || !db || !isHomeworkLateAlertDue(now)) return false;
  db.homeworkLateAlerts ||= {}; db.productPhotoCache ||= {};
  const dateKey = weatherDateKey(now);
  const candidates = lateHomeworkCandidates(db.exams, now)
    .filter(({ exam }) => !db.homeworkLateAlerts[`${exam.id}|${dateKey}`]?.done
      && !(db.homeworkLateAlerts[`${exam.id}|${dateKey}`]?.nextRetryAt > now));
  if (!candidates.length) return false;
  checkingHomeworkLate = true;
  let changed = false;
  try {
    const targets = homeworkLateRecipients(db.users).map((u) => u.id);
    for (const { exam, days } of candidates) {
      if (exam.translationPending?.length && await ensureExamTranslations(exam, { force: true })) changed = true;
      const stateKey = `${exam.id}|${dateKey}`;
      const state = db.homeworkLateAlerts[stateKey] || {};
      const result = await pushToUsers(targets, (recipient) => {
        const l = normLang(recipient?.language);
        const child = db.users.find((u) => u.id === exam.childId);
        const subject = (exam.subjects && exam.subjects[l]) || exam.subject;
        return { title: t(l, 'lateHomeworkTitle'),
          body: STR[l].lateHomeworkBody(displayName(child, l, recipient), subject, STR[l].lateHomeworkWhen(days), child),
          url: '/', tag: 'homework-late-' + exam.id + '-' + dateKey };
      }, 'alerte-retard-devoir');
      const attempts = (state.attempts || 0) + 1;
      if (result.sent > 0 || attempts >= 3) {
        db.homeworkLateAlerts[stateKey] = { done: true, checkedAt: now, days,
          sent: result.sent, devices: result.devices, attempts };
        console.log(`[alerte-retard] devoir urgent ${exam.id} pour ${days === 0 ? "aujourd'hui" : 'demain'} non fait : ` +
          `alerte envoyée à ${result.sent}/${result.devices} appareil(s) admin(s).`);
      } else {
        db.homeworkLateAlerts[stateKey] = { ...state, days, attempts,
          lastAttemptAt: now, nextRetryAt: now + 20 * 60000, sent: 0, devices: result.devices };
        console.log(`[alerte-retard] devoir urgent ${exam.id} : aucun appareil admin joignable, nouvel essai dans 20 min.`);
      }
      changed = true;
    }
    return changed;
  } catch (e) {
    console.error('checkHomeworkLateAlert', e);
    return changed;
  } finally {
    checkingHomeworkLate = false;
  }
}


/* Notification réponse « récupérer לירוי » (יונתן 2026-12-27 23:19,
   déployé 23:21) : pour les deux tâches récurrentes école/basket
   destinées à Ella ET Yair, question 30 min avant l'heure, premier
   « oui » assigné (claim existant, reset 20:00), parents prévenus.
   Deux « non » ou aucun oui 15 min avant -> alerte Papa/Maman.
   Android : boutons dans la notification. iPhone : tap -> appli,
   grand écran avec les mêmes deux boutons (limite Apple web push). */
function pickupChildren(task, users = db.users) {
  return (task.assigneeIds || []).map((id) => users.find((u) => u.id === id))
    .filter((u) => u && isNamedUser(u, ['yair', 'ella'], ['יאיר', 'אלה']));
}
function isPickupPromptTask(task, users = db.users) {
  if (!task || !task.recurrence || task.done) return false;
  const text = [task.title, task.titles?.fr, task.titles?.he].filter(Boolean).join(' ');
  if (!/liroy|לירוי/i.test(text)) return false;
  if (!/récup|recup|chercher|ramener|לאסוף|איסוף/i.test(text)) return false;
  const kids = pickupChildren(task, users);
  return kids.some((u) => isNamedUser(u, ['yair'], ['יאיר']))
    && kids.some((u) => isNamedUser(u, ['ella'], ['אלה']));
}
function pickupPromptState(task) {
  if (!task.pickupPrompt || task.pickupPrompt.occurrenceDueAt !== task.dueAt) {
    task.pickupPrompt = { occurrenceDueAt: task.dueAt, answers: {} };
  }
  if (!task.pickupPrompt.answers) task.pickupPrompt.answers = {};
  return task.pickupPrompt;
}
/* Phase pure, testable : 'ask' à T-30, 'alert' à T-15 sans oui. */
function pickupPromptPhase(task, now = Date.now(), users = db.users) {
  if (!isPickupPromptTask(task, users)) return null;
  if (taskClaimerId(task)) return null; // déjà assigné : pas de question
  if (now < task.dueAt - 30 * 60000 || now >= task.dueAt) return null;
  const st = (task.pickupPrompt && task.pickupPrompt.occurrenceDueAt === task.dueAt)
    ? task.pickupPrompt : { answers: {} };
  const kids = pickupChildren(task, users);
  const bothNo = kids.length >= 2 && kids.every((u) => st.answers?.[u.id] === 'no');
  if (!st.askedAt && !(st.nextAskRetryAt > now)) return 'ask';
  /* T-15 sans oui (יונתן 2026-12-27 23:23) : on renvoie la question
     oui/non aux deux ET on alerte Papa/Maman, comme le prototype. */
  if (now >= task.dueAt - 15 * 60000) {
    if ((!st.alertedAt && !(st.nextAlertRetryAt > now))
        || (!st.reaskedAt && !(st.nextReaskRetryAt > now))) return 'alert';
    return null;
  }
  if (bothNo && !st.alertedAt && !(st.nextAlertRetryAt > now)) return 'alert';
  return null;
}
function pickupTimeLabel(task, lang) {
  return new Date(task.dueAt).toLocaleTimeString(lang === 'he' ? 'he-IL' : 'fr-FR',
    { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });
}
function pickupPayload(task, repeat = false) {
  return (recipient) => {
    const l = normLang(recipient?.language);
    const shown = (task.titles && task.titles[l]) || task.title;
    const yes = l === 'he' ? STR.he.pickupYes(recipient) : STR.fr.pickupYes;
    const no = l === 'he' ? STR.he.pickupNo(recipient) : STR.fr.pickupNo;
    return {
      title: repeat ? STR[l].pickupRepeatTitle : STR[l].pickupTitle,
      body: (repeat ? (l === 'he' ? 'עוד לא ענו — ' : 'Toujours pas de réponse — ') : '')
        + (l === 'he'
          ? STR.he.pickupQuestion(shown, pickupTimeLabel(task, l), recipient)
          : STR.fr.pickupQuestion(shown, pickupTimeLabel(task, l))),
      url: `/?pickup=${encodeURIComponent(task.id)}&due=${task.dueAt}`,
      tag: (repeat ? 'pickup2-' : 'pickup-') + task.id + '-' + task.dueAt,
      actions: [
        { action: 'pickup-yes', title: yes },
        { action: 'pickup-no', title: no },
      ],
      taskId: task.id, occurrenceDueAt: task.dueAt,
    };
  };
}
async function notifyPickupAlert(task, now = Date.now()) {
  const st = pickupPromptState(task);
  if (st.alertedAt || taskClaimerId(task)) return false;
  const parents = db.users.filter((u) => isParent(u)).map((u) => u.id);
  const result = await pushToUsers(parents, (recipient) => {
    const l = normLang(recipient?.language);
    const shown = (task.titles && task.titles[l]) || task.title;
    return { title: STR[l].pickupAlertTitle,
      body: STR[l].pickupAlertBody(shown, pickupTimeLabel(task, l)),
      url: '/', tag: 'pickup-alert-' + task.id + '-' + task.dueAt };
  }, 'pickup-alerte-parents');
  if (result.sent > 0) { st.alertedAt = now; delete st.nextAlertRetryAt; }
  else st.nextAlertRetryAt = now + 5 * 60000;
  return true;
}

/* Après assignation (réponse oui à T-30), les rappels T-15 et à
   l'heure ne partent QU'À la personne assignée (יונתן 2026-12-27
   23:22) : l'autre enfant et les parents ont déjà été prévenus du
   « oui », inutile de les re-notifier. Sans assignation, rappels
   normaux aux destinataires. */
function reminderTargetsForTask(task, r, users = db.users) {
  if (isNotificationOnlyTask(task)) return [...new Set(task.assigneeIds || [])];
  const occ = r.occurrenceDueAt || task.dueAt;
  const claimer = (task.claim && task.claim.occurrenceDueAt === occ) ? task.claim.userId : null;
  if (claimer && isPickupPromptTask(task, users) && ['m30', 'm15', 'exact'].includes(r.kind)) {
    return [claimer];
  }
  return [...new Set([...task.assigneeIds, ...(claimer ? [claimer] : [])])];
}

async function checkPickupPrompts(now = Date.now()) {
  let changed = false;
  for (const task of db.tasks) {
    const phase = pickupPromptPhase(task, now);
    if (!phase) continue;
    const st = pickupPromptState(task);
    if (phase === 'ask') {
      const kids = pickupChildren(task).map((u) => u.id);
      const result = await pushToUsers(kids, pickupPayload(task), 'pickup-question');
      if (result.sent > 0) { st.askedAt = now; delete st.nextAskRetryAt; }
      else st.nextAskRetryAt = now + 5 * 60000;
      changed = true;
      /* Si on découvre la tâche déjà dans la fenêtre T-15 (serveur
         endormi), l'alerte parents part dans la même passe. */
      if (pickupPromptPhase(task, now) === 'alert') {
        if (await notifyPickupAlert(task, now)) changed = true;
      }
    } else if (phase === 'alert') {
      if (await notifyPickupAlert(task, now)) changed = true;
      /* Deuxième question aux deux à T-15, boutons oui/non inclus. */
      if (now >= task.dueAt - 15 * 60000 && !st.reaskedAt
          && !(st.nextReaskRetryAt > now) && !taskClaimerId(task)) {
        const kids = pickupChildren(task).map((u) => u.id);
        const result = await pushToUsers(kids, pickupPayload(task, true), 'pickup-question-2');
        if (result.sent > 0) { st.reaskedAt = now; delete st.nextReaskRetryAt; }
        else st.nextReaskRetryAt = now + 5 * 60000;
        changed = true;
      }
    }
  }
  return changed;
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
    let changed = rollRecurringTasks(now);
    if (clearShoppingOnFriday(now)) changed = true;
    if (await checkWeatherAlert(now)) changed = true;
    if (await checkHomeworkLateAlert(now)) changed = true;
    if (await checkPickupPrompts(now)) changed = true;
    for (const task of db.tasks) {
      if (task.translationPending?.length && await ensureTaskTranslations(task)) changed = true;
    }
    for (const task of db.tasks) {
      if (task.done && !task.recurrence) continue;
      for (const r of task.reminders || []) {
        if (r.sent || r.at > now) continue;
        if (r.at <= now - 24 * 3600 * 1000) {
          r.sent = true; r.expired = true; changed = true; // trop vieux : on ne spamme pas
          console.log(`[push] rappel expiré (>24 h) tâche ${task.id} type ${r.kind}, abandonné.`);
          continue;
        }
        if (r.nextRetryAt && r.nextRetryAt > now) continue;
        /* Dernière chance avant l'envoi : retraduire si l'API avait échoué
           à la création, pour ne pas notifier en français un membre hébreu. */
        if (task.translationPending?.length) {
          if (await ensureTaskTranslations(task, { force: true })) changed = true;
        }
        /* Le parent qui s'en occupe via « Assigner à… » peut ne pas
           être destinataire : il reçoit quand même les rappels de
           SON occurrence, en plus des destinataires. */
        const reminderTargets = reminderTargetsForTask(task, r);
        const result = await pushToUsers(reminderTargets,
          taskPayload(task, 'reminderTitle', r.occurrenceDueAt || task.dueAt), `rappel-${r.kind}`);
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
    for (const exam of db.exams || []) {
      if (exam.done) continue; // fait : plus de rappels
      if (exam.translationPending?.length && await ensureExamTranslations(exam)) changed = true;
      for (const r of exam.reminders || []) {
        if (r.sent || r.at > now) continue;
        if (r.at <= now - 24 * 3600 * 1000) { r.sent = true; r.expired = true; changed = true; continue; }
        if (r.nextRetryAt && r.nextRetryAt > now) continue;
        if (exam.translationPending?.length && await ensureExamTranslations(exam, { force: true })) changed = true;
        const targets = [...new Set([exam.childId,
          ...db.users.filter((u) => isAdmin(u)).map((u) => u.id)])]
          .filter((id) => db.users.some((u) => u.id === id));
        const result = await pushToUsers(targets, examPayload(exam, r), `rappel-${r.kind}`);
        r.attempts = (r.attempts || 0) + 1;
        r.lastAttemptAt = now;
        if (result.sent > 0) { r.sent = true; r.sentAt = now; delete r.nextRetryAt; }
        else {
          const backoffMin = [5, 15, 30, 60][Math.min(r.attempts - 1, 3)];
          r.nextRetryAt = now + backoffMin * 60000;
          console.log(`[push] rappel contrôle ${r.kind} ${exam.id} non livré (tentative ${r.attempts}), nouvel essai dans ${backoffMin} min.`);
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

  if (p === '/api/health') return sendJson(res, 200, { ok: true, version: APP_VERSION, users: db.users.length, storage: store.kind, persistent: store.persistent });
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
      role: first ? 'admin' : 'normal', language: normLang(body.language), gender: normGender(body.gender) || defaultGender({ name, username }),
      ...newUserOrderAndColor(name), nameFr: knownNames({name})?.fr || name, nameHe: knownNames({name})?.he || name,
      createdAt: Date.now(),
    };
    db.users.push(user); await saveDb();
    { const token = await makeSession(user); return sendJson(res, 201, { token, user: publicUser(user, true), first }, { 'Set-Cookie': sessionCookie(token) }); }
  }

  if (p === '/api/login' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const user = db.users.find((u) => u.username === username);
    if (!user || !checkPassword(body.password || '', user)) {
      return errJson(res, 401, reqLang, 'badLogin');
    }
    { const token = await makeSession(user); return sendJson(res, 200, { token, user: publicUser(user, true) }, { 'Set-Cookie': sessionCookie(token) }); }
  }


  /* Lecture automatisée des notes de Yair pour vérification Muse.
     Clé automation requise, aucune écriture, aucune notification. */
  if (p === '/api/automation/grades' && method === 'GET') {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    const yair = db.users.find((u) => ['yair','יאיר'].includes(normName(u.username))
      || ['yair','יאיר'].includes(normName(u.nameFr)) || u.nameHe === 'יאיר');
    const grades = [...(db.grades || [])]
      .filter((g) => !yair || g.childId === yair.id)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((g) => ({ id: g.id, childId: g.childId, date: g.date, grade: g.grade, subjects: g.subjects }));
    return sendJson(res, 200, { ok: true, grades, meta: automationTaskMeta() });
  }

  /* Import automatisé des contrôles/devoirs depuis les e-mails d'école.
     Clé privée requise ; seuls Yair/Ella, dates claires déjà extraites
     par le contrôle Gmail. GET relit les éléments live pour vérifier
     avant création. POST accepte des titres FR/HE exacts et réconcilie
     un doublon sémantique sans notification immédiate. */
  if (p === '/api/automation/exams' && (method === 'GET' || method === 'POST')) {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    if (method === 'GET') {
      const child = findExamChild(db.users, url.searchParams.get('child'));
      const type = EXAM_TYPES.includes(url.searchParams.get('type')) ? url.searchParams.get('type') : null;
      const date = String(url.searchParams.get('date') || '').trim();
      const sourceKey = String(url.searchParams.get('sourceKey') || '').trim();
      if (!sourceKey && !(child && type && /^\d{4}-\d{2}-\d{2}$/.test(date))) {
        return sendJson(res, 400, { ok: false, error: 'invalid' });
      }
      const exams = (db.exams || []).filter((exam) => sourceKey
        ? exam.sourceKey === sourceKey
        : (exam.childId === child.id && exam.type === type && exam.date === date));
      return sendJson(res, 200, { ok: true, exams: exams.map(automationExamSummary),
        meta: automationTaskMeta() });
    }
    const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
    const creator = db.users.find((u) => isAdmin(u)
      && (['yonathan','yonatan','jonathan'].includes(normName(u.username))
        || ['yonathan','yonatan','jonathan'].includes(normName(u.nameFr)) || u.nameHe === 'יונתן'))
      || db.users.find((u) => isAdmin(u));
    const created = [], skipped = [], rejected = [];
    let changed = false;
    for (const item of items) {
      const child = findExamChild(db.users, item?.child);
      const type = EXAM_TYPES.includes(item?.type) ? item.type : null;
      const subjectFr = String(item?.subjectFr || '').trim().slice(0, 120);
      const subjectHe = String(item?.subjectHe || '').trim().slice(0, 120);
      const subject = String(item?.subject || subjectFr || subjectHe || '').trim().slice(0, 120);
      const subjectKey = String(item?.subjectKey || '').trim().slice(0, 80);
      const parsed = parseExamDate(item?.date, item?.time);
      const sourceKey = String(item?.sourceKey || '').trim().slice(0, 200) || null;
      if (!child || !type || !subject || !parsed || (!!subjectFr !== !!subjectHe)) {
        rejected.push({ child: item?.child || null, type: item?.type || null,
          subject: subject || null, date: item?.date || null, reason: 'invalid' });
        continue;
      }
      const specs = normalizeExamReminderSpecs(
        Array.isArray(item.reminderSpecs) && item.reminderSpecs.length ? item.reminderSpecs : ['d2', 'veille']);
      const candidate = { childId: child.id, type, subject, date: parsed.date, sourceKey };
      const existing = (db.exams || []).find((e) => examDuplicate(e, candidate)
        || (subjectKey && e.childId === child.id && e.type === type && e.date === parsed.date
          && [e.subject, e.subjects?.fr, e.subjects?.he].filter(Boolean)
            .map(normalizedSubjectKey).includes(normalizedSubjectKey(subjectKey))));
      if (existing) {
        let updated = false;
        if (subjectFr && subjectHe
            && (existing.subjects?.fr !== subjectFr || existing.subjects?.he !== subjectHe)) {
          existing.subject = subject;
          existing.subjectLang = 'fr';
          existing.subjects = { fr: subjectFr, he: subjectHe };
          existing.translationPending = [];
          existing.manualSubjects = { fr: true, he: true };
          updated = true;
        }
        if (Array.isArray(item.reminderSpecs) && item.reminderSpecs.length
            && JSON.stringify(normalizeExamReminderSpecs(existing.reminderSpecs)) !== JSON.stringify(specs)) {
          const oldByKind = new Map((existing.reminders || []).map((r) => [r.kind, r]));
          existing.reminderSpecs = specs;
          existing.reminders = examReminderInstants(existing.dueAt, specs).map((r) => {
            const old = oldByKind.get(r.kind);
            return old ? { ...r, sent: !!old.sent, sentAt: old.sentAt || null,
              attempts: old.attempts || 0, lastAttemptAt: old.lastAttemptAt || null,
              nextRetryAt: old.nextRetryAt || null } : r;
          });
          updated = true;
        }
        if (updated) {
          existing.updatedAt = Date.now();
          changed = true;
        }
        skipped.push({ id: existing.id, child: item.child, type, subject, date: parsed.date,
          reason: 'duplicate', updated, exam: automationExamSummary(existing) });
        continue;
      }
      const subjectLang = subjectFr ? 'fr' : detectTextLang(subject, 'he');
      const localized = subjectFr && subjectHe
        ? { subjects: { fr: subjectFr, he: subjectHe }, pending: [] }
        : await localizedSubject(subject, subjectLang);
      const exam = {
        id: uid(), type, childId: child.id, subject, subjectLang,
        subjects: localized.subjects, translationPending: localized.pending,
        manualSubjects: subjectFr && subjectHe ? { fr: true, he: true } : null,
        translationLastAttemptAt: Date.now(), date: parsed.date, time: parsed.time,
        dueAt: parsed.dueAt, reminderSpecs: specs,
        reminders: examReminderInstants(parsed.dueAt, specs),
        done: false, doneBy: null, doneAt: null,
        createdBy: creator?.id || child.id, createdAt: Date.now(),
        source: 'school-email-automation', sourceKey,
      };
      db.exams.push(exam);
      changed = true;
      created.push({ id: exam.id, child: item.child, type, subject, date: parsed.date,
        exam: automationExamSummary(exam) });
    }
    if (changed) await saveDb();
    return sendJson(res, 200, { ok: true, pushed: 0, created, skipped, rejected,
      meta: automationTaskMeta() });
  }


  /* Création/lecture idempotente d'une tâche dictée par יונתן via
     Muse. Clé automation requise. POST crée seulement si la même
     tâche (sourceKey, ou échéance + destinataires exacts + titre
     FR/HE) n'existe pas déjà ; GET relit l'enregistrement live.
     Aucune notification immédiate : pushed vaut toujours 0 ici. */
  if (p === '/api/automation/tasks' && (method === 'GET' || method === 'POST')) {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    if (method === 'GET') {
      const sourceKey = String(url.searchParams.get('sourceKey') || '').trim();
      const id = String(url.searchParams.get('id') || '').trim();
      const dueAt = Number(url.searchParams.get('dueAt'));
      const dueFrom = Number(url.searchParams.get('dueFrom'));
      const dueTo = Number(url.searchParams.get('dueTo'));
      const titleFr = String(url.searchParams.get('titleFr') || '').trim();
      const titleHe = String(url.searchParams.get('titleHe') || '').trim();
      const titleContains = String(url.searchParams.get('titleContains') || '').trim();
      if (!sourceKey && !id && !titleContains
          && !(Number.isFinite(dueAt) && (titleFr || titleHe))) {
        return sendJson(res, 400, { ok: false, error: 'invalid' });
      }
      const needle = normName(titleContains);
      const tasks = db.tasks.filter((task) => {
        if (sourceKey) return task.sourceKey === sourceKey || task.seedKey === sourceKey;
        if (id) return task.id === id;
        if (titleContains) {
          const titles = [task.title, task.titles?.fr, task.titles?.he].filter(Boolean);
          const titleHit = titles.some((title) => normName(title).includes(needle)
            || title.includes(titleContains));
          return titleHit
            && (!Number.isFinite(dueFrom) || task.dueAt >= dueFrom)
            && (!Number.isFinite(dueTo) || task.dueAt <= dueTo);
        }
        return task.dueAt === dueAt
          && ((titleFr && (task.title === titleFr || task.titles?.fr === titleFr))
            || (titleHe && task.titles?.he === titleHe));
      }).sort((a, b) => a.dueAt - b.dueAt).slice(0, 50);
      return sendJson(res, 200, { ok: true, tasks: tasks.map(automationTaskSummary), meta: automationTaskMeta() });
    }
    const titleFr = String(body.titleFr || '').trim().slice(0, 300);
    const titleHe = String(body.titleHe || '').trim().slice(0, 300);
    const dueAt = Number(body.dueAt);
    const sourceKey = String(body.sourceKey || '').trim().slice(0, 200);
    const assigneeKeys = Array.isArray(body.assignees)
      ? [...new Set(body.assignees.map((v) => normName(v)).filter(Boolean))] : [];
    const assignees = assigneeKeys.map((key) => automationTaskUser(db.users, key));
    const reminderSpecs = normalizeReminderSpecs(body.reminderSpecs);
    const location = taskLocationFromBody(body);
    const creator = automationTaskUser(db.users, 'yonathan')
      || db.users.find((u) => isAdmin(u));
    if (!titleFr || !titleHe || !sourceKey || !Number.isFinite(dueAt) || dueAt <= Date.now()
        || !assigneeKeys.length || assignees.some((u) => !u)
        || new Set(assignees.map((u) => u.id)).size !== assignees.length
        || !reminderSpecs.length || !creator) {
      return sendJson(res, 400, { ok: false, error: 'invalid' });
    }
    const assigneeIds = assignees.map((u) => u.id);
    const sameAssignees = (task) => {
      const ids = [...new Set(task.assigneeIds || [])];
      return ids.length === assigneeIds.length && assigneeIds.every((id) => ids.includes(id));
    };
    const existing = db.tasks.find((task) => task.sourceKey === sourceKey || task.seedKey === sourceKey)
      || db.tasks.find((task) => task.dueAt === dueAt && sameAssignees(task)
        && (task.title === titleFr || task.titles?.fr === titleFr || task.titles?.he === titleHe));
    if (existing) {
      /* Idempotent, mais une adresse fournie ensuite met à jour la
         tâche existante sans toucher destinataires, rappels ni done,
         et sans notification immédiate. */
      if (hasTaskLocationInput(body)
          && JSON.stringify(normalizeTaskLocation(existing.location)) !== JSON.stringify(location)) {
        existing.location = location;
        existing.updatedAt = Date.now();
        await saveDb();
        return sendJson(res, 200, { ok: true, status: 'duplicate-updated', pushed: 0,
          task: automationTaskSummary(existing), meta: automationTaskMeta() });
      }
      return sendJson(res, 200, { ok: true, status: 'duplicate', pushed: 0,
        task: automationTaskSummary(existing), meta: automationTaskMeta() });
    }
    const task = {
      id: uid(), title: titleFr, titleLang: 'fr',
      titles: { fr: titleFr, he: titleHe },
      translationPending: [], translationStatus: { fr: 'ok', he: 'ok' },
      manualTitles: { fr: true, he: true },
      dueAt, startAt: dueAt, recurrence: null, location,
      reminderSpecs, reminders: buildReminders(reminderSpecs, dueAt),
      notificationOnly: false,
      done: false, doneBy: null, claim: null,
      assigneeIds, createdBy: creator.id, createdAt: Date.now(),
      source: 'yonathan-dictated-automation', sourceKey, seedKey: sourceKey,
    };
    db.tasks.push(task);
    await saveDb();
    return sendJson(res, 201, { ok: true, status: 'created', pushed: 0,
      task: automationTaskSummary(task), meta: automationTaskMeta() });
  }

  /* Mise à jour ciblée de l'adresse d'une tâche existante via Muse :
     clé automation requise, ne touche ni destinataires, ni date, ni
     rappels, ni done/claim, aucune notification immédiate. */
  const automationLocationMatch = /^\/api\/automation\/tasks\/([^/]+)\/location$/.exec(p);
  if (automationLocationMatch && method === 'PATCH') {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    if (!hasTaskLocationInput(body)) return sendJson(res, 400, { ok: false, error: 'invalid' });
    const task = db.tasks.find((t) => t.id === automationLocationMatch[1]);
    if (!task) return sendJson(res, 404, { ok: false, error: 'task-not-found' });
    const location = taskLocationFromBody(body);
    const changed = JSON.stringify(normalizeTaskLocation(task.location)) !== JSON.stringify(location);
    if (changed) {
      task.location = location;
      task.updatedAt = Date.now();
      await saveDb();
    }
    return sendJson(res, 200, { ok: true, status: changed ? 'updated' : 'duplicate', pushed: 0,
      task: automationTaskSummary(task), meta: automationTaskMeta() });
  }

  /* Suppression ciblée d'une tâche dictée via Muse, quand יונתן
     demande explicitement de l'enlever (ex. match reporté) : clé
     automation requise, id exact + échéance exacte + fragment de
     titre exacts, idempotent si déjà absente, aucune notification.
     Les anniversaires restent réservés au Super admin dans l'app. */
  const automationDeleteMatch = /^\/api\/automation\/tasks\/([^/]+)$/.exec(p);
  if (automationDeleteMatch && method === 'DELETE') {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    const taskId = decodeURIComponent(automationDeleteMatch[1]);
    const dueAt = Number(body.dueAt ?? url.searchParams.get('dueAt'));
    const titleContains = String(body.titleContains || url.searchParams.get('titleContains') || '').trim();
    if (!Number.isFinite(dueAt) || !titleContains) {
      return sendJson(res, 400, { ok: false, error: 'invalid' });
    }
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) {
      return sendJson(res, 200, { ok: true, status: 'already-absent', pushed: 0,
        deleted: null, remaining: 0, meta: automationTaskMeta() });
    }
    const titles = [task.title, task.titles?.fr, task.titles?.he].filter(Boolean);
    const titleHit = titles.some((title) => normName(title).includes(normName(titleContains))
      || title.includes(titleContains));
    if (task.dueAt !== dueAt || !titleHit) {
      return sendJson(res, 409, { ok: false, error: 'task-mismatch', pushed: 0,
        task: automationTaskSummary(task), meta: automationTaskMeta() });
    }
    if (isBirthdayTask(task)) {
      return sendJson(res, 403, { ok: false, error: 'superAdminOnly', pushed: 0,
        task: automationTaskSummary(task), meta: automationTaskMeta() });
    }
    const deleted = automationTaskSummary(task);
    db.tasks = db.tasks.filter((t) => t.id !== taskId);
    await saveDb();
    return sendJson(res, 200, { ok: true, status: 'deleted', pushed: 0,
      deleted, remaining: db.tasks.filter((t) => t.id === taskId).length,
      meta: automationTaskMeta() });
  }

  /* Completion ponctuelle demandee par un admin via Muse (ex. Ella a
     recupere Liroy aujourd'hui) : cle automation requise, occurrence
     exacte + enfant + titre, idempotent. Recurrente : avance a la
     suivante, claim remis a zero. Admins notifies une seule fois. */
  if (p === '/api/automation/tasks/complete' && method === 'POST') {
    if (!automationAuthorized(req)) return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    const child = findExamChild(db.users, body.child);
    const dueAt = Number(body.dueAt);
    const needles = (Array.isArray(body.titleIncludes) ? body.titleIncludes : [body.titleIncludes])
      .map((v) => String(v || '').trim()).filter(Boolean).slice(0, 5);
    if (!child || !Number.isFinite(dueAt) || dueAt > Date.now() || !needles.length) {
      return sendJson(res, 400, { ok: false, error: 'invalid' });
    }
    const titleMatches = (task) => [task.title, task.titles?.fr, task.titles?.he]
      .filter(Boolean).some((title) => needles.some((needle) => title.includes(needle)));
    const already = db.tasks.find((task) => titleMatches(task)
      && (task.lastAutomationCompletionDueAt === dueAt
        || (task.lastOccurrenceDueAt === dueAt && task.dueAt !== dueAt)
        || (task.done && task.dueAt === dueAt && task.doneBy === child.id)));
    if (already) {
      return sendJson(res, 200, { ok: true, status: 'already-completed',
        completedOccurrenceDueAt: dueAt, nextDueAt: already.recurrence ? already.dueAt : null });
    }
    const task = db.tasks.find((candidate) => candidate.dueAt === dueAt && !candidate.done
      && titleMatches(candidate)
      && ((candidate.assigneeIds || []).includes(child.id) || candidate.claim?.userId === child.id));
    if (!task) return sendJson(res, 404, { ok: false, error: 'task-not-found' });
    if (task.claim?.occurrenceDueAt === dueAt && task.claim.userId !== child.id) {
      return sendJson(res, 409, { ok: false, error: 'claimed-by-other' });
    }
    task.done = true;
    task.doneBy = child.id;
    task.doneAt = Date.now();
    task.lastAutomationCompletionDueAt = dueAt;
    if (task.recurrence) advanceRecurringTask(task, Date.now(), { completed: true });
    await saveDb();
    const admins = db.users.filter((u) => isAdmin(u)).map((u) => u.id);
    const push = await pushToUsers(admins, (recipient) => {
      const l = normLang(recipient?.language);
      const shown = (task.titles && task.titles[l]) || task.title;
      return { title: t(l, 'doneTitle'),
        body: `${shown} — ${STR[l].doneBy(displayName(child, l, recipient))}`,
        url: '/', tag: 'task-' + task.id + '-' + dueAt };
    }, 'tache-faite').catch((e) => { console.error(e); return null; });
    await saveDb();
    return sendJson(res, 200, { ok: true, status: 'completed',
      completedOccurrenceDueAt: dueAt,
      nextDueAt: task.recurrence ? task.dueAt : null,
      notifiedAdmins: admins.length,
      pushSent: push?.sent || 0,
      pushDevices: push?.devices || 0 });
  }

  const me = authUser(req);
  if (!me) return errJson(res, 401, reqLang, 'loginFirst');
  const lang = normLang(me.language);

  if (p === '/api/me') {
    /* Session enfants toujours vivante : le cookie (1 an) est
       prolongé à chaque ouverture, et si le token localStorage a
       disparu (iPhone/Xiaomi qui nettoie), le cookie valide suffit
       à restaurer un token sans redemander le mot de passe. */
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!bearer) {
      const token = await makeSession(me);
      return sendJson(res, 200, { user: publicUser(me, true), token }, { 'Set-Cookie': sessionCookie(token) });
    }
    return sendJson(res, 200, { user: publicUser(me, true) }, { 'Set-Cookie': sessionCookie(bearer[1]) });
  }
  if (p === '/api/logout' && method === 'POST') {
    const token = authToken(req);
    if (token) db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash(token));
    await saveDb(); return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'famille-token=; Path=/; Max-Age=0; SameSite=Lax; Secure; HttpOnly' });
  }
  if (p === '/api/users' && method === 'GET') {
    return sendJson(res, 200, {
      users: sortedUsers().map((u) => {
        /* Non-admin (Ella/Yair) : pas d'onglet Famille, et l'API ne donne
           que le minimum pour créer une tâche (id, prénoms FR/HE, couleur,
           ordre). Ni identifiants, ni rôles/langues des autres, ni code
           famille, ni diagnostics des autres. Soi-même : fiche complète. */
        const base = (isAdmin(me) || u.id === me.id) ? publicUser(u, u.id === me.id) : {
          id: u.id, name: u.name,
          nameFr: u.nameFr || knownNames(u)?.fr || u.name,
          nameHe: u.nameHe || knownNames(u)?.he || u.name,
          sortOrder: Number.isInteger(u.sortOrder) ? u.sortOrder : 999,
          color: u.color || knownColor(u) || COLORS[0], photo: u.photo || null,
        };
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
      role: body.role === 'admin' ? 'admin' : 'normal', language: normLang(body.language), gender: normGender(body.gender) || defaultGender({ name, username }),
      ...newUserOrderAndColor(name), nameFr: knownNames({name})?.fr || name, nameHe: knownNames({name})?.he || name, createdAt: Date.now(),
    };
    db.users.push(user); await saveDb();
    return sendJson(res, 201, { user: publicUser(user) });
  }
  const userMatch = /^\/api\/users\/([^/]+)$/.exec(p);
  if (userMatch && method === 'PATCH') {
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return errJson(res, 404, lang, 'memberNotFound');
    const wantsRole = body.role === 'admin' || body.role === 'normal' || body.role === 'superadmin';
    const wantsLanguage = body.language === 'fr' || body.language === 'he';
    const wantsGender = body.gender === 'm' || body.gender === 'f';
    const wantsOrder = Number.isInteger(body.sortOrder);
    const wantsNames = typeof body.nameFr === 'string' || typeof body.nameHe === 'string';
    const wantsPhoto = 'photo' in body;
    const wantsVisual = 'visual' in body;
    /* Rôle : admins seulement. Langue : admin pour les autres, chacun pour soi. */
    if ((wantsRole || wantsOrder || wantsNames) && !isAdmin(me)) return errJson(res, 403, lang, 'adminRoles');
    if (wantsLanguage && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (wantsGender && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (wantsPhoto && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'cantPhoto');
    /* Confort visuel : strictement personnel, même un admin ne règle pas celui d'un autre. */
    if (wantsVisual && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (!wantsRole && !wantsLanguage && !wantsGender && !wantsOrder && !wantsNames && !wantsPhoto && !wantsVisual && !isAdmin(me) && target.id !== me.id) return errJson(res, 403, lang, 'adminRoles');
    if (wantsRole) {
      if (body.role === 'superadmin' && !(isSuperAdmin(me) && isYonathanUser(target))) {
        return errJson(res, 403, lang, 'superAdminOnly');
      }
      if (target.role === 'superadmin' && body.role !== 'superadmin') {
        return errJson(res, 403, lang, 'superAdminOnly');
      }
      if (target.id === me.id && isAdmin(target) && body.role === 'normal') {
        return errJson(res, 400, lang, 'cantDemoteSelf');
      }
      if (target.role === 'admin' && body.role === 'normal' &&
          db.users.filter((u) => isAdmin(u)).length <= 1) {
        return errJson(res, 400, lang, 'lastAdmin');
      }
      target.role = body.role;
    }
    if (wantsLanguage) target.language = normLang(body.language);
    if (wantsGender) target.gender = body.gender;
    if (wantsOrder) target.sortOrder = body.sortOrder;
    if (typeof body.nameFr === 'string' && body.nameFr.trim()) target.nameFr = body.nameFr.trim().slice(0,40);
    if (typeof body.nameHe === 'string' && body.nameHe.trim()) target.nameHe = body.nameHe.trim().slice(0,40);
    if (wantsPhoto) {
      if (body.photo === null) target.photo = null;
      else if (typeof body.photo === 'string' && body.photo.length <= 200000
        && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.photo)) target.photo = body.photo;
      else return errJson(res, 400, lang, 'photoInvalid');
    }
    if (wantsVisual) target.visual = normVisual({ ...normVisual(target.visual), ...(body.visual && typeof body.visual === 'object' ? body.visual : {}) });
    await saveDb();
    return sendJson(res, 200, { user: publicUser(target, target.id === me.id) });
  }
  if (userMatch && method === 'DELETE') {
    if (!isAdmin(me)) return errJson(res, 403, lang, 'adminRemoveMember');
    const target = db.users.find((u) => u.id === userMatch[1]);
    if (!target) return errJson(res, 404, lang, 'memberNotFound');
    if (target.id === me.id) return errJson(res, 400, lang, 'cantRemoveSelf');
    if (target.role === 'superadmin') return errJson(res, 403, lang, 'superAdminOnly');
    if (isAdmin(target) && db.users.filter((u) => isAdmin(u)).length <= 1) {
      return errJson(res, 400, lang, 'lastAdmin');
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    db.pushSubs = db.pushSubs.filter((s) => s.userId !== target.id);
    delete db.pushLog[target.id];
    delete db.activationLog[target.id];
    if (db.locations) delete db.locations[target.id];
    db.locationRequests = (db.locationRequests || []).filter((r) => r.toId !== target.id && r.fromId !== target.id);
    await saveDb(); return sendJson(res, 200, { ok: true });
  }

  /* Super admin uniquement (Yonathan) : santé notifications,
     anniversaires CRUD et sauvegarde famille. Refus côté serveur
     pour Deborah admin normale et pour les enfants. */
  if (p.startsWith('/api/superadmin/')) {
    if (!isSuperAdmin(me)) return errJson(res, 403, lang, 'superAdminOnly');
    if (p === '/api/superadmin/notifications' && method === 'GET') {
      return sendJson(res, 200, { ok: true, members: notificationHealth() });
    }
    if (p === '/api/superadmin/notifications/test' && method === 'POST') {
      const target = db.users.find((u) => u.id === body.userId);
      if (!target) return errJson(res, 404, lang, 'memberNotFound');
      const result = await pushToUsers([target.id], (recipient) => {
        const l = normLang(recipient?.language);
        return { title: t(l, 'testTitle'), body: t(l, 'testBody'), url: '/', tag: 'test-' + Date.now() };
      }, 'test-superadmin');
      return sendJson(res, 200, { ok: true, userId: target.id, sent: result.sent, devices: result.devices, failed: result.failed });
    }
    if (p === '/api/superadmin/birthdays' && method === 'GET') {
      const birthdays = db.tasks.filter(isBirthdayTask).map(birthdaySummary)
        .sort((a, b) => (a.month - b.month) || (a.day - b.day) || a.nameFr.localeCompare(b.nameFr));
      return sendJson(res, 200, { ok: true, birthdays });
    }
    if (p === '/api/superadmin/birthdays' && method === 'POST') {
      const input = validBirthdayInput(body);
      if (!input) return errJson(res, 400, lang, 'birthdayInvalid');
      if (birthdayDuplicate(input)) return errJson(res, 409, lang, 'birthdayDuplicate');
      const task = applyBirthdayToTask({
        id: uid(), createdBy: me.id, createdAt: Date.now(),
        seedKey: 'superadmin-birthday-' + uid(),
      }, input, me.id);
      db.tasks.push(task);
      await saveDb();
      return sendJson(res, 201, { ok: true, birthday: birthdaySummary(task), pushed: 0 });
    }
    const birthdayMatch = /^\/api\/superadmin\/birthdays\/([^/]+)$/.exec(p);
    if (birthdayMatch && (method === 'PATCH' || method === 'DELETE')) {
      const task = db.tasks.find((x) => x.id === birthdayMatch[1] && isBirthdayTask(x));
      if (!task) return errJson(res, 404, lang, 'taskNotFound');
      if (method === 'DELETE') {
        db.tasks = db.tasks.filter((x) => x.id !== task.id);
        await saveDb();
        return sendJson(res, 200, { ok: true, pushed: 0 });
      }
      const input = validBirthdayInput(body);
      if (!input) return errJson(res, 400, lang, 'birthdayInvalid');
      if (birthdayDuplicate(input, task.id)) return errJson(res, 409, lang, 'birthdayDuplicate');
      applyBirthdayToTask(task, input, me.id);
      await saveDb();
      return sendJson(res, 200, { ok: true, birthday: birthdaySummary(task), pushed: 0 });
    }
    if (p === '/api/superadmin/export' && method === 'GET') {
      const payload = JSON.stringify(familyExport(), null, 2);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="homeflow-sauvegarde-famille.json"',
        'Cache-Control': 'no-store',
      });
      return res.end(payload);
    }
    return errJson(res, 404, lang, 'notFound');
  }

  if (p === '/api/tasks' && method === 'GET') {
    if (rollRecurringTasks()) await saveDb().catch((e) => console.error(e));
    /* Traductions en attente : réessai en arrière-plan (la liste répond
       tout de suite, le titre corrigé apparaîtra au prochain chargement). */
    for (const task of db.tasks.filter((task) => canSeeTask(task, me))) {
      if (task.translationPending?.length) {
        ensureTaskTranslations(task, { minIntervalMs: 60000 })
          .then((changed) => { if (changed) return saveDb(); })
          .catch((e) => console.error('[translation]', e.message));
      }
    }
    const tasks = db.tasks.filter((task) => canSeeTask(task, me)).sort((a, b) => a.dueAt - b.dueAt).map((task) => taskForUser(task, lang));
    return sendJson(res, 200, { tasks });
  }
  if (p === '/api/tasks' && method === 'POST') {
    const title = String(body.title || '').trim();
    const startAt = Number(body.dueAt);
    let assigneeIds = Array.isArray(body.assigneeIds) ? body.assigneeIds.filter((id) => db.users.some((u) => u.id === id)) : [];
    if (body.allFamily) assigneeIds = sortedUsers().map((u) => u.id);
    /* יונתן 2026-12-27 21:50 : seuls les admins ajoutent une tâche
       pour d'autres personnes. Un non-admin ajoute toujours pour
       lui-même, même si un ancien client envoie d'autres destinataires
       ou « toute la famille ». */
    if (!isAdmin(me)) assigneeIds = [me.id];
    if (!title || !startAt || assigneeIds.length === 0) {
      return errJson(res, 400, lang, 'taskFields');
    }
    if ((body.notificationOnly === true || isBirthdayTitle(title)) && !isSuperAdmin(me)) {
      return errJson(res, 403, lang, 'superAdminOnly');
    }
    const recurrence = normalizeRecurrence(body.recurrence);
    if (body.recurrence && !recurrence) {
      return errJson(res, 400, lang, 'taskFields');
    }
    const dueAt = firstOccurrence(startAt, recurrence);
    const reminderSpecs = normalizeReminderSpecs(body.reminderSpecs || body.reminders);
    /* Compatibilité anciens rappels libres {kind:'rappel', at} (tests). */
    const legacy = normalizeReminders(body.reminders, dueAt)
      .filter((r) => !REMINDER_KINDS.includes(r.kind));
    const titleLang = detectTextLang(title, me.language);
    const localized = await localizedTitles(title, titleLang);
    const task = {
      id: uid(), title, titleLang, titles: localized.titles,
      translationPending: localized.pending, translationStatus: localized.status,
      translationLastAttemptAt: Date.now(),
      dueAt, startAt, recurrence, reminderSpecs, location: taskLocationFromBody(body),
      assigneeIds, reminders: legacy,
      notificationOnly: body.notificationOnly === true || isBirthdayTitle(title),
      done: false, doneBy: null, claim: null, createdBy: me.id, createdAt: Date.now(),
    };
    ensureOccurrenceReminders(task);
    db.tasks.push(task); await saveDb();
    /* AUCUNE notification à la création (demande explicite de יונתן) :
       seuls les rappels choisis partiront, au jour et à l'heure convenus.
       On signale juste, sans envoyer, les destinataires sans appareil. */
    const noDeviceAssignees = assigneeIds
      .filter((id) => !db.pushSubs.some((sub) => sub.userId === id))
      .map((id) => displayName(db.users.find((u) => u.id === id), lang, me)).filter(Boolean);
    return sendJson(res, 201, { task: taskForUser(task, lang), pushed: 0, noDeviceAssignees });
  }
  const transMatch = /^\/api\/tasks\/([^/]+)\/translation$/.exec(p);
  if (transMatch && method === 'POST') {
    const task = db.tasks.find((x) => x.id === transMatch[1]);
    if (!task || !canSeeTask(task, me)) return errJson(res, 404, lang, 'taskNotFound');
    const to = normLang(body.lang);
    if (task.manualTitles?.[to]) return sendJson(res, 200, { ok: true, task: taskForUser(task, lang), manual: true });
    const text = correctTranslation(String(body.text || '').trim().slice(0,500), task.title, normLang(task.titleLang), to);
    const scriptOk = to === 'he' ? /[\u0590-\u05FF]/.test(text) : /[A-Za-zÀ-ÿ]/.test(text);
    if (!text || text === task.title || !scriptOk || to === normLang(task.titleLang)) return errJson(res, 400, lang, 'invalidRequest');
    task.titles = task.titles || { fr: task.title, he: task.title };
    task.titles[to] = text;
    task.translationPending = (task.translationPending || []).filter((l) => l !== to);
    task.translationStatus = { ...(task.translationStatus||{}), [to]: 'ok' };
    db.translations[`${normLang(task.titleLang)}|${to}|${task.title}`] = text;
    await saveDb();
    console.log(`[translation] reçue du téléphone ${task.titleLang}->${to} tâche ${task.id}`);
    return sendJson(res, 200, { ok: true, task: taskForUser(task, lang) });
  }

  const pickupMatch = /^\/api\/tasks\/([^/]+)\/pickup-answer$/.exec(p);
  if (pickupMatch && method === 'POST') {
    const task = db.tasks.find((x) => x.id === pickupMatch[1]);
    if (!task) return errJson(res, 404, lang, 'taskNotFound');
    const kids = pickupChildren(task);
    if (!isPickupPromptTask(task) || !kids.some((u) => u.id === me.id)) {
      return errJson(res, 403, lang, 'cantClaimTask');
    }
    if (Number(body.occurrenceDueAt) && Number(body.occurrenceDueAt) !== task.dueAt) {
      return sendJson(res, 409, { ok: false, errorKey: 'staleOccurrence',
        message: lang === 'he' ? 'המשימה כבר עברה למועד הבא.' : 'Cette tâche est déjà passée à l’occurrence suivante.' });
    }
    const answer = body.answer === 'yes' ? 'yes' : body.answer === 'no' ? 'no' : null;
    if (!answer) return errJson(res, 400, lang, 'invalidRequest');
    const st = pickupPromptState(task);
    const holderId = taskClaimerId(task);
    const holder = holderId ? db.users.find((u) => u.id === holderId) : null;
    if (answer === 'yes') {
      if (holder && holder.id !== me.id) {
        st.answers[me.id] = 'yes';
        await saveDb();
        return sendJson(res, 200, { ok: true, alreadyClaimed: true, notificationTitle: '🙌 HomeFlow',
          message: lang === 'he'
            ? STR.he.pickupOther(displayName(holder, lang, me), holder)
            : STR.fr.pickupOther(displayName(holder, lang, me)),
          task: taskForUser(task, lang) });
      }
      const alreadyMine = holder && holder.id === me.id;
      st.answers[me.id] = 'yes';
      if (!alreadyMine) {
        task.claim = { userId: me.id, occurrenceDueAt: task.dueAt, at: Date.now(), via: 'pickup-prompt' };
      }
      await saveDb();
      if (!alreadyMine) {
        const targets = [...new Set([
          ...db.users.filter((u) => isParent(u)).map((u) => u.id),
          ...kids.filter((u) => u.id !== me.id).map((u) => u.id),
        ])].filter((id) => id !== me.id);
        pushToUsers(targets, (recipient) => {
          const l = normLang(recipient?.language);
          const shown = (task.titles && task.titles[l]) || task.title;
          return { title: t(l, 'claimTitle'),
            body: STR[l].claimBody(displayName(me, l, recipient), shown, me),
            url: '/', tag: 'claim-' + task.id + '-' + task.dueAt };
        }, 'pickup-oui').catch((e) => console.error(e));
      }
      return sendJson(res, 200, { ok: true, claimed: true, notificationTitle: '✅ HomeFlow',
        message: lang === 'he' ? STR.he.pickupMine(me) : STR.fr.pickupMine,
        task: taskForUser(task, lang) });
    }
    st.answers[me.id] = 'no';
    await saveDb();
    if (!holder && kids.every((u) => st.answers[u.id] === 'no')) {
      await notifyPickupAlert(task).catch((e) => console.error(e));
      await saveDb().catch(() => {});
    }
    return sendJson(res, 200, { ok: true, answer: 'no', notificationTitle: holder && holder.id !== me.id ? '🙌 HomeFlow' : '👍 HomeFlow',
      message: holder && holder.id !== me.id
        ? (lang === 'he' ? STR.he.pickupOther(displayName(holder, lang, me), holder)
          : STR.fr.pickupOther(displayName(holder, lang, me)))
        : STR[lang].pickupNoted,
      task: taskForUser(task, lang) });
  }
  const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(p);
  if (taskMatch && method === 'PATCH') {
    const task = db.tasks.find((t) => t.id === taskMatch[1]);
    if (!task || !canSeeTask(task, me)) return errJson(res, 404, lang, 'taskNotFound');
    /* Édition complète d'une tâche (titre, destinataires, date/heure,
       récurrence, rappels). Droits : un admin peut tout modifier ;
       un membre normal ne peut modifier que les tâches qu'il a créées
       (cohérent avec la suppression, réservée aux admins). Aucune
       notification n'est envoyée à la modification, comme à la création. */
    const locationOnly = hasTaskLocationInput(body)
      && !['title', 'titles', 'dueAt', 'assigneeIds', 'allFamily', 'recurrence', 'reminderSpecs', 'notificationOnly', 'done', 'claim', 'claimUserId']
        .some((k) => k in body);
    if (locationOnly) {
      if (!isAdmin(me) && task.createdBy !== me.id) {
        return errJson(res, 403, lang, 'cantEditTask');
      }
      task.location = taskLocationFromBody(body);
      task.updatedAt = Date.now();
      task.updatedBy = me.id;
      await saveDb();
      return sendJson(res, 200, { task: taskForUser(task, lang), pushed: 0, noDeviceAssignees: [] });
    }
    const isEdit = ['title', 'titles', 'dueAt', 'assigneeIds', 'allFamily', 'recurrence', 'reminderSpecs', 'notificationOnly', 'location', 'address']
      .some((k) => k in body);
    if ((isBirthdayTask(task) || body.notificationOnly === true || isBirthdayTitle(body.title)) && !isSuperAdmin(me)) {
      return errJson(res, 403, lang, 'superAdminOnly');
    }
    if (isEdit) {
      if (!isAdmin(me) && task.createdBy !== me.id) {
        return errJson(res, 403, lang, 'cantEditTask');
      }
      /* Titres manuels FR/HE : réservés à l'admin, jamais écrasés ensuite
         par la traduction automatique. */
      const manualIn = (body.titles && typeof body.titles === 'object') ? body.titles : null;
      if (manualIn && !isAdmin(me)) return errJson(res, 403, lang, 'cantEditTask');
      const title = String(body.title ?? task.title).trim();
      const startAt = Number(body.dueAt ?? task.dueAt);
      let assigneeIds = Array.isArray(body.assigneeIds)
        ? body.assigneeIds.filter((id) => db.users.some((u) => u.id === id))
        : [...task.assigneeIds];
      if (body.allFamily) assigneeIds = sortedUsers().map((u) => u.id);
      /* Même règle en modification quand les destinataires sont
         envoyés : un non-admin ne peut pas réassigner sa tâche à
         quelqu'un d'autre, elle reste pour lui-même. Sans champ
         destinataires, on ne touche pas à l'existant. */
      if (!isAdmin(me) && ('assigneeIds' in body || 'allFamily' in body)) assigneeIds = [me.id];
      if (!title || !startAt || assigneeIds.length === 0) {
        return errJson(res, 400, lang, 'taskFields');
      }
      const recurrence = 'recurrence' in body ? normalizeRecurrence(body.recurrence) : task.recurrence;
      if (body.recurrence && !recurrence) {
        return errJson(res, 400, lang, 'taskFields');
      }
      const reminderSpecs = 'reminderSpecs' in body
        ? normalizeReminderSpecs(body.reminderSpecs)
        : (task.reminderSpecs || normalizeReminderSpecs(task.reminders));
      if (title !== task.title) {
        const titleLang = detectTextLang(title, me.language);
        const localized = await localizedTitles(title, titleLang);
        const prevManual = { ...(task.manualTitles || {}) };
        const prevTitles = { ...(task.titles || {}) };
        task.title = title;
        task.titleLang = titleLang;
        task.titles = localized.titles;
        task.translationPending = localized.pending;
        task.translationStatus = localized.status;
        task.translationLastAttemptAt = Date.now();
        /* Un titre manuel fourni dans ce même enregistrement gagne ;
           sinon l'ancien manuel ne suit pas un nouveau titre. */
        task.manualTitles = {};
        if (!manualIn) { /* reset */ }
        else {
          for (const l of ['fr', 'he']) {
            const v = String(manualIn[l] || '').trim().slice(0, 500);
            if (v) {
              task.titles[l] = v; task.manualTitles[l] = true;
              task.translationPending = task.translationPending.filter((x) => x !== l);
              task.translationStatus[l] = 'manual';
              db.translations[`${titleLang}|${l}|${title}`] = v;
            }
          }
        }
        void prevManual; void prevTitles;
      } else if (manualIn) {
        task.titles = task.titles || { fr: task.title, he: task.title };
        task.manualTitles = task.manualTitles || {};
        task.translationStatus = task.translationStatus || {};
        for (const l of ['fr', 'he']) {
          const v = String(manualIn[l] || '').trim().slice(0, 500);
          if (v) {
            task.titles[l] = v; task.manualTitles[l] = true;
            task.translationPending = (task.translationPending || []).filter((x) => x !== l);
            task.translationStatus[l] = 'manual';
            db.translations[`${normLang(task.titleLang)}|${l}|${task.title}`] = v;
          }
        }
      }
      task.assigneeIds = assigneeIds;
      task.notificationOnly = 'notificationOnly' in body
        ? body.notificationOnly === true
        : (task.notificationOnly === true || isBirthdayTitle(title));
      if (task.notificationOnly) task.claim = null;
      task.recurrence = recurrence;
      if (hasTaskLocationInput(body)) task.location = taskLocationFromBody(body);
      task.reminderSpecs = reminderSpecs;
      task.startAt = startAt;
      task.dueAt = firstOccurrence(startAt, recurrence);
      /* Modifier rouvre la tâche et régénère les rappels de l'occurrence
         courante (+ suivante si récurrente) à partir des nouveaux réglages. */
      task.done = false;
      task.doneBy = null;
      delete task.doneAt;
      task.reminders = [];
      ensureOccurrenceReminders(task);
      if (recurrence) advanceRecurringTask(task, Date.now());
      if (task.claim && task.claim.occurrenceDueAt !== task.dueAt) task.claim = null;
      else if (task.claim && !assigneeIds.includes(task.claim.userId)
        && !isParent(db.users.find((u) => u.id === task.claim.userId))) task.claim = null;
      task.updatedAt = Date.now();
      task.updatedBy = me.id;
      await saveDb();
      const noDeviceAssignees = assigneeIds
        .filter((id) => !db.pushSubs.some((sub) => sub.userId === id))
        .map((id) => displayName(db.users.find((u) => u.id === id), lang, me)).filter(Boolean);
      return sendJson(res, 200, { task: taskForUser(task, lang), pushed: 0, noDeviceAssignees });
    }
    /* « Je m'en occupe » : tâche à plusieurs destinataires, le premier
       qui la prend la réserve pour l'occurrence courante. Les autres
       voient qui s'en occupe. Libération par le preneur ou un admin,
       réassignation par un admin. Notification aux autres destinataires
       + créateur, dans la langue de chacun. */
    if ('claim' in body || 'claimUserId' in body) {
      if (isNotificationOnlyTask(task)) return errJson(res, 400, lang, 'cantClaimTask');
      const notifyClaim = (claimer, includeAdmins = false, completedOccurrenceDueAt = null, assignedBy = null) => {
        /* יונתן 2026-12-27 17:04 : quand Ella/Yair (non-admin) appuie
           sur אני מטפל/ת בזה, les admins Yonathan et Deborah doivent
           recevoir la notification même s'ils ne sont ni destinataires
           ni créateur. Set = dédoublonnage si admin déjà destinataire/
           créateur ; tag identique = pas de doublon sur le téléphone. */
        const admins = includeAdmins && !isAdmin(claimer)
          ? db.users.filter((u) => isAdmin(u) && u.id !== claimer.id).map((u) => u.id) : [];
        /* Assignation par un admin : la personne assignée (Deborah,
           Yonathan ou un enfant) est prévenue, les destinataires et
           le créateur aussi, jamais celui qui vient d'assigner.
           Prise spontanée : comportement historique, les autres. */
        const targets = assignedBy
          ? [...new Set([claimer.id, ...task.assigneeIds,
              ...(task.createdBy ? [task.createdBy] : []),
              ...db.users.filter((u) => isAdmin(u)).map((u) => u.id)])]
              .filter((id) => id !== assignedBy.id)
          : [...new Set([...task.assigneeIds.filter((id) => id !== claimer.id),
              ...(task.createdBy && task.createdBy !== claimer.id ? [task.createdBy] : []),
              ...admins])];
        if (!targets.length) return;
        pushToUsers(targets, (recipient) => {
          const l = normLang(recipient?.language);
          const shown = (task.titles && task.titles[l]) || task.title;
          /* Un seul envoi : réservation avant l'heure = « s'en occupe »,
             confirmation à/après l'heure = « fait par », jamais les deux. */
          if (completedOccurrenceDueAt) {
            return { title: t(l, 'doneTitle'), body: `${shown} — ${STR[l].doneBy(displayName(claimer, l, recipient))}`,
              url: '/', tag: 'task-' + task.id + '-' + completedOccurrenceDueAt };
          }
          if (assignedBy && recipient?.id === claimer.id) {
            return { title: t(l, 'assignedTitle'), body: STR[l].assignedBody(shown),
              url: '/', tag: 'claim-' + task.id + '-' + task.dueAt };
          }
          return { title: t(l, 'claimTitle'), body: STR[l].claimBody(displayName(claimer, l, recipient), shown, claimer),
            url: '/', tag: 'claim-' + task.id + '-' + task.dueAt };
        }, completedOccurrenceDueAt ? 'tache-faite' : 'je-m-en-occupe').catch((e) => console.error(e));
      };
      if ('claimUserId' in body) {
        if (!isAdmin(me)) return errJson(res, 403, lang, 'adminReassignClaim');
        if (body.claimUserId === null) {
          task.claim = null;
        } else {
          const target = db.users.find((u) => u.id === body.claimUserId);
          /* יונתן 2026-12-27 21:36 : Deborah et Moi dans la liste,
             même si la tâche récurrente n'est destinée qu'à Yair et
             Ella. Un parent non-destinataire peut donc s'en occuper ;
             un autre membre non-destinataire reste refusé. */
          if (!target || (!task.assigneeIds.includes(target.id) && !isParent(target))) {
            return errJson(res, 400, lang, 'cantClaimTask');
          }
          if (task.claim && task.claim.occurrenceDueAt === task.dueAt && task.claim.userId === target.id) {
            return sendJson(res, 200, { task: taskForUser(task, lang) });
          }
          task.claim = { userId: target.id, occurrenceDueAt: task.dueAt, at: Date.now(), assignedBy: me.id };
          await saveDb(); notifyClaim(target, false, null, me);
          return sendJson(res, 200, { task: taskForUser(task, lang) });
        }
        await saveDb();
        return sendJson(res, 200, { task: taskForUser(task, lang) });
      }
      if (body.claim === true) {
        /* Tâche à plusieurs pas encore prise : un enfant qui la voit
           peut la prendre même s'il n'était pas destinataire au départ
           (ex. récupérer לירוי). Elle devient la sienne et disparaît
           de chez les autres enfants. */
        if (!task.assigneeIds.includes(me.id) && task.assigneeIds.length < 2) return errJson(res, 403, lang, 'cantClaimTask');
        if (task.assigneeIds.length < 2) return errJson(res, 400, lang, 'claimSingleTask');
        if (task.claim && task.claim.occurrenceDueAt === task.dueAt && task.claim.userId !== me.id) {
          const holder = db.users.find((u) => u.id === task.claim.userId);
          return sendJson(res, 409, { error: STR[lang].alreadyClaimed.replace('{name}', displayName(holder, lang, me)), errorKey: 'alreadyClaimed' });
        }
        if (task.done) return sendJson(res, 200, { task: taskForUser(task, lang) });
        const alreadyMine = task.claim && task.claim.occurrenceDueAt === task.dueAt && task.claim.userId === me.id;
        const completes = claimCompletesTask(task);
        /* Double appui avant l'heure / réessai réseau : déjà prise par
           moi -> succès idempotent, AUCUNE notification en double.
           Le même appui à/après l'heure confirme « fait » (un seul
           bouton, pas de « בוצע » séparé sur les tâches à plusieurs). */
        if (alreadyMine && !completes) {
          return sendJson(res, 200, { task: taskForUser(task, lang) });
        }
        if (!alreadyMine) task.claim = { userId: me.id, occurrenceDueAt: task.dueAt, at: Date.now() };
        if (!completes) {
          await saveDb(); notifyClaim(me, true);
          return sendJson(res, 200, { task: taskForUser(task, lang) });
        }
        const completedOccurrenceDueAt = task.dueAt;
        task.done = true;
        task.doneBy = me.id;
        task.doneAt = Date.now();
        /* Récurrente : occurrence faite, suivante programmée, claim
           repart à zéro. Non récurrente : passe en « faites » avec
           le claim gardé, pour rester visible du preneur et des
           admins sans réapparaître chez l'autre enfant. */
        if (task.recurrence) advanceRecurringTask(task, Date.now(), { completed: true });
        await saveDb(); notifyClaim(me, true, completedOccurrenceDueAt);
        return sendJson(res, 200, {
          task: taskForUser(task, lang),
          completedOccurrenceDueAt,
          nextDueAt: task.recurrence ? task.dueAt : null,
        });
      }
      if (body.claim === false) {
        if (!task.claim) return sendJson(res, 200, { task: taskForUser(task, lang) });
        if (task.claim.userId !== me.id && !isAdmin(me)) return errJson(res, 403, lang, 'cantReleaseClaim');
        task.claim = null;
        await saveDb();
        return sendJson(res, 200, { task: taskForUser(task, lang) });
      }
      return errJson(res, 400, lang, 'invalidRequest');
    }
    let completedOccurrenceDueAt = null;
    if (typeof body.done === 'boolean') {
      if (isNotificationOnlyTask(task)) return errJson(res, 400, lang, 'cantDoneTask');
      if (!isAdmin(me) && !task.assigneeIds.includes(me.id) && taskClaimerId(task) !== me.id) return errJson(res, 403, lang, 'cantDoneTask');
      if (body.done) {
        completedOccurrenceDueAt = task.dueAt;
        task.done = true;
        task.doneBy = me.id;
        task.doneAt = Date.now();
        const others = task.assigneeIds.filter((id) => id !== me.id);
        const admins = db.users.filter((u) => isAdmin(u) && u.id !== me.id).map((u) => u.id);
        pushToUsers([...new Set([...others, ...admins])],
          (recipient) => { const l = normLang(recipient?.language);
            return { title: t(l, 'doneTitle'), body: `${(task.titles && task.titles[l]) || task.title} — ${STR[l].doneBy(displayName(me, l, recipient))}`, url: '/', tag: 'task-' + task.id + '-' + completedOccurrenceDueAt }; }, 'tache-faite')
          .catch((e) => console.error(e));
        /* Récurrente : « fait » complète l'occurrence courante et programme
           automatiquement la suivante, pas toute la série. */
        if (task.recurrence) advanceRecurringTask(task, Date.now(), { completed: true });
      } else {
        task.done = false;
        task.doneBy = null;
        delete task.doneAt;
      }
    }
    await saveDb();
    return sendJson(res, 200, {
      task: taskForUser(task, lang),
      completedOccurrenceDueAt,
      nextDueAt: task.recurrence ? task.dueAt : null,
    });
  }
  if (taskMatch && method === 'DELETE') {
    const task = db.tasks.find((t) => t.id === taskMatch[1]);
    if (!task) return errJson(res, 404, lang, 'taskNotFound');
    /* Règle יונתן 2026-12-26 (clarifiée) : suppression des tâches
       réservée aux admins. Non-admins : pas de bouton, serveur 403. */
    if (!isAdmin(me)) {
      return errJson(res, 403, lang, 'adminDeleteTask');
    }
    if (isBirthdayTask(task) && !isSuperAdmin(me)) {
      return errJson(res, 403, lang, 'superAdminOnly');
    }
    db.tasks = db.tasks.filter((t) => t.id !== taskMatch[1]);
    await saveDb(); return sendJson(res, 200, { ok: true });
  }


  if (p === '/api/shopping' && method === 'GET') {
    const photoBackfill = backfillShoppingPhotos(db);
    const namesBackfill = backfillShoppingCatalogNames(db) + repairWrittenLanguage(db);
    const qtyBackfill = backfillShoppingQuantities(db);
    if (clearShoppingOnFriday() || photoBackfill || namesBackfill || qtyBackfill) await saveDb();
    backfillMissingShoppingPhotosAsync();
    return sendJson(res, 200, { items: sortShopping(db.shopping).map((i) => shoppingForUser(i, lang)) });
  }
  if (p === '/api/shopping' && method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return errJson(res, 400, lang, 'shoppingFields');
    const quantity = normalizeShoppingQuantity(body.quantity, true);
    if (quantity === null) return errJson(res, 400, lang, 'shoppingQtyInvalid');
    const store = SHOP_STORES.includes(body.store) ? body.store : 'other';
    const nameLang = detectTextLang(name, me.language);
    const catalogNames = catalogExactNames({ name });
    const localized = catalogNames
      ? { titles: { fr: catalogNames.fr, he: catalogNames.he }, pending: [] }
      : await localizedTitles(name, nameLang);
    const categories = requestedShopCategories(body.category, { name, names: localized.titles });
    const item = {
      id: uid(), name, nameLang, names: localized.titles,
      translationPending: localized.pending,
      quantity,
      store, category: categories.category, ramiCategory: categories.ramiCategory,
      addedBy: me.id, createdAt: Date.now(),
      bought: false, boughtBy: null, boughtAt: null,
      imageUrl: null, photoLookupAt: Date.now(),
    };
    item.imageUrl = await findProductPhoto(item).catch(() => null);
    item.photoStore = item.store;
    if (clearShoppingOnFriday()) { /* marqueur vendredi à jour avant ajout */ }
    db.shopping.push(item); await saveDb();
    /* Notification aux admins (Yonathan/Deborah) sauf celui qui ajoute,
       dans la langue de chacun : qui, quoi, quantité, magasin. */
    const adminIds = db.users.filter((u) => isAdmin(u) && u.id !== me.id).map((u) => u.id);
    if (adminIds.length) {
      await pushToUsers(adminIds, (recipient) => {
        const l = normLang(recipient?.language);
        const shown = (item.names && item.names[l]) || item.name;
        const label = item.quantity ? `${shown} (${item.quantity})` : shown;
        return { title: t(l, 'shoppingAddedTitle'),
          body: STR[l].shoppingAddedBody(displayName(me, l, recipient), label, STR[l].storeNames[item.store] || item.store, me),
          url: '/', tag: 'courses-' + item.id };
      }, 'courses-ajout').catch((e) => console.error('courses push', e.message));
    }
    return sendJson(res, 201, { item: shoppingForUser(item, lang) });
  }
  if (p === '/api/shopping/clear-checked' && method === 'POST') {
    if (!isAdmin(me)) return errJson(res, 403, lang, 'adminClearShopping');
    const before = db.shopping.length;
    db.shopping = db.shopping.filter((i) => !i.bought);
    await saveDb();
    return sendJson(res, 200, { ok: true, removed: before - db.shopping.length });
  }
  const shopTransMatch = /^\/api\/shopping\/([^/]+)\/translation$/.exec(p);
  if (shopTransMatch && method === 'POST') {
    const item = db.shopping.find((x) => x.id === shopTransMatch[1]);
    if (!item) return errJson(res, 404, lang, 'shoppingNotFound');
    const to = normLang(body.lang);
    const text = String(body.text || '').trim().slice(0, 200);
    const scriptOk = to === 'he' ? /[\u0590-\u05FF]/.test(text) : /[A-Za-zÀ-ÿ]/.test(text);
    if (!text || text === item.name || !scriptOk || to === normLang(item.nameLang)) return errJson(res, 400, lang, 'invalidRequest');
    item.names = item.names || { fr: item.name, he: item.name };
    item.names[to] = correctTranslation(text, item.name, normLang(item.nameLang), to);
    item.manualNames = { ...(item.manualNames || {}), [to]: true };
    item.translationPending = (item.translationPending || []).filter((l) => l !== to);
    db.translations[`${normLang(item.nameLang)}|${to}|${item.name}`] = item.names[to];
    if (!validProductImageUrl(item.imageUrl)) {
      item.imageUrl = await findProductPhoto(item).catch(() => null);
      item.photoLookupAt = Date.now();
    }
    await saveDb();
    return sendJson(res, 200, { ok: true, item: shoppingForUser(item, lang) });
  }
  const shopMatch = /^\/api\/shopping\/([^/]+)$/.exec(p);
  if (shopMatch && method === 'PATCH') {
    const item = db.shopping.find((x) => x.id === shopMatch[1]);
    if (!item) return errJson(res, 404, lang, 'shoppingNotFound');
    const nextQuantity = body.quantity === undefined ? undefined : normalizeShoppingQuantity(body.quantity);
    if (nextQuantity === null) return errJson(res, 400, lang, 'shoppingQtyInvalid');
    if (typeof body.bought === 'boolean') {
      item.bought = body.bought;
      item.boughtBy = body.bought ? me.id : null;
      item.boughtAt = body.bought ? Date.now() : null;
    }
    /* Quantité modifiable par toute la famille (יונתן 2026-12-29) :
       nombre seulement 1-100, sans paquet/unité, produit inchangé.
       Suppression reste admin/créateur. */
    if (nextQuantity !== undefined) item.quantity = nextQuantity;
    if (SHOP_STORES.includes(body.store) && (isAdmin(me) || item.addedBy === me.id) && body.store !== item.store) {
      item.store = body.store;
      item.imageUrl = await findProductPhoto(item).catch(() => null);
      item.photoStore = item.store; item.photoLookupAt = Date.now();
      item.photoWhiteCheckedUrl = item.imageUrl || null;
    }
    if ((SHOP_CATEGORIES.includes(body.category) || RAMI_CATEGORIES.includes(body.category))
      && (isAdmin(me) || item.addedBy === me.id)) {
      const categories = requestedShopCategories(body.category, item);
      item.category = categories.category;
      item.ramiCategory = categories.ramiCategory;
    }
    if (item.store === 'rami' && !RAMI_CATEGORIES.includes(item.ramiCategory)) item.ramiCategory = ramiCategoryForItem(item);
    await saveDb();
    return sendJson(res, 200, { item: shoppingForUser(item, lang) });
  }
  if (shopMatch && method === 'DELETE') {
    const item = db.shopping.find((x) => x.id === shopMatch[1]);
    if (!item) return errJson(res, 404, lang, 'shoppingNotFound');
    if (!isAdmin(me) && item.addedBy !== me.id) return errJson(res, 403, lang, 'cantDeleteShopping');
    db.shopping = db.shopping.filter((x) => x.id !== item.id);
    await saveDb(); return sendJson(res, 200, { ok: true });
  }

  /* --- Notes : zone repliable dans Contrôles, aucun onglet.
     Visible seulement par l'enfant lui-même ou les admins. --- */
  if (p === '/api/grades' && method === 'GET') {
    if (seedYairGrades(db)) await saveDb();
    const visible = (db.grades || []).filter((g) => canSeeGrade(g, me));
    const grades = [...visible]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.grade - a.grade)
      .map((g) => gradeForUser(g, lang));
    return sendJson(res, 200, { grades });
  }

  /* --- Emplois du temps : admins = les trois, enfant = le sien. --- */
  if (p === '/api/timetables' && method === 'GET') {
    return sendJson(res, 200, { timetables: timetablesForUser(db.users, me, lang) });
  }

  /* --- Contacts école : admins = tout, enfant = les siens. --- */
  if (p === '/api/school-contacts' && method === 'GET') {
    return sendJson(res, 200, { contacts: schoolContactsForUser(db.users, me, lang) });
  }

  /* --- Contrôles / מבחנים + devoirs importants : admins voient tout,
     chaque enfant ne voit que les siens ; l'enfant peut ajouter le sien,
     admin ou créateur modifie/supprime. --- */
  if (p === '/api/exams' && method === 'GET') {
    for (const exam of db.exams) {
      if (exam.translationPending?.length) {
        ensureExamTranslations(exam).then((c) => { if (c) return saveDb(); })
          .catch((e) => console.error('[translation]', e.message));
      }
    }
    /* Visibilité : admins/parents (Yonathan, Deborah) voient tout le
       monde ; un enfant ne voit que ses propres contrôles/devoirs
       (Yair -> Yair seulement, Ella -> Ella seulement). */
    const visible = db.exams.filter((e) => canSeeExam(e, me));
    const exams = [...visible].sort((a, b) => a.dueAt - b.dueAt).map((e) => examForUser(e, lang));
    return sendJson(res, 200, { exams });
  }
  if (p === '/api/exams' && method === 'POST') {
    const type = EXAM_TYPES.includes(body.type) ? body.type : null;
    const childId = String(body.childId || '');
    const subject = String(body.subject || '').trim().slice(0, 80);
    const parsed = parseExamDate(body.date, body.time);
    if (!type || !subject || !parsed || !db.users.some((u) => u.id === childId)) {
      return errJson(res, 400, lang, 'examFields');
    }
    if (!isAdmin(me) && childId !== me.id) return errJson(res, 403, lang, 'cantAddExamForOther');
    if (!isExamChild(db.users.find((u) => u.id === childId))) return errJson(res, 400, lang, 'examForChildOnly');
    const subjectLang = detectTextLang(subject, me.language);
    const localized = await localizedSubject(subject, subjectLang);
    const exam = {
      id: uid(), type, childId, subject, subjectLang, subjects: localized.subjects,
      translationPending: localized.pending, translationLastAttemptAt: Date.now(),
      date: parsed.date, time: parsed.time, dueAt: parsed.dueAt,
      reminderSpecs: normalizeExamReminderSpecs(body.reminderSpecs),
      reminders: examReminderInstants(parsed.dueAt, body.reminderSpecs),
      done: false, doneBy: null, doneAt: null,
      createdBy: me.id, createdAt: Date.now(),
    };
    db.exams.push(exam); await saveDb();
    return sendJson(res, 201, { exam: examForUser(exam, lang) });
  }
  const examTransMatch = /^\/api\/exams\/([^/]+)\/translation$/.exec(p);
  if (examTransMatch && method === 'POST') {
    const exam = db.exams.find((x) => x.id === examTransMatch[1]);
    if (!exam) return errJson(res, 404, lang, 'examNotFound');
    if (!canSeeExam(exam, me)) return errJson(res, 404, lang, 'examNotFound');
    const to = normLang(body.lang);
    const text = String(body.text || '').trim().slice(0, 200);
    const scriptOk = to === 'he' ? /[\u0590-\u05FF]/.test(text) : /[A-Za-zÀ-ÿ]/.test(text);
    if (!text || text === exam.subject || !scriptOk || to === normLang(exam.subjectLang)) {
      return errJson(res, 400, lang, 'invalidRequest');
    }
    exam.subjects = exam.subjects || { fr: exam.subject, he: exam.subject };
    exam.subjects[to] = text;
    exam.translationPending = (exam.translationPending || []).filter((l) => l !== to);
    db.translations[`${normLang(exam.subjectLang)}|${to}|${exam.subject}`] = text;
    await saveDb();
    return sendJson(res, 200, { ok: true, exam: examForUser(exam, lang) });
  }
  const examMatch = /^\/api\/exams\/([^/]+)$/.exec(p);
  if (examMatch && method === 'PATCH') {
    const exam = db.exams.find((x) => x.id === examMatch[1]);
    if (!exam || !canSeeExam(exam, me)) return errJson(res, 404, lang, 'examNotFound');
    /* Fait / Pas fait, comme les tâches : l'enfant pour le sien,
       les parents pour tous. Fait -> section repliée, plus de rappels. */
    if (typeof body.done === 'boolean' && Object.keys(body).length === 1) {
      if (!isAdmin(me) && exam.childId !== me.id) return errJson(res, 403, lang, 'cantEditExam');
      exam.done = body.done;
      exam.doneBy = body.done ? me.id : null;
      exam.doneAt = body.done ? Date.now() : null;
      exam.updatedAt = Date.now(); exam.updatedBy = me.id;
      await saveDb();
      if (body.done) {
        const targets = [...new Set([exam.childId,
          ...db.users.filter((u) => isAdmin(u)).map((u) => u.id)])].filter((id) => id !== me.id);
        pushToUsers(targets, (recipient) => { const l = normLang(recipient?.language);
          const subject = (exam.subjects && exam.subjects[l]) || exam.subject;
          return { title: t(l, 'examDoneTitle'),
            body: `${STR[l].examTypeNames[exam.type] || exam.type} · ${subject} — ${STR[l].doneBy(displayName(me, l, recipient))}`,
            url: '/', tag: 'exam-done-' + exam.id }; }, 'controle-fait').catch((e) => console.error(e));
      }
      return sendJson(res, 200, { exam: examForUser(exam, lang) });
    }
    if (!isAdmin(me) && exam.createdBy !== me.id) return errJson(res, 403, lang, 'cantEditExam');
    const type = 'type' in body ? (EXAM_TYPES.includes(body.type) ? body.type : null) : exam.type;
    const childId = 'childId' in body ? String(body.childId || '') : exam.childId;
    const subject = 'subject' in body ? String(body.subject || '').trim().slice(0, 80) : exam.subject;
    const parsed = ('date' in body || 'time' in body)
      ? parseExamDate(body.date ?? exam.date, 'time' in body ? body.time : exam.time)
      : { date: exam.date, time: exam.time, dueAt: exam.dueAt };
    if (!type || !subject || !parsed || !db.users.some((u) => u.id === childId)) {
      return errJson(res, 400, lang, 'examFields');
    }
    if (!isAdmin(me) && childId !== me.id) return errJson(res, 403, lang, 'cantAddExamForOther');
    if (!isExamChild(db.users.find((u) => u.id === childId))) return errJson(res, 400, lang, 'examForChildOnly');
    if (subject !== exam.subject) {
      const subjectLang = detectTextLang(subject, me.language);
      const localized = await localizedSubject(subject, subjectLang);
      exam.subject = subject; exam.subjectLang = subjectLang;
      exam.subjects = localized.subjects;
      exam.translationPending = localized.pending;
      exam.translationLastAttemptAt = Date.now();
    }
    const dateChanged = parsed.dueAt !== exam.dueAt;
    const specsChanged = 'reminderSpecs' in body
      && JSON.stringify(normalizeExamReminderSpecs(body.reminderSpecs))
        !== JSON.stringify(normalizeExamReminderSpecs(exam.reminderSpecs));
    if ('reminderSpecs' in body) exam.reminderSpecs = normalizeExamReminderSpecs(body.reminderSpecs);
    exam.type = type; exam.childId = childId;
    exam.date = parsed.date; exam.time = parsed.time; exam.dueAt = parsed.dueAt;
    if (dateChanged || specsChanged) {
      /* Rappels régénérés ; ceux déjà passés et déjà envoyés ne repartent pas. */
      const sentKinds = new Set((exam.reminders || []).filter((r) => r.sent).map((r) => r.kind));
      exam.reminders = examReminderInstants(parsed.dueAt, exam.reminderSpecs).map((r) =>
        (sentKinds.has(r.kind) && r.at <= Date.now()) ? { ...r, sent: true, sentAt: Date.now() } : r);
    }
    exam.updatedAt = Date.now(); exam.updatedBy = me.id;
    await saveDb();
    return sendJson(res, 200, { exam: examForUser(exam, lang) });
  }
  if (examMatch && method === 'DELETE') {
    const exam = db.exams.find((x) => x.id === examMatch[1]);
    if (!exam || !canSeeExam(exam, me)) return errJson(res, 404, lang, 'examNotFound');
    if (!isAdmin(me) && exam.createdBy !== me.id) return errJson(res, 403, lang, 'cantEditExam');
    db.exams = db.exams.filter((x) => x.id !== exam.id);
    await saveDb(); return sendJson(res, 200, { ok: true });
  }

  /* Localisation famille à la demande (יונתן 2026-12-27 19:19) :
     tout le monde voit où est tout le monde (Papa, Maman, Yair, Ella).
     Pas de suivi permanent, pas d'historique : seule la DERNIÈRE
     position partagée par chacun est gardée. */
  if (p === '/api/locations' && method === 'GET') {
    const visible = isLocationFamily(me) ? sortedUsers().filter(isLocationFamily) : [];
    return sendJson(res, 200, { locations: visible.map((u) => {
      /* Vie privée des demandes : je vois toutes les demandes qui me
         sont adressées, et pour les autres seulement ma propre demande
         en attente, jamais celles des autres membres entre eux. */
      const relevant = db.locationRequests.filter((r) => r.toId === u.id && r.status === 'pending'
        && (u.id === me.id || r.fromId === me.id));
      return {
        userId: u.id,
        position: db.locations[u.id] || null,
        pendingRequest: relevant.length ? relevant[relevant.length - 1] : null,
        pendingRequests: relevant,
      };
    }) });
  }
  if (p === '/api/locations/request' && method === 'POST') {
    const target = db.users.find((u) => u.id === body.userId);
    if (!canRequestLocation(me, target)) return errJson(res, 403, lang, 'locTargetOnly');
    /* Dédoublonnage par demandeur : plusieurs membres peuvent demander
       la même personne sans s'effacer les uns les autres. */
    db.locationRequests = db.locationRequests.filter(
      (r) => !(r.fromId === me.id && r.toId === target.id && r.status === 'pending'));
    const request = { id: uid(), fromId: me.id, toId: target.id, at: Date.now(), status: 'pending' };
    db.locationRequests.push(request);
    await saveDb();
    const result = await pushToUsers([target.id], (recipient) => {
      const l = normLang(recipient?.language);
      return { title: t(l, 'locTitle'),
        body: STR[l].locRequestBody(displayName(me, l, recipient), me, recipient),
        url: '/?tab=localisation', tag: 'location-request-' + target.id };
    }, 'localisation-demande').catch((e) => ({ sent: 0, devices: 0, error: e.message }));
    return sendJson(res, 200, { ok: true, request, pushed: result.sent || 0, devices: result.devices || 0 });
  }
  if (p === '/api/locations/share' && method === 'POST') {
    if (!isLocationFamily(me)) return errJson(res, 403, lang, 'locFamilyOnly');
    /* Règle יונתן 2026-12-30 : la demande ne prévient que la personne
       demandée ; le partage ne prévient que celui/ceux qui l'ont
       demandé ; un partage spontané, sans demande en attente, ne
       prévient personne. La position reste visible dans l'app. */
    const lat = Number(body.lat), lng = Number(body.lng), accuracy = Number(body.accuracy);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180
        || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 10000) {
      return errJson(res, 400, lang, 'locInvalid');
    }
    const position = { lat, lng, accuracy: Math.round(accuracy), at: Date.now() };
    db.locations[me.id] = position; // dernière position gardée, rafraîchie à chaque partage, pas d'historique
    /* Demandeurs en attente capturés AVANT de clore les demandes :
       ce sont les seuls destinataires de la notification de partage. */
    const recipientIds = [...new Set(db.locationRequests
      .filter((r) => r.toId === me.id && r.status === 'pending' && r.fromId !== me.id)
      .map((r) => r.fromId))]
      .filter((id) => isLocationFamily(db.users.find((u) => u.id === id)));
    for (const r of db.locationRequests) {
      if (r.toId === me.id && r.status === 'pending') { r.status = 'done'; r.doneAt = Date.now(); }
    }
    db.locationRequests = db.locationRequests.slice(-20);
    await saveDb();
    let pushed = 0, devices = 0;
    if (recipientIds.length) {
      const result = await pushToUsers(recipientIds, (recipient) => {
        const l = normLang(recipient?.language);
        return { title: t(l, 'locSharedTitle'), body: STR[l].locSharedBody(displayName(me, l, recipient), me, recipient),
          url: '/?tab=localisation', tag: 'location-shared-' + me.id };
      }, 'localisation-partagee').catch((e) => { console.error('location push', e.message); return { sent: 0, devices: 0 }; });
      pushed = result.sent || 0; devices = result.devices || 0;
    }
    return sendJson(res, 200, { ok: true, position, notified: recipientIds.length, pushed, devices });
  }
  if (p === '/api/push/status' && (method === 'GET' || method === 'POST')) {
    const mine = db.pushSubs.filter((s) => s.userId === me.id);
    return sendJson(res, 200, {
      ok: true,
      devices: mine.length,
      /* L'écran doit savoir si CET appareil précis est enregistré, pas
         seulement si le compte a un autre téléphone abonné. */
      thisDevice: Boolean(body.endpoint && mine.some((s) => s.subscription.endpoint === body.endpoint)),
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
const sessionCookie = (token) => `famille-token=${encodeURIComponent(token)}; Path=/; Max-Age=${60*60*24*365}; SameSite=Lax; Secure; HttpOnly`;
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
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400, immutable' });
      return res.end(Buffer.from(ICONS[iconMatch[1]], 'base64'));
    }
    if (url.pathname === '/icons/badge-192.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400, immutable' });
      return res.end(Buffer.from(ICONS.badge, 'base64'));
    }
    let file = url.pathname === '/' ? '/index.html' : url.pathname;
    const full = path.normalize(path.join(PUBLIC_DIR, file));
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      file = '/index.html';
    }
    const target = path.join(PUBLIC_DIR, file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target)] || 'application/octet-stream',
      'Cache-Control': (file === '/index.html' || file === '/manifest.webmanifest' || file === '/sw.js') ? 'no-store' : 'no-cache, must-revalidate',
    });
    fs.createReadStream(target).pipe(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Erreur serveur.' });
  }
});
if (require.main === module) loadDb()
  .then(() => {
    setInterval(checkReminders, Number(process.env.REMINDER_CHECK_MS) || 30000);
    setTimeout(checkReminders, 3000);
    server.listen(PORT, () => console.log(`Family Tasks PWA sur http://localhost:${PORT}`));
  })
  .catch((err) => { console.error(err.message); process.exit(1); });

module.exports = { isAdmin, isSuperAdmin, isYonathanUser, ensureSuperAdmin, birthdayTitles, birthdaySummary, validBirthdayInput, nextBirthdayDue, sanitizeExport, isPickupPromptTask, pickupPromptPhase, pickupChildren, reminderTargetsForTask, claimCompletesTask, recurringClaimResetAt, advanceRecurringTask, isHomeworkLateAlertDue, homeworkLateRecipients, lateHomeworkCandidates, checkHomeworkLateAlert, weatherDateKey, isWeatherAlertDue, weatherRecipients, evaluateMetWeather, evaluateOpenMeteoWeather, checkWeatherAlert, canSeeTask, canSeeExam, canSeeGrade, timetablesForUser, timetableChildKey, TIMETABLES, schoolContactsForUser, SCHOOL_CONTACTS, seedYairGrades, SEED_YAIR_GRADES_KEY, SEED_YAIR_GRADES_CORRECTION_KEY, YAIR_GRADES, isParent, lastFridayMidnightJerusalem, clearShoppingOnFriday, examReminderInstants, normalizeExamReminderSpecs, parseExamDate, subjectDictLookup, isExamChild, ensureAdminExists, restoreOwnerAdmin, seedWeekEllaYair, SEED_WEEK_KEY, seedYairDoctor, SEED_YAIR_DOCTOR_KEY, seedYairMedicines, SEED_YAIR_MEDICINES_KEY, seedYonathanHapoalim, SEED_YONATHAN_HAPOALIM_KEY, seedEllaMathsRetake, SEED_ELLA_MATHS_RETAKE_KEY, seedWeddingPassportReminders, SEED_WEDDING_PASSPORT_KEY, seedMeitarWorkshops, SEED_MEITAR_WORKSHOPS_KEY, seedLiamBirthday, SEED_LIAM_BIRTHDAY_KEY, seedSelectedBirthdays, SEED_SELECTED_BIRTHDAYS_KEY, SELECTED_BIRTHDAYS, isNotificationOnlyTask, isBirthdayTitle, isBirthdayTask, isTaskDisplayed, normalizeRecurrence, firstOccurrence, nextOccurrence, taskReminderEmoji, fixSeededBidiTitles, automationAuthorized, normalizedSubjectKey, examDuplicate, findExamChild, dictionaryProductPhoto, backfillShoppingPhotos, validProductImageUrl, normalizeProductName, productSearchQueries, PRODUCT_CATALOG, catalogProduct, catalogExactNames, backfillShoppingCatalogNames, repairWrittenLanguage, detectTextLang, productSearchHost, translateShoppingQuantity, normalizeShoppingQuantity, legacyShoppingQuantity, backfillShoppingQuantities, ramiCategoryForItem, ramiCategoryForCatalogEntry, RAMI_CATEGORIES, shopEffectiveCategory, isWhiteBackgroundPhotoBuffer, whiteBackgroundStats, decodeProductImage, isIsraeliProductCandidate, isForeignProductPhotoUrl, isCarrefourBrandCandidate, isProductCandidateForStore };
