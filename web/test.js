'use strict';
/* Test local bout en bout : admin, membre normal, tâche multi-destinataires,
   droits, manifest, service worker, endpoint push. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 18099;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'famille-test-'));
const server = spawn('node', ['server.js'], {
  cwd: __dirname,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, FAMILY_TRANSLATE_MOCK: '1', DATABASE_URL: '', TZ: 'UTC', REMINDER_CHECK_MS: '500' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
};
async function req(p, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text, type: res.headers.get('content-type') };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  try {
    for (let i = 0; i < 50; i++) {
      try { const h = await req('/api/health'); if (h.json?.ok) break; } catch (_) {}
      await sleep(200);
    }
    check('health', (await req('/api/health')).json.ok === true);

    const boot0 = await req('/api/bootstrap');
    check('bootstrap : aucun compte au départ', boot0.status === 200 && boot0.json.hasUsers === false);

    const admin = await req('/api/register', { method: 'POST', body: { name: 'Papa', username: 'papa', password: 'secret1' } });
    check('inscription premier compte sans code = admin', admin.status === 201 && admin.json.user.role === 'admin');
    check('langue par défaut = français', admin.json.user.language === 'fr');
    const adminToken = admin.json.token;

    const boot1 = await req('/api/bootstrap');
    check('bootstrap : compte existant ensuite', boot1.status === 200 && boot1.json.hasUsers === true);

    const adminLogin = await req('/api/login', { method: 'POST', body: { username: 'papa', password: 'secret1' } });
    check('connexion admin après inscription', adminLogin.status === 200 && adminLogin.json.user.role === 'admin');

    const usersList = await req('/api/users', { token: adminToken });
    const invite = usersList.json.inviteCode;
    check('code famille visible par admin', typeof invite === 'string' && invite.length >= 4);
    const viaCode = await req('/api/register', {
      method: 'POST', body: { name: 'Maman', username: 'maman', password: 'secret4', inviteCode: invite, language: 'he' },
    });
    check('inscription avec code famille = normal', viaCode.status === 201 && viaCode.json.user.role === 'normal');
    check('inscription avec code : langue hébreu choisie', viaCode.json.user.language === 'he');

    const member = await req('/api/users', {
      method: 'POST', token: adminToken,
      body: { name: 'Yair', username: 'yair', password: 'secret2', role: 'normal', language: 'he' },
    });
    check('admin crée un membre normal', member.status === 201 && member.json.user.role === 'normal');
    check('admin choisit la langue du membre (hébreu)', member.json.user.language === 'he');
    const yairId = member.json.user.id;

    const member2 = await req('/api/users', {
      method: 'POST', token: adminToken,
      body: { name: 'Ella', username: 'ella', password: 'secret3', role: 'normal' },
    });
    const ellaId = member2.json.user.id;

    const login = await req('/api/login', { method: 'POST', body: { username: 'yair', password: 'secret2' } });
    check('connexion membre normal', login.status === 200 && !!login.json.token);
    const yairToken = login.json.token;
    check('langue persistée à la connexion', login.json.user.language === 'he');
    const selfLang = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken, body: { language: 'fr' } });
    check('chacun peut changer sa propre langue', selfLang.status === 200 && selfLang.json.user.language === 'fr');
    const backHe = await req('/api/users/' + yairId, { method: 'PATCH', token: adminToken, body: { language: 'he' } });
    check('admin peut changer la langue d’un membre', backHe.status === 200 && backHe.json.user.language === 'he');
    const otherLang = await req('/api/users/' + ellaId, { method: 'PATCH', token: yairToken, body: { language: 'he' } });
    check('normal ne peut pas changer la langue d’un autre', otherLang.status === 403);
    const roleByNormal = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken, body: { role: 'admin' } });
    check('normal ne peut pas se promouvoir admin', roleByNormal.status === 403);
    check('mauvais mot de passe refusé',
      (await req('/api/login', { method: 'POST', body: { username: 'yair', password: 'faux' } })).status === 401);

    const due = Date.now() + 86400000;
    const task = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Devoirs de maths', dueAt: due, assigneeIds: [yairId, ellaId],
        reminders: [{ kind: 'veille', at: due - 12 * 3600000 }, { kind: 'matin', at: due - 3600000 }],
      },
    });
    check('tâche multi-destinataires + rappels multiples',
      task.status === 201 && task.json.task.assigneeIds.length === 2 && task.json.task.reminders.length === 2);
    check('tâche : versions fr + he stockées (traduction mockée)',
      task.json.task.titles.fr === 'Devoirs de maths' && task.json.task.titles.he === '[he] Devoirs de maths' &&
      task.json.task.titleLang === 'fr' && task.json.task.titleOriginal === 'Devoirs de maths');
    const tasksHe = await req('/api/tasks', { token: yairToken });
    check('destinataire hébreu voit la tâche traduite + original',
      tasksHe.json.tasks[0].title === '[he] Devoirs de maths' && tasksHe.json.tasks[0].titleOriginal === 'Devoirs de maths');
    const tasksFr = await req('/api/tasks', { token: adminToken });
    check('auteur français voit la tâche en français', tasksFr.json.tasks[0].title === 'Devoirs de maths');
    const taskId = task.json.task.id;

    const delNormal = await req('/api/tasks/' + taskId, { method: 'DELETE', token: yairToken });
    check('normal NE peut PAS supprimer', delNormal.status === 403, delNormal.json.error);

    const done = await req('/api/tasks/' + taskId, { method: 'PATCH', token: yairToken, body: { done: true } });
    check('normal peut cocher fait', done.status === 200 && done.json.task.done === true);

    const addByNormal = await req('/api/users', {
      method: 'POST', token: yairToken, body: { name: 'X', username: 'x1', password: 'secret9' },
    });
    check('normal ne peut pas ajouter de membre', addByNormal.status === 403);

    const manifest = await req('/manifest.webmanifest');
    check('manifest servi', manifest.status === 200 && manifest.json.display === 'standalone' && manifest.json.icons.length >= 2);
    const sw = await req('/sw.js');
    check('service worker servi', sw.status === 200 && sw.text.includes("addEventListener('push'"));
    const icon = await fetch(BASE + '/icons/icon-192.png');
    check('icône 192 servie', icon.status === 200 && (icon.headers.get('content-type') || '').includes('png'));

    const key = await req('/api/push/public-key');
    check('clé publique VAPID', key.status === 200 && key.json.publicKey.length > 20);
    const sub = await req('/api/push/subscribe', {
      method: 'POST', token: yairToken,
      body: { subscription: { endpoint: 'https://example.invalid/push/abc', keys: { p256dh: 'x', auth: 'y' } } },
    });
    check('endpoint abonnement push répond', sub.status === 200 && sub.json.ok === true);
    const pushStatus = await req('/api/push/status', { token: yairToken });
    check('statut push : appareils + clé', pushStatus.status === 200 && pushStatus.json.devices === 1 && pushStatus.json.publicKey.length > 20);
    const badSub = await req('/api/push/subscribe', {
      method: 'POST', token: yairToken, body: { subscription: { endpoint: 'https://example.invalid/x' } },
    });
    check('abonnement push incomplet refusé', badSub.status === 400);
    const pushTest = await req('/api/push/test', { method: 'POST', token: adminToken, body: {} });
    check('push test sans abonnement géré proprement',
      pushTest.status === 200 && pushTest.json.sent === 0 && pushTest.json.devices === 0 && Array.isArray(pushTest.json.errors));
    const pushTestYair = await req('/api/push/test', { method: 'POST', token: yairToken, body: {} });
    check('push test avec faux endpoint : échec rapporté, pas de crash',
      pushTestYair.status === 200 && pushTestYair.json.sent === 0 && pushTestYair.json.failed === 1);

    /* --- Fuseau : serveur en UTC, rappels en heure d'Israël ---
       Tâche due dimanche 27/12/2026 à 09:39 en Israël = 07:39 UTC.
       Le téléphone envoie des instants faux : le serveur recalcule. */
    const due939 = Date.UTC(2026, 11, 27, 7, 39);
    const tzTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Test fuseau 9h39', dueAt: due939, assigneeIds: [ellaId],
        reminders: [
          { kind: 'veille', at: 1 }, { kind: 'matin', at: 2 }, { kind: 'heure', at: 3 },
        ],
      },
    });
    const tzRem = Object.fromEntries(tzTask.json.task.reminders.map((r) => [r.kind, r.at]));
    check('fuseau hiver : veille = 26/12 20h Israël (18h UTC)', tzRem.veille === Date.UTC(2026, 11, 26, 18, 0), new Date(tzRem.veille).toISOString());
    check('fuseau hiver : matin = 27/12 7h Israël (5h UTC)', tzRem.matin === Date.UTC(2026, 11, 27, 5, 0), new Date(tzRem.matin).toISOString());
    check('fuseau : 1h avant 9h39 Israël = 6h39 UTC', tzRem.heure === Date.UTC(2026, 11, 27, 6, 39), new Date(tzRem.heure).toISOString());
    /* Été (heure d'été Israël UTC+3) : due 15/07/2026 09:39 Israël = 06:39 UTC. */
    const summerTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Test fuseau été', dueAt: Date.UTC(2026, 6, 15, 6, 39), assigneeIds: [ellaId],
        reminders: [{ kind: 'veille' }, { kind: 'matin' }, { kind: 'heure' }],
      },
    });
    const sumRem = Object.fromEntries(summerTask.json.task.reminders.map((r) => [r.kind, r.at]));
    check('fuseau été : veille = 14/07 20h Israël (17h UTC)', sumRem.veille === Date.UTC(2026, 6, 14, 17, 0), new Date(sumRem.veille).toISOString());
    check('fuseau été : matin = 15/07 7h Israël (4h UTC)', sumRem.matin === Date.UTC(2026, 6, 15, 4, 0), new Date(sumRem.matin).toISOString());

    /* --- Diagnostic notifications par membre (admin) --- */
    const diagUsers = await req('/api/users', { token: adminToken });
    const ellaDiag = diagUsers.json.users.find((u) => u.id === ellaId);
    check('diagnostic admin : Ella 0 appareil', ellaDiag.pushDevices === 0);
    check('diagnostic admin : dernier envoi Ella = aucun appareil',
      ellaDiag.lastPush?.status === 'no-device' && ellaDiag.lastPush?.context === 'nouvelle-tache' && ellaDiag.lastPush?.at > 0,
      JSON.stringify(ellaDiag.lastPush));
    const yairView = await req('/api/users', { token: yairToken });
    check('diagnostic : un normal ne voit pas celui des autres',
      yairView.json.users.find((u) => u.id === ellaId).pushDevices === undefined &&
      yairView.json.users.find((u) => u.id === yairId).pushDevices === 1);

    /* --- Rappel non livré : pas marqué envoyé, réessai programmé --- */
    const lateTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Rappel sans appareil', dueAt: Date.now() + 3600000, assigneeIds: [ellaId],
        reminders: [{ kind: 'rappel', at: Date.now() - 1000 }],
      },
    });
    await sleep(1600); // laisser checkReminders tourner (500 ms en test)
    const afterLate = await req('/api/tasks', { token: adminToken });
    const late = afterLate.json.tasks.find((x) => x.id === lateTask.json.task.id);
    check('rappel sans appareil : NON marqué envoyé', late.reminders[0].sent === false);
    check('rappel sans appareil : tentative + réessai programmés',
      late.reminders[0].attempts >= 1 && late.reminders[0].nextRetryAt > Date.now(),
      JSON.stringify(late.reminders[0]));
    const diag2 = await req('/api/users', { token: adminToken });
    check('diagnostic : dernier envoi Ella = rappel, aucun appareil',
      diag2.json.users.find((u) => u.id === ellaId).lastPush?.context === 'rappel-rappel');

    /* --- Journal d'activation notifications --- */
    const actFail = await req('/api/push/activation-log', {
      method: 'POST', token: await (async () => (await req('/api/login', { method: 'POST', body: { username: 'ella', password: 'secret3' } })).json.token)(),
      body: { step: 'subscribe', status: 'error', errorName: 'NotAllowedError', errorMessage: 'permission denied', permission: 'denied', standalone: false },
    });
    check('activation-log : échec accepté', actFail.status === 200 && actFail.json.ok === true);
    const diagAct = await req('/api/users', { token: adminToken });
    const ellaAct = diagAct.json.users.find((u) => u.id === ellaId).lastActivation;
    check('diagnostic admin : dernière activation Ella = échec subscribe NotAllowedError',
      ellaAct?.status === 'error' && ellaAct?.step === 'subscribe' && ellaAct?.errorName === 'NotAllowedError' && ellaAct?.at > 0,
      JSON.stringify(ellaAct));
    const actNoAuth = await req('/api/push/activation-log', { method: 'POST', body: { step: 'subscribe', status: 'error' } });
    check('activation-log : refusé sans connexion', actNoAuth.status === 401);
    const yairActView = await req('/api/users', { token: yairToken });
    check('diagnostic activation : un normal ne voit pas celui des autres',
      yairView.json.users.find((u) => u.id === ellaId).lastActivation === undefined);
    check('abonnement réussi journalisé comme activation ok',
      diagAct.json.users.find((u) => u.id === yairId).lastActivation?.status === 'ok' &&
      diagAct.json.users.find((u) => u.id === yairId).lastActivation?.step === 'subscribe-server');

    const delAdmin = await req('/api/tasks/' + taskId, { method: 'DELETE', token: adminToken });
    check('admin peut supprimer', delAdmin.status === 200);

    const noInvite = await req('/api/register', { method: 'POST', body: { name: 'Intrus', username: 'intrus', password: 'secret1' } });
    check('inscription sans code famille refusée', noInvite.status === 403);

    /* --- Persistance Postgres simulée (faux pool, aucun réseau) --- */
    const { createPostgresStore, createSaver } = require('./storage');
    const rows = new Map();
    const fakePool = {
      async query(sql, params = []) {
        if (/CREATE TABLE/.test(sql)) return { rows: [] };
        if (/^SELECT/.test(sql.trim())) {
          const row = rows.get(params[0]);
          return { rows: row ? [{ data: JSON.parse(JSON.stringify(row)) }] : [] };
        }
        if (/INSERT INTO/.test(sql)) { rows.set(params[0], JSON.parse(params[1])); return { rows: [] }; }
        throw new Error('SQL inattendu: ' + sql);
      },
      async end() {},
    };
    const pgStore1 = createPostgresStore(fakePool);
    check('postgres simulé : vide au départ', (await pgStore1.load()) === null);
    let fakeState = { users: [{ id: 'u1', username: 'papa' }], vapid: { publicKey: 'PUB', privateKey: 'PRIV' } };
    const saver = createSaver(pgStore1, () => fakeState);
    await saver.save();
    fakeState = { ...fakeState, users: [...fakeState.users, { id: 'u2', username: 'ella' }] };
    await saver.save();
    await saver.flush();
    /* Nouveau store sur la même « base » = redémarrage du serveur. */
    const reloaded = await createPostgresStore(fakePool).load();
    check('postgres simulé : comptes + VAPID survivent au redémarrage',
      reloaded.users.length === 2 && reloaded.users[1].username === 'ella' &&
      reloaded.vapid.publicKey === 'PUB' && reloaded.vapid.privateKey === 'PRIV');
    check('postgres simulé : marqué persistant', pgStore1.persistent === true && pgStore1.kind === 'postgres');
    const bootStorage = await req('/api/bootstrap');
    check('bootstrap expose le mode de stockage', bootStorage.json.storage === 'file' && bootStorage.json.persistent === false);
  } catch (err) {
    console.error(err); failures++;
  } finally {
    server.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
    console.log(failures === 0 ? '\n🎉 Tous les tests passent.' : `\n⚠️ ${failures} échec(s).`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
