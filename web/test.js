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
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, FAMILY_TRANSLATE_MOCK: '1', DATABASE_URL: '' },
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
