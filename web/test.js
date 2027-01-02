'use strict';
/* Test local bout en bout : admin, membre normal, tâche multi-destinataires,
   droits, manifest, service worker, endpoint push. */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const PORT = 18099;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'famille-test-'));
const translateMockFile = path.join(dataDir, 'translate-mock.txt');
fs.writeFileSync(translateMockFile, 'ok');
const server = spawn('node', ['server.js'], {
  cwd: __dirname,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, FAMILY_TRANSLATE_MOCK: '1', FAMILY_TRANSLATE_MOCK_FILE: translateMockFile, FAMILY_PRODUCT_SEARCH_MOCK: 'off', DATABASE_URL: '', HOMEFLOW_AUTOMATION_KEY_SHA256: crypto.createHash('sha256').update('test-automation-key').digest('hex'), TZ: 'UTC', REMINDER_CHECK_MS: '500' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
};
async function req(p, { method = 'GET', token, body, cookie, headers = {} } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text, type: res.headers.get('content-type'), headers: res.headers };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  try {
    for (let i = 0; i < 50; i++) {
      try { const h = await req('/api/health'); if (h.json?.ok) break; } catch (_) {}
      await sleep(200);
    }
    const health = await req('/api/health');
    check('health', health.json.ok === true);
    check('health expose la version (mise à jour forcée)', typeof health.json.version === 'string' && health.json.version.length > 0);
    const appJs = await req('/app.js');
    check('app.js : même version que le serveur', appJs.text.includes("APP_VERSION = '" + health.json.version + "'"));
    check('app.js : aucun grand rond (donebox) sur les tâches', !appJs.text.includes('donebox'));
    check('app.js : marque HomeFlow FR/HE', (appJs.text.match(/appName: 'HomeFlow'/g) || []).length === 2);
    check('app.js : filtre avatar membre validé sur Tâches et Contrôles', appJs.text.includes('data-avatar-filter') && appJs.text.includes('avatar-filter-btn'));
    check('app.js : espace avant ? sur les boutons localisation HE (אתה/את)',
      appJs.text.includes("locWhereM: 'איפה אתה ?'") && appJs.text.includes("locWhereF: 'איפה את ?'")
      && appJs.text.includes("locWhere: 'איפה אתה/את ?'"));
    check('app.js : indicateur récurrence coin carte + calendrier FR/HE',
      appJs.text.includes("recurringBadge: 'Récurrent'") && appJs.text.includes("recurringBadge: 'חוזר'")
      && appJs.text.includes('recurrenceBadge(task)') && appJs.text.includes('recur-badge cal'));
    check('app.js : aucun bandeau traduction (réessai silencieux téléphone)', !appJs.text.includes('Traduction en attente') && appJs.text.includes('translatePendingTitlesFromPhone'));
    const stylesCss = await req('/styles.css');
    check('styles.css : icônes des boutons contraintes (plus de bouton géant)', stylesCss.text.includes('.btn svg{width:20px;height:20px'));
    check('styles.css : bouton ajout Courses = dégradé exact icône Courses, clair et sombre, texte blanc',
      stylesCss.text.includes('nav.tabs button[data-tab="courses"]{--tab-color:#d81b60;--tab-soft:#fbdce8;--tab-grad:linear-gradient(135deg,#ff7043,#e91e63)}')
      && stylesCss.text.includes('#shop-add{background:linear-gradient(135deg,#ff7043,#e91e63);color:#fff}')
      && stylesCss.text.includes('html[data-theme="dark"] .screen-courses #shop-add{background:linear-gradient(135deg,#ff7043,#e91e63);color:#fff}')
      && appJs.text.includes('class="btn" id="shop-add"')
      && appJs.text.includes("shopAdd: 'Ajouter à la liste'")
      && appJs.text.includes("shopAdd: 'הוסף לרשימה'"));
    check('styles.css : toggle Calendrier actif = dégradé exact icône Calendrier, clair et sombre, texte blanc, FR/HE trois vues',
      stylesCss.text.includes('nav.tabs button[data-tab="calendrier"]{--tab-color:#9c27b0;--tab-soft:#f0e2f7;--tab-grad:linear-gradient(135deg,#e040fb,#8e24aa)}')
      && stylesCss.text.includes('.cal-switch button.on{background:linear-gradient(135deg,#e040fb,#8e24aa);color:#fff')
      && stylesCss.text.includes('html[data-theme="dark"] .cal-switch button.on{background:linear-gradient(135deg,#e040fb,#8e24aa);color:#fff')
      && appJs.text.includes("[['month','calViewMonth'],['week','calViewWeek'],['list','calViewList']]")
      && appJs.text.includes("calViewMonth: 'Mois', calViewWeek: 'Semaine', calViewList: 'Liste'")
      && appJs.text.includes("calViewMonth: 'חודש', calViewWeek: 'שבוע', calViewList: 'רשימה'"));
    check('styles.css : bouton Ajouter le membre = dégradé exact icône Paramètres, clair et sombre, texte blanc, FR/HE',
      stylesCss.text.includes('nav.tabs button[data-tab="profil"]{--tab-color:#5e35b1;--tab-soft:#e3defc;--tab-grad:linear-gradient(135deg,#7c4dff,#4527a0)}')
      && stylesCss.text.includes('#add-member{background:linear-gradient(135deg,#7c4dff,#4527a0);color:#fff}')
      && stylesCss.text.includes('html[data-theme="dark"] #add-member{background:linear-gradient(135deg,#7c4dff,#4527a0);color:#fff}')
      && appJs.text.includes('class="btn" id="add-member"')
      && appJs.text.includes("addMember: 'Ajouter le membre'")
      && appJs.text.includes("addMember: 'הוסף את החבר'"));
    check('styles.css : icônes École Notes/Planning/Contacts en dégradés orange/turquoise/violet, clair et sombre, FR/HE',
      stylesCss.text.includes('.zone-icon{flex:0 0 auto;width:44px;height:44px;border-radius:50%')
      && stylesCss.text.includes('.zone-icon-notes{background:linear-gradient(135deg,#ffb300,#f57c00)}')
      && stylesCss.text.includes('.zone-icon-planning{background:linear-gradient(135deg,#2dd4bf,#0d9488)}')
      && stylesCss.text.includes('.zone-icon-contacts{background:linear-gradient(135deg,#a78bfa,#7c3aed)}')
      && stylesCss.text.includes('html[data-theme="dark"] .zone-icon-notes{background:linear-gradient(135deg,#ffb300,#f57c00)}')
      && stylesCss.text.includes('html[data-theme="dark"] .zone-icon-planning{background:linear-gradient(135deg,#2dd4bf,#0d9488)}')
      && stylesCss.text.includes('html[data-theme="dark"] .zone-icon-contacts{background:linear-gradient(135deg,#a78bfa,#7c3aed)}')
      && appJs.text.includes("zoneNotes: 'Notes'") && appJs.text.includes("zoneNotes: 'ציונים'")
      && appJs.text.includes("zonePlanning: 'Planning'") && appJs.text.includes("zonePlanning: 'מ. שעות'")
      && appJs.text.includes("zoneContacts: 'Contacts école'") && appJs.text.includes("zoneContacts: 'אנשי קשר'"));
    check('Super admin : badge, 3 cards collapse FR/HE, une seule ouverte, clair/sombre/RTL',
      appJs.text.includes("superAdmin: '★ Super admin'") && appJs.text.includes("superAdmin: '★ מנהל על'")
      && appJs.text.includes("superNotifHealth: 'Santé des notifications'") && appJs.text.includes("superNotifHealth: 'מצב ההתראות'")
      && appJs.text.includes("superBirthdays: 'Anniversaires'") && appJs.text.includes("superBirthdays: 'ימי הולדת'")
      && appJs.text.includes("superBackup: 'Sauvegarde famille'") && appJs.text.includes("superBackup: 'גיבוי משפחה'")
      && appJs.text.includes('openSuperAdminCard = openSuperAdminCard === b.dataset.superCard ? null : b.dataset.superCard')
      && appJs.text.includes("if (!isSuperAdmin()) return '';")
      && stylesCss.text.includes('.badge.superadmin{') && stylesCss.text.includes('.super-card.super-blue')
      && stylesCss.text.includes('.super-card.super-green') && stylesCss.text.includes('.super-card.super-violet')
      && stylesCss.text.includes('html[data-theme="dark"] .super-card{'));
    check('toggles dégradés onglets du bas : Ajouter bleu/orange/violet + Calendrier violet, clair et sombre',
      stylesCss.text.includes('.add-mode-toggle button.add-mode-task.on{background:linear-gradient(135deg,#29b6f6,#0277bd);color:#fff}')
      && stylesCss.text.includes('.add-mode-toggle button.add-mode-exam.on{background:linear-gradient(135deg,#ffb300,#f57c00);color:#fff}')
      && stylesCss.text.includes('.add-mode-toggle button.add-mode-homework.on{background:linear-gradient(135deg,#e040fb,#8e24aa);color:#fff}')
      && stylesCss.text.includes('.cal-switch button.on{background:linear-gradient(135deg,#e040fb,#8e24aa);color:#fff')
      && stylesCss.text.includes('html[data-theme="dark"] .add-mode-toggle button.add-mode-task.on{background:linear-gradient(135deg,#29b6f6,#0277bd);color:#fff}')
      && stylesCss.text.includes('html[data-theme="dark"] .cal-switch button.on{background:linear-gradient(135deg,#e040fb,#8e24aa);color:#fff'));
    check('styles.css : flèches récurrence vert vif épais sur fond bleu clair',
      stylesCss.text.includes('.recur-badge{') && stylesCss.text.includes('background:var(--accent-soft);color:#00a651'));
    check('styles.css : je m’en occupe non réclamé = blanc neutre, réclamé par moi = bleu plein, autre = atténué',
      stylesCss.text.includes('.action-btn.claim-btn{background:#fff')
      && stylesCss.text.includes('.action-btn.claim-btn.on{background:var(--accent)')
      && stylesCss.text.includes('.action-btn.claim-btn.muted{background:var(--bg)')
      && !stylesCss.text.includes('.action-btn.claim-btn{background:var(--accent-soft)'));
    check('paramètres proposition A : boutons photo et champs de nom exactement même taille + corbeille הסר תמונה',
      stylesCss.text.includes('.photo-controls{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:stretch;width:100%}')
      && stylesCss.text.includes('.photo-controls .btn{margin:0;width:100%;height:100%;min-height:52px')
      && stylesCss.text.includes('.name-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:stretch}')
      && stylesCss.text.includes('.name-field{margin:0;width:100%;height:100%;min-height:64px')
      && appJs.text.includes("photo-remove\" data-photo-remove=\"${u.id}\">${icon('trash')}${t('photoRemove')}"));
    check('tâches : boutons moitié-moitié, Fait|Je m’en occupe puis Assigner|Modifier+Supprimer',
      appJs.text.includes('task-actions task-card-actions')
      && appJs.text.includes('task-actions-secondary')
      && stylesCss.text.includes('.task-card-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}')
      && stylesCss.text.includes('.task-actions-secondary{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px'));
    check('app.js : contrôles, aucun rappel pré-choisi + pas de texte explicatif rappels',
      !appJs.text.includes('examRemindersNote')
      && appJs.text.includes("(editing ? (editing.reminderSpecs || []) : [])")
      && !appJs.text.includes("['d7','d3','d2','veille']"));

    /* Date/heure par défaut d'une nouvelle tâche : aujourd'hui à la
       prochaine heure sensée, pas demain 08:00 (retour יונתן 12:32). */
    const dueFn = appJs.text.match(/function nextSensibleDue[\s\S]*?\n}/)?.[0];
    const nextSensibleDue = dueFn ? eval('(' + dueFn.replace('function nextSensibleDue', 'function') + ')') : null;
    const at = (h, m) => new Date(2026, 11, 26, h, m, 0, 0);
    check('défaut tâche : 12:32 -> aujourd’hui 13:00',
      !!nextSensibleDue && nextSensibleDue(at(12, 32)).getTime() === at(13, 0).getTime(),
      nextSensibleDue ? nextSensibleDue(at(12, 32)).toString() : 'fonction absente');
    check('défaut tâche : 07:05 -> aujourd’hui 07:30',
      !!nextSensibleDue && nextSensibleDue(at(7, 5)).getTime() === at(7, 30).getTime());
    check('défaut tâche : 12:50 -> 13:30 (au moins ~20 min devant soi)',
      !!nextSensibleDue && nextSensibleDue(at(12, 50)).getTime() === at(13, 30).getTime());
    check('défaut tâche : 23:10 -> demain 08:00',
      !!nextSensibleDue && nextSensibleDue(at(23, 10)).getTime() === new Date(2026, 11, 27, 8, 0).getTime());
    check('app.js : nouvelle tâche démarre aujourd’hui (pas demain 08:00)',
      appJs.text.includes('editing ? new Date(editing.dueAt) : nextSensibleDue()')
      && !appJs.text.includes('tomorrow.setHours(8, 0, 0, 0)'));
    check('app.js : tâche unique dans le passé refusée FR/HE',
      (appJs.text.match(/errDuePast:/g) || []).length === 2 && appJs.text.includes("fieldError('t-due', t('errDuePast'))"));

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
    await req('/api/users/' + viaCode.json.user.id, { method: 'PATCH', token: adminToken, body: { role: 'admin' } });
    const ordered = (await req('/api/users', { token: adminToken })).json.users;
    check('ordre famille : parents (admins) puis enfants, par ancienneté',
      ordered.map((u) => u.name).join(',') === 'Papa,Maman,Yair,Ella', ordered.map((u) => u.name).join(','));
    check('avatars : couleurs stables par personne (Yair rouge, Ella bleu)',
      ordered.map((u) => u.color).join(',') === '#cfe8fa,#ffd6dd,#ffd6dd,#c8ece7',
      ordered.map((u) => u.color).join(','));
    /* Deborah NON admin, créée en dernier : sortOrder explicite la place
       avant Yair et Ella (Yonathan, Deborah, Yair, Ella chez יונתן),
       et sa couleur ambre reste attachée à elle, pas à sa position. */
    const deborah = await req('/api/users', {
      method: 'POST', token: adminToken,
      body: { name: 'Déborah', username: 'deborah', password: 'secret5', role: 'normal' },
    });
    const ordered2 = (await req('/api/users', { token: adminToken })).json.users;
    const names2 = ordered2.map((u) => u.name);
    check('ordre explicite : Deborah (non admin) avant Yair et Ella',
      deborah.json.user.role === 'normal' && deborah.json.user.sortOrder === 1
      && names2.indexOf('Déborah') < names2.indexOf('Yair')
      && names2.indexOf('Yair') < names2.indexOf('Ella'), names2.join(','));
    check('couleur Deborah stable (ambre), Yair/Ella inchangés après réordre',
      deborah.json.user.color === '#ffe0b8'
      && ordered2.find((u) => u.name === 'Yair').color === '#ffd6dd'
      && ordered2.find((u) => u.name === 'Ella').color === '#c8ece7');
    check('prénoms localisés : Deborah/Déborah -> Deborah / דבורה, Yair -> יאיר, Ella -> אלה',
      deborah.json.user.nameFr === 'Deborah' && deborah.json.user.nameHe === 'דבורה'
      && ordered2.find((u) => u.name === 'Yair').nameHe === 'יאיר'
      && ordered2.find((u) => u.name === 'Ella').nameHe === 'אלה'
      && appJs.text.includes('יונתן') && appJs.text.includes('displayName'));
    check('genre défauts famille : Papa/Yair זכר, Maman/Ella/Deborah נקבה',
      ordered2.find((u) => u.name === 'Papa').gender === 'm'
      && ordered2.find((u) => u.name === 'Yair').gender === 'm'
      && ordered2.find((u) => u.name === 'Maman').gender === 'f'
      && ordered2.find((u) => u.name === 'Ella').gender === 'f'
      && deborah.json.user.gender === 'f'
      && appJs.text.includes("genderMale: 'זכר'") && appJs.text.includes("genderFemale: 'נקבה'")
      && appJs.text.includes('data-member-gender') && appJs.text.includes('data-my-gender')
      && appJs.text.includes("genderSelectHtml('m-gender'") && appJs.text.includes("genderSelectHtml('f-gender'"));
    const genderPatch = await req('/api/users/' + ellaId, { method: 'PATCH', token: adminToken, body: { gender: 'm' } });
    const genderRestore = await req('/api/users/' + ellaId, { method: 'PATCH', token: adminToken, body: { gender: 'f' } });
    check('genre paramètres : admin peut changer puis restaurer, traductions basées dessus',
      genderPatch.json.user.gender === 'm' && genderRestore.json.user.gender === 'f');
    await req('/api/users/' + deborah.json.user.id, { method: 'DELETE', token: adminToken });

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
    /* Confort visuel personnel : texte, contraste, mode soir auto/manuel. */
    check('confort visuel : défauts normal/normal/auto à la connexion',
      JSON.stringify(login.json.user.visual) === JSON.stringify({ textSize: 'normal', contrast: 'normal', theme: 'auto' }));
    const visualSelf = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken,
      body: { visual: { textSize: 'xlarge', contrast: 'high', theme: 'dark' } } });
    check('confort visuel : chacun règle le sien (très grand, contraste renforcé, sombre)',
      visualSelf.status === 200 && visualSelf.json.user.visual.textSize === 'xlarge'
      && visualSelf.json.user.visual.contrast === 'high' && visualSelf.json.user.visual.theme === 'dark');
    const visualXsmall = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken,
      body: { visual: { textSize: 'xsmall' } } });
    check('confort visuel : très petit accepté côté serveur',
      visualXsmall.status === 200 && visualXsmall.json.user.visual.textSize === 'xsmall');
    const visualOther = await req('/api/users/' + ellaId, { method: 'PATCH', token: yairToken,
      body: { visual: { textSize: 'large', contrast: 'high', theme: 'dark' } } });
    check('confort visuel : un membre ne règle pas celui d’un autre', visualOther.status === 403);
    const visualAdminOther = await req('/api/users/' + ellaId, { method: 'PATCH', token: adminToken,
      body: { visual: { textSize: 'large', contrast: 'high', theme: 'dark' } } });
    check('confort visuel : même un admin ne règle pas celui d’un autre', visualAdminOther.status === 403);
    const visualPartial = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken,
      body: { visual: { theme: 'auto', textSize: 'énorme', contrast: 'extrême' } } });
    check('confort visuel : partiel conservé, valeurs invalides ramenées au normal',
      visualPartial.status === 200 && visualPartial.json.user.visual.theme === 'auto'
      && visualPartial.json.user.visual.textSize === 'normal' && visualPartial.json.user.visual.contrast === 'normal');
    const visualLogin = await req('/api/login', { method: 'POST', body: { username: 'yair', password: 'secret2' } });
    check('confort visuel : persisté à la reconnexion',
      visualLogin.json.user.visual.theme === 'auto' && visualLogin.json.user.visual.textSize === 'normal');
    const visualListAdmin = (await req('/api/users', { token: adminToken })).json.users;
    check('confort visuel : exposé seulement à soi-même, pas aux autres membres',
      !!visualListAdmin.find((u) => u.username === 'papa')?.visual
      && !visualListAdmin.find((u) => u.id === yairId)?.visual
      && !visualListAdmin.find((u) => u.id === ellaId)?.visual);
    check('confort visuel FR/HE dans Paramètres + auto soir 19h-7h + manuel clair/sombre',
      appJs.text.includes("visualTitle: 'Confort visuel'") && appJs.text.includes("visualTitle: 'נוחות חזותית'")
      && appJs.text.includes("visualTextSize: 'Taille du texte'") && appJs.text.includes("visualTextSize: 'גודל הטקסט'")
      && appJs.text.includes("visualContrastHigh: 'Renforcé'") && appJs.text.includes("visualContrastHigh: 'מחוזקת'")
      && appJs.text.includes("visualTheme: 'Mode soir'") && appJs.text.includes("visualTheme: 'מצב ערב'")
      && appJs.text.includes('data-visual=') && appJs.text.includes('resolvedVisualTheme')
      && appJs.text.includes('h >= 19 || h < 7'));
    check('confort visuel CSS : 5 tailles, contraste renforcé, thème sombre noir/gris',
      stylesCss.text.includes('html[data-text-size="xsmall"] body{zoom:.8}')
      && stylesCss.text.includes('html[data-text-size="small"] body{zoom:.9}')
      && stylesCss.text.includes('html[data-text-size="large"] body{zoom:1.125}')
      && stylesCss.text.includes('html[data-text-size="xlarge"] body{zoom:1.25}')
      && stylesCss.text.includes('html[data-contrast="high"]')
      && stylesCss.text.includes('--bg:#0b0b0d;--surface:#1a1a1e')
      && !stylesCss.text.includes('--bg:#07182b')
      && stylesCss.text.includes('html[data-theme="dark"][data-contrast="high"]'));
    check('confort visuel : libellés 5 tailles FR/HE, Automatique en pleine largeur',
      appJs.text.includes("visualXsmall: 'Très petit'") && appJs.text.includes("visualSmall: 'Petit'")
      && appJs.text.includes("visualXsmall: 'קטן מאוד'") && appJs.text.includes("visualSmall: 'קטן'")
      && appJs.text.includes("['xsmall', t('visualXsmall')], ['small', t('visualSmall')]")
      && stylesCss.text.includes('.visual-seg-row{flex-direction:column;align-items:stretch'));
    const roleByNormal = await req('/api/users/' + yairId, { method: 'PATCH', token: yairToken, body: { role: 'admin' } });
    check('normal ne peut pas se promouvoir admin', roleByNormal.status === 403);
    check('mauvais mot de passe refusé',
      (await req('/api/login', { method: 'POST', body: { username: 'yair', password: 'faux' } })).status === 401);

    const dueDate = new Date(Date.now() + 2 * 86400000); dueDate.setUTCHours(12, 0, 0, 0);
    const due = dueDate.getTime(); // échéance à midi UTC : veille 20 h et matin 7 h (Israël) restent avant, à toute heure de lancement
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
    check('normal NE peut PAS supprimer la tâche d’un autre', delNormal.status === 403, delNormal.json.error);
    check('bouton supprimer tâches : admins seulement dans app.js',
      appJs.text.includes('const canDelete = isAdmin();')
      && appJs.text.includes("${canDelete ? `<button class=\"action-btn danger\" data-delete="));

    const editAdminTaskByNormal = await req('/api/tasks/' + taskId, { method: 'PATCH', token: yairToken, body: { title: 'Hack', dueAt: due, assigneeIds: [yairId] } });
    check('normal NE peut PAS modifier la tâche de l’admin', editAdminTaskByNormal.status === 403);
    const done = await req('/api/tasks/' + taskId, { method: 'PATCH', token: yairToken, body: { done: true } });
    check('normal peut cocher fait', done.status === 200 && done.json.task.done === true);
    /* יונתן 2026-12-27 21:50 : ajout de tâche sans « Pour qui ? »
       pour les non-admins, toujours pour eux-mêmes ; admins libres. */
    const ownTaskByNormal = await req('/api/tasks', { method: 'POST', token: yairToken,
      body: { title: 'Tâche perso Yair', dueAt: due, assigneeIds: [ellaId], allFamily: true, reminderSpecs: [] } });
    check('tâche : non-admin ajoute toujours pour lui-même, même en envoyant Ella/toute la famille',
      ownTaskByNormal.status === 201
      && ownTaskByNormal.json.task.assigneeIds.length === 1
      && ownTaskByNormal.json.task.assigneeIds[0] === yairId,
      JSON.stringify(ownTaskByNormal.json.task));
    const ownTaskEditByNormal = await req('/api/tasks/' + ownTaskByNormal.json.task.id,
      { method: 'PATCH', token: yairToken,
        body: { title: 'Tâche perso Yair modifiée', dueAt: due, assigneeIds: [ellaId], allFamily: true, reminderSpecs: [] } });
    check('tâche : non-admin ne réassigne pas sa tâche à quelqu’un d’autre en modification',
      ownTaskEditByNormal.status === 200
      && ownTaskEditByNormal.json.task.assigneeIds.length === 1
      && ownTaskEditByNormal.json.task.assigneeIds[0] === yairId,
      JSON.stringify(ownTaskEditByNormal.json.task));
    check('app.js : tâche non-admin sans champ Pour qui, coché d’office ; admin garde le choix, étapes renumérotées',
      appJs.text.includes('const showTaskAssigneeField = isAdmin();')
      && appJs.text.includes("${showTaskAssigneeField ? `<div class=\"card form-section step-who\">")
      && appJs.text.includes('showTaskAssigneeField ? (editing ? editing.assigneeIds : []) : [me.id]')
      && appJs.text.includes("${showTaskAssigneeField ? 3 : 2}")
      && appJs.text.includes("${showTaskAssigneeField ? 4 : 3}"));
    await req('/api/tasks/' + ownTaskByNormal.json.task.id, { method: 'DELETE', token: adminToken });

    const addByNormal = await req('/api/users', {
      method: 'POST', token: yairToken, body: { name: 'X', username: 'x1', password: 'secret9' },
    });
    check('normal ne peut pas ajouter de membre', addByNormal.status === 403);

    const manifest = await req('/manifest.webmanifest');
    check('manifest servi', manifest.status === 200 && manifest.json.display === 'standalone' && manifest.json.icons.length >= 2);
    check('manifest : marque HomeFlow', manifest.json.name === 'HomeFlow' && manifest.json.short_name === 'HomeFlow');
    const indexHtml = await req('/');
    check('ouverture : loader blanc inline HomeFlow, toit rouge/jaune/vert animé en décalé, puis Tâches sans blanc vide',
      manifest.json.background_color === '#ffffff' && manifest.json.theme_color === '#ffffff'
      && indexHtml.text.includes('<meta name="theme-color" content="#ffffff">')
      && indexHtml.text.includes('html,body{background:#fff')
      && indexHtml.text.includes('id="homeflow-loader"')
      && indexHtml.text.indexOf('id="homeflow-loader"') < indexHtml.text.indexOf('id="app"')
      && indexHtml.text.includes('class="hf-loader-name">HomeFlow</div>')
      && indexHtml.text.includes('hf-roof hf-roof-red') && indexHtml.text.includes('stroke="#ff0000"')
      && indexHtml.text.includes('hf-roof hf-roof-yellow') && indexHtml.text.includes('stroke="#ffe600"')
      && indexHtml.text.includes('hf-roof hf-roof-green') && indexHtml.text.includes('stroke="#00e65a"')
      && indexHtml.text.includes('@keyframes hf-roof-bounce')
      && !indexHtml.text.includes('hf-loader-in')
      && !indexHtml.text.includes('hf-loader-exit')
      && !indexHtml.text.includes('transition:opacity')
      && !appJs.text.includes('hf-loader-exit')
      && indexHtml.text.includes('animation-delay:.12s') && indexHtml.text.includes('animation-delay:.24s')
      && indexHtml.text.includes('max-width:82vw')
      && !indexHtml.text.includes('id="homeflow-splash"')
      && appJs.text.includes('function firstScreenReady()')
      && appJs.text.includes("document.getElementById('homeflow-loader')")
      && appJs.text.includes('window.__homeflowStylesReady')
      && appJs.text.includes('loader.remove()')
      && (appJs.text.match(/firstScreenReady\(\);/g) || []).length === 3);
    check('manifest à URL canonique stable (chaîne de mise à jour WebAPK intacte) + icônes v9', indexHtml.text.includes('<link rel="manifest" href="/manifest.webmanifest">') && manifest.json.id === '/' && manifest.json.icons.every((i) => i.src.includes('v=9')));
    const swText180 = fs.readFileSync(path.join(__dirname, 'public', 'sw.js'), 'utf8');
    check('ouverture sans écran noir : coquille cache-first + color-scheme light',
      swText180.includes('homeflow-v130') && swText180.includes('stale-while-revalidate')
      && swText180.includes("cache.match(e.request")
      && !swText180.includes("e.request.mode === 'navigate' ? 'no-store'")
      && indexHtml.text.includes('<meta name="color-scheme" content="light">'));
    check('ouverture rapide : aucun reload auto, appels parallèles, dernier état instantané',
      !appJs.text.includes('location.reload()')
      && !appJs.text.includes('async function checkForUpdate')
      && !appJs.text.includes("addEventListener('controllerchange'")
      && appJs.text.includes('await Promise.all([')
      && appJs.text.includes("const SNAPSHOT_KEY = 'homeflow-snapshot-v1'")
      && appJs.text.includes('restoreSnapshot();\nloadAll();')
      && appJs.text.includes('saveSnapshot();')
      && appJs.text.includes('clearSnapshot();'));
    check('ouverture puis Tâches seulement : petit loader simple visible un cycle, inline avant CSS externe non bloquant, retrait sec après CSS + premier écran, app.js defer+preload, aucun reg.update forcé, pas de fondu',
      indexHtml.text.includes('rel="preload" id="homeflow-styles" href="/styles.css?v=' + health.json.version + '" as="style"')
      && indexHtml.text.includes("this.rel='stylesheet';window.__homeflowStylesResolve()")
      && indexHtml.text.includes('window.__homeflowStylesReady = new Promise')
      && indexHtml.text.includes('window.__homeflowLoaderStartedAt = performance.now()')
      && indexHtml.text.includes('rel="preload" href="/app.js?v=' + health.json.version + '" as="script"')
      && indexHtml.text.includes('<script defer src="/app.js?v=' + health.json.version + '"></script>')
      && appJs.text.includes('const HOMEFLOW_LOADER_MIN_MS = 1150')
      && appJs.text.includes('HOMEFLOW_LOADER_MIN_MS - (performance.now() - startedAt)')
      && appJs.text.includes("matchMedia?.('(prefers-reduced-motion: reduce)')")
      && appJs.text.includes('requestAnimationFrame(() => requestAnimationFrame(() => {')
      && !indexHtml.text.includes('setTimeout(resolve, 3000)')
      && appJs.text.includes('function suppressBootAnimation()')
      && appJs.text.includes("el.style.animation = 'none'")
      && appJs.text.includes("document.getElementById('homeflow-loader') ? '#ffffff'")
      && swText180.includes("cache.put('/', res.clone())")
      && swText180.includes("cache.put('/index.html', res.clone())")
      && !appJs.text.includes('.then((reg) => reg.update())'));
    const sw = await req('/sw.js');
    check('service worker servi', sw.status === 200 && sw.text.includes("addEventListener('push'"));
    check('notification : logo couleur en icône et en badge, comme avant',
      /showNotification\([\s\S]*?icon:\s*'\/icons\/icon-192\.png/.test(sw.text) &&
      /showNotification\([\s\S]*?badge:\s*'\/icons\/icon-192\.png/.test(sw.text));
    const appJsFamily = await req('/app.js');
    const stylesNav = await req('/styles.css');
    check('barre du bas claire B Dégradé joyeux : dégradés vifs, icônes blanches épaisses, libellés colorés, actif pilule claire, badges gardés, sombre inchangé',
      stylesNav.text.includes('.tab-badge{position:absolute') &&
      stylesNav.text.includes('html:not([data-theme="dark"]) nav.tabs button .ico{background:var(--tab-grad);color:#fff') &&
      stylesNav.text.includes('html:not([data-theme="dark"]) nav.tabs button .ico svg{width:24px;height:24px;stroke-width:2.6}') &&
      stylesNav.text.includes('html:not([data-theme="dark"]) nav.tabs button{color:var(--tab-color);font-weight:700') &&
      stylesNav.text.includes('html:not([data-theme="dark"]) nav.tabs button.on{background:var(--tab-soft);color:var(--tab-color)}') &&
      stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#29b6f6,#0277bd)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#e040fb,#8e24aa)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#ffb300,#f57c00)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#35d461,#00a651)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#ff7043,#e91e63)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#26c6da,#00838f)') && stylesNav.text.includes('--tab-grad:linear-gradient(135deg,#7c4dff,#4527a0)') &&
      stylesNav.text.includes('html[data-theme="dark"] nav.tabs button[data-tab="profil"]{--tab-color:#aeaeb2;--tab-soft:#2c2c2e}') &&
      appJsFamily.text.includes("${icon('cart')}${shopping.some") &&
      appJsFamily.text.includes("${icon('book')}${examsUpcoming7()"));
    const badgeIcon = await fetch(BASE + '/icons/badge-192.png');
    check('badge notification servi en PNG', badgeIcon.status === 200 &&
      (badgeIcon.headers.get('content-type') || '').includes('png'));
    check('chip Toute la famille : icône famille taille avatar',
      appJsFamily.text.includes('id="all-family">${familyAvatar()}') &&
      appJsFamily.text.includes('class="avatar sm family-avatar"') &&
      appJsFamily.text.includes("allFamily: 'Toute la famille'") &&
      appJsFamily.text.includes("allFamily: 'כל המשפחה'"));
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
    const pushStatusThis = await req('/api/push/status', { method: 'POST', token: yairToken, body: { endpoint: 'https://example.invalid/push/abc' } });
    check('statut push : cet appareil précis reconnu', pushStatusThis.status === 200 && pushStatusThis.json.thisDevice === true);
    const pushStatusOther = await req('/api/push/status', { method: 'POST', token: yairToken, body: { endpoint: 'https://example.invalid/push/autre' } });
    check('statut push : autre appareil non confondu', pushStatusOther.status === 200 && pushStatusOther.json.thisDevice === false && pushStatusOther.json.devices === 1);
    const appJsPush = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
    check('statut push : cherche abonnement dans toutes les inscriptions SW + vérité autre appareil FR/HE',
      appJsPush.includes('getLocalPushSubscription') && appJsPush.includes('getRegistrations()')
      && appJsPush.includes('pushOtherDevice') && appJsPush.includes('status?.devices > 0'));
    check('activation push : aucun spinner infini, timeouts permission/SW/abonnement + erreur claire FR/HE',
      appJsPush.includes('function withTimeout') && appJsPush.includes('awaitPermission(permissionPromise') && appJsPush.includes('SYNCHRONEMENT dans le geste') && appJsPush.includes("navigator.permissions.query({ name: 'notifications' })")
      && appJsPush.includes("Notification.permission === 'granted'")
      && appJsPush.includes("withTimeout(navigator.serviceWorker.ready, 10000, 'service-worker')")
      && appJsPush.includes("pushManager.subscribe({ userVisibleOnly: true")
      && appJsPush.includes('hintPermissionTimeout') && appJsPush.includes('הטלפון לא הציג'));
    check('activation push : appareil existant qui reçoit = succès sans redemander autorisation (régression 20h54)',
      appJsPush.includes('existing?.devices > 0') && appJsPush.includes('localSub')
      && appJsPush.includes('Statut serveur'));
    check('push : synchro silencieuse ne désabonne jamais + pas de synchro forcée au statut (régression 21h09)',
      appJsPush.includes('!keyMatches(sub, publicKey) && !quiet')
      && appJsPush.includes("syncPushSubscription({ force: true })")
      && !appJsPush.includes('await withTimeout(reg.update()'));
    const serverJsPush = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
    check('push serveur : suppression abonnement seulement 404/410, jamais 400/401/403',
      serverJsPush.includes('[404, 410].includes(code)')
      && !serverJsPush.includes('[400, 401, 403, 404, 410]'));
    /* Enfants jamais déconnectés (יונתן 2026-12-27 17:28) : cookie
       seul restaure un token, ancien Bearer périmé ne masque pas le
       cookie valide, cookie prolongé à chaque ouverture, SW
       ré-enregistre l'abonnement même appli fermée. */
    const cookieOnly = await req('/api/me', { cookie: 'famille-token=' + yairToken });
    const staleBearer = await req('/api/me', { token: 'ancien-token-perime', cookie: 'famille-token=' + yairToken });
    const swJs = fs.readFileSync(path.join(__dirname, 'public', 'sw.js'), 'utf8');
    check('session enfant : cookie restaure token + Bearer périmé ignoré + cookie prolongé + push appli fermée',
      cookieOnly.status === 200 && !!cookieOnly.json.token && cookieOnly.json.user.id === yairId
      && staleBearer.status === 200 && staleBearer.json.user.id === yairId
      && (cookieOnly.headers.get('set-cookie') || '').includes('Max-Age=')
      && appJsPush.includes("credentials: 'same-origin'")
      && appJsPush.includes('retriedWithoutToken')
      && swJs.includes("fetch('/api/push/subscribe'") && swJs.includes("credentials: 'include'"));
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


    /* Localisation famille à la demande (יונתן 2026-12-27 19:08,
       élargie 19:19) : tout le monde voit où est tout le monde,
       dernière position seulement, pas d'historique ni de suivi. */
    const locAdmin0 = await req('/api/locations', { token: adminToken });
    check('localisation : Papa voit Maman, Yair, Ella et lui-même, aucune position au départ',
      locAdmin0.status === 200 && locAdmin0.json.locations.length === 4
      && locAdmin0.json.locations.every((l) => l.position === null));
    const locReqByChild = await req('/api/locations/request', { method: 'POST', token: yairToken, body: { userId: ellaId } });
    check('localisation : Yair peut demander la position de sa sœur Ella', locReqByChild.status === 200 && locReqByChild.json.ok === true);
    const adminIdLoc = locAdmin0.json.locations.find((l) => ![yairId, ellaId].includes(l.userId)).userId;
    const locReqParentByChild = await req('/api/locations/request', { method: 'POST', token: yairToken, body: { userId: adminIdLoc } });
    check('localisation : Yair peut demander la position de Papa', locReqParentByChild.status === 200 && locReqParentByChild.json.ok === true);
    const locAdminPending = await req('/api/locations', { token: adminToken });
    check('localisation : Papa voit la demande de Yair sur sa propre carte',
      locAdminPending.json.locations.find((l) => l.userId === adminIdLoc).pendingRequest?.fromId === yairId);
    const locShareParent = await req('/api/locations/share', { method: 'POST', token: adminToken, body: { lat: 32.07, lng: 34.77, accuracy: 15 } });
    check('localisation : Papa partage sa position, demande de Yair terminée', locShareParent.status === 200);
    const locYairSeesParent = await req('/api/locations', { token: yairToken });
    check('localisation : Yair voit Papa, Maman, Ella et lui-même',
      locYairSeesParent.json.locations.length === 4
      && locYairSeesParent.json.locations.some((l) => l.userId === ellaId)
      && locYairSeesParent.json.locations.find((l) => l.userId === adminIdLoc).position.lat === 32.07
      && locYairSeesParent.json.locations.find((l) => l.userId === adminIdLoc).pendingRequest === null);
    const locReq = await req('/api/locations/request', { method: 'POST', token: adminToken, body: { userId: yairId } });
    check('localisation : admin demande à Yair (push sans appareil géré)', locReq.status === 200 && locReq.json.ok === true);
    const locYair = await req('/api/locations', { token: yairToken });
    check('localisation : Yair voit la demande de Papa en attente sur sa carte',
      !!locYair.json.locations.find((l) => l.userId === yairId).pendingRequest);
    const locBad = await req('/api/locations/share', { method: 'POST', token: yairToken, body: { lat: 999, lng: 34.78, accuracy: 10 } });
    check('localisation : coordonnées invalides refusées', locBad.status === 400);
    const locShare = await req('/api/locations/share', { method: 'POST', token: yairToken, body: { lat: 32.0853, lng: 34.7818, accuracy: 12.4 } });
    check('localisation : Yair partage, précision arrondie', locShare.status === 200 && locShare.json.position.accuracy === 12);
    /* Règle יונתן 2026-12-30 : demande -> seule la personne demandée ;
       partage -> seul le demandeur (ici Papa), pas Ella ni Maman. */
    const locUsersAfterShare = await req('/api/users', { token: adminToken });
    const lastPushOf = (id) => locUsersAfterShare.json.users.find((u) => u.id === id)?.lastPush || null;
    check('localisation notifs : demande à Yair seul, partage prévenu à Papa seul',
      locShare.json.notified === 1
      && lastPushOf(yairId)?.context === 'localisation-demande'
      && lastPushOf(adminIdLoc)?.context === 'localisation-partagee'
      && lastPushOf(ellaId)?.context !== 'localisation-partagee'
      && !String(locUsersAfterShare.json.users.find((u) => u.name === 'Maman')?.lastPush?.context || '').startsWith('localisation-'),
      JSON.stringify({ notified: locShare.json.notified, users: locUsersAfterShare.json.users.map((u) => [u.name, u.lastPush?.context || null]) }));
    const locAdmin1 = await req('/api/locations', { token: adminToken });
    const yairLoc = locAdmin1.json.locations.find((l) => l.userId === yairId);
    check('localisation : admin voit la position, demande terminée',
      yairLoc.position.lat === 32.0853 && yairLoc.pendingRequest === null);
    const ellaLoginLoc = await req('/api/login', { method: 'POST', body: { username: 'ella', password: 'secret3' } });
    const locElla = await req('/api/locations', { token: ellaLoginLoc.json.token });
    check('localisation : Ella voit Papa, Maman, Yair et elle-même',
      locElla.json.locations.length === 4
      && locElla.json.locations.find((l) => l.userId === yairId).position.lat === 32.0853
      && locElla.json.locations.find((l) => l.userId === ellaId).position === null
      && locElla.json.locations.find((l) => l.userId === adminIdLoc).position.lat === 32.07);
    const locReqEllaParent = await req('/api/locations/request', { method: 'POST', token: ellaLoginLoc.json.token, body: { userId: adminIdLoc } });
    const locReqYairParent2 = await req('/api/locations/request', { method: 'POST', token: yairToken, body: { userId: adminIdLoc } });
    const locAdminTwoReq = await req('/api/locations', { token: adminToken });
    check('localisation : Ella et Yair demandent le même parent sans s’effacer',
      locReqEllaParent.status === 200 && locReqYairParent2.status === 200
      && locAdminTwoReq.json.locations.find((l) => l.userId === adminIdLoc).pendingRequests.length === 2);
    const locShareTwoReq = await req('/api/locations/share', { method: 'POST', token: adminToken, body: { lat: 32.07, lng: 34.77, accuracy: 15 } });
    check('localisation notifs : Ella et Yair ont demandé Papa, les deux seuls sont prévenus du partage',
      locShareTwoReq.status === 200 && locShareTwoReq.json.notified === 2);
    const locPushBeforeSpontaneous = (await req('/api/users', { token: adminToken })).json.users
      .map((u) => [u.id, u.lastPush?.at || 0, u.lastPush?.context || null]);
    const locShareNoReq = await req('/api/locations/share', { method: 'POST', token: yairToken, body: { lat: 32.09, lng: 34.79, accuracy: 20 } });
    const locPushAfterSpontaneous = (await req('/api/users', { token: adminToken })).json.users
      .map((u) => [u.id, u.lastPush?.at || 0, u.lastPush?.context || null]);
    check('localisation : partage spontané sans demande autorisé mais aucune notification',
      locShareNoReq.status === 200 && locShareNoReq.json.notified === 0
      && JSON.stringify(locPushAfterSpontaneous) === JSON.stringify(locPushBeforeSpontaneous));
    await req('/api/locations/request', { method: 'POST', token: adminToken, body: { userId: yairId } });
    const locShare2 = await req('/api/locations/share', { method: 'POST', token: yairToken, body: { lat: 32.09, lng: 34.79, accuracy: 20 } });
    const locAdmin2 = await req('/api/locations', { token: adminToken });
    check('localisation : seul le dernier partage est gardé (pas d’historique)',
      locShare2.status === 200 && locAdmin2.json.locations.find((l) => l.userId === yairId).position.lat === 32.09);
    const locDel = await req('/api/locations/me', { method: 'DELETE', token: yairToken });
    const locAdmin3 = await req('/api/locations', { token: adminToken });
    check('localisation : pas de bouton ni d’effacement, la dernière position reste et se rafraîchit au partage',
      locDel.status === 404
      && locAdmin3.json.locations.find((l) => l.userId === yairId).position.lat === 32.09
      && !appJs.text.includes('loc-delete')
      && !appJs.text.includes('locDeleteMine')
      && !appJs.text.includes('Effacer ma position')
      && !appJs.text.includes('מחק את המיקום שלי'));
    /* Élargissement 19:19 : Maman partage, Papa/Yair/Ella la voient ;
       Papa demande Maman, Ella demande Yair, demandes privées. */
    const mamanLoginLoc = await req('/api/login', { method: 'POST', body: { username: 'maman', password: 'secret4' } });
    const mamanIdLoc = mamanLoginLoc.json.user.id;
    const locReqSpouse = await req('/api/locations/request', { method: 'POST', token: adminToken, body: { userId: mamanIdLoc } });
    const locReqEllaYair = await req('/api/locations/request', { method: 'POST', token: ellaLoginLoc.json.token, body: { userId: yairId } });
    check('localisation : Papa peut demander Maman, Ella peut demander Yair',
      locReqSpouse.status === 200 && locReqEllaYair.status === 200);
    const locPrivacy = await req('/api/locations', { token: yairToken });
    check('localisation : demandes des autres non exposées (Yair ne voit pas la demande Papa->Maman)',
      locPrivacy.json.locations.find((l) => l.userId === mamanIdLoc).pendingRequests.length === 0
      && locPrivacy.json.locations.find((l) => l.userId === yairId).pendingRequests.some((r) => r.fromId === ellaId));
    const locShareMaman = await req('/api/locations/share', { method: 'POST', token: mamanLoginLoc.json.token, body: { lat: 32.08, lng: 34.78, accuracy: 18 } });
    check('localisation notifs : Maman partage, seul Papa qui l’a demandée est prévenu',
      locShareMaman.status === 200 && locShareMaman.json.notified === 1);
    const locAllSeeMaman = await Promise.all([adminToken, yairToken, ellaLoginLoc.json.token]
      .map((token) => req('/api/locations', { token })));
    check('localisation : Maman partagée visible par Papa, Yair et Ella',
      locAllSeeMaman.every((r) => r.json.locations.length === 4
        && r.json.locations.find((l) => l.userId === mamanIdLoc).position.lat === 32.08));
    const locSelfReq = await req('/api/locations/request', { method: 'POST', token: adminToken, body: { userId: adminIdLoc } });
    check('localisation : on ne se demande pas sa propre position', locSelfReq.status === 403);
    check('localisation : Deborah jamais invisible sur la carte (épingle non coupée en haut, sans position = pastille ?, Maman/אמא reconnue)',
      appJs.text.includes('p.dy = Math.max(-40, Math.min(82, p.dy))')
      && appJs.text.includes('top:clamp(90px,calc(50% + ${dy}px),calc(100% - 20px))')
      && appJs.text.includes('loc-missing-chip')
      && appJs.text.includes("isNamedUser(u, ['deborah','maman'], ['דבורה','אמא'])"));
    check('app.js : onglet Position FR/HE + partage GPS + carte',
      appJs.text.includes("tabLocation: 'Position'") && appJs.text.includes("tabLocation: 'מיקום'")
      && appJs.text.includes('navigator.geolocation.getCurrentPosition')
      && appJs.text.includes('google.com/maps/search')
      && appJs.text.includes("data-tab=\"localisation\"") && appJs.text.includes('locRequestFromText(u)'));
    check('localisation famille : demande signée Papa/Maman ou Ella/Yair selon le sens, jamais Yonathan/Deborah pour les enfants',
      appJs.text.includes("locRequestFromFather: 'Papa te demande où tu es.'")
      && appJs.text.includes("locRequestFromMother: 'Maman te demande où tu es.'")
      && appJs.text.includes("heVerb(requester, 'שואל', 'שואלת')")
      && appJs.text.includes("genderOf(me) === 'f' ? 'את'")
      && serverJsPush.includes('locRequestBody(displayName(me, l, recipient), me, recipient)')
      && serverJsPush.includes('canRequestLocation')
      && serverJsPush.includes("pushToUsers([target.id]")
      && serverJsPush.includes("r.toId === me.id && r.status === 'pending' && r.fromId !== me.id")
      && serverJsPush.includes('if (recipientIds.length)'));
    check('localisation famille : Waze pour un parent vers tout membre, Moovit pour un enfant vers tout membre, Google Maps toujours',
      appJs.text.includes("locWaze: 'Aller avec Waze'") && appJs.text.includes("locWaze: 'לנסוע עם Waze'")
      && appJs.text.includes("locMoovit: 'Aller avec Moovit'") && appJs.text.includes("locMoovit: 'לנסוע עם Moovit'")
      && appJs.text.includes('https://waze.com/ul?ll=') && appJs.text.includes('&navigate=yes')
      && appJs.text.includes('moovit://directions?dest_lat=') && appJs.text.includes('partner_id=HomeFlow')
      && appJs.text.includes('isLocationParentUser(me) && u.id !== me.id')
      && appJs.text.includes('isLocationChildUser(me) && u.id !== me.id')
      && stylesNav.text.includes('.loc-nav-actions{display:grid;grid-template-columns:1fr 1fr')
      && appJs.text.includes("icon('waze')") && appJs.text.includes("icon('moovit')") && appJs.text.includes("icon('gmap')")
      && stylesNav.text.includes('.loc-nav-btn.waze,.loc-nav-btn.moovit,.loc-nav-btn.gmap{background:#eef5fc;color:var(--accent-dark)}')
      && stylesNav.text.includes('html[data-theme="dark"] .loc-nav-btn.waze,html[data-theme="dark"] .loc-nav-btn.moovit,html[data-theme="dark"] .loc-nav-btn.gmap{background:#2c2c2e;border:1px solid #3a3a3c;color:#f5f5f7}')
      && stylesNav.text.includes('html[data-theme="dark"] .loc-where-btn{background:linear-gradient(135deg,#26c6da,#00838f);border:0;color:#fff}')
      && stylesNav.text.includes('.loc-nav-btn img.loc-app-icon{border-radius:9px;object-fit:cover')
      && appJs.text.includes('icons.appfigures.com/5934566/512')
      && appJs.text.includes('is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/14/a0/59/14a05957-55ef-72cf-16ef-896305b15fb4/Placeholder.mill/400x400bb.webp')
      && appJs.text.includes('www.gstatic.com/images/branding/productlogos/maps_2025/v1/web-96dp/logo_maps_2025_color_2x_web_96dp.png'));
    check('localisation sombre A + visages sur carte clair et sombre, icônes intactes',
      appJs.text.includes('<span class="loc-pin-dot">${avatar(u)}</span>')
      && stylesNav.text.includes('.loc-pin-dot .avatar{width:38px;height:38px')
      && stylesNav.text.includes('border:3px solid var(--pin)')
      && stylesNav.text.includes('html[data-theme="dark"] .loc-card{background:#1c1c1e;border-color:#2c2c2e')
      && stylesNav.text.includes('html[data-theme="dark"] #loc-share{background:linear-gradient(135deg,#26c6da,#00838f);color:#fff}')
      && stylesNav.text.includes('html[data-theme="dark"] .loc-pin-label{background:#000;color:#fff')
      && stylesNav.text.includes('.loc-nav-btn.waze,.loc-nav-btn.moovit,.loc-nav-btn.gmap{background:#eef5fc;color:var(--accent-dark)}')
      && stylesNav.text.includes('.loc-nav-btn img.loc-app-icon{border-radius:9px;object-fit:cover')
      && appJs.text.includes('icons.appfigures.com/5934566/512')
      && appJs.text.includes('is1-ssl.mzstatic.com')
      && appJs.text.includes('www.gstatic.com/images/branding/productlogos/maps_2025'));
    check('localisation : épingles famille au même endroit écartées, Papa jamais caché sous Ella',
      appJs.text.includes('const projected = points.map')
      && appJs.text.includes('const nx = vx / 58, ny = vy / 76')
      && appJs.text.includes('p.dx = Math.max(-132, Math.min(132, p.dx))')
      && appJs.text.includes('Math.log2((240 * 360) / (256 * lngSpan))')
      && appJs.text.includes('Math.log2(118 / (256 * yFrac))'));
    check('tâches + contrôles sombres A : bleu/orange/claim vert, barre sombre, clair inchangé',
      stylesNav.text.includes('html[data-theme="dark"] .card.task{background:#1c1c1e;border-color:#2c2c2e')
      && stylesNav.text.includes('html[data-theme="dark"] .card.task:not(.exam-card){border-inline-start:4px solid #0a84ff}')
      && stylesNav.text.includes('html[data-theme="dark"] .card.task.exam-card{border-inline-start:4px solid #ff9f0a}')
      && stylesNav.text.includes('html[data-theme="dark"] .task:not(.exam-card):not(.done) .action-btn.done-btn{background:#0a84ff')
      && stylesNav.text.includes('html[data-theme="dark"] .exam-card:not(.done) .action-btn.done-btn{background:#ff9f0a')
      && stylesNav.text.includes('html[data-theme="dark"] .task .action-btn.claim-btn:not(.muted){background:#30d158')
      && stylesNav.text.includes('html[data-theme="dark"] nav.tabs{background:#000;border-top-color:#2c2c2e}')
      && stylesNav.text.includes('html[data-theme="dark"] nav.tabs button[data-tab="controles"]{--tab-color:#ff9f0a;--tab-soft:#3d2703}')
      && stylesNav.text.includes('.action-btn.done-btn{background:#fff;border-color:var(--line-strong);color:var(--ink);')
      && stylesNav.text.includes('nav.tabs button[data-tab="taches"]{--tab-color:#0277bd;--tab-soft:#dcecfb;--tab-grad:linear-gradient(135deg,#29b6f6,#0277bd)}')
      && appJs.text.includes('class="screen-${tab}"')
      && appJs.text.includes('--avatar-ring:${locColor(u)}'));
    check('courses + ajout sombres A : rose/vert, photos blanches, clair inchangé',
      stylesNav.text.includes('html[data-theme="dark"] .screen-courses .card.shop-group,')
      && stylesNav.text.includes('border-inline-start:4px solid #ff375f')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-courses .shop-check{background:#2c2c2e;border-color:#ff375f')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-courses .shop-product-photo{background:#fff;border-color:#3a3a3c}')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-courses #shop-add{background:linear-gradient(135deg,#ff7043,#e91e63);color:#fff}')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-ajouter .form-section.step-when{border-inline-start:4px solid #30d158}')
      && stylesNav.text.includes('.form-section.step-who .section-num{background:#8b3dff}')
      && stylesNav.text.includes('.form-section.step-reminders .section-num{background:#f28c13}')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-ajouter .chip.on{background:#30d158;border-color:#30d158;color:#062b12}')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-ajouter .due-picker{background:#2c2c2e;border-color:#30d158')
      && stylesNav.text.includes('html[data-theme="dark"] .screen-ajouter #add-btn{background:#30d158;color:#062b12')
      && stylesNav.text.includes('.shop-product-photo{width:44px;height:44px;flex:0 0 44px;object-fit:contain;background:#fff')
      && stylesNav.text.includes('.chip.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-dark)}')
      && stylesNav.text.includes('nav.tabs button[data-tab="courses"]{--tab-color:#d81b60;--tab-soft:#fbdce8;--tab-grad:linear-gradient(135deg,#ff7043,#e91e63)}'));
    check('en-tête compact partout + filtre avatar tâches/contrôles clair et sombre',
      appJs.text.includes('header class="top compact screen-${tab}"')
      && appJs.text.includes('data-brand-home')
      && appJs.text.includes('function screenHeaderInfo()')
      && appJs.text.includes("if (tab === 'calendrier') return { title: t('calendarTitle')")
      && appJs.text.includes("if (tab === 'courses')")
      && appJs.text.includes("if (tab === 'localisation') return { title: t('locationTitle')")
      && appJs.text.includes("return { title: t('profileTitle'), badge: '' };")
      && appJs.text.includes("isAdmin() ? avatarFilterHtml('tasks', [me, ...sortFamily(users).filter((u) => u.id !== me.id)].filter(Boolean), taskFilterUserId, taskCountFor) : ''")
      && appJs.text.includes("isAdmin() ? avatarFilterHtml('exams', examFilterPeople, examFilterUserId, examCountFor) : ''")
      && appJs.text.includes('if (!isAdmin()) taskFilterUserId = null;')
      && appJs.text.includes('if (!isAdmin()) examFilterUserId = null;')
      && appJs.text.includes('users.filter(isExamChildUser).filter((u) => isAdmin() || u.id === me.id)')
      && appJs.text.includes("filterAll: 'Tout'") && appJs.text.includes("filterAll: 'הכל'")
      && appJs.text.includes("filterShowAll: '✕ Tout afficher'") && appJs.text.includes("filterShowAll: '✕ הצג הכל'")
      && appJs.text.includes('taskFilterUserId = (taskFilterUserId === id) ? null : id')
      && appJs.text.includes('examFilterUserId = (examFilterUserId === id) ? null : id')
      && stylesNav.text.includes('header.top.compact{direction:ltr;min-height:44px')
      && stylesNav.text.includes('header.top.compact .brand-mark{width:34px;height:34px')
      && stylesNav.text.includes('.avatar-filter{display:flex;gap:4px;overflow-x:auto')
      && stylesNav.text.includes('.avatar-filter-btn.on .avatar-filter-photo{border-color:var(--filter-color)}')
      && stylesNav.text.includes('html[data-theme="dark"] .avatar-filter-btn.on{color:#fff}')
      && !appJs.text.includes("<h2>${t('tasksTitle')}")
      && !appJs.text.includes("<h2>${t('examsTitle')}"));
    check('styles : icône de titre Position petite, jamais géante',
      stylesNav.text.includes('h2>svg{width:22px;height:22px;flex:0 0 auto'));
    check('app.js : proposition 6 Position, mini-carte Ella/Yair + fraîcheur/précision FR/HE',
      appJs.text.includes('function locMiniMap(children)')
      && appJs.text.includes("if (key === 'ella') return '#d81b60'")
      && appJs.text.includes("if (key === 'yair') return '#1565d8'")
      && appJs.text.includes("locMinutesAgo: 'Il y a {n} min'")
      && appJs.text.includes("locPrecisionShort: 'précision {n} m'")
      && appJs.text.includes("locNotToday: 'Pas encore partagé aujourd’hui'")
      && appJs.text.includes("locMinutesAgo: 'לפני {n} דק׳'")
      && appJs.text.includes("locPrecisionShort: 'דיוק {n} מטר'")
      && appJs.text.includes("locNotToday: 'עוד לא שותף היום'")
      && appJs.text.includes('class="loc-where-btn" data-loc-request=')
      && appJs.text.includes("locNames: '{a} et {b}'")
      && appJs.text.includes("locNames: '{a} ו{b}'")
      && appJs.text.includes('maps.google.com/maps?ll=')
      && appJs.text.includes('output=embed')
      && !appJs.text.includes('loc-road'));
    check('styles : mini-carte Position, épingles et bouton Où es-tu ?',
      stylesNav.text.includes('.loc-minimap{position:relative;height:260px')
      && stylesNav.text.includes('.loc-gmap{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}')
      && !stylesNav.text.includes('.loc-road')
      && stylesNav.text.includes('.loc-pin-dot{position:relative;width:44px;height:44px')
      && stylesNav.text.includes('.loc-where-btn{width:100%')
      && !stylesNav.text.includes('background:#c9f2e4'));
    check('styles : boutons Position Partager/Où es-tu turquoise dégradé onglet מיקום clair+sombre FR/HE',
      stylesNav.text.includes('nav.tabs button[data-tab="localisation"]{--tab-color:#00838f;--tab-soft:#d7f0f2;--tab-grad:linear-gradient(135deg,#26c6da,#00838f)}')
      && stylesNav.text.includes('#loc-share{background:linear-gradient(135deg,#26c6da,#00838f);color:#fff}')
      && stylesNav.text.includes('background:linear-gradient(135deg,#26c6da,#00838f);color:#fff;font:inherit')
      && stylesNav.text.includes('html[data-theme="dark"] #loc-share{background:linear-gradient(135deg,#26c6da,#00838f);color:#fff}')
      && stylesNav.text.includes('html[data-theme="dark"] .loc-where-btn{background:linear-gradient(135deg,#26c6da,#00838f);border:0;color:#fff}')
      && appJs.text.includes("locShareBtn: 'Partager ma position'")
      && appJs.text.includes("locShareBtn: 'שתף את המיקום שלי'")
      && appJs.text.includes("locWhereM: 'איפה אתה ?'")
      && appJs.text.includes("locWhereF: 'איפה את ?'"));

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
    check('aucune notification à la création : pas de pushLog nouvelle-tache',
      ellaDiag.lastPush?.context !== 'nouvelle-tache',
      JSON.stringify(ellaDiag.lastPush));
    const yairView = await req('/api/users', { token: yairToken });
    check('diagnostic : un normal ne voit pas celui des autres',
      yairView.json.users.find((u) => u.id === ellaId).pushDevices === undefined &&
      yairView.json.users.find((u) => u.id === yairId).pushDevices === 1);
    check('non-admin : pas de code famille, ni identifiants/rôles/langues des autres',
      yairView.json.inviteCode === null &&
      yairView.json.users.find((u) => u.id === ellaId).username === undefined &&
      yairView.json.users.find((u) => u.id === ellaId).role === undefined &&
      yairView.json.users.find((u) => u.id === ellaId).language === undefined &&
      !!yairView.json.users.find((u) => u.id === ellaId).nameHe &&
      yairView.json.users.find((u) => u.id === yairId).username === 'yair',
      JSON.stringify(yairView.json.users));
    const appJsProfile = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
    check('UI : onglet Paramètres pour tout le monde, admin = gestion membres, non-admin = réglages perso',
      appJsProfile.includes("tab === 'profil' && isAdmin()") &&
      appJsProfile.includes('data-tab="profil"') && !appJsProfile.includes('data-tab="famille"') &&
      appJsProfile.includes('function renderProfile()') && appJsProfile.includes('function renderFamily()') &&
      appJsProfile.includes('selfSettingsHtml()'));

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


    /* --- Rappels anticipés flexibles + aucune notif à la création ---
       Due 15/01/2027 17h Israël = 15h UTC (hiver). */
    const diagBeforeCreate = await req('/api/users', { token: adminToken });
    const ellaPushBefore = diagBeforeCreate.json.users.find((u) => u.id === ellaId).lastPush;
    const flexTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Rappels flexibles', dueAt: Date.UTC(2027, 0, 15, 15, 0), assigneeIds: [ellaId],
        reminderSpecs: ['exact', 'm10', 'm15', 'm20', 'm30', 'heure', 'veille', 'matin', 'm15', 'inconnu'],
      },
    });
    check('création : aucune notification envoyée (pushed=0)', flexTask.status === 201 && flexTask.json.pushed === 0);
    check('création : destinataire sans appareil signalé sans envoyer',
      Array.isArray(flexTask.json.noDeviceAssignees) && flexTask.json.noDeviceAssignees.includes('Ella'));
    const flexRem = Object.fromEntries(flexTask.json.task.reminders.map((r) => [r.kind, r.at]));
    check('rappel à l’heure même = 17h Israël', flexRem.exact === Date.UTC(2027, 0, 15, 15, 0));
    check('rappel 10 min avant', flexRem.m10 === Date.UTC(2027, 0, 15, 14, 50));
    check('rappel 15 min avant', flexRem.m15 === Date.UTC(2027, 0, 15, 14, 45));
    check('rappel 20 min avant', flexRem.m20 === Date.UTC(2027, 0, 15, 14, 40));
    check('rappel 30 min avant', flexRem.m30 === Date.UTC(2027, 0, 15, 14, 30));
    check('rappel 1h avant', flexRem.heure === Date.UTC(2027, 0, 15, 14, 0));
    check('rappel veille 20h + matin 7h conservés',
      flexRem.veille === Date.UTC(2027, 0, 14, 18, 0) && flexRem.matin === Date.UTC(2027, 0, 15, 5, 0));
    check('specs dédupliquées, inconnues ignorées, non récurrent par défaut',
      flexTask.json.task.reminderSpecs.length === 8 && flexTask.json.task.recurrence === null);
    const diagAfterCreate = await req('/api/users', { token: adminToken });
    check('création : diagnostic dernier envoi inchangé',
      JSON.stringify(diagAfterCreate.json.users.find((u) => u.id === ellaId).lastPush) === JSON.stringify(ellaPushBefore));

    /* --- Récurrence quotidienne : devoirs tous les jours 17h, rappel 15 min --- */
    const daily = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Devoirs tous les jours', dueAt: Date.UTC(2027, 0, 15, 15, 0),
        assigneeIds: [ellaId], reminderSpecs: ['m15'], recurrence: { type: 'daily' },
      },
    });
    check('quotidien : première occurrence + rappels courant et suivant',
      daily.status === 201 && daily.json.task.dueAt === Date.UTC(2027, 0, 15, 15, 0) &&
      daily.json.task.reminders.length === 2 &&
      daily.json.task.reminders[0].at === Date.UTC(2027, 0, 15, 14, 45) &&
      daily.json.task.reminders[1].occurrenceDueAt === Date.UTC(2027, 0, 16, 15, 0) &&
      daily.json.task.reminders[1].at === Date.UTC(2027, 0, 16, 14, 45),
      JSON.stringify(daily.json.task.reminders));
    const dailyDone = await req('/api/tasks/' + daily.json.task.id, { method: 'PATCH', token: adminToken, body: { done: true } });
    check('quotidien fait : avance au lendemain, série pas terminée',
      dailyDone.status === 200 && dailyDone.json.task.done === false &&
      dailyDone.json.completedOccurrenceDueAt === Date.UTC(2027, 0, 15, 15, 0) &&
      dailyDone.json.nextDueAt === Date.UTC(2027, 0, 16, 15, 0) &&
      dailyDone.json.task.dueAt === Date.UTC(2027, 0, 16, 15, 0) &&
      dailyDone.json.task.reminders.some((r) => r.occurrenceDueAt === Date.UTC(2027, 0, 17, 15, 0)),
      JSON.stringify(dailyDone.json.task));
    const dailyDelNormal = await req('/api/tasks/' + daily.json.task.id, { method: 'DELETE', token: yairToken });
    check('récurrent : normal ne peut pas supprimer la série', dailyDelNormal.status === 403);
    const dailyDel = await req('/api/tasks/' + daily.json.task.id, { method: 'DELETE', token: adminToken });
    check('récurrent : admin supprime toute la série', dailyDel.status === 200);

    /* --- Récurrence hebdomadaire multi-jours (lun + jeu), départ mercredi --- */
    const weekly = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Sport lun jeu', dueAt: Date.UTC(2027, 0, 13, 15, 0), // mercredi 13/01 17h Israël
        assigneeIds: [ellaId], reminderSpecs: ['m20'], recurrence: { type: 'weekly', days: [4, 1] },
      },
    });
    check('hebdo lun+jeu départ mercredi : première occurrence jeudi 14/01',
      weekly.status === 201 && weekly.json.task.dueAt === Date.UTC(2027, 0, 14, 15, 0) &&
      weekly.json.task.recurrence.days.join(',') === '1,4',
      new Date(weekly.json.task.dueAt).toISOString());
    const weeklyDone = await req('/api/tasks/' + weekly.json.task.id, { method: 'PATCH', token: adminToken, body: { done: true } });
    check('hebdo fait jeudi : prochaine occurrence lundi 18/01',
      weeklyDone.json.nextDueAt === Date.UTC(2027, 0, 18, 15, 0),
      new Date(weeklyDone.json.nextDueAt).toISOString());
    const weeklyInvalid = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Sans jour', dueAt: Date.UTC(2027, 0, 15, 15, 0), assigneeIds: [ellaId], recurrence: { type: 'weekly', days: [] } },
    });
    check('hebdo sans jour refusé', weeklyInvalid.status === 400);

    /* --- Récurrence mensuelle jour 31 : clamp février, retour au 31 --- */
    const monthly = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Mensuel 31', dueAt: Date.UTC(2027, 0, 31, 15, 0),
        assigneeIds: [ellaId], reminderSpecs: ['m10'], recurrence: { type: 'monthly', day: 31 },
      },
    });
    check('mensuel 31 : rappels 31/01 et 28/02 (clamp)',
      monthly.status === 201 && monthly.json.task.dueAt === Date.UTC(2027, 0, 31, 15, 0) &&
      monthly.json.task.reminders.some((r) => r.occurrenceDueAt === Date.UTC(2027, 1, 28, 15, 0)),
      JSON.stringify(monthly.json.task.reminders));
    const monthlyDone1 = await req('/api/tasks/' + monthly.json.task.id, { method: 'PATCH', token: adminToken, body: { done: true } });
    check('mensuel fait 31/01 : prochaine 28/02', monthlyDone1.json.nextDueAt === Date.UTC(2027, 1, 28, 15, 0));
    const monthlyDone2 = await req('/api/tasks/' + monthly.json.task.id, { method: 'PATCH', token: adminToken, body: { done: true } });
    check('mensuel fait 28/02 : retour au 31/03', monthlyDone2.json.nextDueAt === Date.UTC(2027, 2, 31, 14, 0), // 31/03 17h IDT
      new Date(monthlyDone2.json.nextDueAt).toISOString());

    /* --- DST : quotidien 17h Israël, passage heure d’été 26/03/2027 --- */
    const dst = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'DST quotidien', dueAt: Date.UTC(2027, 2, 25, 15, 0), // 25/03 17h IST
        assigneeIds: [ellaId], reminderSpecs: ['m15'], recurrence: { type: 'daily' },
      },
    });
    check('DST : occurrence suivante 26/03 17h IDT = 14h UTC',
      dst.json.task.reminders.some((r) => r.occurrenceDueAt === Date.UTC(2027, 2, 26, 14, 0) &&
        r.at === Date.UTC(2027, 2, 26, 13, 45)),
      JSON.stringify(dst.json.task.reminders));
    const dstDone = await req('/api/tasks/' + dst.json.task.id, { method: 'PATCH', token: adminToken, body: { done: true } });
    check('DST fait : dueAt reste 17h murale Israël', dstDone.json.nextDueAt === Date.UTC(2027, 2, 26, 14, 0));

    /* --- Occurrence passée non faite : la série avance toute seule --- */
    const pastDaily = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Quotidien passé', dueAt: Date.now() - 50 * 3600000,
        assigneeIds: [ellaId], reminderSpecs: ['m15'], recurrence: { type: 'daily' },
      },
    });
    const pastList = await req('/api/tasks', { token: adminToken });
    const pastRolled = pastList.json.tasks.find((x) => x.id === pastDaily.json.task.id);
    check('quotidien passé : occurrence courante rattrapée, suivante programmée',
      pastRolled.dueAt > Date.now() - 26 * 3600000 &&
      pastRolled.reminders.some((r) => r.occurrenceDueAt > pastRolled.dueAt),
      new Date(pastRolled.dueAt).toISOString());

    /* --- Rappel récurrent sans appareil : réessai par occurrence --- */
    const soonDaily = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Quotidien bientôt', dueAt: Date.now() + 10 * 60000,
        assigneeIds: [ellaId], reminderSpecs: ['m15'], recurrence: { type: 'daily' },
      },
    });
    await sleep(1600);
    const soonList = await req('/api/tasks', { token: adminToken });
    const soon = soonList.json.tasks.find((x) => x.id === soonDaily.json.task.id);
    const currentReminder = soon.reminders.find((r) => r.occurrenceDueAt === soon.dueAt);
    check('rappel récurrent sans appareil : non marqué envoyé, réessai programmé',
      currentReminder && currentReminder.sent === false && currentReminder.attempts >= 1 &&
      currentReminder.nextRetryAt > Date.now(), JSON.stringify(currentReminder));
    check('rappel récurrent : occurrence suivante déjà programmée',
      soon.reminders.some((r) => r.occurrenceDueAt > soon.dueAt && r.at > Date.now()));

    /* --- Migration : ancienne tâche sans recurrence/specs --- */
    {
      const crypto = require('crypto');
      const migDir = fs.mkdtempSync(path.join(os.tmpdir(), 'famille-mig-'));
      const salt = 'testsalt';
      const passwordHash = crypto.scryptSync('secret1', salt, 64).toString('hex');
      const oldDue = Date.UTC(2027, 0, 15, 15, 0); // 15/01/2027 17h Israël
      fs.writeFileSync(path.join(migDir, 'db.json'), JSON.stringify({
        users: [{ id: 'u-admin', name: 'Papa', username: 'papa', salt, passwordHash, role: 'admin', language: 'fr', color: '#0f766e', createdAt: 1 }],
        tasks: [{
          id: 'old-task', title: 'Ancienne tâche', dueAt: oldDue, assigneeIds: ['u-admin'],
          reminders: [{ kind: 'veille', at: 1, sent: false, attempts: 0 }, { kind: 'matin', at: 2, sent: false, attempts: 0 }],
          done: false, doneBy: null, createdBy: 'u-admin', createdAt: 1,
        }],
        sessions: [{ tokenHash: crypto.createHash('sha256').update('mig-token').digest('hex'), userId: 'u-admin', createdAt: 1 }],
        pushSubs: [], inviteCode: 'MIG123', vapid: null, translations: {}, pushLog: {}, activationLog: {},
      }));
      const migServer = spawn('node', ['server.js'], {
        cwd: __dirname,
        env: { ...process.env, PORT: String(PORT + 1), DATA_DIR: migDir, FAMILY_TRANSLATE_MOCK: '1', DATABASE_URL: '', HOMEFLOW_AUTOMATION_KEY_SHA256: crypto.createHash('sha256').update('test-automation-key').digest('hex'), TZ: 'UTC' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      try {
        let migTasks = null;
        for (let i = 0; i < 50 && !migTasks; i++) {
          try {
            const res = await fetch(`http://localhost:${PORT + 1}/api/tasks`, {
              headers: { Authorization: 'Bearer mig-token' },
            });
            if (res.ok) migTasks = (await res.json()).tasks;
          } catch (_) {}
          if (!migTasks) await sleep(200);
        }
        const old = migTasks && migTasks.find((x) => x.id === 'old-task');
        check('migration ancienne tâche : non récurrente, specs déduites',
          !!old && old.recurrence === null && old.reminderSpecs.join(',') === 'veille,matin',
          JSON.stringify(old));
        check('migration ancienne tâche : rappels recalculés Israël + occurrence',
          !!old && old.reminders.find((r) => r.kind === 'veille')?.at === Date.UTC(2027, 0, 14, 18, 0) &&
          old.reminders.every((r) => r.occurrenceDueAt === oldDue),
          JSON.stringify(old?.reminders));
      } finally {
        migServer.kill();
        fs.rmSync(migDir, { recursive: true, force: true });
      }
    }


    /* --- Traduction FR -> HE : notification dans la langue du destinataire --- */
    const heNotifTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Ranger ta chambre', dueAt: Date.now() + 10 * 60000,
        assigneeIds: [yairId], reminderSpecs: ['m15'],
      },
    });
    check('traduction FR->HE stockée, rien en attente',
      heNotifTask.json.task.titles.he === '[he] Ranger ta chambre' &&
      (heNotifTask.json.task.translationPending || []).length === 0);
    await sleep(1600); // rappel m15 déjà dû : envoi tenté vers le faux endpoint de Yair
    const diagHe = await req('/api/users', { token: adminToken });
    const yairPush = diagHe.json.users.find((u) => u.id === yairId).lastPush;
    check('notification destinataire hébreu : marque HomeFlow + corps en hébreu',
      yairPush?.context === 'rappel-m15' && yairPush?.payloadLang === 'he' &&
      yairPush?.payloadTitle === '⏰ HomeFlow' &&
      (yairPush?.payloadBody || '').includes('[he] Ranger ta chambre'),
      JSON.stringify(yairPush));

    /* --- Échec de traduction à la création, puis récupération auto --- */
    fs.writeFileSync(translateMockFile, 'fail');
    const failTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: {
        title: 'Devoirs de géographie', dueAt: Date.now() + 12 * 60000,
        assigneeIds: [yairId], reminderSpecs: ['m15'],
      },
    });
    check('échec traduction : français en repli mais marqué en attente',
      failTask.json.task.titles.he === 'Devoirs de géographie' &&
      failTask.json.task.translationPending.includes('he') &&
      failTask.json.task.translationStatus.he === 'failed',
      JSON.stringify(failTask.json.task.translationPending));
    fs.writeFileSync(translateMockFile, 'ok');
    await sleep(1800); // checkReminders réessaie la traduction avant l'envoi du rappel
    const recoveredList = await req('/api/tasks', { token: yairToken });
    const recovered = recoveredList.json.tasks.find((x) => x.id === failTask.json.task.id);
    check('traduction récupérée automatiquement avant le rappel',
      recovered.title === '[he] Devoirs de géographie' &&
      (recovered.translationPending || []).length === 0,
      JSON.stringify({ title: recovered.title, pending: recovered.translationPending }));
    const diagRecovered = await req('/api/users', { token: adminToken });
    const yairPush2 = diagRecovered.json.users.find((u) => u.id === yairId).lastPush;
    check('notification après récupération : corps en hébreu, pas en français',
      (yairPush2?.payloadBody || '').includes('[he] Devoirs de géographie'),
      JSON.stringify(yairPush2));

    /* --- Auteur hébreu -> destinataire français --- */
    const heAuthorTask = await req('/api/tasks', {
      method: 'POST', token: yairToken,
      body: { title: 'להוציא את הפח', dueAt: Date.UTC(2027, 0, 20, 15, 0), assigneeIds: [ellaId], reminderSpecs: ['m15'] },
    });
    const frView = await req('/api/tasks', { token: adminToken });
    check('auteur hébreu : admin français voit la version française',
      frView.json.tasks.find((x) => x.id === heAuthorTask.json.task.id).title === '[fr] להוציא את הפח');

    /* --- Édition de tâche --- */
    const editBase = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Sortir les poubelles', dueAt: Date.UTC(2027, 1, 10, 16, 0), assigneeIds: [yairId], reminderSpecs: ['m15'] },
    });
    const editId = editBase.json.task.id;
    const pushBeforeEdit = (await req('/api/users', { token: adminToken })).json.users.find((u) => u.id === yairId).lastPush;
    const edited = await req('/api/tasks/' + editId, {
      method: 'PATCH', token: adminToken,
      body: {
        title: 'Sortir les poubelles et le verre', dueAt: Date.UTC(2027, 1, 11, 17, 30),
        assigneeIds: [yairId, ellaId], reminderSpecs: ['m10', 'veille'], recurrence: { type: 'weekly', days: [4] },
      },
    });
    check('édition admin : titre re-traduit FR/HE',
      edited.status === 200 && edited.json.task.titles.fr === 'Sortir les poubelles et le verre' &&
      edited.json.task.titles.he === '[he] Sortir les poubelles et le verre' &&
      (edited.json.task.translationPending || []).length === 0,
      JSON.stringify(edited.json.task.titles));
    check('édition : destinataires + récurrence hebdo jeudi + rappels régénérés',
      edited.json.task.assigneeIds.length === 2 && edited.json.task.recurrence?.type === 'weekly' &&
      edited.json.task.reminderSpecs.join(',') === 'm10,veille' &&
      edited.json.task.reminders.some((r) => r.kind === 'm10' && r.at === edited.json.task.dueAt - 10 * 60000) &&
      edited.json.task.reminders.every((r) => !r.sent),
      JSON.stringify({ dueAt: edited.json.task.dueAt, reminders: edited.json.task.reminders }));
    check('édition : aucune notification envoyée', edited.json.pushed === 0);
    await sleep(700);
    const pushAfterEdit = (await req('/api/users', { token: adminToken })).json.users.find((u) => u.id === yairId).lastPush;
    check('édition : diagnostic push inchangé (pas d\'envoi)',
      JSON.stringify(pushAfterEdit) === JSON.stringify(pushBeforeEdit));
    const editDenied = await req('/api/tasks/' + editId, {
      method: 'PATCH', token: yairToken,
      body: { title: 'Hack', dueAt: Date.UTC(2027, 1, 12, 17, 0), assigneeIds: [yairId], reminderSpecs: ['m15'], recurrence: null },
    });
    check('édition refusée : normal ne modifie pas la tâche d\'un autre', editDenied.status === 403);
    const ownEdited = await req('/api/tasks/' + heAuthorTask.json.task.id, {
      method: 'PATCH', token: yairToken,
      body: { title: 'להוציא את הפח והזכוכית', dueAt: Date.UTC(2027, 0, 21, 15, 0), assigneeIds: [ellaId], reminderSpecs: ['m20'], recurrence: { type: 'daily' } },
    });
    check('édition créateur normal : sa propre tâche, récurrence quotidienne',
      ownEdited.status === 200 && ownEdited.json.task.recurrence?.type === 'daily' &&
      ownEdited.json.task.reminders.some((r) => r.kind === 'm20'),
      JSON.stringify(ownEdited.json.task?.recurrence));
    const editBad = await req('/api/tasks/' + editId, {
      method: 'PATCH', token: adminToken,
      body: { title: '', dueAt: Date.UTC(2027, 1, 11, 17, 30), assigneeIds: [yairId] },
    });
    check('édition invalide refusée (titre vide)', editBad.status === 400);
    /* --- Correction מחלים -> לאסוף + titres manuels admin --- */
    const basket = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Recuperer Liroy du basket', dueAt: Date.UTC(2027, 1, 14, 15, 45), assigneeIds: [yairId, ellaId], reminderSpecs: ['m15'] },
    });
    const basketId = basket.json.task.id;
    const phoneBad = await req('/api/tasks/' + basketId + '/translation', {
      method: 'POST', token: yairToken, body: { lang: 'he', text: 'מחלים את לירוי מכדורסל' },
    });
    check('glossaire : מחלים את לירוי מכדורסל corrigé en לאסוף את לירוי מהכדורסל',
      phoneBad.status === 200 && phoneBad.json.task.titles.he === 'לאסוף את לירוי מהכדורסל',
      JSON.stringify(phoneBad.json.task?.titles));
    const manual = await req('/api/tasks/' + basketId, {
      method: 'PATCH', token: adminToken,
      body: { title: 'Recuperer Liroy du basket', dueAt: Date.UTC(2027, 1, 14, 15, 45), assigneeIds: [yairId, ellaId], reminderSpecs: ['m15'],
        titles: { fr: 'Récupérer Liroy du basket', he: 'לאסוף את לירוי מהכדורסל' } },
    });
    check('titres manuels admin FR/HE stockés et marqués manuels',
      manual.status === 200 && manual.json.task.titles.fr === 'Récupérer Liroy du basket' &&
      manual.json.task.titles.he === 'לאסוף את לירוי מהכדורסל' &&
      manual.json.task.manualTitles?.he === true && manual.json.task.manualTitles?.fr === true,
      JSON.stringify(manual.json.task));
    const phoneOverwrite = await req('/api/tasks/' + basketId + '/translation', {
      method: 'POST', token: yairToken, body: { lang: 'he', text: 'מחלים את לירוי מכדורסל' },
    });
    check('titre manuel jamais écrasé par la traduction téléphone',
      phoneOverwrite.json.task.titles.he === 'לאסוף את לירוי מהכדורסל',
      JSON.stringify(phoneOverwrite.json.task?.titles));
    const manualDenied = await req('/api/tasks/' + heAuthorTask.json.task.id, {
      method: 'PATCH', token: yairToken,
      body: { title: 'להוציא את הפח והזכוכית', dueAt: Date.UTC(2027, 0, 21, 15, 0), assigneeIds: [ellaId], titles: { fr: 'Hack manuel' } },
    });
    check('titres manuels refusés pour un non-admin', manualDenied.status === 403);



    /* --- « Je m'en occupe » + calendrier + sans vocal --- */
    const ellaLogin = await req('/api/login', { method: 'POST', body: { username: 'ella', password: 'secret3' } });
    const ellaToken = ellaLogin.json.token;
    const claimTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Recuperer Liroy', dueAt: Date.UTC(2027, 2, 1, 15, 45), assigneeIds: [yairId, ellaId], reminderSpecs: ['m15'] },
    });
    const claimId = claimTask.json.task.id;
    const claimed = await req('/api/tasks/' + claimId, { method: 'PATCH', token: yairToken, body: { claim: true } });
    check('je m’en occupe : premier destinataire prend la tâche',
      claimed.status === 200 && claimed.json.task.claim?.userId === yairId
      && claimed.json.task.claim?.occurrenceDueAt === claimed.json.task.dueAt, JSON.stringify(claimed.json.task?.claim));
    /* יונתן 2026-12-27 17:04 : Ella/Yair appuie sur אני מטפל/ת בזה ->
       admins Yonathan (FR) et Deborah (HE) notifiés dans leur langue,
       même si Deborah n'est ni destinataire ni créatrice. Double appui
       du même enfant = aucune notification en double. */
    await sleep(400);
    const claimDiag = (await req('/api/users', { token: adminToken })).json.users;
    const papaClaimPush = claimDiag.find((u) => u.name === 'Papa')?.lastPush;
    const mamanClaimPush = claimDiag.find((u) => u.name === 'Maman')?.lastPush;
    check('אני מטפל/ת בזה : admins notifiés FR/HE (Yonathan + Deborah, même non destinataire)',
      papaClaimPush?.context === 'je-m-en-occupe' && papaClaimPush?.payloadLang === 'fr'
      && /Yair s’en occupe/.test(papaClaimPush?.payloadBody || '')
      && mamanClaimPush?.context === 'je-m-en-occupe' && mamanClaimPush?.payloadLang === 'he'
      && /יאיר מטפל בזה/.test(mamanClaimPush?.payloadBody || ''),
      JSON.stringify([papaClaimPush, mamanClaimPush]));
    const claimDoubleTap = await req('/api/tasks/' + claimId, { method: 'PATCH', token: yairToken, body: { claim: true } });
    await sleep(400);
    const claimDiag2 = (await req('/api/users', { token: adminToken })).json.users;
    check('אני מטפל/ת בזה : double appui idempotent, pas de notification en double',
      claimDoubleTap.status === 200
      && claimDiag2.find((u) => u.name === 'Papa')?.lastPush?.at === papaClaimPush?.at
      && claimDiag2.find((u) => u.name === 'Maman')?.lastPush?.at === mamanClaimPush?.at);
    const claimAgain = await req('/api/tasks/' + claimId, { method: 'PATCH', token: ellaToken, body: { claim: true } });
    check('je m’en occupe : déjà prise par Yair -> invisible pour Ella (404)', claimAgain.status === 404, claimAgain.json.error);
    const releaseByOther = await req('/api/tasks/' + claimId, { method: 'PATCH', token: ellaToken, body: { claim: false } });
    check('je m’en occupe : autre destinataire ne voit pas / ne peut pas libérer (404)', releaseByOther.status === 404);
    const reassignByNormal = await req('/api/tasks/' + claimId, { method: 'PATCH', token: ellaToken, body: { claimUserId: ellaId } });
    check('je m’en occupe : réassignation réservée admin, invisible pour Ella (404)', reassignByNormal.status === 404);
    const reassigned = await req('/api/tasks/' + claimId, { method: 'PATCH', token: adminToken, body: { claimUserId: ellaId } });
    check('je m’en occupe : admin réassigne à Ella', reassigned.status === 200 && reassigned.json.task.claim?.userId === ellaId);
    const released = await req('/api/tasks/' + claimId, { method: 'PATCH', token: ellaToken, body: { claim: false } });
    check('je m’en occupe : le preneur libère', released.status === 200 && released.json.task.claim === null);
    /* יונתן 2026-12-27 21:36 : « Assigner à… » propose aussi Deborah
       et Moi sur une tâche récurrente destinée à Yair et Ella, pour
       que les parents puissent dire Je m'en occupe. Ici Papa = Moi,
       Maman = Deborah, aucun des deux n'est destinataire. */
    const mamanId = viaCode.json.user.id;
    const papaId = admin.json.user.id;
    const beforeAssignDiag = (await req('/api/users', { token: adminToken })).json.users;
    const papaPushBeforeAssign = beforeAssignDiag.find((u) => u.name === 'Papa')?.lastPush?.at;
    const assignedToDeborah = await req('/api/tasks/' + claimId, { method: 'PATCH', token: adminToken, body: { claimUserId: mamanId } });
    await sleep(400);
    const assignDiag = (await req('/api/users', { token: adminToken })).json.users;
    const mamanAssignedPush = assignDiag.find((u) => u.name === 'Maman')?.lastPush;
    check('assigner à Deborah non-destinataire : accepté, Deborah prévenue en hébreu, assignant non renotifié',
      assignedToDeborah.status === 200 && assignedToDeborah.json.task.claim?.userId === mamanId
      && !assignedToDeborah.json.task.assigneeIds.includes(mamanId)
      && mamanAssignedPush?.context === 'je-m-en-occupe' && mamanAssignedPush?.payloadLang === 'he'
      && /הועבר אליך/.test(mamanAssignedPush?.payloadBody || '')
      && assignDiag.find((u) => u.name === 'Papa')?.lastPush?.at === papaPushBeforeAssign,
      JSON.stringify([assignedToDeborah.json.task?.claim, mamanAssignedPush]));
    const assignedToDeborahAgain = await req('/api/tasks/' + claimId, { method: 'PATCH', token: adminToken, body: { claimUserId: mamanId } });
    await sleep(300);
    const assignDiagAgain = (await req('/api/users', { token: adminToken })).json.users;
    check('assigner à Deborah : réassignation identique idempotente, aucune notification en double',
      assignedToDeborahAgain.status === 200
      && assignDiagAgain.find((u) => u.name === 'Maman')?.lastPush?.at === mamanAssignedPush?.at);
    const assignedToMe = await req('/api/tasks/' + claimId, { method: 'PATCH', token: adminToken, body: { claimUserId: papaId } });
    await sleep(400);
    const assignMeDiag = (await req('/api/users', { token: adminToken })).json.users;
    check('assigner à Moi non-destinataire : accepté, Deborah informée que Papa s’en occupe',
      assignedToMe.status === 200 && assignedToMe.json.task.claim?.userId === papaId
      && /Papa מטפל בזה/.test(assignMeDiag.find((u) => u.name === 'Maman')?.lastPush?.payloadBody || ''),
      JSON.stringify(assignedToMe.json.task?.claim));
    const liroyMember = await req('/api/users', {
      method: 'POST', token: adminToken,
      body: { name: 'Liroy', username: 'liroy-assign-test', password: 'secret6', role: 'normal', language: 'he' },
    });
    const assignedToNonParent = await req('/api/tasks/' + claimId, {
      method: 'PATCH', token: adminToken, body: { claimUserId: liroyMember.json.user.id },
    });
    check('assigner : non-parent non-destinataire toujours refusé', assignedToNonParent.status === 400);
    await req('/api/users/' + liroyMember.json.user.id, { method: 'DELETE', token: adminToken });
    const releasedByPapa = await req('/api/tasks/' + claimId, { method: 'PATCH', token: adminToken, body: { claim: false } });
    check('assigner à Moi : libération propre avant la suite des tests',
      releasedByPapa.status === 200 && releasedByPapa.json.task.claim === null);
    check('app.js : Assigner à… contient Moi/Deborah + destinataires, noms selon spectateur FR/HE',
      appJs.text.includes('const assignable = sortFamily(users.filter((u) =>')
      && appJs.text.includes('task.assigneeIds.includes(u.id) || isLocationParentUser(u)')
      && appJs.text.includes('${assignable.map((u) => `<option value="${u.id}"')
      && appJs.text.includes('esc(displayName(u))')
      && appJs.text.includes('const taskMatchesPerson = (task, id) => {'));
    const singleTask = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Solo', dueAt: Date.UTC(2027, 2, 2, 10, 0), assigneeIds: [yairId], reminderSpecs: [] },
    });
    const claimSingle = await req('/api/tasks/' + singleTask.json.task.id, { method: 'PATCH', token: yairToken, body: { claim: true } });
    check('je m’en occupe : refusé si un seul destinataire', claimSingle.status === 400);
    const claimRecur = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Basket hebdo', dueAt: Date.UTC(2027, 2, 7, 15, 45), assigneeIds: [yairId, ellaId], reminderSpecs: ['m15'], recurrence: { type: 'weekly', days: [0] } },
    });
    await req('/api/tasks/' + claimRecur.json.task.id, { method: 'PATCH', token: yairToken, body: { claim: true } });
    const claimDone = await req('/api/tasks/' + claimRecur.json.task.id, { method: 'PATCH', token: yairToken, body: { done: true } });
    check('je m’en occupe : reset à l’occurrence suivante', claimDone.status === 200 && claimDone.json.task.claim === null
      && claimDone.json.task.dueAt > claimRecur.json.task.dueAt, JSON.stringify(claimDone.json.task?.claim));
    /* יונתן 2026-12-27 17:10 : Ella prend « récupérer לירוי » aujourd'hui,
       demain ne doit pas apparaître pris, seulement le jour même. Serveur :
       claim lié à l'occurrence, reset à l'avance. Client calendrier :
       claim comparé à l'occurrence affichée (occ/dueAt), pas à task.dueAt. */
    const pickupDaily = await req('/api/tasks', {
      method: 'POST', token: adminToken,
      body: { title: 'Recuperer Liroy a l ecole', dueAt: Date.UTC(2027, 2, 8, 14, 15), assigneeIds: [ellaId, yairId], reminderSpecs: [], recurrence: { type: 'daily' } },
    });
    const pickupClaimed = await req('/api/tasks/' + pickupDaily.json.task.id, { method: 'PATCH', token: ellaToken, body: { claim: true } });
    const pickupDone = await req('/api/tasks/' + pickupDaily.json.task.id, { method: 'PATCH', token: ellaToken, body: { done: true } });
    const pickupTomorrowClaim = await req('/api/tasks/' + pickupDaily.json.task.id, { method: 'PATCH', token: yairToken, body: { claim: true } });
    check('récurrente récupérer לירוי : Ella aujourd’hui, demain libre puis Yair peut prendre',
      pickupClaimed.json.task.claim?.userId === ellaId
      && pickupClaimed.json.task.claim?.occurrenceDueAt === pickupDaily.json.task.dueAt
      && pickupDone.json.task.claim === null && pickupDone.json.task.dueAt > pickupDaily.json.task.dueAt
      && pickupTomorrowClaim.status === 200 && pickupTomorrowClaim.json.task.claim?.userId === yairId
      && pickupTomorrowClaim.json.task.claim?.occurrenceDueAt === pickupDone.json.task.dueAt,
      JSON.stringify([pickupClaimed.json.task?.claim, pickupDone.json.task?.claim, pickupTomorrowClaim.json.task?.claim]));
    check('calendrier : claim seulement sur son occurrence, demain pas pris (carte + timeline + jour)',
      appJs.text.includes('task.claim.occurrenceDueAt === dueAt')
      && (appJs.text.match(/task\.claim\.occurrenceDueAt === occ/g) || []).length === 2
      && !appJs.text.includes('task.claim.occurrenceDueAt === task.dueAt')
      && appJs.text.includes('const canClaim = !notificationOnly && multi && !task.done && isCurrentOccurrence'));
    /* יונתן 2026-12-27 18:27-18:28 : reset quotidien à 20:00, pas 08:00.
       Récupérer לירוי dimanche 16:30, Ella מטפל/ת בזה : elle disparaît
       dimanche 20:00 Israël et la tâche passe à mardi, libre. Le reset
       est le premier 20:00 après l'heure de la tâche, donc un claim
       pris avant une tâche du même jour n'est jamais effacé avant. */
    {
      const { recurringClaimResetAt, advanceRecurringTask } = require('./server');
      const sun1630 = Date.UTC(2026, 11, 27, 14, 30); // dimanche 27/12 16:30 Israël
      const sun2000 = Date.UTC(2026, 11, 27, 18, 0); // dimanche 20:00 Israël
      const tue1630 = Date.UTC(2026, 11, 29, 14, 30); // mardi 29/12 16:30 Israël
      check('reset claim 20:00 : dimanche 16:30 -> dimanche 20:00 Israël',
        recurringClaimResetAt(sun1630) === sun2000,
        new Date(recurringClaimResetAt(sun1630)).toISOString());
      check('reset claim 20:00 : tâche 21:00 -> lendemain 20:00, pas effacée avant',
        recurringClaimResetAt(Date.UTC(2026, 11, 27, 19, 0)) === Date.UTC(2026, 11, 28, 18, 0)
        && recurringClaimResetAt(sun2000) === Date.UTC(2026, 11, 28, 18, 0));
      const pickup = {
        dueAt: sun1630, recurrence: { type: 'weekly', days: [0, 2, 3, 4] },
        done: false, claim: { userId: ellaId, occurrenceDueAt: sun1630, at: sun1630 - 3600000 },
        reminderSpecs: ['m15', 'm30', 'at'], reminders: [],
      };
      const beforeReset = advanceRecurringTask(pickup, sun2000 - 60000);
      check('reset claim 20:00 : à 19:59 Ella reste affichée, tâche toujours dimanche',
        beforeReset === false && pickup.dueAt === sun1630 && pickup.claim?.userId === ellaId);
      const atReset = advanceRecurringTask(pickup, sun2000);
      check('reset claim 20:00 : à 20:00 Ella disparaît, tâche mardi libre',
        atReset === true && pickup.dueAt === tue1630 && pickup.claim === null && pickup.done === false,
        JSON.stringify({ dueAt: new Date(pickup.dueAt).toISOString(), claim: pickup.claim }));
    }
    check('tâche à plusieurs : בוצע caché, אני מטפל/ת בזה seul ; solo : בוצע là',
      appJs.text.includes('const showDone = canDone && !(multi && !task.done)')
      && appJs.text.includes('${showDone ? `<button class="action-btn done-btn')
      && appJs.text.includes("claim-btn${claimWide ? ' action-wide' : ''}"));
    /* יונתן 2026-12-27 18:32 : l'appui אני מטפל/ת בזה vaut aussi fait,
       mais pas avant l'heure de la tâche (réserver récupérer לירוי à
       15:00 pour 16:30 ne doit pas marquer fait à 15:00). */
    {
      const { claimCompletesTask } = require('./server');
      const due = Date.UTC(2026, 11, 27, 14, 30);
      check('אני מטפל/ת בזה = fait seulement à/après l’heure, réserve avant',
        claimCompletesTask({ dueAt: due, done: false }, due - 60000) === false
        && claimCompletesTask({ dueAt: due, done: false }, due) === true
        && claimCompletesTask({ dueAt: due, done: true }, due + 60000) === false);
      const pastMulti = await req('/api/tasks', {
        method: 'POST', token: adminToken,
        body: { title: 'Recuperer Liroy passe', dueAt: Date.now() - 3600000, assigneeIds: [yairId, ellaId], reminderSpecs: [] },
      });
      const pastClaimed = await req('/api/tasks/' + pastMulti.json.task.id, { method: 'PATCH', token: ellaToken, body: { claim: true } });
      await sleep(400);
      const pastDiag = (await req('/api/users', { token: adminToken })).json.users;
      const papaDonePush = pastDiag.find((u) => u.name === 'Papa')?.lastPush;
      check('אני מטפל/ת בזה après l’heure : tâche faite par Ella, une notification fait aux admins',
        pastClaimed.status === 200 && pastClaimed.json.task.done === true
        && pastClaimed.json.task.doneBy === ellaId && pastClaimed.json.task.claim?.userId === ellaId
        && pastClaimed.json.completedOccurrenceDueAt === pastMulti.json.task.dueAt
        && papaDonePush?.context === 'tache-faite' && /fait par Ella/.test(papaDonePush?.payloadBody || ''),
        JSON.stringify([pastClaimed.json.task, papaDonePush]));
    }
    {
      const autoDue = Date.now() - 3600000;
      const autoTask = await req('/api/tasks', {
        method: 'POST', token: adminToken,
        body: { title: 'Recuperer Liroy automation', dueAt: autoDue,
          assigneeIds: [yairId, ellaId], reminderSpecs: [], recurrence: { type: 'daily' } },
      });
      const autoHeaders = { 'x-homeflow-automation-key': 'test-automation-key' };
      const autoBody = { child: 'ella', dueAt: autoTask.json.task.dueAt, titleIncludes: ['Liroy'] };
      const autoDone = await req('/api/automation/tasks/complete', { method: 'POST', headers: autoHeaders, body: autoBody });
      await sleep(300);
      const autoDiag = (await req('/api/users', { token: adminToken })).json.users;
      const autoPushAt = autoDiag.find((u) => u.name === 'Papa')?.lastPush?.at;
      const autoAgain = await req('/api/automation/tasks/complete', { method: 'POST', headers: autoHeaders, body: autoBody });
      await sleep(300);
      const autoDiag2 = (await req('/api/users', { token: adminToken })).json.users;
      check('automation completion : occurrence Ella faite, recurrente avancee, admins notifies une fois',
        autoDone.status === 200 && autoDone.json.status === 'completed'
        && autoDone.json.completedOccurrenceDueAt === autoTask.json.task.dueAt
        && autoDone.json.nextDueAt > autoTask.json.task.dueAt
        && autoAgain.json.status === 'already-completed'
        && autoDiag2.find((u) => u.name === 'Papa')?.lastPush?.at === autoPushAt,
        JSON.stringify([autoDone.json, autoAgain.json]));
      const autoDenied = await req('/api/automation/tasks/complete', { method: 'POST', body: autoBody });
      check('automation completion : cle requise', autoDenied.status === 401);
    }
    {
      const autoHeaders = { 'x-homeflow-automation-key': 'test-automation-key' };
      const dictatedDue = Date.now() + 2 * 86400000;
      const dictatedBody = {
        titleFr: 'Match de basket Hapoel Tel Aviv - Ironi Ramat Gan - billets a confirmer',
        titleHe: 'משחק כדורסל הפועל תל אביב נגד עירוני רמת גן — הכרטיסים עדיין לא מאושרים',
        dueAt: dictatedDue, assignees: ['ella'], reminderSpecs: ['h3', 'exact'],
        sourceKey: 'test-dictated-basket-2027-01-03',
      };
      const before = await req('/api/automation/tasks?sourceKey=' + encodeURIComponent(dictatedBody.sourceKey),
        { headers: autoHeaders });
      const created = await req('/api/automation/tasks',
        { method: 'POST', headers: autoHeaders, body: dictatedBody });
      const duplicate = await req('/api/automation/tasks',
        { method: 'POST', headers: autoHeaders, body: dictatedBody });
      const readBack = await req('/api/automation/tasks?sourceKey=' + encodeURIComponent(dictatedBody.sourceKey),
        { headers: autoHeaders });
      const denied = await req('/api/automation/tasks?sourceKey=' + encodeURIComponent(dictatedBody.sourceKey));
      check('automation tache dictee : creation idempotente, relecture live, cle requise',
        before.status === 200 && before.json.tasks.length === 0
        && created.status === 201 && created.json.status === 'created' && created.json.pushed === 0
        && duplicate.status === 200 && duplicate.json.status === 'duplicate'
        && duplicate.json.task.id === created.json.task.id
        && readBack.status === 200 && readBack.json.tasks.length === 1
        && readBack.json.tasks[0].id === created.json.task.id
        && denied.status === 401,
        JSON.stringify([before.json, created.json, duplicate.json, readBack.json]));
      check('automation tache dictee : destinataire exact, rappels 3h avant + heure meme, aucun envoi immediat',
        created.json.task.assignees.length === 1
        && created.json.task.assignees[0].nameFr === 'Ella'
        && created.json.task.reminderSpecs.join(',') === 'h3,exact'
        && created.json.task.reminders.map((r) => r.kind + '@' + r.at).join(',')
          === 'h3@' + (dictatedDue - 3 * 3600000) + ',exact@' + dictatedDue
        && created.json.task.reminders.every((r) => r.sent === false && r.attempts === 0)
        && created.json.task.titleFr.includes('billets a confirmer')
        && created.json.task.titleHe.includes('הכרטיסים עדיין לא מאושרים'),
        JSON.stringify(created.json.task));
      check('app.js : rappel 3h avant FR/HE affiche et selectionnable',
        appJs.text.includes("reminderH3: '3h avant'")
        && appJs.text.includes("reminderH3: '3 שעות לפני'")
        && appJs.text.includes("['h3', 'checkH3']"));
      const searched = await req('/api/automation/tasks?titleContains='
        + encodeURIComponent('Hapoel Tel Aviv')
        + '&dueFrom=' + (dictatedDue - 3600000) + '&dueTo=' + (dictatedDue + 3600000),
        { headers: autoHeaders });
      const deleteDenied = await req('/api/automation/tasks/' + created.json.task.id,
        { method: 'DELETE', body: { dueAt: dictatedDue, titleContains: 'Hapoel Tel Aviv' } });
      const deleteMismatch = await req('/api/automation/tasks/' + created.json.task.id,
        { method: 'DELETE', headers: autoHeaders,
          body: { dueAt: dictatedDue + 3600000, titleContains: 'Hapoel Tel Aviv' } });
      const deleted = await req('/api/automation/tasks/' + created.json.task.id,
        { method: 'DELETE', headers: autoHeaders,
          body: { dueAt: dictatedDue, titleContains: 'Hapoel Tel Aviv' } });
      const afterDelete = await req('/api/automation/tasks?sourceKey='
        + encodeURIComponent(dictatedBody.sourceKey), { headers: autoHeaders });
      const deleteAgain = await req('/api/automation/tasks/' + created.json.task.id,
        { method: 'DELETE', headers: autoHeaders,
          body: { dueAt: dictatedDue, titleContains: 'Hapoel Tel Aviv' } });
      check('automation suppression tache dictee : recherche, cle requise, mismatch refuse, suppression idempotente sans push',
        searched.status === 200 && searched.json.tasks.length === 1
        && searched.json.tasks[0].id === created.json.task.id
        && deleteDenied.status === 401
        && deleteMismatch.status === 409
        && deleted.status === 200 && deleted.json.status === 'deleted'
        && deleted.json.pushed === 0 && deleted.json.remaining === 0
        && deleted.json.deleted.id === created.json.task.id
        && afterDelete.status === 200 && afterDelete.json.tasks.length === 0
        && deleteAgain.status === 200 && deleteAgain.json.status === 'already-absent'
        && deleteAgain.json.pushed === 0,
        JSON.stringify([searched.json, deleteDenied.json, deleteMismatch.json,
          deleted.json, afterDelete.json, deleteAgain.json]));
    }
    {
      const locDue = Date.now() + 3 * 86400000;
      const noLoc = await req('/api/tasks', { method: 'POST', token: adminToken,
        body: { title: 'Sans adresse test', dueAt: locDue, assigneeIds: [ellaId], reminderSpecs: [] } });
      const withLoc = await req('/api/tasks', { method: 'POST', token: adminToken,
        body: { title: 'Avec adresse test', dueAt: locDue, assigneeIds: [ellaId], reminderSpecs: ['h3', 'exact'],
          recurrence: { type: 'weekly', days: [new Date(locDue).getDay()] },
          location: { name: 'היכל קבוצת שלמה / הדרייבאן', address: 'רחוב אייזיק רמבה 7, תל אביב-יפו', lat: 32.10916667, lng: 34.81083333 } } });
      const remindersBefore = JSON.stringify(withLoc.json.task.reminders);
      const locOnly = await req('/api/tasks/' + withLoc.json.task.id, { method: 'PATCH', token: adminToken,
        body: { location: { address: 'רחוב אייזיק רמבה 7, תל אביב-יפו' } } });
      const cleared = await req('/api/tasks/' + withLoc.json.task.id, { method: 'PATCH', token: adminToken,
        body: { location: null } });
      const invalidCoords = await req('/api/tasks', { method: 'POST', token: adminToken,
        body: { title: 'Coordonnees invalides test', dueAt: locDue, assigneeIds: [ellaId], reminderSpecs: [],
          location: { address: 'Tel Aviv', lat: 999, lng: 999 } } });
      check('adresse tache : vide=null, remplie stockee, edition adresse seule sans toucher rappels, effacement, coords invalides ignorees',
        noLoc.json.task.location === null
        && withLoc.json.task.location.name.includes('הדרייבאן')
        && withLoc.json.task.location.lat === 32.10916667
        && locOnly.json.task.location.address.includes('אייזיק רמבה')
        && JSON.stringify(locOnly.json.task.reminders) === remindersBefore
        && locOnly.json.pushed === 0
        && cleared.json.task.location === null
        && invalidCoords.json.task.location.lat === null
        && invalidCoords.json.task.location.address === 'Tel Aviv',
        JSON.stringify([noLoc.json.task, withLoc.json.task, locOnly.json, cleared.json, invalidCoords.json.task]));
      const autoHeaders = { 'x-homeflow-automation-key': 'test-automation-key' };
      const autoLocBody = {
        titleFr: 'Automation adresse test', titleHe: 'בדיקת כתובת',
        dueAt: locDue + 3600000, assignees: ['ella'], reminderSpecs: ['h3', 'exact'],
        sourceKey: 'test-automation-location-192',
      };
      const autoCreated = await req('/api/automation/tasks', { method: 'POST', headers: autoHeaders, body: autoLocBody });
      const autoUpdated = await req('/api/automation/tasks', { method: 'POST', headers: autoHeaders,
        body: { ...autoLocBody, location: { name: 'היכל קבוצת שלמה / הדרייבאן',
          address: 'רחוב אייזיק רמבה 7, תל אביב-יפו', lat: 32.10916667, lng: 34.81083333 } } });
      const autoAgain = await req('/api/automation/tasks/' + autoCreated.json.task.id + '/location',
        { method: 'PATCH', headers: autoHeaders,
          body: { location: { name: 'היכל קבוצת שלמה / הדרייבאן',
            address: 'רחוב אייזיק רמבה 7, תל אביב-יפו', lat: 32.10916667, lng: 34.81083333 } } });
      const autoRead = await req('/api/automation/tasks?sourceKey=test-automation-location-192', { headers: autoHeaders });
      check('automation adresse : doublon met a jour adresse seule, idempotent, aucun doublon ni push',
        autoCreated.status === 201 && autoCreated.json.task.location === null
        && autoUpdated.status === 200 && autoUpdated.json.status === 'duplicate-updated'
        && autoUpdated.json.task.id === autoCreated.json.task.id
        && autoUpdated.json.task.location.lat === 32.10916667
        && JSON.stringify(autoUpdated.json.task.reminders) === JSON.stringify(autoCreated.json.task.reminders)
        && autoAgain.json.status === 'duplicate' && autoAgain.json.pushed === 0
        && autoRead.json.tasks.length === 1,
        JSON.stringify([autoCreated.json, autoUpdated.json, autoAgain.json, autoRead.json]));
      const stylesLoc = await req('/styles.css');
      check('app.js adresse : champ optionnel FR/HE, Waze parents, Moovit enfants dont Liroy, calendrier, recurrence sans chevauchement, clair/sombre',
        appJs.text.includes("taskAddress: 'Adresse / lieu'")
        && appJs.text.includes("taskAddress: 'כתובת / מקום'")
        && appJs.text.includes('id="t-address"')
        && appJs.text.includes('function taskNavHtml(task)')
        && appJs.text.includes('isLocationParentUser(me)')
        && appJs.text.includes('https://waze.com/ul?ll=')
        && appJs.text.includes('https://waze.com/ul?q=')
        && appJs.text.includes('moovit://directions?dest_lat=')
        && appJs.text.includes('moovit://directions?dest_name=')
        && (appJs.text.match(/taskNavHtml\(task\)/g) || []).length >= 4
        && appJs.text.includes('has-task-nav') && appJs.text.includes('has-recur')
        && stylesLoc.text.includes('.task-nav-icon{width:34px;height:34px')
        && stylesLoc.text.includes('.task-nav-icon img.loc-app-icon{width:26px;height:26px')
        && stylesLoc.text.includes('.task.has-task-nav.has-recur .title{padding-inline-end:76px}')
        && stylesLoc.text.includes('html[data-theme="dark"] .task-nav-icon'));
    }
    {
      const autoHeaders = { 'x-homeflow-automation-key': 'test-automation-key' };
      const examBody = { items: [{
        child: 'ella', type: 'homework', subject: 'Anglais — présentation à rendre',
        subjectFr: 'Anglais — présentation à rendre', subjectHe: 'אנגלית — מצגת להגשה',
        subjectKey: 'anglais', date: '2027-01-06', time: '08:00',
        reminderSpecs: ['d2', 'veille'], sourceKey: 'test-ella-english-presentation-2027-01-06',
      }] };
      const before = await req('/api/automation/exams?child=ella&type=homework&date=2027-01-06',
        { headers: autoHeaders });
      const created = await req('/api/automation/exams',
        { method: 'POST', headers: autoHeaders, body: examBody });
      const duplicate = await req('/api/automation/exams',
        { method: 'POST', headers: autoHeaders, body: examBody });
      const readBack = await req('/api/automation/exams?child=ella&type=homework&date=2027-01-06',
        { headers: autoHeaders });
      const denied = await req('/api/automation/exams?child=ella&type=homework&date=2027-01-06');
      const exam = readBack.json.exams?.[0] || {};
      check('automation ecole : titres FR/HE exacts, creation idempotente, relecture live, cle requise',
        before.status === 200 && before.json.exams.length === 0
        && created.status === 200 && created.json.pushed === 0
        && created.json.created.length === 1 && created.json.skipped.length === 0
        && duplicate.status === 200 && duplicate.json.created.length === 0
        && duplicate.json.skipped.length === 1 && duplicate.json.skipped[0].updated === false
        && duplicate.json.skipped[0].id === created.json.created[0].id
        && readBack.status === 200 && readBack.json.exams.length === 1
        && exam.id === created.json.created[0].id
        && exam.subjectFr === 'Anglais — présentation à rendre'
        && exam.subjectHe === 'אנגלית — מצגת להגשה'
        && exam.child.nameFr === 'Ella' && denied.status === 401,
        JSON.stringify([before.json, created.json, duplicate.json, readBack.json]));
      check('automation ecole : 6 janv. 08:00 Jerusalem, rappels 4 et 5 janv. 20:00 non envoyes',
        exam.date === '2027-01-06' && exam.time === '08:00'
        && exam.dueAtIso === '2027-01-06T06:00:00.000Z'
        && exam.reminderSpecs.join(',') === 'd2,veille'
        && exam.reminders.map((r) => r.kind + '@' + r.atIso).join(',')
          === 'exam-d2@2027-01-04T18:00:00.000Z,exam-d1@2027-01-05T18:00:00.000Z'
        && exam.reminders.every((r) => r.sent === false && r.attempts === 0)
        && readBack.json.meta.sessions >= 0 && readBack.json.meta.pushSubscriptions >= 0,
        JSON.stringify(exam));
      await req('/api/exams/' + exam.id, { method: 'DELETE', token: adminToken });
    }
    check('app.js : bouton je m’en occupe + calendrier, sans dictée vocale',
      (appJs.text.match(/claimBtn:/g) || []).length === 2
      && (appJs.text.match(/tabCalendar:/g) || []).length === 2
      && appJs.text.includes('data-tab="calendrier"') && appJs.text.includes('renderCalendar')
      && !appJs.text.includes('voice-full-btn') && !appJs.text.includes('SpeechRecognition')
      && !appJs.text.includes('mic-btn') && !appJs.text.includes('parseVoiceTask'));
    check('app.js : calendrier Mois/Semaine/Liste FR/HE, sans message notification création',
      (appJs.text.match(/calViewMonth:/g) || []).length === 2
      && (appJs.text.match(/calViewWeek:/g) || []).length === 2
      && (appJs.text.match(/calViewList:/g) || []).length === 2
      && appJs.text.includes('data-cal-view') && appJs.text.includes('data-cal-day')
      && appJs.text.includes('occurrencesInRange')
      && !appJs.text.includes('addTaskNote')
      && !appJs.text.includes('Aucune notification à la création'));
    check('app.js : calendrier lisible points bleu tâche orange contrôle vert anniversaire, courses hors agenda FR/HE',
      (appJs.text.match(/calLegendTask:/g) || []).length === 2
      && (appJs.text.match(/calLegendExam:/g) || []).length === 2
      && (appJs.text.match(/calLegendBirthday:/g) || []).length === 2
      && appJs.text.includes('calDotsHtml') && appJs.text.includes('calEssentialHtml')
      && appJs.text.includes('cal-dot task') && appJs.text.includes('cal-dot exam')
      && appJs.text.includes('cal-dot birthday')
      && !appJs.text.includes('calLegendShop') && !appJs.text.includes('calShopCount')
      && !appJs.text.includes('cal-dot shop') && !appJs.text.includes('cal-timeline-row shop')
      && appJs.text.includes('tabShopping'));
    check('app.js : calendrier proposition A semaine d’abord, timeline, bandeau contrôle demain FR/HE',
      (appJs.text.match(/calExamTomorrow:/g) || []).length === 2
      && (appJs.text.match(/calHomeworkTomorrow:/g) || []).length === 2
      && appJs.text.includes('calWeekStripHtml') && appJs.text.includes('data-cal-week-day')
      && appJs.text.includes('calTimelineHtml') && appJs.text.includes('cal-timeline-bar')
      && appJs.text.includes('calExamTomorrowBannerHtml') && appJs.text.includes('cal-exam-banner')
      && appJs.text.includes("let calView = 'week'"));

    /* --- Liste de courses : tout le monde ajoute, magasins séparés,
       rayons dans l'ordre de יונתן, coche acheté, droits --- */
    const ellaShopLogin = await req("/api/login", { method: "POST", body: { username: "ella", password: "secret3" } });
    const ellaShopToken = ellaShopLogin.json.token;
    const shop1 = await req('/api/shopping', { method: 'POST', token: ellaShopToken, body: { name: 'Lait', quantity: '4', store: 'rami' } });
    check('courses : Ella (normal) peut ajouter, lait = rayon dairy (dernier)',
      shop1.status === 201 && shop1.json.item.category === 'dairy' && shop1.json.item.store === 'rami'
      && shop1.json.item.addedBy === ellaId, JSON.stringify(shop1.json.item));
    const usersAfterShop = await req('/api/users', { token: adminToken });
    const adminDiag = usersAfterShop.json.users.find((u) => u.id === admin.json.user.id);
    check('courses : ajout par Ella notifie les admins (push courses-ajout)',
      adminDiag?.lastPush?.context === 'courses-ajout'
      && /Ella/.test(adminDiag.lastPush.payloadBody || '')
      && /Rami Levy/.test(adminDiag.lastPush.payloadBody || ''),
      JSON.stringify(adminDiag?.lastPush));
    const { lastFridayMidnightJerusalem } = require('./server');
    check('courses : vendredi 00:00 Asia/Jerusalem hiver (UTC+2) et été DST (UTC+3)',
      new Date(lastFridayMidnightJerusalem(Date.UTC(2026, 11, 26, 12, 0))).toISOString() === '2026-12-24T22:00:00.000Z'
      && new Date(lastFridayMidnightJerusalem(Date.UTC(2026, 6, 4, 12, 0))).toISOString() === '2026-07-02T21:00:00.000Z'
      && new Date(lastFridayMidnightJerusalem(Date.UTC(2026, 11, 24, 22, 0))).toISOString() === '2026-12-24T22:00:00.000Z');
    const shop2 = await req('/api/shopping', { method: 'POST', token: adminToken, body: { name: 'Coca', store: 'rami' } });
    check('courses : coca = boissons (premier rayon)', shop2.status === 201 && shop2.json.item.category === 'drinks');
    const shop3 = await req('/api/shopping', { method: 'POST', token: yairToken, body: { name: 'חלב', store: 'carrefour' } });
    check('courses : חלב en hébreu = dairy, magasin Carrefour séparé',
      shop3.status === 201 && shop3.json.item.category === 'dairy' && shop3.json.item.store === 'carrefour');
    const shopList = await req('/api/shopping', { token: adminToken });
    check('courses : tri magasin puis rayon (Carrefour avant Rami, boissons avant lait)',
      shopList.json.items.length === 3 && shopList.json.items[0].store === 'carrefour'
      && shopList.json.items[1].category === 'drinks' && shopList.json.items[2].category === 'dairy',
      shopList.json.items.map((i) => i.store + '/' + i.category).join(','));
    const shopBought = await req('/api/shopping/' + shop2.json.item.id, { method: 'PATCH', token: adminToken, body: { bought: true } });
    check('courses : cocher acheté (qui/quand)', shopBought.status === 200 && shopBought.json.item.bought === true
      && !!shopBought.json.item.boughtBy && !!shopBought.json.item.boughtAt);
    const shopUnbought = await req('/api/shopping/' + shop2.json.item.id, { method: 'PATCH', token: adminToken, body: { bought: false } });
    check('courses : décocher', shopUnbought.status === 200 && shopUnbought.json.item.bought === false && shopUnbought.json.item.boughtBy === null);
    await req('/api/shopping/' + shop2.json.item.id, { method: 'PATCH', token: adminToken, body: { bought: true } });
    const qtyEditByOther = await req('/api/shopping/' + shop1.json.item.id, { method: 'PATCH', token: yairToken, body: { quantity: '2' } });
    check('courses quantité : autre membre de la famille peut modifier la quantité (produit inchangé)',
      qtyEditByOther.status === 200 && qtyEditByOther.json.item.quantity === '2'
      && qtyEditByOther.json.item.names.fr === 'Lait', JSON.stringify(qtyEditByOther.json.item));
    const qtyEditHe = await req('/api/shopping/' + shop1.json.item.id, { method: 'PATCH', token: ellaShopToken, body: { quantity: '3' } });
    const qtySeenFr = await req('/api/shopping', { token: adminToken });
    check('courses quantité : nombre seul relu pareil en français et en hébreu',
      qtyEditHe.status === 200 && qtySeenFr.json.items.find((i) => i.id === shop1.json.item.id)?.quantity === '3',
      JSON.stringify(qtySeenFr.json.items.find((i) => i.id === shop1.json.item.id)));
    for (const badQty of ['', '0', '101', '2 paquets', '1.5']) {
      const bad = await req('/api/shopping/' + shop1.json.item.id, { method: 'PATCH', token: adminToken, body: { quantity: badQty } });
      check('courses quantité : refusée si pas nombre 1-100 (' + JSON.stringify(badQty) + ')', bad.status === 400);
    }
    const qtyAfterBad = await req('/api/shopping', { token: adminToken });
    check('courses quantité : inchangée après refus',
      qtyAfterBad.json.items.find((i) => i.id === shop1.json.item.id)?.quantity === '3');
    const badAddQty = await req('/api/shopping', { method: 'POST', token: adminToken, body: { name: 'Test quantité', quantity: '2 paquets', store: 'other' } });
    check('courses quantité : ajout avec paquet refusé', badAddQty.status === 400);
    /* Libellé court sans parenthèse (יונתן, 2026-12-29) : la règle
       nombre 1-100 reste, seul « (1 à 100) » disparaît du champ. */
    check('courses quantité : libellé sans parenthèse FR/HE, validation 1-100 gardée',
      appJs.text.includes("shopQty: 'Quantité',")
      && appJs.text.includes("shopQty: 'כמות',")
      && !appJs.text.includes('Quantité (1 à 100)')
      && !appJs.text.includes('כמות (1 עד 100)')
      && appJs.text.includes('min="1" max="100"'));
    const clearByNormal = await req('/api/shopping/clear-checked', { method: 'POST', token: ellaShopToken, body: {} });
    check('courses : vider les achetés réservé admin', clearByNormal.status === 403);
    const delShopByOther = await req('/api/shopping/' + shop1.json.item.id, { method: 'DELETE', token: yairToken });
    check('courses : autre membre ne peut pas supprimer l’article d’Ella', delShopByOther.status === 403);
    const clearByAdmin = await req('/api/shopping/clear-checked', { method: 'POST', token: adminToken, body: {} });
    check('courses : admin vide les achetés', clearByAdmin.status === 200 && clearByAdmin.json.removed === 1);
    const delShopOwn = await req('/api/shopping/' + shop1.json.item.id, { method: 'DELETE', token: ellaShopToken });
    check('courses : celle qui a ajouté peut supprimer', delShopOwn.status === 200);
    /* Nouvel ordre Rami Levy (יונתן, 2026-12-27 17:17) : fruits/
       légumes, pain, conserves/sauces, sec, congelé, viande/
       charcuterie, fromage/lait/yaourts, œufs tout à la fin.
       Carrefour garde l'ancien ordre (boissons d'abord). */
    const { PRODUCT_CATALOG: RAMI_CATALOG, ramiCategoryForCatalogEntry, ramiCategoryForItem, RAMI_CATEGORIES } = require('./server');
    const catalogCats = RAMI_CATALOG.map((e) => ramiCategoryForCatalogEntry(e));
    check('courses Rami : les 500 produits du catalogue sont classés dans un rayon Rami',
      RAMI_CATALOG.length === 500 && catalogCats.every((c) => RAMI_CATEGORIES.includes(c)),
      JSON.stringify(catalogCats.reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {})));
    check('courses Rami : classement FR/HE (sauce tomate, huile, gâteau, glace, œufs...)',
      ramiCategoryForItem({ name: 'sauce tomate' }) === 'canned'
      && ramiCategoryForItem({ name: 'רוטב עגבניות' }) === 'canned'
      && ramiCategoryForItem({ name: "huile d'olive" }) === 'dry'
      && ramiCategoryForItem({ name: 'gâteau' }) === 'dry'
      && ramiCategoryForItem({ name: 'glace' }) === 'frozen'
      && ramiCategoryForItem({ name: 'ביצים' }) === 'eggs'
      && ramiCategoryForItem({ name: 'thon' }) === 'canned'
      && ramiCategoryForItem({ name: 'lait démaquillant' }) === 'household');
    check('app.js : ordre Rami Levy exact + libellés rayons FR/HE',
      appJs.text.includes("RAMI_SHOP_CATS = ['produce', 'bread', 'canned', 'dry', 'drinks', 'snacks', 'household', 'other', 'frozen', 'meat', 'dairy', 'eggs']")
      && appJs.text.includes("catCanned: 'Conserves et sauces'") && appJs.text.includes("catCanned: 'שימורים ורטבים'")
      && appJs.text.includes("catEggs: 'Œufs'") && appJs.text.includes("catEggs: 'ביצים'")
      && appJs.text.includes('shopCatsForStore(store)') && appJs.text.includes('shopItemCategory(i)'));
    const ramiNames = ['œufs', 'lait', 'poulet', 'frites surgelées', 'couscous', 'ketchup', 'pain', 'tomate', 'coca'];
    const ramiIds = [];
    for (const name of ramiNames) {
      const r = await req('/api/shopping', { method: 'POST', token: adminToken, body: { name, store: 'rami' } });
      ramiIds.push(r.json.item.id);
    }
    const ramiList = await req('/api/shopping', { token: adminToken });
    const ramiOrder = ramiList.json.items.filter((i) => i.store === 'rami').map((i) => i.ramiCategory);
    check('courses Rami : tri fruits/légumes -> pain -> conserves -> sec -> boissons -> congelé -> viande -> lait -> œufs',
      JSON.stringify(ramiOrder) === JSON.stringify(['produce', 'bread', 'canned', 'dry', 'drinks', 'frozen', 'meat', 'dairy', 'eggs']),
      ramiOrder.join(','));
    for (const id of ramiIds) await req('/api/shopping/' + id, { method: 'DELETE', token: adminToken });
    const carIds = [];
    for (const name of ['tomate', 'coca']) {
      const r = await req('/api/shopping', { method: 'POST', token: adminToken, body: { name, store: 'carrefour' } });
      carIds.push(r.json.item.id);
    }
    const carList = await req('/api/shopping', { token: adminToken });
    const carOrder = carList.json.items.filter((i) => i.store === 'carrefour').map((i) => i.category);
    check('courses Carrefour : ancien ordre inchangé (boissons, fruits/légumes, lait)',
      JSON.stringify(carOrder) === JSON.stringify(['drinks', 'produce', 'dairy']), carOrder.join(','));
    for (const id of carIds) await req('/api/shopping/' + id, { method: 'DELETE', token: adminToken });
    /* Quantités traduites FR <-> HE (יונתן, 2026-12-26 23:38) :
       « 1 boite » ne doit jamais s'afficher en français en hébreu. */
    const { translateShoppingQuantity, normalizeShoppingQuantity, backfillShoppingQuantities } = require('./server');
    const legacyQty = { shopping: [{ quantity: '1 boite' }, { quantity: '2 חבילות' }, { quantity: '250' }, { quantity: '' }] };
    check('courses quantité : anciennes unités converties en nombre 1-100',
      backfillShoppingQuantities(legacyQty) === 3
      && legacyQty.shopping.map((i) => i.quantity).join(',') === '1,2,100,'
      && normalizeShoppingQuantity('100') === '100' && normalizeShoppingQuantity('101') === null
      && normalizeShoppingQuantity('2 paquets') === null);
    check('courses quantités : unités traduites FR->HE singulier/pluriel/kg',
      translateShoppingQuantity('1 boite', 'he') === '1 קופסה'
      && translateShoppingQuantity('4 boîtes', 'he') === '4 קופסאות'
      && translateShoppingQuantity('une boîte', 'he') === 'קופסה אחת'
      && translateShoppingQuantity('2 paquets', 'he') === '2 חבילות'
      && translateShoppingQuantity('1 kg', 'he') === '1 קילו'
      && translateShoppingQuantity('1kg', 'he') === '1 קילו'
      && translateShoppingQuantity('500 g', 'he') === '500 גרם'
      && translateShoppingQuantity('4 litres', 'he') === '4 ליטר');
    check('courses quantités : unités traduites HE->FR singulier/pluriel/kg',
      translateShoppingQuantity('1 קופסה', 'fr') === '1 boîte'
      && translateShoppingQuantity('4 קופסאות', 'fr') === '4 boîtes'
      && translateShoppingQuantity('קופסה אחת', 'fr') === '1 boîte'
      && translateShoppingQuantity('2 חבילות', 'fr') === '2 paquets'
      && translateShoppingQuantity('1 קילו', 'fr') === '1 kg'
      && translateShoppingQuantity('500 גרם', 'fr') === '500 g'
      && translateShoppingQuantity('2 ליטר', 'fr') === '2 litres');
    const appJsLogos = require('fs').readFileSync(require('path').join(__dirname, 'public', 'app.js'), 'utf8');
    check('courses : petits logos Carrefour et Rami Levy dans les sections',
      appJsLogos.includes('SHOP_STORE_LOGOS') && appJsLogos.includes('Carrefour_Groupe.svg')
      && appJsLogos.includes('RAMILEVI.png') && appJsLogos.includes('shop-store-logo'));
    const qtyShop = await req('/api/shopping', { method: 'POST', token: adminToken,
      body: { name: 'couscous', quantity: '1', store: 'carrefour' } });
    const qtyListHe = await req('/api/shopping', { token: yairToken });
    const qtySeenHe = qtyListHe.json.items.find((i) => i.id === qtyShop.json.item.id);
    check('courses quantités : nombre seul, vu pareil en hébreu, sans unité',
      qtyShop.json.item.quantity === '1' && qtySeenHe?.quantity === '1' && qtySeenHe?.quantityOriginal === '1',
      JSON.stringify(qtySeenHe));
    await req('/api/shopping/' + qtyShop.json.item.id, { method: 'DELETE', token: adminToken });
    /* Photos produits petites vignettes : dictionnaire connu, URL seule
       en base (jamais data:), repli sans photo si inconnu. */
    const photoCases = [
      ['בננה', ellaShopToken], ['תותים', ellaShopToken], ['לחם המבורגר', yairToken],
      ['מילקי בטעמים שונים', ellaShopToken], ['קוטג׳', ellaShopToken],
      ['couscous', adminToken], ['קוסקוס', ellaShopToken],
      ['lait', adminToken], ['חלב', ellaShopToken],
    ];
    const photoItems = [];
    for (const [name, token] of photoCases) {
      const r = await req('/api/shopping', { method: 'POST', token, body: { name, store: 'rami' } });
      photoItems.push(r.json.item);
    }
    check('courses photos : produits actuels + couscous FR/HE ont une vignette URL https, pas d’image en base',
      photoItems.every((i) => i && /^https:\/\//.test(i.imageUrl || '') && !/^data:/.test(i.imageUrl)),
      photoItems.map((i) => i?.name + '=' + i?.imageUrl).join(' | '));
    const unknownPhoto = await req('/api/shopping', { method: 'POST', token: ellaShopToken,
      body: { name: 'Produit inconnu xyzqq', store: 'other' } });
    check('courses photos : produit inconnu = repli sans photo, ajout quand même réussi',
      unknownPhoto.status === 201 && !unknownPhoto.json.item.imageUrl);
    const { dictionaryProductPhoto, backfillShoppingPhotos, validProductImageUrl, productSearchQueries, PRODUCT_CATALOG, catalogProduct } = require('./server');
    const legacy = { shopping: [{ name: 'בננה', names: { fr: 'Banane', he: 'בננה' } },
      { name: 'couscous', names: { fr: 'couscous', he: 'קוסקוס' }, imageUrl: null },
      { name: 'xyzqq', imageUrl: 'data:image/png;base64,AAAA' }] };
    check('courses photos : backfill anciens articles + data: rejeté',
      backfillShoppingPhotos(legacy) === 2 && /^https:/.test(legacy.shopping[0].imageUrl)
      && legacy.shopping[1].imageUrl.includes('7290002040064') && !legacy.shopping[1].imageUrl.includes('cafe-pascal')
      && legacy.shopping[2].imageUrl === null && validProductImageUrl('data:image/png;base64,AAAA') === null
      && !!dictionaryProductPhoto({ name: 'Milky différentes saveurs' })
      && dictionaryProductPhoto({ name: 'תותים' }).includes('Three_Strawberries_on_White')
      && dictionaryProductPhoto({ name: 'לחם המבורגר' }).includes('7290017947921')
      && !dictionaryProductPhoto({ name: 'תותים' }).includes('Strawberries.jpg/1280px')
      && dictionaryProductPhoto({ name: 'couscous' }) === dictionaryProductPhoto({ name: 'קוסקוס' })
      && productSearchQueries({ name: 'couscous', names: { fr: 'couscous', he: 'קוסקוס' } })[0] === 'קוסקוס'
      && productSearchQueries({ name: 'קינואה' }).includes('quinoa'));
    /* Lait (יונתן 2026-12-27 17:03) : pas dans le garanti avant, photos
       OFF israéliennes plein cadre 0 % blanc rejetées. Packshot blanc
       garanti FR/HE, backfill ancien article, pas de faux positifs. */
    const legacyMilk = { shopping: [{ name: 'lait', names: { fr: 'Lait', he: 'חלב' }, imageUrl: null },
      { name: 'חלב', names: { fr: 'Lait', he: 'חלב' }, imageUrl: null }] };
    check('courses lait/חלב : photo garantie fond blanc + backfill, chocolat au lait/démaquillant exclus',
      dictionaryProductPhoto({ name: 'lait' }) === dictionaryProductPhoto({ name: 'חלב' })
      && dictionaryProductPhoto({ name: 'lait' }).includes('7290004131074')
      && backfillShoppingPhotos(legacyMilk) === 2
      && legacyMilk.shopping.every((i) => i.imageUrl.includes('7290004131074'))
      && dictionaryProductPhoto({ name: 'chocolat au lait' }) !== dictionaryProductPhoto({ name: 'lait' })
      && dictionaryProductPhoto({ name: 'lait démaquillant' }) !== dictionaryProductPhoto({ name: 'lait' })
      && dictionaryProductPhoto({ name: 'lait de soja' }) !== dictionaryProductPhoto({ name: 'lait' }));
    check('courses basiques : photos garanties fond blanc FR=HE, pas de faux match générique',
      [['lait', 'חלב'], ['œufs', 'ביצים'], ['pain', 'לחם'], ['fromage', 'גבינה'],
        ['yaourt', 'יוגורט'], ['beurre', 'חמאה'], ['tomate', 'עגבניה'], ['concombre', 'מלפפון'],
        ['pâtes', 'פסטה'], ['riz', 'אורז'], ['thon', 'טונה'], ['eau', 'מים'],
        ['café', 'קפה'], ['sucre', 'סוכר'], ['huile', 'שמן'], ['miel', 'דבש'], ['sel', 'מלח']]
        .every(([fr, he]) => /^https:/.test(dictionaryProductPhoto({ name: fr }) || '')
          && dictionaryProductPhoto({ name: fr }) === dictionaryProductPhoto({ name: he }))
      && dictionaryProductPhoto({ name: 'beurre de cacahuète' }) !== dictionaryProductPhoto({ name: 'beurre' })
      && dictionaryProductPhoto({ name: 'tomate cerise' }) !== dictionaryProductPhoto({ name: 'tomate' })
      && dictionaryProductPhoto({ name: 'pain hamburger' }) !== dictionaryProductPhoto({ name: 'pain' }));
    /* Fond blanc TOUJOURS (יונתן, 2026-12-26 23:46) : ketchup fond
       rivière rejeté, packshot fond blanc accepté, vérification
       pixel par pixel des bords/coins sur JPEG synthétiques. */
    const { isWhiteBackgroundPhotoBuffer } = require('./server');
    const jpegEncode = require('jpeg-js').encode;
    const synthJpeg = (bg, fg) => {
      const w = 120; const h = 120; const data = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = (x > 40 && x < 80 && y > 20 && y < 100) ? fg : bg;
        const i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
      }
      return jpegEncode({ data, width: w, height: h }, 90).data;
    };
    const ketchupShop = await req('/api/shopping', { method: 'POST', token: ellaShopToken,
      body: { name: 'קטשופ', store: 'rami' } });
    const { isIsraeliProductCandidate, isForeignProductPhotoUrl, isCarrefourBrandCandidate, isProductCandidateForStore } = require('./server');
    const legacyForeign = { shopping: [
      { name: 'couscous', names: { fr: 'Couscous', he: 'קוסקוס' }, imageUrl: 'https://www.cafe-pascal.fr/media-af5d-x/71WNIz-B0LL.jpg' },
      { name: 'קטשופ', names: { fr: 'Ketchup', he: 'קטשופ' }, imageUrl: 'https://images.openfoodfacts.org/images/products/871/570/040/7760/front_en.141.400.jpg', photoLookupAt: Date.now() },
      { name: 'מיונז', names: { fr: 'Mayonnaise', he: 'מיונז' }, imageUrl: 'https://images.openfoodfacts.org/images/products/729/011/460/0941/front_en.15.400.jpg' },
      { name: 'בננה', names: { fr: 'Banane', he: 'בננה' }, imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1c/Bananas_white_background.jpg/960px-Bananas_white_background.jpg' }] };
    backfillShoppingPhotos(legacyForeign);
    check('courses photos Israël uniquement : couscous + ketchup Osem israéliens 729, mayo 729 + banane conservés',
      legacyForeign.shopping[0].imageUrl.includes('7290002040064')
      && legacyForeign.shopping[1].imageUrl.includes('7290000072623')
      && legacyForeign.shopping[2].imageUrl.includes('729/011/460/0941')
      && legacyForeign.shopping[3].imageUrl.includes('Bananas_white_background')
      && isIsraeliProductCandidate({ code: '7290002040064', countries_tags: ['en:israel'] })
      && isIsraeliProductCandidate({ code: '7290008753111', countries_tags: ['en:france'] })
      && isIsraeliProductCandidate({ code: '3175681854475', countries_tags: ['en:israel'] })
      && !isIsraeliProductCandidate({ code: '8715700407760', countries_tags: ['en:netherlands'] })
      && !isIsraeliProductCandidate({ code: '3023291122005', countries_tags: ['en:france'] })
      && isForeignProductPhotoUrl('https://images.openfoodfacts.org/images/products/317/568/185/4475/front_fr.36.400.jpg')
      && !isForeignProductPhotoUrl('https://images.openfoodfacts.org/images/products/729/000/028/4316/front_he.16.400.jpg')
      && dictionaryProductPhoto({ name: 'chips' }).includes('7290008753111')
      && dictionaryProductPhoto({ name: 'yaourt' }).includes('7290110558284')
      && dictionaryProductPhoto({ name: 'confiture' }).includes('7290019926320')
      && dictionaryProductPhoto({ name: 'papier toilette' }).includes('7290000187938')
      && !dictionaryProductPhoto({ name: 'mascara' }));
    check('courses Carrefour : marque Carrefour Israël d’abord, Petits Écoliers -> biscuit chocolat Carrefour, Rami reste israélien',
      productSearchQueries({ name: 'petits écoliers', store: 'carrefour' })[0] === 'petit beurre tablette chocolat carrefour'
      && productSearchQueries({ name: 'couscous', store: 'carrefour' })[0] === 'carrefour couscous'
      && productSearchQueries({ name: 'couscous', store: 'rami' })[0] === 'קוסקוס'
      && catalogProduct({ name: 'petits écoliers' })[1] === 'פטיט אקולייר'
      && isCarrefourBrandCandidate({ brands: 'Carrefour', product_name: 'Petit beurre tablette chocolat' })
      && isProductCandidateForStore({ code: '3560070950317', brands: 'Carrefour', countries_tags: ['en:france'] }, 'carrefour')
      && !isProductCandidateForStore({ code: '3560070950317', brands: 'Carrefour', countries_tags: ['en:france'] }, 'rami')
      && !isProductCandidateForStore({ code: '8715700407760', brands: 'Heinz', countries_tags: ['en:netherlands'] }, 'carrefour'));
    check('courses photos fond blanc : ketchup Osem israélien garanti, fond rivière/table rejeté pixel par pixel',
      ketchupShop.json.item.imageUrl.includes('7290000072623')
      && dictionaryProductPhoto({ name: 'ketchup' }) === dictionaryProductPhoto({ name: 'קטשופ' })
      && isWhiteBackgroundPhotoBuffer(synthJpeg([255, 255, 255], [200, 30, 30])) === true
      && isWhiteBackgroundPhotoBuffer(synthJpeg([90, 140, 160], [200, 30, 30])) === false
      && isWhiteBackgroundPhotoBuffer(synthJpeg([160, 130, 90], [200, 30, 30])) === false
      && isWhiteBackgroundPhotoBuffer(Buffer.from('pas une image')) === false,
      ketchupShop.json.item.imageUrl);
    await req('/api/shopping/' + ketchupShop.json.item.id, { method: 'DELETE', token: adminToken });
    /* Règle יונתן 2026-12-27 17:35 : à chaque retouche photos,
       vérifier que toutes les photos s'affichent et que chaque
       article actuel de la liste a une photo, ou expliquer
       pourquoi. Articles actuels connus (banane, fraises, pain
       hamburger, Milky, cottage, couscous, Nutella, coton-tige,
       ketchup, lait) : tous garantis fond blanc FR/HE. Garanties
       retirées restaurées en version israélienne ; lessive,
       disques de coton, mascara, rouge à lèvres : aucun packshot
       israélien fond blanc vérifié, donc pas de garantie (recherche
       Israël uniquement, sinon pas de photo plutôt qu'étrangère). */
    const currentListAudit = { shopping: ['בננה', 'תותים', 'לחם המבורגר',
      'מילקי בטעמים שונים', 'קוטג׳', 'couscous', 'nutella', 'coton-tige',
      'ketchup', 'lait'].map((name) => ({ name, store: 'rami', imageUrl: null })) };
    backfillShoppingPhotos(currentListAudit);
    check('courses photos audit liste actuelle : chaque article actuel a une photo https après backfill',
      currentListAudit.shopping.every((i) => /^https:\/\//.test(i.imageUrl || '')),
      currentListAudit.shopping.map((i) => i.name + '=' + i.imageUrl).join(' | '));
    const notebookAudit = { shopping: [{ name: 'חוברת חצי חלקה a4', store: 'other', imageUrl: null }] };
    backfillShoppingPhotos(notebookAudit);
    check('courses cahier חוברת חצי חלקה A4 : photo cahier israélien fond blanc FR=HE + backfill article existant',
      dictionaryProductPhoto({ name: 'חוברת חצי חלקה a4' }) === dictionaryProductPhoto({ name: 'cahier' })
      && dictionaryProductPhoto({ name: 'מחברת' }) === dictionaryProductPhoto({ name: 'cahier' })
      && notebookAudit.shopping[0].imageUrl === dictionaryProductPhoto({ name: 'cahier' })
      && notebookAudit.shopping[0].imageUrl.includes('cdn.cashcow.co.il'));
    const whiteCheeseAudit = { shopping: [{ name: 'גבינה לבנה', store: 'rami', imageUrl: null }] };
    backfillShoppingPhotos(whiteCheeseAudit);
    check('courses גבינה לבנה : photo pot תנובה israélien fond blanc FR=HE + backfill article existant, fromage générique inchangé',
      dictionaryProductPhoto({ name: 'גבינה לבנה' }) === dictionaryProductPhoto({ name: 'fromage blanc' })
      && dictionaryProductPhoto({ name: 'גבינה לבנה' }).includes('7290000048185')
      && dictionaryProductPhoto({ name: 'fromage' }) !== dictionaryProductPhoto({ name: 'fromage blanc' })
      && whiteCheeseAudit.shopping[0].imageUrl === dictionaryProductPhoto({ name: 'גבינה לבנה' }));
    /* Pesto sans photo encore (יונתן, 2026-12-30 21:59) : absent du
       catalogue avant. Maintenant au catalogue FR/HE, photo pot
       israélien 729 fond blanc garantie, backfill article existant,
       rayon conserves/sauces chez Rami. Et le chocolat ne reçoit
       plus la photo Coca (cho-COLA-t). */
    const pestoAudit = { shopping: [{ name: 'pesto', store: 'rami', imageUrl: null },
      { name: 'פסטו', store: 'other', imageUrl: null },
      { name: 'chocolat', store: 'rami', imageUrl: 'https://images.openfoodfacts.org/images/products/729/000/028/4316/front_he.16.400.jpg' }] };
    backfillShoppingPhotos(pestoAudit);
    check('courses pesto/פסטו : catalogue 500, photo israélienne 729 fond blanc FR=HE + backfill, chocolat sans photo Coca',
      catalogProduct({ name: 'pesto' })[1] === 'פסטו'
      && catalogProduct({ name: 'ממרח פסטו' })[0] === 'pesto'
      && dictionaryProductPhoto({ name: 'pesto' }) === dictionaryProductPhoto({ name: 'פסטו' })
      && dictionaryProductPhoto({ name: 'pesto' }).includes('7290002862468')
      && pestoAudit.shopping[0].imageUrl.includes('7290002862468')
      && pestoAudit.shopping[1].imageUrl.includes('7290002862468')
      && !dictionaryProductPhoto({ name: 'chocolat' })
      && !dictionaryProductPhoto({ name: 'שוקולד' })
      && pestoAudit.shopping[2].imageUrl === null
      && !!dictionaryProductPhoto({ name: 'coca' }));
    check('courses photos garanties restaurées Israël FR=HE, non trouvées expliquées sans garantie étrangère',
      [['ketchup', 'קטשופ'], ['confiture', 'ריבה'], ['papier toilette', 'נייר טואלט'],
        ['essuie-tout', 'מגבות נייר'], ['shampoing', 'שמפו'], ['gel douche', 'ג׳ל רחצה'],
        ['démaquillant', 'מסיר איפור'], ['crème solaire', 'קרם הגנה']]
        .every(([fr, he]) => /^https:/.test(dictionaryProductPhoto({ name: fr }) || '')
          && dictionaryProductPhoto({ name: fr }) === dictionaryProductPhoto({ name: he }))
      && !dictionaryProductPhoto({ name: 'lessive' })
      && !dictionaryProductPhoto({ name: 'disques de coton' })
      && !dictionaryProductPhoto({ name: 'mascara' })
      && !dictionaryProductPhoto({ name: 'rouge à lèvres' }));
    check('courses photos : catalogue supermarché FR/HE 500 produits + fenouil/coton/maquillage/pâtes/pesto',
      PRODUCT_CATALOG.length === 500
      && catalogProduct({ name: 'fenouil' })[1] === 'שומר'
      && catalogProduct({ name: 'שומר' })[0] === 'fenouil'
      && catalogProduct({ name: 'disques de coton' })[2] === 'cotton pads'
      && catalogProduct({ name: 'mascara' })[1] === 'מסקרה'
      && catalogProduct({ name: 'pâtes' })[1] === 'פסטה'
      && catalogProduct({ name: 'tomate' })[1] === 'עגבניה'
      && catalogProduct({ name: 'concombre' })[1] === 'מלפפון'
      && productSearchQueries({ name: 'fenouil' })[0] === 'שומר');
    /* Nutella + coton tige (יונתן, 2026-12-26 23:41) + langue écrite
       (23:42) : écrire en français en interface hébreu doit être
       compris et traduit, et inversement, courses/tâches/contrôles. */
    const nutellaShop = await req('/api/shopping', { method: 'POST', token: yairToken,
      body: { name: 'nutella', quantity: '1', store: 'other' } });
    const cotonShop = await req('/api/shopping', { method: 'POST', token: yairToken,
      body: { name: 'coton tige', quantity: '1', store: 'other' } });
    const shopHeList = await req('/api/shopping', { token: yairToken });
    const nutellaHe = shopHeList.json.items.find((i) => i.id === nutellaShop.json.item.id);
    const cotonHe = shopHeList.json.items.find((i) => i.id === cotonShop.json.item.id);
    const shopFrList = await req('/api/shopping', { token: adminToken });
    const nutellaFr = shopFrList.json.items.find((i) => i.id === nutellaShop.json.item.id);
    const cotonFr = shopFrList.json.items.find((i) => i.id === cotonShop.json.item.id);
    check('courses Nutella/coton tige écrits en français en interface hébreu : noms HE + photos garanties fond blanc',
      nutellaHe?.name === 'נוטלה' && nutellaHe?.quantity === '1'
      && /akinoncloudcdn/.test(nutellaHe?.imageUrl || '')
      && cotonHe?.name === 'מקלוני אוזניים' && /akinoncloudcdn/.test(cotonHe?.imageUrl || '')
      && nutellaFr?.name === 'Nutella' && cotonFr?.name === 'Coton-tiges',
      JSON.stringify([nutellaHe, cotonHe]));
    const { detectTextLang, catalogExactNames, backfillShoppingCatalogNames, repairWrittenLanguage, productSearchHost } = require('./server');
    check('langue écrite détectée, pas langue interface (FR en UI hébreu et inverse)',
      detectTextLang('nutella', 'he') === 'fr' && detectTextLang('מקלוני אוזניים', 'fr') === 'he'
      && detectTextLang('Récupérer לירוי du basket', 'he') === 'fr'
      && detectTextLang('לאסוף את Liroy מהכדורסל', 'fr') === 'he'
      && detectTextLang('123', 'he') === 'he');
    check('catalogue audit : mots entiers, alias FR/HE, plus longue correspondance, pas de faux produits',
      catalogProduct({ name: 'coton tige' })[0] === 'coton-tiges'
      && catalogProduct({ name: 'coton' })[0] === 'coton'
      && catalogProduct({ name: 'disques de coton' })[0] === 'disques de coton'
      && catalogProduct({ name: 'veau' })[0] === 'veau'
      && catalogProduct({ name: 'barbecue' })[0] === 'sauce barbecue'
      && catalogProduct({ name: 'bar' })[0] === 'bar'
      && catalogProduct({ name: 'pomme de terre' })[0] === 'pomme de terre'
      && catalogProduct({ name: 'תפוחי אדמה' })[0] === 'pomme de terre'
      && catalogProduct({ name: 'תותים' })[0] === 'fraise'
      && catalogProduct({ name: 'עגבניות' })[0] === 'tomate'
      && catalogProduct({ name: 'œuf' })[0] === 'œufs'
      && catalogProduct({ name: 'lait démaquillant' })[0] === 'lait démaquillant'
      && catalogExactNames({ name: 'Milky différentes saveurs' }) === null
      && productSearchHost({ name: 'mascara' }) === 'world.openbeautyfacts.org'
      && productSearchHost({ name: 'papier toilette' }) === 'world.openproductsfacts.org'
      && productSearchHost({ name: 'tomate' }) === 'world.openfoodfacts.org');
    const legacyLang = { shopping: [{ name: 'nutella', nameLang: 'he', names: { fr: 'nutella', he: 'nutella' }, imageUrl: null },
        { name: 'coton tige', nameLang: 'he', names: { fr: 'coton tige', he: 'coton tige' }, imageUrl: 'https://images.openfoodfacts.org/mocca.jpg' }],
      tasks: [{ title: 'Acheter du pain', titleLang: 'he', titles: { fr: 'Acheter du pain', he: 'Acheter du pain' } }],
      exams: [{ subject: 'מתמטיקה', subjectLang: 'fr', subjects: { fr: 'מתמטיקה', he: 'מתמטיקה' } }] };
    backfillShoppingCatalogNames(legacyLang); repairWrittenLanguage(legacyLang); backfillShoppingPhotos(legacyLang);
    check('backfill anciens articles : Nutella נוטלה + cotons-tiges מקלוני אוזניים, photo Mocca remplacée, langue réparée',
      legacyLang.shopping[0].names.he === 'נוטלה' && /akinoncloudcdn/.test(legacyLang.shopping[0].imageUrl)
      && legacyLang.shopping[1].names.he === 'מקלוני אוזניים' && /akinoncloudcdn/.test(legacyLang.shopping[1].imageUrl)
      && legacyLang.tasks[0].titleLang === 'fr' && legacyLang.tasks[0].translationPending.includes('he')
      && legacyLang.exams[0].subjects.fr === 'Maths' && legacyLang.exams[0].subjects.he === 'מתמטיקה');
    const frTaskByHe = await req('/api/tasks', { method: 'POST', token: yairToken,
      body: { title: 'Acheter du pain demain', dueAt: Date.now() + 86400000, assigneeIds: [yairId] } });
    const heTaskByFr = await req('/api/tasks', { method: 'POST', token: adminToken,
      body: { title: 'לקנות לחם מחר', dueAt: Date.now() + 86400000, assigneeIds: [yairId] } });
    check('tâches : titre français en UI hébreu traduit vers hébreu, titre hébreu en UI français vers français',
      frTaskByHe.json.task.titleLang === 'fr' && frTaskByHe.json.task.titles.he === '[he] Acheter du pain demain'
      && heTaskByFr.json.task.titleLang === 'he' && heTaskByFr.json.task.titles.fr === '[fr] לקנות לחם מחר',
      JSON.stringify([frTaskByHe.json.task.titles, heTaskByFr.json.task.titles]));
    for (const id of [nutellaShop.json.item.id, cotonShop.json.item.id]) {
      await req('/api/shopping/' + id, { method: 'DELETE', token: adminToken });
    }
    check('app.js/css : petite vignette produit 44px, lazy, onerror retire, rond 30px inchangé',
      appJs.text.includes('shop-product-photo') && appJs.text.includes('loading="lazy"')
      && appJs.text.includes('onerror="this.remove()"')
      && stylesCss.text.includes('.shop-product-photo{width:44px;height:44px')
      && stylesCss.text.includes('object-fit:contain;background:#fff')
      && stylesCss.text.includes('.shop-check{width:30px;height:30px'));
    for (const i of [...photoItems, unknownPhoto.json.item]) {
      if (i?.id) await req('/api/shopping/' + i.id, { method: 'DELETE', token: adminToken });
    }
    check('app.js : onglet Courses FR/HE + rendu + badge',
      (appJs.text.match(/tabShopping:/g) || []).length === 2
      && (appJs.text.match(/shoppingTitle:/g) || []).length === 2
      && appJs.text.includes('data-tab="courses"') && appJs.text.includes('renderShopping')
      && appJs.text.includes('רשימת קניות'));
    check('calendrier : semaine israélienne dimanche→samedi FR et HE',
      appJs.text.includes("weekdaysShort: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']")
      && appJs.text.includes("weekdaysLong: ['dimanche', 'lundi'")
      && appJs.text.includes("weekdaysLong: ['יום ראשון', 'יום שני'")
      && appJs.text.includes('weekStartSunday')
      && appJs.text.includes('[0,1,2,3,4,5,6].map'));
    const tinyPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const photoSelf = await req('/api/users/' + ellaId, { method: 'PATCH', token: ellaShopToken, body: { photo: tinyPhoto } });
    check('photo : Ella modifie sa propre photo', photoSelf.status === 200 && photoSelf.json.user.photo === tinyPhoto);
    const photoOther = await req('/api/users/' + yairId, { method: 'PATCH', token: ellaShopToken, body: { photo: tinyPhoto } });
    check('photo : Ella ne peut pas changer la photo de Yair', photoOther.status === 403);
    const photoAdmin = await req('/api/users/' + yairId, { method: 'PATCH', token: adminToken, body: { photo: tinyPhoto } });
    check('photo : admin ajoute la photo de Yair', photoAdmin.status === 200 && photoAdmin.json.user.photo === tinyPhoto);
    const photoBad = await req('/api/users/' + ellaId, { method: 'PATCH', token: ellaShopToken, body: { photo: 'pas-une-image' } });
    check('photo : format invalide refusé', photoBad.status === 400);
    const photoRemove = await req('/api/users/' + ellaId, { method: 'PATCH', token: ellaShopToken, body: { photo: null } });
    check('photo : retrait par soi-même', photoRemove.status === 200 && photoRemove.json.user.photo === null);
    check('app.js : photo profil FR/HE + resize 256 + avatar img',
      (appJs.text.match(/photoAdd:/g) || []).length === 2
      && appJs.text.includes('data-photo-input') && appJs.text.includes('resizePhotoFile')
      && appJs.text.includes('has-photo'));

    /* --- Contrôles / מבחנים + devoirs importants : jour + matière,
       rappels 7/3/2 jours et veille 20:00 Asia/Jerusalem --- */
    const { examReminderInstants, normalizeExamReminderSpecs, parseExamDate, subjectDictLookup } = require('./server');
    const winterExam = parseExamDate('2026-12-28', null);
    check('contrôles : heure optionnelle = matin 08:00 Jérusalem (hiver UTC+2)',
      winterExam && new Date(winterExam.dueAt).toISOString() === '2026-12-28T06:00:00.000Z',
      winterExam && new Date(winterExam.dueAt).toISOString());
    const winterRem = examReminderInstants(winterExam.dueAt, ['d7','d3','d2','veille']);
    check('contrôles : rappels J-7/J-3/J-2/veille à 20:00 Jérusalem (hiver)',
      winterRem.map((r) => new Date(r.at).toISOString()).join(',') ===
      '2026-12-21T18:00:00.000Z,2026-12-25T18:00:00.000Z,2026-12-26T18:00:00.000Z,2026-12-27T18:00:00.000Z',
      winterRem.map((r) => r.kind + '=' + new Date(r.at).toISOString()).join(','));
    const summerExam = parseExamDate('2026-07-10', '09:30');
    const summerRem = examReminderInstants(summerExam.dueAt, ['d7','d3','d2','veille']);
    check('contrôles : rappels 20:00 Jérusalem en été DST (UTC+3)',
      new Date(summerExam.dueAt).toISOString() === '2026-07-10T06:30:00.000Z'
      && summerRem.map((r) => new Date(r.at).toISOString()).join(',') ===
      '2026-07-03T17:00:00.000Z,2026-07-07T17:00:00.000Z,2026-07-08T17:00:00.000Z,2026-07-09T17:00:00.000Z',
      summerRem.map((r) => new Date(r.at).toISOString()).join(','));
    const allSpecs = examReminderInstants(winterExam.dueAt, ['d7', 'd6', 'd5', 'd4', 'd3', 'd2', 'veille']);
    check('contrôles : rappels configurables 7/6/5/4/3/2/1 jour avant 20h, sans matin même',
      allSpecs.length === 7
      && allSpecs.map((r) => r.days).join(',') === '7,6,5,4,3,2,1'
      && allSpecs.every((r) => new Date(r.at).toISOString().endsWith('T18:00:00.000Z'))
      && normalizeExamReminderSpecs(['matin', 'd5', 'bogus']).join(',') === 'd5'
      && normalizeExamReminderSpecs(undefined).length === 0,
      allSpecs.map((r) => r.kind).join(','));
    check('contrôles : dictionnaire matières FR/HE (Maths, מקרא, גאומטריה, מדעי המחשב)',
      subjectDictLookup('Maths')?.he === 'מתמטיקה'
      && subjectDictLookup('מקרא')?.fr === 'Mikra' && subjectDictLookup('Mikra')?.he === 'מקרא'
      && subjectDictLookup('גאומטריה')?.fr === 'Géométrie'
      && subjectDictLookup('Histoire')?.he === 'היסטוריה'
      && subjectDictLookup('Informatique')?.he === 'מדעי המחשב'
      && subjectDictLookup('מדעי המחשב')?.fr === 'Informatique'
      && subjectDictLookup('מדעי מחשב')?.fr === 'Informatique'
      && subjectDictLookup('כישורי שפה')?.fr === 'Compétences de langue'
      && subjectDictLookup('Sport')?.he === 'חנ"ג' && subjectDictLookup('חנ"ג')?.fr === 'Sport'
      && subjectDictLookup('כישורי חיים')?.fr === 'Compétences de vie'
      && subjectDictLookup('Théâtre')?.he === 'תיאטרון'
      && subjectDictLookup('מפתח הלב')?.fr === 'Miftach Halev'
      && subjectDictLookup('Patrimoine')?.he === 'שבילי מורשת'
      && subjectDictLookup('מולדת')?.fr === 'Moledet'
      && subjectDictLookup('עברית')?.fr === 'Hébreu');
    const exam1 = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: ellaId, subject: 'Maths', date: '2026-12-28', reminderSpecs: ['d7','d3','d2','veille'] } });
    check('contrôles : admin ajoute contrôle Ella, matière traduite מתמטיקה, 4 rappels',
      exam1.status === 201 && exam1.json.exam.subject === 'Maths'
      && exam1.json.exam.subjects.he === 'מתמטיקה'
      && exam1.json.exam.reminders.length === 4
      && exam1.json.exam.childId === ellaId, JSON.stringify(exam1.json.exam));
    const ellaHeLogin = await req('/api/login', { method: 'POST', body: { username: 'ella', password: 'secret3' } });
    const examHe = await req('/api/exams', { token: ellaHeLogin.json.token });
    check('contrôles : Ella voit son contrôle, matière en hébreu si langue hébreu (ici fr par défaut, subjects.he présent)',
      examHe.json.exams[0].subjects.he === 'מתמטיקה', JSON.stringify(examHe.json.exams[0]));
    const examOwn = await req('/api/exams', { method: 'POST', token: yairToken,
      body: { type: 'homework', childId: yairId, subject: 'אנגלית', date: '2026-12-30', time: '08:00' } });
    check('contrôles : Yair ajoute son devoir important, אנגלית = Anglais',
      examOwn.status === 201 && examOwn.json.exam.type === 'homework'
      && examOwn.json.exam.subjects.fr === 'Anglais', JSON.stringify(examOwn.json.exam));
    const examForOther = await req('/api/exams', { method: 'POST', token: yairToken,
      body: { type: 'exam', childId: ellaId, subject: 'Histoire', date: '2026-12-30' } });
    check('contrôles : Yair ne peut pas ajouter pour Ella', examForOther.status === 403);
    const examEditOther = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: yairToken, body: { subject: 'Sciences' } });
    check('contrôles : Yair ne voit pas / ne peut pas modifier celui d’Ella (404)', examEditOther.status === 404);
    const examEditOwn = await req('/api/exams/' + examOwn.json.exam.id,
      { method: 'PATCH', token: yairToken, body: { date: '2027-01-04', reminderSpecs: ['d6', 'd5', 'd4', 'veille'] } });
    check('contrôles : Yair modifie le sien, rappels configurables 6/5/4/1 jours régénérés',
      examEditOwn.status === 200 && examEditOwn.json.exam.date === '2027-01-04'
      && examEditOwn.json.exam.reminderSpecs.join(',') === 'd6,d5,d4,veille'
      && examEditOwn.json.exam.reminders.map((r) => r.days).join(',') === '6,5,4,1');
    const examBad = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: ellaId, subject: '', date: '2026-12-28' } });
    check('contrôles : matière vide refusée (juste jour + matière, les deux requis)', examBad.status === 400);
    const examForParent = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: admin.json.user.id, subject: 'Maths', date: '2026-12-28' } });
    check('contrôles : jamais pour un parent/admin (création refusée)', examForParent.status === 400, JSON.stringify(examForParent.json));
    const examPatchParent = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: adminToken, body: { childId: admin.json.user.id } });
    check('contrôles : jamais pour un parent/admin (modification refusée)', examPatchParent.status === 400);
    const deborah2 = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Déborah', username: 'deborah2', password: 'secret5', role: 'normal' } });
    const examForDeborah = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: deborah2.json.user.id, subject: 'Maths', date: '2026-12-28' } });
    check('contrôles : jamais pour Deborah même non-admin (création refusée)',
      examForDeborah.status === 400 && examForDeborah.json.errorKey === 'examForChildOnly', JSON.stringify(examForDeborah.json));
    const examPatchDeborah = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: adminToken, body: { childId: deborah2.json.user.id } });
    check('contrôles : jamais pour Deborah même non-admin (modification refusée)',
      examPatchDeborah.status === 400 && examPatchDeborah.json.errorKey === 'examForChildOnly');
    await req('/api/users/' + deborah2.json.user.id, { method: 'DELETE', token: adminToken });
    /* יונתן 2026-12-27 21:38 : לירוי aussi dans le filtre מבחנים. */
    const liroyExamMember = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Liroy', username: 'liroy-exam-test', password: 'secret6', role: 'normal', language: 'he' } });
    const examForLiroy = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'homework', childId: liroyExamMember.json.user.id, subject: 'מתמטיקה', date: '2026-12-30' } });
    check('contrôles : לירוי accepté dans מבחנים (filtre + pour qui), parents toujours refusés',
      examForLiroy.status === 201 && examForLiroy.json.exam.childId === liroyExamMember.json.user.id
      && appJs.text.includes("['yair','ella','liroy']") && appJs.text.includes("['יאיר','אלה','לירוי']"),
      JSON.stringify(examForLiroy.json));
    await req('/api/exams/' + examForLiroy.json.exam.id, { method: 'DELETE', token: adminToken });
    await req('/api/users/' + liroyExamMember.json.user.id, { method: 'DELETE', token: adminToken });
    check('app.js : enfant non-admin sans champ Pour qui, coché d’office pour lui-même ; admin garde le choix',
      appJs.text.includes('const showExamChildField = isAdmin();')
      && appJs.text.includes(': me.id;')
      && appJs.text.includes('${showExamChildField ? `<div class="card form-section step-who">'));
    check('app.js : pour qui contrôles = Yair/Ella/Liroy, aucun pré-choisi admin',
      appJs.text.includes("['yair','ella','liroy']") && appJs.text.includes("['yonathan','yonatan','jonathan','deborah','papa','maman']")
      && appJs.text.includes('examErrChild')
      && !appJs.text.includes("childOptions.find((u) => u.id === me.id)?.id || childOptions[0]?.id"));
    check('app.js : chips matières sans Compétences de langue, Sport, Miftach Halev ni Patrimoine (dictionnaire conservé)',
      !appJs.text.includes("['Compétences de langue','כישורי שפה']")
      && !appJs.text.includes("['Sport','חנ\"ג']")
      && !appJs.text.includes("['Miftach Halev','מפתח הלב']")
      && !appJs.text.includes("['Patrimoine','שבילי מורשת']")
      && subjectDictLookup('כישורי שפה')?.fr === 'Compétences de langue'
      && subjectDictLookup('חנ"ג')?.fr === 'Sport'
      && subjectDictLookup('מפתח הלב')?.fr === 'Miftach Halev'
      && subjectDictLookup('Patrimoine')?.he === 'שבילי מורשת');
    check('app.js : devoir important en hébreu = עבודת בית להגשה (plus שיעורי בית חשובים)',
      appJs.text.includes("examTypeHomework: 'עבודת בית להגשה'")
      && !appJs.text.includes('שיעורי בית חשובים'));
    check('app.js : textes explicatifs inutiles supprimés FR/HE (courses, vides, formulaires)',
      !appJs.text.includes('Tout le monde peut ajouter ce qui manque')
      && !appJs.text.includes('Papa vérifiera')
      && !appJs.text.includes('shopNote') && !appJs.text.includes('manualTitlesNote')
      && !appJs.text.includes('addMemberNote') && !appJs.text.includes('myLanguageNote')
      && appJs.text.includes('Rien ne manque, bravo !'));
    /* Fait / Pas fait contrôles, comme les tâches. */
    const examDoneOther = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: yairToken, body: { done: true } });
    check('contrôles fait : Yair ne voit pas / ne peut pas cocher celui d’Ella (404)', examDoneOther.status === 404);
    const examDoneElla = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: ellaShopToken, body: { done: true } });
    check('contrôles fait : Ella coche le sien, doneBy/doneAt enregistrés',
      examDoneElla.status === 200 && examDoneElla.json.exam.done === true
      && examDoneElla.json.exam.doneBy === ellaId && !!examDoneElla.json.exam.doneAt,
      JSON.stringify(examDoneElla.json.exam));
    const examUndoneAdmin = await req('/api/exams/' + exam1.json.exam.id,
      { method: 'PATCH', token: adminToken, body: { done: false } });
    check('contrôles fait : parent/admin annule, doneBy effacé',
      examUndoneAdmin.status === 200 && examUndoneAdmin.json.exam.done === false
      && examUndoneAdmin.json.exam.doneBy === null);
    check('app.js : bouton Fait/Annuler contrôles + chip Fait par + fait en section repliée',
      appJs.text.includes('data-exam-done') && appJs.text.includes('exam.done || d < 0')
      && appJs.text.includes("t('doneBy'"));
    const examDelOther = await req('/api/exams/' + exam1.json.exam.id, { method: 'DELETE', token: ellaShopToken });
    check('contrôles : Ella ne peut pas supprimer celui créé par admin', examDelOther.status === 403);
    const examDelOwn = await req('/api/exams/' + examOwn.json.exam.id, { method: 'DELETE', token: yairToken });
    check('contrôles : créateur supprime le sien', examDelOwn.status === 200);
    const examDelAdmin = await req('/api/exams/' + exam1.json.exam.id, { method: 'DELETE', token: adminToken });
    check('contrôles : admin supprime', examDelAdmin.status === 200);
    /* יונתן 2026-12-27 22:04 : le + du milieu ajoute tout avec un
       toggle משימה / מבחן / עבודת בית להגשה ; מבחנים = liste seulement,
       plus de formulaire d'ajout dans l'onglet ; modifier ouvre le +. */
    check('app.js : + toggle tâche/contrôle/devoir, מבחנים liste seulement sans formulaire',
      appJs.text.includes("let addMode = 'task'")
      && appJs.text.includes('data-add-mode="${mode}"')
      && appJs.text.includes("btn('task', t('addModeTask')")
      && appJs.text.includes("btn('exam', t('examTypeExam')")
      && appJs.text.includes("btn('homework', t('examTypeHomework')")
      && appJs.text.includes("addModeTask: 'משימה'")
      && appJs.text.includes("homeworkAddTitle: 'הוספת עבודת בית להגשה'")
      && appJs.text.includes('function renderExamForm(el)')
      && appJs.text.includes("if (addMode === 'exam' || addMode === 'homework') return renderExamForm(el);")
      && appJs.text.indexOf('function renderExams()') < appJs.text.indexOf('function renderExamForm(el)')
      && !appJs.text.slice(appJs.text.indexOf('function renderExams()'), appJs.text.indexOf('function addModeToggleHtml()')).includes('id="exam-form"')
      && !appJs.text.slice(appJs.text.indexOf('function renderExams()'), appJs.text.indexOf('function addModeToggleHtml()')).includes('data-exam-type')
      && appJs.text.includes("addMode = editingExam && editingExam.type === 'homework' ? 'homework' : 'exam';")
      && appJs.text.includes("tab = 'controles';")
      && appJs.text.includes("examAddTitle: 'Ajouter un contrôle'")
      && appJs.text.includes("examAddTitle: 'הוספת מבחן'"));
    check('app.js : icône tâches sur bouton Ajouter la tâche comme icône book contrôle',
      appJs.text.includes('id="add-btn">${icon(\'tasks\')}${esc(editing ? t(\'saveChanges\') : t(\'addTask\'))}')
      && appJs.text.includes('id="exam-submit">${icon(\'book\')}'));
    check('styles : toggle + trois positions même taille vert/orange/violet clair+sombre',
      stylesNav.text.includes('.add-mode-toggle button{flex:1 1 0')
      && stylesNav.text.includes('.add-mode-toggle button.add-mode-task.on{background:#00a651}')
      && stylesNav.text.includes('.add-mode-toggle button.add-mode-exam.on{background:#f28c13}')
      && stylesNav.text.includes('.add-mode-toggle button.add-mode-homework.on{background:#8b3dff}')
      && stylesNav.text.includes('html[data-theme="dark"] .add-mode-toggle button.add-mode-task.on{background:#30d158')
      && stylesNav.text.includes('html[data-theme="dark"] .add-mode-toggle button.add-mode-exam.on{background:#ff9f0a')
      && stylesNav.text.includes('html[data-theme="dark"] .add-mode-toggle button.add-mode-homework.on{background:#bf5af2'));
    check('app.js : onglet Contrôles/מבחנים FR/HE + chips matières + badge 7 jours',
      (appJs.text.match(/tabExams:/g) || []).length === 2
      && (appJs.text.match(/examsTitle:/g) || []).length === 2
      && appJs.text.includes('data-tab="controles"') && appJs.text.includes('renderExams')
      && appJs.text.includes('מבחנים') && appJs.text.includes('מתמטיקה')
      && appJs.text.includes('examsUpcoming7'));
    /* Sections משימות : en retard / aujourd'hui / demain / plus tard /
       passées et faites repliées, fermées par défaut. */
    {
      const fnSrc = appJs.text.slice(appJs.text.indexOf('function taskSections'),
        appJs.text.indexOf('function taskSectionHtml'));
      const taskSections = eval('(' + fnSrc.replace('function taskSections', 'function') + ')');
      const now = new Date(2026, 11, 26, 18, 0).getTime();
      const at = (d, h) => new Date(2026, 11, d, h, 0).getTime();
      const sec = taskSections([
        { id: 'late', dueAt: at(26, 8), done: false },
        { id: 'today', dueAt: at(26, 20), done: false },
        { id: 'tomorrow', dueAt: at(27, 8), done: false },
        { id: 'later', dueAt: at(31, 12), done: false },
        { id: 'donePast', dueAt: at(20, 8), done: true },
        { id: 'doneToday', dueAt: at(26, 9), done: true },
        { id: 'recurNext', dueAt: at(27, 16), done: false, recurrence: { type: 'weekly', days: [0] } },
      ], now);
      check('sections tâches : classement retard/aujourd’hui/demain/plus tard/faites',
        sec.overdue.map((x) => x.id).join() === 'late'
        && sec.today.map((x) => x.id).join() === 'today'
        && sec.tomorrow.map((x) => x.id).join() === 'tomorrow,recurNext'
        && sec.later.map((x) => x.id).join() === 'later'
        && sec.pastDone.map((x) => x.id).join() === 'doneToday,donePast',
        JSON.stringify(sec));
      check('sections tâches : libellés FR/HE + replié fermé par défaut',
        appJs.text.includes("secLater: 'Plus tard'") && appJs.text.includes("secPastDone: 'Passées et faites'")
        && appJs.text.includes("secLater: 'בהמשך'") && appJs.text.includes("secPastDone: 'עברו ובוצעו'")
        && appJs.text.includes('let taskPastOpen = false;')
        && appJs.text.includes('data-past-toggle') && appJs.text.includes('aria-expanded'));
    }
    /* Sections Contrôles : aujourd'hui / demain / plus tard /
       passés et faits repliés, fermés par défaut, formulaire en dessous. */
    {
      const fnSrc = appJs.text.slice(appJs.text.indexOf('function examSections'),
        appJs.text.indexOf('function examSectionHtml'));
      const examDayDiffStub = (e) => e._d;
      const examSections = eval('(' + fnSrc.replace('function examSections', 'function') + ')');
      // examSections uses examDayDiff from scope via closure eval trick below
      const sec = (() => {
        const examDayDiff = examDayDiffStub;
        return eval('(' + fnSrc.replace('function examSections', 'function') + ')')([
          { id: 'past', dueAt: 1000, _d: -2 },
          { id: 'today', dueAt: 2000, _d: 0 },
          { id: 'tomorrow', dueAt: 3000, _d: 1 },
          { id: 'later', dueAt: 5000, _d: 5 },
          { id: 'later2', dueAt: 4000, _d: 3 },
          { id: 'doneFuture', dueAt: 6000, _d: 6, done: true },
        ]);
      })();
      check('sections contrôles : classement aujourd’hui/demain/plus tard/passés',
        sec.today.map((x) => x.id).join() === 'today'
        && sec.tomorrow.map((x) => x.id).join() === 'tomorrow'
        && sec.later.map((x) => x.id).join() === 'later2,later'
        && sec.pastDone.map((x) => x.id).join() === 'doneFuture,past',
        JSON.stringify(sec));
      check('sections contrôles : libellés FR/HE + replié fermé par défaut',
        appJs.text.includes("secExamPastDone: 'Passés et faits'")
        && appJs.text.includes("secExamPastDone: 'עברו ובוצעו'")
        && appJs.text.includes('let examPastOpen = false;')
        && appJs.text.includes('data-exam-past-toggle'));
    }
    /* Sections Calendrier Liste : à venir d'abord, passées et faites
       repliées en bas, fermées par défaut, comme tâches/contrôles. */
    {
      const fnSrc = appJs.text.slice(appJs.text.indexOf('function calListSections'),
        appJs.text.indexOf('function calListSectionHtml'));
      const calListSections = eval('(' + fnSrc.replace('function calListSections', 'function') + ')');
      const now = new Date(2026, 11, 26, 18, 0).getTime();
      const at = (d, h) => new Date(2026, 11, d, h, 0).getTime();
      const item = (id, occ, done = false) => ({ task: { id, dueAt: occ, done }, occ });
      const sec = calListSections([
        item('past', at(20, 8)),
        item('pastToday', at(26, 8)),
        item('today', at(26, 20)),
        item('tomorrow', at(27, 8)),
        item('later', at(31, 12)),
        item('doneFuture', at(28, 9), true),
        { task: { id: 'recurFuture', dueAt: at(27, 16), done: true }, occ: at(29, 16) },
      ], now);
      check('sections calendrier liste : classement aujourd’hui/demain/plus tard/passées',
        sec.today.map((x) => x.task.id).join() === 'today'
        && sec.tomorrow.map((x) => x.task.id).join() === 'tomorrow'
        && sec.later.map((x) => x.task.id).join() === 'recurFuture,later'
        && sec.pastDone.map((x) => x.task.id).join() === 'doneFuture,pastToday,past',
        JSON.stringify(sec));
      check('sections calendrier liste : replié fermé par défaut + libellés FR/HE',
        appJs.text.includes('let calPastOpen = false;')
        && appJs.text.includes('data-cal-past-toggle')
        && appJs.text.includes("secPastDone: 'Passées et faites'")
        && appJs.text.includes("secPastDone: 'עברו ובוצעו'"));
    }
    /* Parité i18n FR/HE : mêmes clés des deux côtés. */
    {
      const frBlock = appJs.text.slice(appJs.text.indexOf('  fr: {'), appJs.text.indexOf('  he: {'));
      const heBlock = appJs.text.slice(appJs.text.indexOf('  he: {'), appJs.text.indexOf('};\nlet lang'));
      const keys = (b) => new Set([...b.matchAll(/^\s{4}(\w+):/gm)].map((m) => m[1]));
      const frK = keys(frBlock), heK = keys(heBlock);
      const missing = [...frK].filter((k) => !heK.has(k)).concat([...heK].filter((k) => !frK.has(k)));
      check('i18n : parité FR/HE des clés', missing.length === 0, missing.join(','));
    }

    /* --- Accès admin Famille : pas de rétrogradation de soi-même,
       récupération si plus aucun admin, navigation 6 onglets --- */
    const { ensureAdminExists, restoreOwnerAdmin } = require('./server');
    const noAdminState = { users: [
      { username: 'ella', role: 'normal', createdAt: 200 },
      { username: 'yonathan', role: 'normal', createdAt: 100 },
    ] };
    check('admin : aucun admin -> compte le plus ancien promu',
      ensureAdminExists(noAdminState) === true
      && noAdminState.users.find((u) => u.username === 'yonathan').role === 'admin');
    const hasAdminState = { users: [
      { username: 'yonathan', role: 'normal', createdAt: 100 },
      { username: 'deborah', role: 'admin', createdAt: 200 },
    ] };
    check('admin : un admin existe (Deborah) -> aucun rôle touché',
      ensureAdminExists(hasAdminState) === false
      && hasAdminState.users.find((u) => u.username === 'yonathan').role === 'normal');
    const selfDemote = await req('/api/users/' + admin.json.user.id,
      { method: 'PATCH', token: adminToken, body: { role: 'normal' } });
    check('admin : impossible de se rétrograder soi-même', selfDemote.status === 400,
      JSON.stringify(selfDemote.json));
    /* Migration propriétaire : Yonathan restauré admin, autres rôles intacts */
    const ownerState = { users: [
      { username: 'yonathan', name: 'Yonathan', nameHe: 'יונתן', role: 'normal' },
      { username: 'deborah', name: 'Deborah', role: 'admin' },
      { username: 'yair', name: 'Yair', role: 'normal' },
      { username: 'ella', name: 'Ella', role: 'normal' },
    ] };
    check('admin : migration propriétaire restaure Yonathan admin, Deborah/Yair/Ella intacts',
      restoreOwnerAdmin(ownerState) === true
      && ownerState.users.find((u) => u.username === 'yonathan').role === 'admin'
      && ownerState.users.find((u) => u.username === 'deborah').role === 'admin'
      && ownerState.users.find((u) => u.username === 'yair').role === 'normal'
      && ownerState.users.find((u) => u.username === 'ella').role === 'normal'
      && restoreOwnerAdmin(ownerState) === false);
    check('app.js : Paramètres pour tout le monde, admin = membres/photos/ajout/suppression, sans chip en-tête',
      !appJs.text.includes('me-chip')
      && appJs.text.includes('data-tab="profil"')
      && !appJs.text.includes('data-tab="famille"')
      && appJs.text.includes("else if (tab === 'profil' && isAdmin()) renderFamily();")
      && (appJs.text.match(/membersPhotosTitle:/g) || []).length === 2
      && appJs.text.includes('photoControlsHtml(u)')
      && appJs.text.includes('id="add-member"')
      && appJs.text.includes('data-remove=')
      && appJs.text.includes('data-member-toggle=')
      && appJs.text.includes('openMemberId === b.dataset.memberToggle ? null : b.dataset.memberToggle')
      && appJs.text.includes('aria-expanded="${open}"')
      && stylesCss.text.includes('.member-accordion{padding:0'));

    /* Ordre barre du bas exact (יונתן 2026-12-26 20:20) :
       hébreu RTL de droite à gauche משימות, לוח שנה, מבחנים, הוסף,
       קניות, מיקום, הגדרות. Ordre logique DOM identique : flex RTL
       l'affiche de droite à gauche, flex FR de gauche à droite. */
    const navOrder = ['taches','calendrier','controles','ajouter','courses','localisation','profil']
      .map((name) => appJs.text.indexOf('data-tab="' + name + '"'));
    check('app.js : ordre onglets Tâches, Calendrier, Contrôles, +, Courses, Position, Paramètres',
      navOrder.every((pos, i) => pos >= 0 && (i === 0 || pos > navOrder[i - 1])));

    check('app.js : onglet Paramètres / הגדרות (plus Profil / פרופיל en onglet)',
      appJs.text.includes("tabProfile: 'Paramètres'") && appJs.text.includes("tabProfile: 'הגדרות'")
      && !appJs.text.includes("tabProfile: 'Profil'") && !appJs.text.includes("tabProfile: 'פרופיל'"));

    /* Visibilité contrôles : enfant = les siens seulement, admin = tous */
    const visExamElla = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: ellaId, subject: 'Histoire', date: '2027-01-05' } });
    const visExamYair = await req('/api/exams', { method: 'POST', token: adminToken,
      body: { type: 'exam', childId: yairId, subject: 'Sciences', date: '2027-01-06' } });
    const yairSees = await req('/api/exams', { token: yairToken });
    check('contrôles visibilité : Yair ne voit que Yair',
      yairSees.json.exams.length === 1 && yairSees.json.exams[0].childId === yairId,
      JSON.stringify(yairSees.json.exams.map((e) => e.childId)));
    const ellaSees = await req('/api/exams', { token: ellaShopToken });
    check('contrôles visibilité : Ella ne voit que Ella',
      ellaSees.json.exams.length === 1 && ellaSees.json.exams[0].childId === ellaId);
    const adminSees = await req('/api/exams', { token: adminToken });
    check('contrôles visibilité : admin/parent voit tout le monde',
      adminSees.json.exams.length === 2);
    /* Notes de Yair (יונתן 2026-12-27 23:54) : 27 notes seedées,
       visibles par Yair lui-même et les admins seulement, jamais Ella. */
    const adminGrades = await req('/api/grades', { token: adminToken });
    check('notes : admin voit les 27 notes de Yair, plus récente d’abord',
      adminGrades.json.grades.length === 27
      && adminGrades.json.grades.every((g) => g.childId === yairId)
      && adminGrades.json.grades[0].date === '2026-12-20' && adminGrades.json.grades[0].grade === 66
      && adminGrades.json.grades.at(-1).date === '2026-09-16',
      JSON.stringify(adminGrades.json.grades.slice(0, 2)));
    const yairGrades = await req('/api/grades', { token: yairToken });
    check('notes : Yair voit ses 27 notes, matière en hébreu',
      yairGrades.json.grades.length === 27
      && yairGrades.json.grades.some((g) => g.subject === 'אנגלית' && g.date === '2026-11-24' && g.grade === 70));
    const ellaGrades = await req('/api/grades', { token: ellaShopToken });
    check('notes : Ella ne voit aucune note de Yair', ellaGrades.json.grades.length === 0);
    const automationGrades = await req('/api/automation/grades', { headers: { 'x-homeflow-automation-key': 'test-automation-key' } });
    check('notes : automation relit 27 notes, hébreu 20/12 corrigé à 66, aucun doublon',
      automationGrades.json.grades.length === 27
      && automationGrades.json.grades[0].date === '2026-12-20'
      && automationGrades.json.grades[0].grade === 66
      && new Set(automationGrades.json.grades.map((g) => g.id)).size === 27,
      JSON.stringify(automationGrades.json.grades?.slice(0, 2)));
    /* Emplois du temps (יונתן 2026-12-29) : onglet École / בית ספר,
       collapse sous les notes, admins = les trois, enfant = le sien. */
    const liroyTtMember = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Liroy', username: 'liroy-tt-test', password: 'secret6', role: 'normal', language: 'he' } });
    const adminTt = await req('/api/timetables', { token: adminToken });
    check('emplois du temps : admin voit Yair, Ella et לירוי',
      adminTt.json.timetables.length === 3
      && adminTt.json.timetables.map((x) => x.key).join(',') === 'yair,ella,liroy',
      JSON.stringify(adminTt.json.timetables.map((x) => x.key)));
    const yairTt = adminTt.json.timetables.find((x) => x.key === 'yair');
    check('emplois du temps : Yair mardi physique 08:30, vendredi manquant',
      yairTt.days['2'][0].start === '08:30' && yairTt.days['2'].length === 5 && yairTt.days['5'] === null);
    const yairTtOwn = await req('/api/timetables', { token: yairToken });
    check('emplois du temps : Yair ne voit que le sien',
      yairTtOwn.json.timetables.length === 1 && yairTtOwn.json.timetables[0].key === 'yair');
    const ellaTtOwn = await req('/api/timetables', { token: ellaShopToken });
    check('emplois du temps : Ella ne voit que le sien, matières en hébreu',
      ellaTtOwn.json.timetables.length === 1 && ellaTtOwn.json.timetables[0].key === 'ella'
      && ['Maths','מתמטיקה'].includes(ellaTtOwn.json.timetables[0].days['0'][0].subject)
      && ellaTtOwn.json.timetables[0].days['4'][0].n === 2);
    const liroyTtLogin = await req('/api/login', { method: 'POST', body: { username: 'liroy-tt-test', password: 'secret6' } });
    const liroyTtOwn = await req('/api/timetables', { token: liroyTtLogin.json.token });
    check('emplois du temps : לירוי ne voit que le sien',
      liroyTtOwn.json.timetables.length === 1 && liroyTtOwn.json.timetables[0].key === 'liroy'
      && liroyTtOwn.json.timetables[0].days['2'][0].subject === 'מקרא');
    /* Contacts école (יונתן 2026-12-29) : admins = tout, enfant =
       ses contacts seulement, numéro d'une autre מורה jamais envoyé. */
    const adminContacts = await req('/api/school-contacts', { token: adminToken });
    check('contacts école : admin voit les 4 contacts + Gmail Shamir',
      adminContacts.json.contacts.length === 5
      && adminContacts.json.contacts.some((c) => c.phone === '+972546389081')
      && adminContacts.json.contacts.some((c) => c.email === 'dismiss@shamir.school'
        && c.mailSubject === 'אישור שחרור מבית הספר – יאיר'
        && c.mailBody.includes('אני אבא של יאיר')
        && c.mailBody.includes('אני מאשר לבני יאיר לצאת מבית הספר עכשיו')
        && c.mailBody.includes('תודה רבה מראש')),
      JSON.stringify(adminContacts.json.contacts));
    const yairContacts = await req('/api/school-contacts', { token: yairToken });
    check('contacts école : Yair voit ענת seulement, Gmail Shamir admins seulement',
      yairContacts.json.contacts.length === 1
      && !JSON.stringify(yairContacts.json).includes('dismiss@shamir.school')
      && yairContacts.json.contacts.every((c) => c.key === 'yair')
      && !JSON.stringify(yairContacts.json).includes('542445471')
      && !JSON.stringify(yairContacts.json).includes('505727504'));
    const ellaContacts = await req('/api/school-contacts', { token: ellaShopToken });
    check('contacts école : Ella voit רז seulement',
      ellaContacts.json.contacts.length === 1 && ellaContacts.json.contacts[0].key === 'ella'
      && ellaContacts.json.contacts[0].phone === '+972542445471'
      && !JSON.stringify(ellaContacts.json).includes('546389081'));
    const liroyContacts = await req('/api/school-contacts', { token: liroyTtLogin.json.token });
    check('contacts école : לירוי voit מיתר + רותם seulement',
      liroyContacts.json.contacts.length === 2
      && liroyContacts.json.contacts.every((c) => c.key === 'liroy')
      && liroyContacts.json.contacts.some((c) => c.phone === '+972546644698'));
    check('app.js : École 3 zones collapse, icônes téléphone/Gmail, tel:/mailto:',
      appJs.text.includes('data-school-zone') && appJs.text.includes('contactsHtml()')
      && appJs.text.includes("zoneNotes: 'Notes'") && appJs.text.includes("zoneNotes: 'ציונים'")
      && appJs.text.includes("zonePlanning: 'Planning'") && appJs.text.includes("zonePlanning: 'מ. שעות'")
      && appJs.text.includes("zoneContacts: 'Contacts école'") && appJs.text.includes("zoneContacts: 'אנשי קשר'")
      && appJs.text.includes('href="tel:') && appJs.text.includes("'mailto:' + c.email")
      && appJs.text.includes("encodeURIComponent(c.mailSubject")
      && appJs.text.includes("encodeURIComponent(c.mailBody")
      && appJs.text.includes("icon('phone')") && appJs.text.includes("icon('gmail')")
      && appJs.text.includes('#4285f4') && appJs.text.includes('#ea4335')
      && appJs.text.includes('viewBox="0 0 48 36"') && appJs.text.includes('#c5221f') && appJs.text.includes('#fbbc04') && appJs.text.includes('#34a853')
      && !appJs.text.includes('ttShortSummary')
      && appJs.text.includes("zoneHeaderHtml('planning', 'cal', t('zonePlanning'), '', open")
      && stylesCss.text.includes('.grades-card.contacts-card{border-inline-start-color:#8b5cf6}')
      && stylesCss.text.includes('.contact-action-phone{background:#16a34a')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-card.contacts-card'));
    await req('/api/users/' + liroyTtMember.json.user.id, { method: 'DELETE', token: adminToken });
    check('app.js : onglet École / בית ספר + emplois du temps en collapse FR/HE',
      appJs.text.includes("tabExams: 'École'") && appJs.text.includes("tabExams: 'בית ספר'")
      && appJs.text.includes('timetablesHtml()') && appJs.text.includes('data-tt-toggle')
      && appJs.text.includes("ttMine: 'Mon planning'") && appJs.text.includes("ttOf: 'Planning de {name}'")
      && appJs.text.includes("ttOfVowel: 'Planning d’{name}'")
      && appJs.text.includes("ttMine: 'המערכת שלי'") && appJs.text.includes("ttOf: 'מ. שעות של {name}'")
      && !appJs.text.includes("ttOf: 'מערכת שעות של {name}'") && !appJs.text.includes("ttOf: 'מערכת שעות {name}'")
      && appJs.text.includes('class="tt-heading"') && appJs.text.includes('class="tt-summary"')
      && appJs.text.includes("t('ttTodayDone', { time: last.end })")
      && !appJs.text.includes("last.end.replace(':', 'h')")
      && stylesCss.text.includes('.grades-card.tt-card{border-inline-start-color:#0d9488}')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-card.tt-card{border-inline-start-color:#2dd4bf}')
      && stylesCss.text.includes('.tt-title{white-space:nowrap'));

    const adminGradesAgain = await req('/api/grades', { token: adminToken });
    check('notes : seed idempotent, toujours 27 sans doublon',
      adminGradesAgain.json.grades.length === 27
      && new Set(adminGradesAgain.json.grades.map((g) => g.id)).size === 27);
    check('notes : sous-collapse par enfant avec notes seulement, Ella/Liroy sans notes masqués, aucun résumé dans le menu général ציונים', appJs.text.includes('data-grade-child') && appJs.text.includes('gradeChildOpen') && appJs.text.includes("t('gradesOf'") && appJs.text.includes("t('gradesMine')") && appJs.text.includes("zoneHeaderHtml('notes', 'chart', t('zoneNotes'), '', open") && !appJs.text.includes('const summaries = [...byChild.entries()]'));
    check('app.js : notes en collapse dans Contrôles, aucun onglet notes, FR/HE',
      appJs.text.includes('gradesHtml()') && appJs.text.includes('data-school-zone')
      && appJs.text.includes('data-grade-subject')
      && appJs.text.includes("gradesMine: 'Mes notes'") && appJs.text.includes("gradesMine: 'הציונים שלי'")
      && !appJs.text.includes('data-tab="notes"') && stylesCss.text.includes('.grades-card{')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-card{'));
    check('notes couleurs : >=80 vert (80 vert), 60-79 orange, <60 rouge, clair et sombre',
      appJs.text.includes('function gradeTone(grade)')
      && appJs.text.includes('if (n >= 80) return \'grade-good\';')
      && !appJs.text.includes('if (n > 80) return \'grade-good\';')
      && appJs.text.includes('if (n >= 60) return \'grade-mid\';')
      && appJs.text.includes("return 'grade-low';")
      && appJs.text.includes('class="${gradeTone(g.grade)}"')
      && stylesCss.text.includes('.grades-row strong.grade-good{color:#12805c}')
      && stylesCss.text.includes('.grades-row strong.grade-mid{color:#d97706}')
      && stylesCss.text.includes('.grades-row strong.grade-low{color:#d92d20}')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-row strong.grade-good{color:#30d158}')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-row strong.grade-mid{color:#ff9f0a}')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-row strong.grade-low{color:#ff453a}'));
    check('notes flèches : ▲ vert progression, ▼ rouge régression vs note précédente même matière, = gris, plus ancienne sans flèche, FR/HE clair/sombre',
      appJs.text.includes('function gradeTrend(grade, previousGrade)')
      && appJs.text.includes("if (previousGrade == null) return null;")
      && appJs.text.includes("symbol: '▲'") && appJs.text.includes("symbol: '▼'")
      && appJs.text.includes("symbol: '='")
      && appJs.text.includes('gradeTrend(g.grade, rows[i + 1] ? rows[i + 1].grade : null)')
      && appJs.text.includes("gradeUp: 'Progression par rapport à la note précédente'")
      && appJs.text.includes("gradeDown: 'Régression par rapport à la note précédente'")
      && appJs.text.includes("gradeUp: 'שיפור לעומת הציון הקודם'")
      && appJs.text.includes("gradeDown: 'ירידה לעומת הציון הקודם'")
      && stylesCss.text.includes('.grade-trend-up{color:#12805c}')
      && stylesCss.text.includes('.grade-trend-down{color:#d92d20}')
      && stylesCss.text.includes('html[data-theme="dark"] .grade-trend-up{color:#30d158}')
      && stylesCss.text.includes('html[data-theme="dark"] .grade-trend-down{color:#ff453a}'));
    check('notes moyenne matière : au milieu entre matière et nombre, code couleur >=80/60-79/<60, FR/HE clair/sombre',
      appJs.text.includes('function gradeAverage(rows)')
      && appJs.text.includes('function gradeAverageText(rows)')
      && appJs.text.includes("gradesAverage: 'Moy. {n}'")
      && appJs.text.includes("gradesAverage: 'ממוצע {n}'")
      && appJs.text.includes('class="grades-average ${gradeTone(average)}"')
      && appJs.text.indexOf('class="grades-subject-name"') < appJs.text.indexOf('class="grades-average')
      && appJs.text.indexOf('class="grades-average') < appJs.text.indexOf('class="grades-count"')
      && stylesCss.text.includes('.grades-subject-toggle{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto')
      && stylesCss.text.includes('.grades-average.grade-good{color:#12805c')
      && stylesCss.text.includes('.grades-average.grade-mid{color:#b45309')
      && stylesCss.text.includes('.grades-average.grade-low{color:#d92d20')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-average.grade-good{color:#30d158')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-average.grade-mid{color:#ff9f0a')
      && stylesCss.text.includes('html[data-theme="dark"] .grades-average.grade-low{color:#ff453a'));
    /* Visibilité (יונתן 2026-12-26 19:59, clarifié 20:00) : admins
       (Yonathan + Deborah mise admin) voient tout ; Ella/Yair seulement
       ce qui les concerne + tâches à plusieurs pas encore prises.
       Calendrier = mêmes listes filtrées serveur. Courses partagées. */
    const debVis = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Deborah', username: 'deborah-vis', password: 'secret6', role: 'admin' } });
    const debVisId = debVis.json.user.id;
    const debVisToken = (await req('/api/login', { method: 'POST', body: { username: 'deborah-vis', password: 'secret6' } })).json.token;
    const visDue = Date.now() + 3 * 86400000;
    const mkVis = async (title, body) => (await req('/api/tasks', { method: 'POST', token: adminToken,
      body: { title, dueAt: visDue, reminderSpecs: [], ...body } })).json.task;
    const tEllaOnly = await mkVis('Visibilité Ella seulement', { assigneeIds: [ellaId] });
    const tYairOnly = await mkVis('Visibilité Yair seulement', { assigneeIds: [yairId] });
    const tFamily = await mkVis('Visibilité toute la famille', { allFamily: true });
    const tParents = await mkVis('Visibilité récupérer Liroy pas encore pris', { assigneeIds: [admin.json.user.id, debVisId] });
    const seenIds = async (token) => new Set(((await req('/api/tasks', { token })).json.tasks || []).map((t) => t.id));
    const [ellaTaskIds, yairTaskIds, debTaskIds, adminTaskIds] = await Promise.all(
      [ellaShopToken, yairToken, debVisToken, adminToken].map(seenIds));
    check('tâches visibilité : Ella voit les siennes + famille + pas encore prises, pas celle de Yair',
      ellaTaskIds.has(tEllaOnly.id) && ellaTaskIds.has(tFamily.id) && ellaTaskIds.has(tParents.id)
      && !ellaTaskIds.has(tYairOnly.id));
    check('tâches visibilité : Yair voit les siennes + famille + pas encore prises, pas celle d’Ella',
      yairTaskIds.has(tYairOnly.id) && yairTaskIds.has(tFamily.id) && yairTaskIds.has(tParents.id)
      && !yairTaskIds.has(tEllaOnly.id));
    check('tâches visibilité : Deborah admin et Yonathan admin voient tout',
      [tEllaOnly, tYairOnly, tFamily, tParents].every((t) => debTaskIds.has(t.id) && adminTaskIds.has(t.id)));
    const debExams = await req('/api/exams', { token: debVisToken });
    check('contrôles visibilité : Deborah admin voit Ella et Yair',
      debExams.json.exams.length === 2
      && debExams.json.exams.some((e) => e.childId === ellaId)
      && debExams.json.exams.some((e) => e.childId === yairId));
    const ellaPatchYair = await req('/api/tasks/' + tYairOnly.id,
      { method: 'PATCH', token: ellaShopToken, body: { done: true } });
    check('tâches visibilité : Ella ne peut pas agir sur la tâche de Yair (404)',
      ellaPatchYair.status === 404);
    /* Ella prend la tâche pas encore prise : elle reste chez elle,
       disparaît de chez Yair, les admins la voient toujours. */
    const ellaClaim = await req('/api/tasks/' + tParents.id,
      { method: 'PATCH', token: ellaShopToken, body: { claim: true } });
    const [ellaAfter, yairAfter, debAfter] = await Promise.all(
      [ellaShopToken, yairToken, debVisToken].map(seenIds));
    check('tâches visibilité : Ella prend la tâche libre, Yair ne la voit plus, admin oui',
      ellaClaim.status === 200 && ellaAfter.has(tParents.id)
      && !yairAfter.has(tParents.id) && debAfter.has(tParents.id));
    const debDoneElla = await req('/api/tasks/' + tEllaOnly.id,
      { method: 'PATCH', token: debVisToken, body: { done: true } });
    check('tâches visibilité : Deborah admin peut cocher fait pour Ella', debDoneElla.status === 200);
    const shopShared = await req('/api/shopping', { method: 'POST', token: ellaShopToken,
      body: { name: 'Visibilité courses partagées', store: 'other' } });
    const yairShop = await req('/api/shopping', { token: yairToken });
    check('courses : toujours partagées en famille (Yair voit l’article d’Ella)',
      shopShared.status === 201 && yairShop.json.items.some((i) => i.id === shopShared.json.item.id));
    if (shopShared.json.item) await req('/api/shopping/' + shopShared.json.item.id, { method: 'DELETE', token: adminToken });
    /* Noms selon le spectateur (יונתן 21:21) : Ella/Yair voient
       אבא/אמא (Papa/Maman), Yonathan/Deborah voient les vrais prénoms.
       Depuis le 2026-12-27 21:50, un enfant qui crée une tâche ne
       peut plus l'assigner aux parents : elle est pour lui-même.
       Papa/Maman reste vérifié par les textes client/serveur ci-dessous,
       et les vrais prénoms via la création admin. */
    const yonVis = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Yonathan', username: 'yonathan-vis', password: 'secret7', role: 'admin' } });
    const yonVisId = yonVis.json.user.id;
    const nameTask = async (token) => req('/api/tasks', { method: 'POST', token,
      body: { title: 'Noms parents test', dueAt: visDue, reminderSpecs: [], assigneeIds: [yonVisId, debVisId] } });
    const nameByElla = await nameTask(ellaShopToken);
    check('noms : Ella crée pour elle-même seulement (Moi, pas les parents)',
      nameByElla.json.task.assigneeIds.join(',') === ellaId
      && nameByElla.json.noDeviceAssignees.includes('Moi')
      && !nameByElla.json.noDeviceAssignees.includes('Papa') && !nameByElla.json.noDeviceAssignees.includes('Maman')
      && !nameByElla.json.noDeviceAssignees.includes('Yonathan') && !nameByElla.json.noDeviceAssignees.includes('Deborah'),
      JSON.stringify(nameByElla.json.noDeviceAssignees));
    const nameByYair = await nameTask(yairToken);
    check('noms : Yair crée pour lui-même seulement (pas אבא/אמא ni יונתן/דבורה)',
      nameByYair.json.task.assigneeIds.join(',') === yairId
      && !nameByYair.json.noDeviceAssignees.includes('אבא') && !nameByYair.json.noDeviceAssignees.includes('אמא')
      && !nameByYair.json.noDeviceAssignees.includes('יונתן') && !nameByYair.json.noDeviceAssignees.includes('דבורה'),
      JSON.stringify(nameByYair.json.noDeviceAssignees));
    const nameByParent = await nameTask(adminToken);
    check('noms : parent voit Yonathan/Deborah normalement',
      nameByParent.json.noDeviceAssignees.includes('Yonathan') && nameByParent.json.noDeviceAssignees.includes('Deborah'),
      JSON.stringify(nameByParent.json.noDeviceAssignees));
    for (const r of [nameByElla, nameByYair, nameByParent]) {
      if (r.json.task) await req('/api/tasks/' + r.json.task.id, { method: 'DELETE', token: adminToken });
    }
    /* Soi-même = אני / Moi (יונתן 21:24), partout. Enfant : tâche
       pour lui-même seulement. Admin : Moi + l'autre parent. */
    const selfTask = async (token, assigneeIds) => req('/api/tasks', { method: 'POST', token,
      body: { title: 'Noms soi test', dueAt: visDue, reminderSpecs: [], assigneeIds } });
    const selfByElla = await selfTask(ellaShopToken, [ellaId, yonVisId, debVisId]);
    check('noms : Ella se voit Moi (pas Ella), tâche pour elle-même seulement',
      selfByElla.json.task.assigneeIds.join(',') === ellaId
      && selfByElla.json.noDeviceAssignees.includes('Moi')
      && !selfByElla.json.noDeviceAssignees.includes('Papa')
      && !selfByElla.json.noDeviceAssignees.includes('Maman')
      && !selfByElla.json.noDeviceAssignees.includes('Ella'),
      JSON.stringify(selfByElla.json.noDeviceAssignees));
    /* Yair du scénario a déjà un appareil abonné : compte Yair frais
       en hébreu pour vérifier אני dans l'avertissement sans appareil. */
    const yairFresh = await req('/api/users', { method: 'POST', token: adminToken,
      body: { name: 'Yair', username: 'yair-vis', password: 'secret8', language: 'he' } });
    const yairFreshLogin = await req('/api/login', { method: 'POST',
      body: { username: 'yair-vis', password: 'secret8' } });
    const selfByYair = await selfTask(yairFreshLogin.json.token,
      [yairFresh.json.user.id, yonVisId, debVisId]);
    check('noms : Yair se voit אני (pas יאיר), tâche pour lui-même seulement',
      selfByYair.json.task.assigneeIds.join(',') === yairFresh.json.user.id
      && selfByYair.json.noDeviceAssignees.includes('אני')
      && !selfByYair.json.noDeviceAssignees.includes('אבא')
      && !selfByYair.json.noDeviceAssignees.includes('אמא')
      && !selfByYair.json.noDeviceAssignees.includes('יאיר'),
      JSON.stringify(selfByYair.json.noDeviceAssignees));
    const yonLogin = await req('/api/login', { method: 'POST',
      body: { username: 'yonathan-vis', password: 'secret7' } });
    const selfByYon = await selfTask(yonLogin.json.token, [yonVisId, debVisId]);
    check('noms : Yonathan se voit Moi (pas Yonathan), Deborah normale',
      selfByYon.json.noDeviceAssignees.includes('Moi')
      && selfByYon.json.noDeviceAssignees.includes('Deborah')
      && !selfByYon.json.noDeviceAssignees.includes('Yonathan'),
      JSON.stringify(selfByYon.json.noDeviceAssignees));
    const debLogin = await req('/api/login', { method: 'POST',
      body: { username: 'deborah-vis', password: 'secret6' } });
    const selfByDeb = debLogin.json.token
      ? await selfTask(debLogin.json.token, [debVisId, yonVisId]) : { json: {} };
    check('noms : Deborah se voit Moi (pas Deborah), Yonathan normal',
      !debLogin.json.token || (selfByDeb.json.noDeviceAssignees.includes('Moi')
      && selfByDeb.json.noDeviceAssignees.includes('Yonathan')
      && !selfByDeb.json.noDeviceAssignees.includes('Deborah')),
      JSON.stringify(selfByDeb.json.noDeviceAssignees));
    for (const r of [selfByElla, selfByYair, selfByYon, selfByDeb]) {
      if (r.json.task) await req('/api/tasks/' + r.json.task.id, { method: 'DELETE', token: adminToken });
    }
    await req('/api/users/' + yairFresh.json.user.id, { method: 'DELETE', token: adminToken });
    check('noms client/serveur : soi-même אני / Moi dans displayName',
      appJsPush.includes("if (me && u.id === me.id) return lang === 'he' ? 'אני' : 'Moi';")
      && serverJsPush.includes("if (viewer && u.id === viewer.id) return lang === 'he' ? 'אני' : 'Moi';"));
    await req('/api/users/' + yonVisId, { method: 'DELETE', token: adminToken });
    check('noms client : displayName selon spectateur + vrais noms en gestion admin',
      appJsPush.includes('isChildViewer') && appJsPush.includes("lang === 'he' ? 'אבא' : 'Papa'")
      && appJsPush.includes("lang === 'he' ? 'אמא' : 'Maman'")
      && appJsPush.includes('realDisplayName(u)') && appJsPush.includes('avatar(u, false, true, true)'));
    check('paramètres membre proposition A : champs doux étiquetés + toggles שפה/תפקיד + badge photo',
      appJsPush.includes("nameHeLabel: 'שם בעברית'") && appJsPush.includes("nameFrLabel: 'Nom en français'")
      && appJsPush.includes("languageShort: 'שפה'") && appJsPush.includes('name-fields')
      && appJsPush.includes('member-seg-row') && appJsPush.includes('avatar-badge')
      && appJsPush.includes('photo-remove'));
    check('noms serveur : notifications selon destinataire (tâches, claim, fait, courses, contrôles, localisation)',
      serverJsPush.includes('function displayName(u, lang, viewer)')
      && serverJsPush.includes('displayName(claimer, l, recipient)')
      && serverJsPush.includes('displayName(me, l, recipient)')
      && serverJsPush.includes('lang, recipient)'));
    for (const t of [tEllaOnly, tYairOnly, tFamily, tParents]) {
      await req('/api/tasks/' + t.id, { method: 'DELETE', token: adminToken });
    }
    await req('/api/users/' + debVisId, { method: 'DELETE', token: adminToken });
    await req('/api/exams/' + visExamElla.json.exam.id, { method: 'DELETE', token: adminToken });
    await req('/api/exams/' + visExamYair.json.exam.id, { method: 'DELETE', token: adminToken });
    const delAdmin = await req('/api/tasks/' + taskId, { method: 'DELETE', token: adminToken });
    check('admin peut supprimer', delAdmin.status === 200);

    const noInvite = await req('/api/register', { method: 'POST', body: { name: 'Intrus', username: 'intrus', password: 'secret1' } });
    check('inscription sans code famille refusée', noInvite.status === 403);

    /* Seed semaine Ella/Yair (approuvé 2026-12-26) : idempotent. */
    {
      const { seedWeekEllaYair, SEED_WEEK_KEY } = require('./server');
      const state = { users: [
        { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן', role: 'admin' },
        { id: 'u-yair', username: 'yair', name: 'Yair', nameFr: 'Yair', nameHe: 'יאיר', role: 'normal' },
        { id: 'u-ella', username: 'ella', name: 'Ella', nameFr: 'Ella', nameHe: 'אלה', role: 'normal' },
      ], tasks: [], exams: [] };
      const first = seedWeekEllaYair(state, Date.UTC(2026, 11, 26, 12, 42));
      const second = seedWeekEllaYair(state, Date.UTC(2026, 11, 26, 13, 0));
      check('seed semaine : 5 tâches + 3 contrôles/devoirs, idempotent sans doublon',
        first === true && second === false && state.tasks.length === 5 && state.exams.length === 3
        && !!state.seeds[SEED_WEEK_KEY],
        JSON.stringify({ t: state.tasks.length, e: state.exams.length }));
      check('seed semaine : créateur Yonathan, titres FR/HE, rappels explicites',
        state.tasks.every((t) => t.createdBy === 'u-yon' && t.titles.fr && t.titles.he && t.reminders.length >= 2)
        && state.tasks.some((t) => t.titles.he.includes('שיעורי בית במקרא'))
        && state.tasks.some((t) => t.titles.fr === "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école"
          && t.titles.he === 'ללכת למזכירות לקחת אישור למכבי על שבירת שורש כף היד בבית הספר')
        && state.exams.some((e) => e.type === 'exam' && e.subjects.he === 'מתמטיקה' && e.reminderSpecs.join(',') === 'd2,veille')
        && state.exams.filter((e) => e.type === 'homework').length === 2);
      check('seed semaine : dates Jérusalem (dim. 27 08:00 = 06:00Z, jeu. 31 12:15 = 10:15Z)',
        state.tasks.some((t) => new Date(t.dueAt).toISOString() === '2026-12-27T06:00:00.000Z')
        && state.tasks.some((t) => new Date(t.dueAt).toISOString() === '2026-12-31T10:15:00.000Z'));
      {
        const { seedYairDoctor, SEED_YAIR_DOCTOR_KEY } = require('./server');
        const docState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
          { id: 'u-yair', username: 'yair', name: 'Yair', nameFr: 'Yair', nameHe: 'יאיר' },
          { id: 'u-deb', username: 'deborah', name: 'Deborah', nameFr: 'Deborah', nameHe: 'דבורה' },
        ], tasks: [] };
        const dFirst = seedYairDoctor(docState, Date.UTC(2026, 11, 26, 17, 52));
        const dSecond = seedYairDoctor(docState, Date.UTC(2026, 11, 26, 18, 0));
        const doc = docState.tasks[0];
        check('seed docteur Yair : 1 tâche idempotente, Yonathan/Yair/Deborah, 3 janv. 18:10 Jérusalem',
          dFirst === true && dSecond === false && docState.tasks.length === 1
          && !!docState.seeds[SEED_YAIR_DOCTOR_KEY]
          && doc.assigneeIds.join(',') === 'u-yon,u-yair,u-deb'
          && new Date(doc.dueAt).toISOString() === '2027-01-03T16:10:00.000Z',
          JSON.stringify(doc));
        check('seed docteur Yair : titres FR sans hébreu / HE sans latin, rappels 2j et 1j avant 20h',
          !/[\u0590-\u05FF]/.test(doc.titles.fr) && !/[A-Za-zÀ-ÿ]/.test(doc.titles.he)
          && doc.reminderSpecs.join(',') === 'd2,veille'
          && doc.reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2027-01-01T18:00:00.000Z,2027-01-02T18:00:00.000Z',
          JSON.stringify(doc.reminders));
      }
      {
        const { seedYairMedicines, SEED_YAIR_MEDICINES_KEY } = require('./server');
        const medState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
        ], tasks: [] };
        const mFirst = seedYairMedicines(medState, Date.UTC(2026, 11, 27, 16, 13));
        const mSecond = seedYairMedicines(medState, Date.UTC(2026, 11, 27, 16, 20));
        const med = medState.tasks[0];
        check('seed médicaments Yair : 1 tâche idempotente, Yonathan seul, ven. 1er janv. 08:00 Jérusalem',
          mFirst === true && mSecond === false && medState.tasks.length === 1
          && !!medState.seeds[SEED_YAIR_MEDICINES_KEY]
          && med.assigneeIds.join(',') === 'u-yon' && med.createdBy === 'u-yon'
          && new Date(med.dueAt).toISOString() === '2027-01-01T06:00:00.000Z',
          JSON.stringify(med));
        check('seed médicaments Yair : titres FR/HE, rappels 07:30 et 08:00 Jérusalem',
          med.titles.fr === 'Aller chercher les médicaments de Yair'
          && med.titles.he === 'ללכת לקחת את התרופות של יאיר'
          && med.reminderSpecs.join(',') === 'm30,exact'
          && med.reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2027-01-01T05:30:00.000Z,2027-01-01T06:00:00.000Z',
          JSON.stringify(med.reminders));
      }

      {
        const { seedYonathanHapoalim, SEED_YONATHAN_HAPOALIM_KEY } = require('./server');
        const hapState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
        ], tasks: [] };
        const hFirst = seedYonathanHapoalim(hapState, Date.UTC(2026, 11, 28, 19, 30));
        const hSecond = seedYonathanHapoalim(hapState, Date.UTC(2026, 11, 28, 19, 31));
        const hap = hapState.tasks[0];
        check('seed Hapoalim Yonathan : 1 tâche idempotente, Yonathan seul, 4 janv. 12:00 Jérusalem',
          hFirst === true && hSecond === false && hapState.tasks.length === 1
          && !!hapState.seeds[SEED_YONATHAN_HAPOALIM_KEY]
          && hap.assigneeIds.join(',') === 'u-yon' && hap.createdBy === 'u-yon'
          && new Date(hap.dueAt).toISOString() === '2027-01-04T10:00:00.000Z',
          JSON.stringify(hap));
        check('seed Hapoalim Yonathan : titres FR/HE, rappels 29 déc. midi et 4 janv. midi Jérusalem',
          hap.titles.fr === "Retrait d'argent à la banque Hapoalim"
          && hap.titles.he === 'משיכת כסף מבנק הפועלים'
          && hap.reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2026-12-29T10:00:00.000Z,2027-01-04T10:00:00.000Z',
          JSON.stringify(hap.reminders));
      }
      {
        const { seedEllaMathsRetake, SEED_ELLA_MATHS_RETAKE_KEY } = require('./server');
        const retakeState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
          { id: 'u-ella', username: 'ella', name: 'Ella', nameFr: 'Ella', nameHe: 'אלה' },
        ], exams: [] };
        const rFirst = seedEllaMathsRetake(retakeState, Date.UTC(2026, 11, 29, 6, 42));
        const rSecond = seedEllaMathsRetake(retakeState, Date.UTC(2026, 11, 29, 6, 43));
        const retake = retakeState.exams[0];
        check('seed rattrapage maths Ella : 1 מבחן idempotent, mardi 5 janv. 2027, Ella seulement',
          rFirst === true && rSecond === false && retakeState.exams.length === 1
          && !!retakeState.seeds[SEED_ELLA_MATHS_RETAKE_KEY]
          && retake.type === 'exam' && retake.childId === 'u-ella'
          && retake.date === '2027-01-05' && retake.subjects.fr === 'Maths'
          && retake.subjects.he === 'מתמטיקה'
          && new Date(retake.dueAt).toISOString() === '2027-01-05T06:00:00.000Z',
          JSON.stringify(retake));
        check('seed rattrapage maths Ella : rappels 14:30 Jérusalem chaque jour sauf Shabbat 2 janv.',
          retake.reminderSpecs.join(',') === 'daily1430'
          && retake.reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2026-12-29T12:30:00.000Z,2026-12-30T12:30:00.000Z,2026-12-31T12:30:00.000Z,2027-01-01T12:30:00.000Z,2027-01-03T12:30:00.000Z,2027-01-04T12:30:00.000Z',
          JSON.stringify(retake.reminders));
      }
      {
        const { seedWeddingPassportReminders, SEED_WEDDING_PASSPORT_KEY } = require('./server');
        const wpState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
        ], tasks: [] };
        const wFirst = seedWeddingPassportReminders(wpState, Date.UTC(2026, 11, 29, 10, 35));
        const wSecond = seedWeddingPassportReminders(wpState, Date.UTC(2026, 11, 29, 10, 36));
        check('seed mariage Déborah + passeport לירוי : 3 tâches idempotentes, Yonathan seul',
          wFirst === true && wSecond === false && wpState.tasks.length === 3
          && !!wpState.seeds[SEED_WEDDING_PASSPORT_KEY]
          && wpState.tasks.every((t) => t.assigneeIds.join(',') === 'u-yon' && t.createdBy === 'u-yon'),
          JSON.stringify(wpState.tasks));
        check('seed mariage Déborah : 20 janv. 2027 09:00 Jérusalem, rappel à l’heure, titres FR/HE sans mélange',
          new Date(wpState.tasks[0].dueAt).toISOString() === '2027-01-20T07:00:00.000Z'
          && wpState.tasks[0].reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2027-01-20T07:00:00.000Z'
          && !/[\u0590-\u05FF]/.test(wpState.tasks[0].titles.fr)
          && !/[A-Za-z]/.test(wpState.tasks[0].titles.he),
          JSON.stringify(wpState.tasks[0]));
        check('seed passeport לירוי : agra 11 mars 09:32, rendez-vous 18 mars 11:48 rappelé 17 mars 09:32 Jérusalem',
          new Date(wpState.tasks[1].dueAt).toISOString() === '2027-03-11T07:32:00.000Z'
          && wpState.tasks[1].reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2027-03-11T07:32:00.000Z'
          && new Date(wpState.tasks[2].dueAt).toISOString() === '2027-03-18T09:48:00.000Z'
          && wpState.tasks[2].reminders.map((r) => new Date(r.at).toISOString()).join(',')
            === '2027-03-17T07:32:00.000Z'
          && wpState.tasks[2].titles.fr.includes('168 rue Zeev Jabotinsky')
          && wpState.tasks[2].titles.he.includes("זאב ז'בוטינסקי 168"),
          JSON.stringify(wpState.tasks.slice(1)));
      }
      {
        const { seedMeitarWorkshops, SEED_MEITAR_WORKSHOPS_KEY } = require('./server');
        const mwState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן' },
        ], tasks: [] };
        const mFirst = seedMeitarWorkshops(mwState, Date.UTC(2026, 11, 29, 11, 44));
        const mSecond = seedMeitarWorkshops(mwState, Date.UTC(2026, 11, 29, 11, 45));
        check('seed ateliers Meitar : 3 tâches idempotentes, Yonathan seul',
          mFirst === true && mSecond === false && mwState.tasks.length === 3
          && !!mwState.seeds[SEED_MEITAR_WORKSHOPS_KEY]
          && mwState.tasks.every((t) => t.assigneeIds.join(',') === 'u-yon' && t.createdBy === 'u-yon'),
          JSON.stringify(mwState.tasks));
        check('seed ateliers Meitar : lundis 18, 25 janv. et 1er févr. 2027 20:00 Jérusalem, rappel veille 20:00',
          mwState.tasks.map((t) => new Date(t.dueAt).toISOString()).join(',')
            === '2027-01-18T18:00:00.000Z,2027-01-25T18:00:00.000Z,2027-02-01T18:00:00.000Z'
          && mwState.tasks.every((t) => t.reminderSpecs.join(',') === 'veille')
          && mwState.tasks.map((t) => new Date(t.reminders[0].at).toISOString()).join(',')
            === '2027-01-17T18:00:00.000Z,2027-01-24T18:00:00.000Z,2027-01-31T18:00:00.000Z',
          JSON.stringify(mwState.tasks));
        check('seed ateliers Meitar : titres FR/HE sans mélange, horaire 20:00-21:30',
          mwState.tasks.every((t) => t.titles.fr.includes('Meitar')
            && t.titles.fr.includes('20:00-21:30')
            && !/[\u0590-\u05FF]/.test(t.titles.fr)
            && t.titles.he.includes('מיתר')
            && t.titles.he.includes('שלי חרמץ')
            && t.titles.he.includes('20:00-21:30')
            && !/[A-Za-z]/.test(t.titles.he)),
          JSON.stringify(mwState.tasks.map((t) => t.titles)));
      }
      {
        const { seedLiamBirthday, SEED_LIAM_BIRTHDAY_KEY, nextOccurrence, taskReminderEmoji,
          isNotificationOnlyTask, isBirthdayTitle, isBirthdayTask, isTaskDisplayed, canSeeTask, reminderTargetsForTask } = require('./server');
        const lbState = { users: [
          { id: 'u1', username: 'yonathan', name: 'Yonathan' },
          { id: 'u2', username: 'deborah', name: 'Deborah' },
          { id: 'u3', username: 'yair', name: 'Yair' },
          { id: 'u4', username: 'ella', name: 'Ella' },
          { id: 'u5', username: 'liroy', name: 'Liroy' },
        ], tasks: [] };
        const lFirst = seedLiamBirthday(lbState, Date.UTC(2026, 11, 30, 15, 6));
        const lSecond = seedLiamBirthday(lbState, Date.UTC(2026, 11, 30, 15, 7));
        check('seed anniversaire Liam : 1 tâche idempotente, toute la famille',
          lFirst === true && lSecond === false && lbState.tasks.length === 1
          && !!lbState.seeds[SEED_LIAM_BIRTHDAY_KEY]
          && lbState.tasks[0].assigneeIds.join(',') === 'u1,u2,u3,u4,u5',
          JSON.stringify(lbState.tasks));
        check('seed anniversaire Liam : 2 janv. 2027 15:00 Jérusalem, rappel jour même 15:00, annuel',
          new Date(lbState.tasks[0].dueAt).toISOString() === '2027-01-02T13:00:00.000Z'
          && lbState.tasks[0].reminderSpecs.join(',') === 'exact'
          && new Date(lbState.tasks[0].reminders[0].at).toISOString() === '2027-01-02T13:00:00.000Z'
          && lbState.tasks[0].recurrence.type === 'yearly'
          && new Date(nextOccurrence(lbState.tasks[0].dueAt, lbState.tasks[0].recurrence)).toISOString() === '2028-01-02T13:00:00.000Z'
          && taskReminderEmoji(lbState.tasks[0]) === '🎂',
          JSON.stringify(lbState.tasks[0]));
        check('anniversaire Liam : hors liste Tâches, notification toute la famille gardée',
          isNotificationOnlyTask(lbState.tasks[0])
          && lbState.tasks[0].claim === null
          && lbState.users.every((u) => canSeeTask(lbState.tasks[0], u))
          && reminderTargetsForTask(lbState.tasks[0], lbState.tasks[0].reminders[0], lbState.users).join(',') === 'u1,u2,u3,u4,u5'
          && isBirthdayTitle("Anniversaire de Liam aujourd'hui")
          && isBirthdayTitle('יום הולדת לליאם היום')
          && !isBirthdayTitle("Acheter un cadeau d'anniversaire pour Liam")
          && isBirthdayTask(lbState.tasks[0])
          && isTaskDisplayed(lbState.tasks[0]) === false
          && isTaskDisplayed({ title: "Acheter un cadeau d'anniversaire pour Liam", notificationOnly: false }) === true
          && isTaskDisplayed({ title: 'יום הולדת לליאם היום', titles: { fr: "Anniversaire de Liam aujourd'hui", he: 'יום הולדת לליאם היום' }, notificationOnly: true }) === false,
          JSON.stringify(lbState.tasks[0]));
        {
          const appJsBirthday = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
          const serverJsBirthday = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
          const stylesBirthday = fs.readFileSync(path.join(__dirname, 'public', 'styles.css'), 'utf8');
          check('anniversaires : agenda vert seulement, hors Tâches/compteurs, API envoie pour agenda',
            appJsBirthday.includes('function displayTasks()')
            && appJsBirthday.includes('const shown = displayTasks();')
            && appJsBirthday.includes('for (const task of displayTasks())')
            && appJsBirthday.includes('displayTasks().find((x) => x.id === calSelected.id)')
            && appJsBirthday.includes('function calBirthdayItemsForDay(day)')
            && appJsBirthday.includes('cal-dot birthday')
            && appJsBirthday.includes("calLegendBirthday: 'Anniversaire'")
            && appJsBirthday.includes("calLegendBirthday: 'יום הולדת'")
            && appJsBirthday.includes("rec.type === 'yearly'")
            && appJsBirthday.includes('...calBirthdayItemsForDay(day)')
            && serverJsBirthday.includes('db.tasks.filter((task) => canSeeTask(task, me)).sort')
            && !serverJsBirthday.includes('canSeeTask(task, me) && isTaskDisplayed(task)'));
          check('agenda : ronds bleu/orange/vert même taille, détail réduit à 10px, pas de rond courses',
            stylesBirthday.includes('.cal-dot.task{background:#0176d3}')
            && stylesBirthday.includes('.cal-dot.exam{background:#f59e0b}')
            && stylesBirthday.includes('.cal-dot.birthday{background:#00a651}')
            && !stylesBirthday.includes('.cal-dot.shop')
            && stylesBirthday.includes('width:7px;height:7px;min-width:7px;min-height:7px;max-width:7px;max-height:7px')
            && stylesBirthday.includes('.cal-dot.big{width:10px;height:10px')
            && !stylesBirthday.includes('.cal-dot.big{width:14px'));
          check('agenda semaine/mois : 7 colonnes strictement égales minmax(0,1fr)',
            (stylesBirthday.match(/repeat\(7,minmax\(0,1fr\)\)/g) || []).length === 3
            && stylesBirthday.includes('.cal-week-day{display:flex')
            && stylesBirthday.includes('min-width:0;width:100%;max-width:100%;overflow:hidden;margin:0')
            && !stylesBirthday.includes('grid-template-columns:repeat(7,1fr)'));
          check('agenda mois/semaine : jour sans point sans classe empty, hauteurs verrouillees',
            appJsBirthday.includes('cal-dots cal-dots-none')
            && !appJsBirthday.includes('cal-dots empty')
            && stylesBirthday.includes('.cal-dots-none{color:transparent}')
            && stylesBirthday.includes('grid-auto-rows:52px')
            && stylesBirthday.includes('height:52px;min-height:52px;max-height:52px')
            && stylesBirthday.includes('grid-auto-rows:78px')
            && stylesBirthday.includes('height:78px;min-height:78px;max-height:78px')
            && stylesBirthday.includes('height:8px;min-height:8px;max-height:8px;padding:0;margin:0;border:0'));
          check('agenda : toujours vue semaine actuelle a l entree, comme premiere photo',
            appJsBirthday.includes("let calView = 'week'")
            && appJsBirthday.includes("if (tab === 'calendrier') { calView = 'week'; calWeekOffset = 0; calWeekSelectedDay = null; calSelected = null; }"));
        }
        /* Migration : Liam déjà en ligne avec un claim -> notification seule. */
        lbState.tasks[0].notificationOnly = false;
        lbState.tasks[0].claim = { userId: 'u4', occurrenceDueAt: lbState.tasks[0].dueAt, at: 1 };
        check('anniversaire Liam : migration efface le claim et met notificationOnly',
          seedLiamBirthday(lbState) === true
          && lbState.tasks.length === 1
          && lbState.tasks[0].notificationOnly === true
          && lbState.tasks[0].claim === null
          && seedLiamBirthday(lbState) === false,
          JSON.stringify(lbState.tasks[0]));
      }
      {
        const { seedSelectedBirthdays, SEED_SELECTED_BIRTHDAYS_KEY, SELECTED_BIRTHDAYS,
          nextOccurrence, taskReminderEmoji, isBirthdayTask, isTaskDisplayed,
          canSeeTask, reminderTargetsForTask } = require('./server');
        const sbState = { users: [
          { id: 'u1', username: 'yonathan', name: 'Yonathan' },
          { id: 'u2', username: 'deborah', name: 'Deborah' },
          { id: 'u3', username: 'yair', name: 'Yair' },
          { id: 'u4', username: 'ella', name: 'Ella' },
          { id: 'u5', username: 'liroy', name: 'Liroy' },
        ], tasks: [] };
        const sbFirst = seedSelectedBirthdays(sbState, Date.UTC(2026, 11, 30, 19, 4));
        const sbSecond = seedSelectedBirthdays(sbState, Date.UTC(2026, 11, 30, 19, 5));
        check('seed anniversaires choisis : 14 tâches idempotentes, toute la famille',
          sbFirst === true && sbSecond === false && sbState.tasks.length === 14
          && SELECTED_BIRTHDAYS.length === 14
          && !!sbState.seeds[SEED_SELECTED_BIRTHDAYS_KEY]
          && sbState.tasks.every((t) => t.assigneeIds.join(',') === 'u1,u2,u3,u4,u5'
            && t.seedKey === SEED_SELECTED_BIRTHDAYS_KEY),
          JSON.stringify(sbState.tasks.map((t) => t.titles)));
        check('seed anniversaires choisis : dates 2027, 15:00 Jérusalem, rappel exact, annuel',
          sbState.tasks.map((t) => new Date(t.dueAt).toISOString()).join(',')
            === '2027-02-12T13:00:00.000Z,2027-02-16T13:00:00.000Z,2027-03-09T13:00:00.000Z,2027-03-18T13:00:00.000Z,2027-06-14T12:00:00.000Z,2027-07-30T12:00:00.000Z,2027-08-02T12:00:00.000Z,2027-09-03T12:00:00.000Z,2027-11-04T13:00:00.000Z,2027-11-28T13:00:00.000Z,2027-12-08T13:00:00.000Z,2027-12-10T13:00:00.000Z,2027-12-15T13:00:00.000Z,2027-12-21T13:00:00.000Z'
          && sbState.tasks.every((t) => t.reminderSpecs.join(',') === 'exact'
            && t.reminders[0].at === t.dueAt
            && t.recurrence.type === 'yearly'
            && new Date(nextOccurrence(t.dueAt, t.recurrence)).getUTCFullYear() === 2028
            && taskReminderEmoji(t) === '🎂'),
          JSON.stringify(sbState.tasks.map((t) => [t.titles.fr, new Date(t.dueAt).toISOString(), t.recurrence])));
        check('seed anniversaires choisis : noms FR/HE exacts demandés',
          sbState.tasks.map((t) => t.titles.he).join('|')
            === 'יום הולדת לסבא פרדי היום|יום הולדת לרובן היום|יום הולדת לאליאל היום|יום הולדת לדודה וונשה היום|יום הולדת של יונה היום|יום הולדת לשרה היום|יום הולדת לדוד מיקה היום|יום הולדת ללירן היום|יום הולדת לדוד אריה היום|יום הולדת לדודה דליה היום|יום הולדת לסבתא בבט היום|יום הולדת לסבתא ג\'וג\'ו היום|יום הולדת של ירון היום|יום הולדת לאלי היום'
          && sbState.tasks[0].titles.fr.includes('Papy Freddy')
          && sbState.tasks[4].titles.fr === "Anniversaire de Yona aujourd'hui"
          && sbState.tasks[6].titles.fr.includes('tonton Mika')
          && sbState.tasks[7].titles.fr.includes('Lirane')
          && sbState.tasks[8].titles.fr === "Anniversaire de tonton Arié aujourd'hui"
          && sbState.tasks[10].titles.fr.includes('Mamie Babette')
          && sbState.tasks[11].titles.fr.includes('Mamie Jojo')
          && sbState.tasks[3].titles.fr.includes('Tata Vava')
          && sbState.tasks[9].titles.fr.includes('Tata Dalia'),
          JSON.stringify(sbState.tasks.map((t) => t.titles)));
        check('anniversaires choisis : notification seule, hors Tâches, visibles agenda famille',
          sbState.tasks.every((t) => t.notificationOnly === true && t.claim === null
            && isBirthdayTask(t) && isTaskDisplayed(t) === false
            && sbState.users.every((u) => canSeeTask(t, u))
            && reminderTargetsForTask(t, t.reminders[0], sbState.users).join(',') === 'u1,u2,u3,u4,u5'),
          JSON.stringify(sbState.tasks));
        /* Migration : ancienne forme ambiguë du 15 déc. (« לירון »,
           lue Liron) -> « של ירון », Yaron sans ambiguïté, idempotent. */
        const yaronTask = sbState.tasks.find((t) => t.recurrence.month === 12 && t.recurrence.day === 15);
        yaronTask.titles.he = 'יום הולדת לירון היום';
        check('anniversaire 15 déc. : Yaron ירון pas Liron, migration של ירון',
          seedSelectedBirthdays(sbState) === true
          && yaronTask.titles.fr === "Anniversaire de Yaron aujourd'hui"
          && yaronTask.titles.he === 'יום הולדת של ירון היום'
          && isBirthdayTask(yaronTask)
          && seedSelectedBirthdays(sbState) === false,
          JSON.stringify(yaronTask.titles));
        /* Migration : anciens titres avec noms de famille
           (Messica/Zion, מסיקה/ציון) -> prénom seul FR/HE, sans doublon. */
        const legacyNames = [
          [2, 16, "Anniversaire de Ruben Messica aujourd'hui", 'יום הולדת לרובן מסיקה היום'],
          [3, 9, "Anniversaire d'Eliel Zion aujourd'hui", 'יום הולדת לאליאל ציון היום'],
          [7, 30, "Anniversaire de Sarah Messica aujourd'hui", 'יום הולדת לשרה מסיקה היום'],
          [11, 4, "Anniversaire de tonton Arié Zion aujourd'hui", 'יום הולדת לדוד אריה ציון היום'],
          [12, 21, "Anniversaire d'Elie Messica aujourd'hui", 'יום הולדת לאלי מסיקה היום'],
        ];
        for (const [m, d, fr, he] of legacyNames) {
          const t = sbState.tasks.find((x) => x.recurrence.month === m && x.recurrence.day === d);
          t.title = fr; t.titles = { fr, he };
          /* Bug réel 2026-12-30 : les entrées en ligne portent un
             ancien seedKey (v1/v2), pas le v4 courant. */
          t.seedKey = 'selected-birthdays-20261230-v2';
        }
        check('anniversaires : noms de famille Zion/Messica retires FR/HE, migration sans doublon',
          seedSelectedBirthdays(sbState) === true
          && sbState.tasks.length === 14
          && sbState.tasks.every((t) => !/Messica|Zion|מסיקה|ציון/.test(t.title + ' ' + t.titles.fr + ' ' + t.titles.he))
          && sbState.tasks.find((t) => t.recurrence.month === 2 && t.recurrence.day === 16).titles.fr === "Anniversaire de Ruben aujourd'hui"
          && sbState.tasks.find((t) => t.recurrence.month === 11 && t.recurrence.day === 4).titles.he === 'יום הולדת לדוד אריה היום'
          && seedSelectedBirthdays(sbState) === false,
          JSON.stringify(sbState.tasks.map((t) => t.titles)));
        /* Ajout 2026-12-30 22:16 : Yona le 14 juin, sur une base
           déjà en ligne en v4 sans Yona -> créé une seule fois. */
        sbState.tasks = sbState.tasks.filter((t) => !(t.recurrence.month === 6 && t.recurrence.day === 14));
        sbState.seeds = { 'selected-birthdays-20261230-v4': { at: 1, tasks: [] } };
        check('anniversaire Yona 14 juin : ajout sur base live v4, 15:00 annuel famille, idempotent',
          seedSelectedBirthdays(sbState) === true
          && sbState.tasks.length === 14
          && sbState.tasks.filter((t) => t.recurrence.month === 6 && t.recurrence.day === 14).length === 1
          && sbState.tasks.find((t) => t.recurrence.month === 6 && t.recurrence.day === 14).titles.fr === "Anniversaire de Yona aujourd'hui"
          && sbState.tasks.find((t) => t.recurrence.month === 6 && t.recurrence.day === 14).titles.he === 'יום הולדת של יונה היום'
          && new Date(sbState.tasks.find((t) => t.recurrence.month === 6 && t.recurrence.day === 14).dueAt).toISOString() === '2027-06-14T12:00:00.000Z'
          && seedSelectedBirthdays(sbState) === false
          && sbState.tasks.length === 14,
          JSON.stringify(sbState.tasks.map((t) => t.titles)));
      }
      {
        const { isAdmin, isSuperAdmin, ensureSuperAdmin, birthdayTitles, birthdaySummary,
          validBirthdayInput, nextBirthdayDue, sanitizeExport, seedLiamBirthday, seedSelectedBirthdays: seedSel2 } = require('./server');
        const roleState = { users: [
          { id: 'u-yon', username: 'yonathan', name: 'Yonathan', nameFr: 'Yonathan', nameHe: 'יונתן', role: 'admin' },
          { id: 'u-deb', username: 'deborah', name: 'Deborah', nameFr: 'Deborah', nameHe: 'דבורה', role: 'admin' },
          { id: 'u-ella', username: 'ella', name: 'Ella', role: 'normal' },
          { id: 'u-fake', username: 'fake', name: 'Fake', role: 'superadmin' },
        ], tasks: [], seeds: {} };
        check('Super admin : migration Yonathan seul, Deborah admin normale, faux superadmin rétrogradé',
          ensureSuperAdmin(roleState) === true
          && roleState.users[0].role === 'superadmin' && isSuperAdmin(roleState.users[0]) && isAdmin(roleState.users[0])
          && roleState.users[1].role === 'admin' && isAdmin(roleState.users[1]) && !isSuperAdmin(roleState.users[1])
          && roleState.users[3].role === 'admin' && !isSuperAdmin(roleState.users[3])
          && roleState.birthdaysManagedBySuperAdmin === true
          && ensureSuperAdmin(roleState) === false);
        check('Super admin : anciens seeds anniversaires ne recréent ni ne réimposent après gestion Super admin',
          seedLiamBirthday(roleState) === false && seedSel2(roleState) === false && roleState.tasks.length === 0);
        check('anniversaires Super admin : titres FR/HE prénom seul, validation date, prochaine échéance 15:00 Jérusalem',
          birthdayTitles('Elie', 'אלי').fr === "Anniversaire d'Elie aujourd'hui"
          && birthdayTitles('Elie', 'אלי').he === 'יום הולדת של אלי היום'
          && birthdayTitles('Papy Freddy', 'סבא פרדי').he === 'יום הולדת לסבא פרדי היום'
          && validBirthdayInput({ nameFr: 'Test', nameHe: 'טסט', month: 2, day: 29 }) !== null
          && validBirthdayInput({ nameFr: 'Test', nameHe: 'טסט', month: 2, day: 30 }) === null
          && new Date(nextBirthdayDue(1, 2, Date.UTC(2027, 0, 1, 8, 0))).toISOString() === '2027-01-02T13:00:00.000Z'
          && birthdaySummary({ id: 'b1', title: "Anniversaire d'Elie aujourd'hui", titles: { fr: "Anniversaire d'Elie aujourd'hui", he: 'יום הולדת לאלי היום' }, recurrence: { type: 'yearly', month: 12, day: 21 }, dueAt: Date.UTC(2027, 11, 21, 13) }).nameFr === 'Elie');
        const cleanExport = sanitizeExport({ ok: 1, passwordHash: 'x', salt: 'x', sessions: [{ tokenHash: 'x' }],
          pushSubs: [{ subscription: { endpoint: 'x', keys: { auth: 'x' } } }], vapid: { privateKey: 'x' },
          nested: { inviteCode: 'x', title: 'Garder' } });
        check('sauvegarde Super admin : aucun secret/session/abonnement push dans l’export nettoyé',
          cleanExport.ok === 1 && cleanExport.nested.title === 'Garder'
          && !JSON.stringify(cleanExport).includes('passwordHash')
          && !JSON.stringify(cleanExport).includes('tokenHash')
          && !JSON.stringify(cleanExport).includes('endpoint')
          && !JSON.stringify(cleanExport).includes('privateKey')
          && !JSON.stringify(cleanExport).includes('inviteCode'));
        const superRefused = await req('/api/superadmin/notifications', { token: adminToken });
        const superExportRefused = await req('/api/superadmin/export', { token: adminToken });
        const birthdayByAdmin = await req('/api/tasks', { method: 'POST', token: adminToken,
          body: { title: "Anniversaire de Test aujourd'hui", dueAt: Date.now() + 86400000, assigneeIds: [admin.json.user.id], notificationOnly: true } });
        check('Super admin : endpoints et création anniversaire refusés à un admin non-Yonathan',
          superRefused.status === 403 && superExportRefused.status === 403 && birthdayByAdmin.status === 403,
          JSON.stringify([superRefused.status, superExportRefused.status, birthdayByAdmin.status]));
      }
      const { fixSeededBidiTitles } = require('./server');
      const garbled = { tasks: [{ title: 'Devoirs de 5 : מקרא questions dans le cahier',
        titles: { fr: 'Devoirs de 5 : מקרא questions dans le cahier', he: 'שיעורי בית במקרא: 5 שאלות במחברת' } }] };
      check('seed Mikra : migration titre FR tout en français, sans mélange',
        fixSeededBidiTitles(garbled) === true
        && garbled.tasks[0].title === 'Devoirs de Mikra : 5 questions dans le cahier'
        && garbled.tasks[0].titles.fr === 'Devoirs de Mikra : 5 questions dans le cahier'
        && fixSeededBidiTitles(garbled) === false);
      const mixed = { tasks: [{ title: "Aller à la מזכירות chercher l'אישור",
          titles: { fr: "Aller à la מזכירות chercher l'אישור", he: 'ללכת למזכירות לקחת את האישור' } },
          { title: 'Devoirs de מקרא : 5 questions dans le cahier',
            titles: { fr: 'Devoirs de מקרא : 5 questions dans le cahier', he: 'שיעורי בית במקרא: 5 שאלות במחברת' } }],
        exams: [{ subject: 'מקרא', subjects: { fr: 'מקרא', he: 'מקרא' } }] };
      check('seed : migration autorisation Maccabi/poignet FR+HE + matière Mikra',
        fixSeededBidiTitles(mixed) === true
        && mixed.tasks[0].title === "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école"
        && mixed.tasks[0].titles.fr === "Aller au secrétariat chercher l'autorisation pour Maccabi : fracture du poignet à l'école"
        && mixed.tasks[0].titles.he === 'ללכת למזכירות לקחת אישור למכבי על שבירת שורש כף היד בבית הספר'
        && mixed.tasks[1].titles.fr === 'Devoirs de Mikra : 5 questions dans le cahier'
        && mixed.exams[0].subjects.fr === 'Mikra' && mixed.exams[0].subjects.he === 'מקרא'
        && fixSeededBidiTitles(mixed) === false);
      check('seed semaine : titres FR sans hébreu, matières FR sans hébreu',
        state.tasks.every((t) => !/[\u0590-\u05FF]/.test(t.titles.fr))
        && state.exams.every((e) => !/[\u0590-\u05FF]/.test(e.subjects.fr)));
      const appJsBidi = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
      check('app.js : titres mixtes FR/HE isolés en bidi (<bdi> + dir=auto)',
        appJsBidi.includes('const bidiText') && appJsBidi.includes('<bdi>')
        && appJsBidi.includes('class="title" dir="auto">${bidiText(task.title)}')
        && appJsBidi.includes('claim-btn on') && appJsBidi.includes('claim-btn muted'));
      /* Titre hébreu avec chiffre/deux-points : pas de découpe <bdi>
         (segments inversés), texte brut + dir=auto. Bouton fait :
         annulation neutre « Annuler / בטל ביצוע », sans coche ni vert. */
      check('app.js : titre HE non découpé en bidi, annulation neutre',
        appJsBidi.includes('firstStrong')
        && appJsBidi.includes("notDoneBtn: 'Annuler'")
        && appJsBidi.includes("notDoneBtn: 'בטל ביצוע'")
        && !appJsBidi.includes("notDoneBtn: 'לא בוצע'")
        && appJsBidi.includes('class="action-btn done-btn${primaryWide ? \' action-wide\' : \'\'}" data-done=')
        && appJsBidi.includes("task.done ? '' : icon('check')"));
    }


    /* --- Alerte pluie parapluie 07:30 (simulée, aucun réseau) --- */
    {
      const { weatherDateKey, isWeatherAlertDue, weatherRecipients,
        evaluateMetWeather, evaluateOpenMeteoWeather } = require('./server');
      const atJerusalem = (iso) => Date.parse(iso); // +02:00 en décembre
      check('météo : pas avant 07:30 Israël', isWeatherAlertDue(atJerusalem('2026-12-27T07:29:00+02:00')) === false);
      check('météo : due à 07:30 Israël', isWeatherAlertDue(atJerusalem('2026-12-27T07:30:00+02:00')) === true);
      check('météo : rattrapage matin jusqu’à 09:30, pas l’après-midi',
        isWeatherAlertDue(atJerusalem('2026-12-27T09:30:00+02:00')) === true
        && isWeatherAlertDue(atJerusalem('2026-12-27T12:00:00+02:00')) === false);
      check('météo : clé date Israël', weatherDateKey(atJerusalem('2026-12-27T07:30:00+02:00')) === '2026-12-27');
      const family = [
        { id: '1', username: 'yonathan', nameFr: 'Yonathan', role: 'admin' },
        { id: '2', username: 'deborah', nameFr: 'Deborah', role: 'admin' },
        { id: '3', username: 'ella', nameFr: 'Ella', role: 'normal' },
        { id: '4', username: 'yair', nameFr: 'Yair', role: 'normal' },
        { id: '5', username: 'liroy', nameFr: 'Liroy', role: 'normal' },
      ];
      check('météo : enfants non-admins seulement, parents exclus',
        weatherRecipients(family).map((u) => u.id).join(',') === '3,4,5');
      check('météo : Deborah exclue même si non-admin (parent)',
        weatherRecipients([{ id: '2', username: 'deborah', nameFr: 'Deborah', role: 'normal' }]).length === 0);
      const metEntry = (time, symbol, amount) => ({ time,
        data: { next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: amount } } } });
      const rainy = evaluateMetWeather({ properties: { timeseries: [
        metEntry('2026-12-27T06:00:00Z', 'rain', 0.8), // 08:00 Israël
        metEntry('2026-12-27T07:00:00Z', 'lightrainshowers_day', 0.4),
        metEntry('2026-12-27T08:00:00Z', 'cloudy', 0),
      ] } }, '2026-12-27');
      check('météo simulée pluie : alerte parapluie', rainy?.rain === true && rainy.precipMm === 1.2);
      const dry = evaluateMetWeather({ properties: { timeseries: [
        metEntry('2026-12-27T06:00:00Z', 'fair_day', 0),
        metEntry('2026-12-27T07:00:00Z', 'partlycloudy_day', 0),
      ] } }, '2026-12-27');
      check('météo simulée sèche : aucune notification', dry?.rain === false && dry.precipMm === 0);
      const omRain = evaluateOpenMeteoWeather({ daily: { time: ['2026-12-27'],
        precipitation_sum: [3.1], precipitation_probability_max: [80], weather_code: [61] } }, '2026-12-27');
      const omDry = evaluateOpenMeteoWeather({ daily: { time: ['2026-12-27'],
        precipitation_sum: [0], precipitation_probability_max: [10], weather_code: [1] } }, '2026-12-27');
      check('météo repli Open-Meteo : pluie oui, sec non', omRain?.rain === true && omDry?.rain === false);
      const serverSrc = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
      check('météo : textes FR/HE parapluie + dédoublonnage par date',
        serverSrc.includes('Prends un parapluie') && serverSrc.includes('קחי') && serverSrc.includes('מטרייה')
        && serverSrc.includes('db.weatherAlerts[dateKey]') && serverSrc.includes('weather-umbrella-'));
    }


    /* --- Alerte retard devoirs urgents 19:00 (simulée) --- */
    {
      const { isHomeworkLateAlertDue, homeworkLateRecipients,
        lateHomeworkCandidates } = require('./server');
      const atJerusalem = (iso) => Date.parse(iso);
      check('alerte retard : pas avant 19:00 Israël', isHomeworkLateAlertDue(atJerusalem('2026-12-27T18:59:00+02:00')) === false);
      check('alerte retard : due à 19:00 Israël', isHomeworkLateAlertDue(atJerusalem('2026-12-27T19:00:00+02:00')) === true);
      check('alerte retard : rattrapage jusqu’à 21:30, pas la nuit',
        isHomeworkLateAlertDue(atJerusalem('2026-12-27T21:30:00+02:00')) === true
        && isHomeworkLateAlertDue(atJerusalem('2026-12-27T23:00:00+02:00')) === false);
      const family = [
        { id: '1', username: 'yonathan', nameFr: 'Yonathan', role: 'admin' },
        { id: '2', username: 'deborah', nameFr: 'Deborah', role: 'admin' },
        { id: '3', username: 'ella', nameFr: 'Ella', role: 'normal' },
        { id: '4', username: 'yair', nameFr: 'Yair', role: 'normal' },
      ];
      check('alerte retard : admins seulement (Yonathan + Deborah)',
        homeworkLateRecipients(family).map((u) => u.id).join(',') === '1,2');
      const now = atJerusalem('2026-12-27T19:00:00+02:00');
      const exams = [
        { id: 'a', type: 'homework', date: '2026-12-27', done: false }, // aujourd'hui
        { id: 'b', type: 'homework', date: '2026-12-28', done: false }, // demain
        { id: 'c', type: 'exam', date: '2026-12-28', done: false },     // contrôle : exclu
        { id: 'd', type: 'homework', date: '2026-12-28', done: true },  // fait : exclu
        { id: 'e', type: 'homework', date: '2026-12-30', done: false }, // plus tard : exclu
        { id: 'f', type: 'homework', date: '2026-12-26', done: false }, // passé : exclu
      ];
      const cands = lateHomeworkCandidates(exams, now);
      check('alerte retard : devoirs urgents aujourd’hui/demain non faits seulement, contrôles exclus',
        cands.map((c) => `${c.exam.id}:${c.days}`).join(',') === 'a:0,b:1');
      const serverSrc = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
      check('alerte retard : textes FR/HE + dédoublonnage par devoir/jour',
        serverSrc.includes('Devoir urgent pas encore fait')
        && serverSrc.includes('עבודת בית דחופה עוד לא בוצעה')
        && serverSrc.includes('db.homeworkLateAlerts[stateKey]')
        && serverSrc.includes('homework-late-'));
    }


    /* --- Notification réponse récupérer לירוי (יונתן 2026-12-27 23:21) --- */
    {
      const { isPickupPromptTask, pickupPromptPhase, reminderTargetsForTask } = require('./server');
      const usersProbe = [
        { id: ellaId, name: 'Ella', nameHe: 'אלה' },
        { id: yairId, name: 'Yair', nameHe: 'יאיר' },
      ];
      const due = Date.now() + 20 * 60000;
      const probe = { title: 'Récupérer Liroy à l’école', titles: { fr: 'Récupérer Liroy à l’école', he: 'לאסוף את לירוי מבית הספר' },
        recurrence: { type: 'weekly', days: [0, 2, 3, 4] }, dueAt: due, done: false, claim: null,
        assigneeIds: [ellaId, yairId], pickupPrompt: null };
      check('pickup : tâche récurrente Ella+Yair לירוי reconnue, autres exclues',
        isPickupPromptTask(probe, usersProbe)
        && !isPickupPromptTask({ ...probe, recurrence: null }, usersProbe)
        && !isPickupPromptTask({ ...probe, assigneeIds: [ellaId] }, usersProbe)
        && !isPickupPromptTask({ ...probe, title: 'Ranger la chambre', titles: {} }, usersProbe));
      check('pickup : question T-30, à T-15 re-question aux deux + alerte parents, rien si assigné',
        pickupPromptPhase(probe, due - 31 * 60000, usersProbe) === null
        && pickupPromptPhase(probe, due - 30 * 60000, usersProbe) === 'ask'
        && pickupPromptPhase({ ...probe, pickupPrompt: { occurrenceDueAt: due, askedAt: due - 30 * 60000, answers: {} } },
          due - 15 * 60000, usersProbe) === 'alert'
        && pickupPromptPhase({ ...probe, claim: { userId: ellaId, occurrenceDueAt: due } },
          due - 20 * 60000, usersProbe) === null
        && pickupPromptPhase({ ...probe, pickupPrompt: { occurrenceDueAt: due, askedAt: due - 30 * 60000, alertedAt: due - 15 * 60000, answers: {} } },
          due - 14 * 60000, usersProbe) === 'alert'
        && pickupPromptPhase({ ...probe, pickupPrompt: { occurrenceDueAt: due, askedAt: due - 30 * 60000, alertedAt: due - 15 * 60000, reaskedAt: due - 15 * 60000, answers: {} } },
          due - 14 * 60000, usersProbe) === null);

      check('pickup : après assignation, rappels T-15 et à l’heure seulement à l’assigné',
        JSON.stringify(reminderTargetsForTask(
          { ...probe, claim: { userId: yairId, occurrenceDueAt: due } },
          { kind: 'm15', occurrenceDueAt: due }, usersProbe)) === JSON.stringify([yairId])
        && JSON.stringify(reminderTargetsForTask(
          { ...probe, claim: { userId: yairId, occurrenceDueAt: due } },
          { kind: 'exact', occurrenceDueAt: due }, usersProbe)) === JSON.stringify([yairId])
        && reminderTargetsForTask(probe, { kind: 'm15', occurrenceDueAt: due }, usersProbe).length === 2);
      const pickupTask = await req('/api/tasks', { method: 'POST', token: adminToken, body: {
        title: 'Récupérer Liroy au basket', dueAt: due,
        assigneeIds: [ellaId, yairId], recurrence: { type: 'weekly', days: [new Date(due).getDay()] },
        reminderSpecs: [],
      } });
      const pickupId = pickupTask.json.task.id;
      const pickupDue = pickupTask.json.task.dueAt;
      const ellaNo = await req('/api/tasks/' + pickupId + '/pickup-answer',
        { method: 'POST', token: ellaToken, body: { answer: 'no', occurrenceDueAt: pickupDue } });
      check('pickup : Ella dit non, noté en hébreu, pas encore assigné',
        ellaNo.status === 200 && ellaNo.json.answer === 'no' && !ellaNo.json.task.claim,
        JSON.stringify(ellaNo.json));
      const yairYes = await req('/api/tasks/' + pickupId + '/pickup-answer',
        { method: 'POST', token: yairToken, body: { answer: 'yes', occurrenceDueAt: pickupDue } });
      check('pickup : Yair dit oui, assigné à lui (claim occurrence)',
        yairYes.status === 200 && yairYes.json.claimed === true
        && yairYes.json.task.claim?.userId === yairId
        && yairYes.json.task.claim?.occurrenceDueAt === pickupDue,
        JSON.stringify(yairYes.json));
      const ellaLateYes = await req('/api/tasks/' + pickupId + '/pickup-answer',
        { method: 'POST', token: ellaToken, body: { answer: 'yes', occurrenceDueAt: pickupDue } });
      check('pickup : Ella oui après Yair, pas de vol, message « לא צריך »',
        ellaLateYes.status === 200 && ellaLateYes.json.alreadyClaimed === true
        && /לא צריך|pas besoin/.test(ellaLateYes.json.message || '')
        && ellaLateYes.json.task.claim?.userId === yairId,
        JSON.stringify(ellaLateYes.json));
      const swJs = await req('/sw.js');
      check('pickup : boutons Android dans la notification + réponse directe SW',
        swJs.text.includes("e.action === 'pickup-yes'") && swJs.text.includes('/pickup-answer')
        && appJs.text.includes('pickupOverlayHtml') && appJs.text.includes('data-pickup-answer'));
      const serverSrcEmoji = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
      check('notifications : emojis validés par יונתן (titres, boutons, thèmes de tâche)',
        ['⏰ HomeFlow','📝 HomeFlow','📚 HomeFlow','⚠️ HomeFlow','☔ HomeFlow','🎒 HomeFlow','🔁 HomeFlow','🚨 HomeFlow','🙋 HomeFlow','📌 HomeFlow','🎉','🏆','🛒 HomeFlow','📍 HomeFlow','🗺️ HomeFlow','🔔 HomeFlow','✅ Oui','❌ Non','🛂','💍','🏦','💊','🩺','🏀']
          .every((x) => serverSrcEmoji.includes(x))
        && swJs.text.includes('🏠 HomeFlow') && swJs.text.includes('notificationTitle')
        && ellaNo.json.notificationTitle === '👍 HomeFlow'
        && yairYes.json.notificationTitle === '✅ HomeFlow'
        && ellaLateYes.json.notificationTitle === '🙌 HomeFlow');
      await req('/api/tasks/' + pickupId, { method: 'DELETE', token: adminToken });
    }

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
