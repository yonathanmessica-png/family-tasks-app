'use strict';
/* HomeFlow — PWA bilingue français / hébreu (RTL). Onglets Tâches / Ajouter / Famille. */
const APP_VERSION = '2026-12-26-20';
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STR = {
  fr: {
    appName: 'HomeFlow', loading: 'On ouvre la maison…',
    noConnection: 'Pas de connexion au serveur. Vérifie ton internet et réessaie. (Le serveur gratuit peut mettre ~1 minute à se réveiller la première fois.)',
    error: 'Erreur', moment: 'Un instant…', showPassword: 'Voir le mot de passe',
    language: 'Langue de l’application', french: 'Français', hebrew: 'עברית',
    createAdminTitle: 'Bienvenue à la maison',
    createAdminSub: 'C’est la première fois : tu deviens l’<b>admin</b> de la famille. Tu ajouteras ensuite Maman, Yair, Ella… depuis l’onglet Famille.',
    emptyDbWarning: '⚠️ Aucun compte n’existe encore sur le serveur, et la base persistante n’est pas configurée (DATABASE_URL manquant) : les comptes créés ici risquent de disparaître au prochain redéploiement. Configure d’abord la base gratuite Neon dans Render (voir README), puis reviens créer ton compte admin une dernière fois.',
    yourFirstName: 'Ton prénom', firstNameEx: 'Ex. Yonathan', username: 'Identifiant', usernameEx: 'Ex. papa',
    usernameHint: 'Simple, sans espaces. C’est ce que tu taperas pour te connecter.',
    password: 'Mot de passe', passwordMin: '4 caractères minimum', yourPassword: 'Ton mot de passe',
    createAccount: 'Créer mon compte', login: 'Se connecter', register: 'S’inscrire',
    joinTitle: 'Rejoindre la famille', joinSub: 'Il te faut le <b>code famille</b> donné par un admin (Papa ou Maman).',
    welcomeBack: 'Bon retour', loginSub: 'Connecte-toi avec ton identifiant et ton mot de passe.',
    firstNameExYair: 'Ex. Yair', inviteCode: 'Code famille', invitePlaceholder: 'Le code donné par un admin',
    alreadyAccount: 'Tu as déjà un compte ?', noAccount: 'Pas encore de compte ?',
    registerWithCode: 'S’inscrire avec le code famille',
    errFirstName: 'Écris ton prénom.', errUsername: 'Écris ton identifiant.',
    errUsernameSpace: 'L’identifiant ne doit pas contenir d’espace. Ex. papa',
    errPassword: 'Écris ton mot de passe.', errPasswordShort: 'Mot de passe trop court : 4 caractères minimum.',
    errInvite: 'Écris le code famille donné par un admin.',
    creatingAccount: 'Création du compte…', loggingIn: 'Connexion…',
    accountCreated: 'Compte créé, bienvenue {name} !', adminHint: ' Tu es admin : ajoute la famille dans l’onglet Famille.',
    welcome: 'Bienvenue {name} !',
    badLogin: 'Identifiant ou mot de passe incorrect. Vérifie-les, ou si tu n’as pas encore de compte, appuie sur « S’inscrire » en haut.',
    badInvite: 'Code famille incorrect. Demande le bon code à un admin (Papa ou Maman).',
    usernameTaken: 'Cet identifiant est déjà pris. Choisis-en un autre, ou connecte-toi si c’est ton compte.',
    installIosTitle: 'Installer sur iPhone',
    installIos1: 'Ouvre ce lien dans <b>Safari</b>.', installIos2: 'Appuie sur <b>Partager</b> ⬆️ en bas.',
    installIos3: 'Choisis <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.',
    installIos4: 'Ouvre l’appli depuis la nouvelle icône, connecte-toi, puis active les notifications dans l’onglet Famille.',
    installIosNote: 'Sur iPhone, les notifications ne marchent que depuis l’icône ajoutée à l’écran d’accueil (iOS 16.4 ou plus récent).',
    installTitle: 'Installer sur le téléphone', installApp: 'Installer l’appli',
    installAndroidNote: 'Sur Android : menu <b>⋮</b> de Chrome → <b>« Installer l’application »</b> ou « Ajouter à l’écran d’accueil ». Ensuite ouvre l’appli depuis son icône et active les notifications dans l’onglet Famille.',
    admin: '★ Admin', normal: 'Normal', tabTasks: 'Tâches', tabAdd: 'Ajouter', tabFamily: 'Famille', tabProfile: 'Profil', profileTitle: 'Mon profil', tabCalendar: 'Calendrier', calendarTitle: 'Calendrier',
    claimBtn: 'Je m’en occupe', claimedBy: '{name} s’en occupe', claimRelease: 'Je ne m’en occupe plus', claimAssign: 'Assigner à…', claimNobody: 'Personne', claimYou: 'Tu t’en occupes',
    calPrev: 'Semaine précédente', calNext: 'Semaine suivante', calThisWeek: 'Cette semaine', calEmptyDay: 'Rien', calDetail: 'Détail de la tâche',
    voiceFullBtn: 'Dicter toute la tâche', voiceFullNote: 'Ex. « Demain 17h, Yair récupère Liroy, rappel 30 minutes avant » ou « Tous les lundis, Ella sort les poubelles à 19h ». Le formulaire se remplit, tu vérifies, puis tu appuies sur Ajouter.',
    voiceParseBtn: 'Remplir le formulaire depuis le texte', voiceParsed: 'Formulaire rempli depuis ta dictée. Vérifie tout, corrige si besoin, puis appuie sur Ajouter.',
    voiceIosNote: 'Sur iPhone, dicte avec le micro 🎙️ du clavier dans le champ ci-dessous, puis appuie sur « Remplir le formulaire depuis le texte ».',
    voiceTextPlaceholder: 'Écris ou dicte ici : Demain à 17h, Yair récupère Liroy, rappel 30 minutes avant', voiceUnderstood: '✅ Compris : {summary}. Vérifie le formulaire ci-dessous, corrige si besoin, puis appuie sur Ajouter.', voiceNoWho: '⚠️ Je n’ai pas reconnu pour qui. Choisis la personne ci-dessous.', voiceEmpty: '⚠️ Écris ou dicte d’abord la tâche dans le champ ci-dessus, puis appuie sur ce bouton.',
    today: 'Aujourd’hui', tomorrow: 'Demain', overdue: 'En retard', tapToChoose: 'Appuie pour changer',
    secWhat: 'La tâche', secWho: 'Pour qui ?', secWhen: 'Quand, et à quel rythme ?', secReminders: 'Les rappels',
    reminderExact: 'À l’heure même', reminderM10: '10 min avant', reminderM15: '15 min avant',
    reminderM20: '20 min avant', reminderM30: '30 min avant', reminderHeure: '1h avant',
    reminderVeille: 'Veille 20h', reminderMatin: 'Matin 7h',
    tasksTitle: 'Les tâches', todoCount: '{n} à faire',
    emptyTitle: 'Tout est fait, bravo !',
    emptyTasks: 'Rien à faire ici pour le moment.<br>Une nouvelle tâche ? Onglet <b>Ajouter</b> en bas.',
    markDone: 'Marquer fait', doneBtn: 'Fait', notDoneBtn: 'Pas fait', delete: 'Supprimer', doneBy: 'Fait par {name}',
    confirmDeleteTask: 'Supprimer cette tâche ?', taskDeleted: 'Tâche supprimée.',
    newTask: 'Nouvelle tâche', editTask: 'Modifier la tâche', saveChanges: 'Enregistrer les changements',
    cancel: 'Annuler', edit: 'Modifier', taskUpdated: 'Changements enregistrés. Aucune notification envoyée',
    whatToDo: 'Quoi faire ?', titleFr: 'Titre en français (corrigeable)', titleHe: 'Titre en hébreu (corrigeable)', manualTitlesNote: 'Admin : corrige les titres FR/HE si la traduction automatique se trompe. Ta correction ne sera jamais écrasée.',
    taskPlaceholder: 'Ex. Devoirs de maths, sortir les poubelles…', dictate: 'Dicter la tâche',
    forWho: 'Pour qui ?', allFamily: 'Toute la famille', when: 'Quand ?',
    remindersLabel: 'Rappels (choisis-en plusieurs si tu veux)',
    checkExact: 'À l’heure même', checkM10: '10 min avant', checkM15: '15 min avant',
    checkM20: '20 min avant', checkM30: '30 min avant', checkHeure: '1 heure avant',
    checkVeille: 'Veille 20h', checkMatin: 'Matin 7h',
    recurrenceLabel: 'Répétition', recurrenceNone: 'Une seule fois', recurrenceDaily: 'Tous les jours',
    recurrenceWeekly: 'Chaque semaine', recurrenceMonthly: 'Chaque mois',
    recurrenceDaysLabel: 'Quels jours ?', recurrenceDayOfMonth: 'Quel jour du mois ? (1 à 31)',
    recurrenceMonthlyNote: 'Si le mois est plus court, ce sera le dernier jour du mois. Ex. le 31 devient le 28/30.',
    errRecurrenceDays: 'Choisis au moins un jour de la semaine.',
    errRecurrenceDay: 'Choisis un jour du mois entre 1 et 31.',
    weekdaysShort: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    weekdaysLong: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
    recurDaily: 'Tous les jours', recurWeekly: 'Chaque {days}', recurMonthly: 'Le {day} de chaque mois',
    nextOccurrence: 'Prochaine : {when}', confirmDeleteSeries: 'Supprimer toute la série récurrente ?',
    diagLastPayload: 'Dernière notification : {title} — {body}',
    taskDoneNext: 'Fait, bravo ! Prochaine fois : {when}',
    addTask: 'Ajouter la tâche',
    addTaskNote: 'Aucune notification à la création : les destinataires ne seront prévenus qu’aux rappels choisis, au jour et à l’heure convenus. La tâche est traduite automatiquement dans la langue de chacun.',
    voiceAvailable: 'Appuie sur le micro et dicte la tâche.',
    voiceUnavailable: 'Dictée directe non disponible dans ce navigateur : utilise le micro 🎙️ de ton clavier dans le champ ci-dessus.',
    listening: 'Je t’écoute… parle, fais des pauses si tu veux, puis appuie sur ⏹ Stop quand tu as fini 🎙️', voiceStop: '⏹ Stop, j’ai fini', voiceNoted: 'Noté ! Tu peux corriger le texte si besoin.',
    voiceNotHeard: 'Je n’ai pas entendu. Réessaie, ou utilise le micro du clavier.',
    errTaskTitle: 'Écris ou dicte la tâche d’abord.',
    errAssignees: 'Choisis pour qui est la tâche : une personne, plusieurs, ou toute la famille.',
    errDue: 'Choisis une date et une heure.', errDuePast: 'Cette heure est déjà passée aujourd’hui. Choisis une heure à venir.', adding: 'Ajout en cours…',
    taskAdded: 'Tâche ajoutée. Le rappel partira à l’heure choisie',
    taskAddedNoDevice: ' ⚠️ Attention : {names} n’a pas d’appareil abonné aux notifications, les rappels ne lui arriveront pas. Vérifie dans l’onglet Famille.',
    diagDevices: '{n} appareil{s} abonné{s} aux notifications',
    diagNoDevice: 'Aucun appareil abonné aux notifications',
    diagLastSent: 'Dernier envoi : ✅ envoyé le {when} ({n} appareil{s})',
    diagLastFailed: 'Dernier envoi : ❌ échec le {when}{detail}',
    diagLastNoDevice: 'Dernier envoi : ⚠️ aucun appareil le {when}',
    diagNever: 'Aucun envoi de notification pour le moment.',
    diagContext: '({context})',
    diagActivationOk: 'Dernière activation : ✅ réussie le {when}',
    diagActivationErr: 'Dernière activation : ❌ échec le {when}, étape « {step} »{detail}',
    stepPermission: 'autorisation', stepSw: 'préparation (service worker)',
    stepSubscribe: 'abonnement du téléphone', stepServer: 'enregistrement sur le serveur',
    stepTest: 'notification de test', stepUnsupported: 'navigateur non compatible',
    actFail: '❌ Échec à l’étape « {step} » : {name} — {msg}',
    hintNotAllowed: 'Le téléphone a refusé. Vérifie les notifications de Chrome pour ce site (cadenas 🔒 → Autorisations → Notifications → Autoriser) et, pour un enfant, les réglages Family Link du parent.',
    hintAbort: 'Le service de notifications de Google n’a pas répondu (souvent Family Link, batterie ou réseau). Réessaie dans une minute, téléphone déverrouillé, appli ouverte.',
    hintInvalidState: 'Ancien abonnement incompatible. Réessaie : l’appli nettoie et refait l’abonnement.',
    hintGeneric: 'Réessaie, et si ça persiste envoie une capture de ce message complet.',
    actScreenshot: '📸 Si ça bloque encore, envoie une capture de tout cet écran : l’étape et l’erreur y sont écrites.',
    familyTitle: 'La famille', you: '(toi)', remove: 'Retirer',
    addMemberTitle: 'Ajouter un membre',
    addMemberNote: 'Crée le compte pour Maman, Yair ou Ella, choisis sa langue, puis donne-lui son identifiant et son mot de passe.',
    firstName: 'Prénom', memberUsernameEx: 'Ex. yair', memberPasswordPlaceholder: 'Simple à retenir pour lui/elle',
    role: 'Rôle', roleNormal: 'Normal (enfant)', roleAdmin: '★ Admin (parent)',
    addMember: 'Ajouter le membre', inviteFree: 'Ou inscription libre avec le code famille :',
    onlyAdminsMembers: 'Seuls les admins peuvent ajouter des membres ou changer les rôles.',
    myLanguage: 'Ma langue', myLanguageNote: 'L’application et les notifications s’afficheront dans cette langue.',
    errMemberName: 'Écris son prénom.', errMemberUsername: 'Écris un identifiant, ex. yair.',
    errNoSpace: 'Pas d’espace dans l’identifiant.',
    memberAdded: '{name} ajouté(e). Donne-lui son identifiant « {username} » et son mot de passe.',
    confirmRemoveMember: 'Retirer ce membre de la famille ?', languageChanged: 'Langue mise à jour.',
    notifTitle: 'Notifications sur cet appareil', checking: 'Vérification…',
    pushEnable: 'Activer / réparer les notifications', pushTestBtn: 'Tester une notification',
    appInstalled: 'Appli installée sur cet appareil.',
    iosInstallFirst: '⚠️ Sur iPhone, installe d’abord l’appli sur l’écran d’accueil, puis ouvre-la depuis son icône.',
    androidInstallNote: 'ℹ️ Sur Android, les notifications marchent aussi dans Chrome, mais installer l’appli (menu ⋮ → « Installer l’application ») est plus fiable.',
    logout: 'Se déconnecter ({name})',
    pushUnsupportedIos: 'Sur iPhone, ajoute d’abord l’appli à l’écran d’accueil (voir ci-dessous), ouvre-la depuis son icône, puis reviens ici.',
    pushUnsupported: 'Ce navigateur ne gère pas les notifications push. Essaie avec Chrome sur Android.',
    deniedIos: 'Notifications refusées. Sur iPhone : Réglages → Notifications → HomeFlow → Autoriser, puis reviens ici et réessaie.',
    deniedAndroid: 'Notifications refusées pour ce site. Dans Chrome Android : appuie sur le cadenas 🔒 à côté de l’adresse → Autorisations → Notifications → Autoriser. Si l’appli est installée : Réglages Android → Applications → HomeFlow (ou Chrome) → Notifications → Autoriser. Puis reviens ici et réessaie.',
    oldSubReplacing: '♻️ Je répare l’abonnement de cet appareil…',
    pushSent: '🔔 Test envoyé par le serveur à {n} appareil{s}. La notification doit apparaître d’ici quelques secondes — sors de l’appli ou verrouille l’écran pour la voir.',
    pushNoDevice: '⚠️ Le serveur n’a aucun appareil abonné pour ton compte. Appuie d’abord sur « Activer / réparer les notifications » ci-dessus.',
    pushFailed: '⚠️ Le serveur a essayé {n} appareil{s} mais l’envoi a échoué{detail}. Appuie sur « Activer / réparer les notifications » pour refaire l’abonnement, puis reteste.',
    pushFailedCode: ' (erreur {codes})', pushCleaned: ', et il a nettoyé l’ancien abonnement',
    pushOutdated: '⚠️ Les notifications de cet appareil doivent être réparées. Appuie sur « Activer / réparer les notifications ».',
    pushOn: '✅ Notifications activées : cet appareil est abonné et le serveur connaît {n} appareil{s} pour ton compte.',
    pushLocalOnly: '⚠️ Cet appareil est abonné dans le navigateur, mais le serveur ne le connaît pas encore. Appuie sur « Activer / réparer » pour l’enregistrer.',
    pushOff: 'Pas encore activées sur cet appareil. Appuie sur le bouton ci-dessous et choisis « Autoriser ».',
    checkImpossible: 'Vérification impossible : {msg}',
    activating: 'Activation en cours…',
    pushIosStep: 'Sur iPhone : Partager ⬆️ → « Sur l’écran d’accueil », puis ouvre l’appli depuis son icône et réessaie ici.',
    step1: '1/4 Demande d’autorisation au téléphone…', step1ok: '✅ 1/4 Autorisation accordée.',
    step2: '2/4 Préparation de l’appli en arrière-plan (service worker)…', step2ok: '✅ 2/4 Prêt.',
    step3: '3/4 Abonnement de cet appareil auprès du serveur…',
    step3ok: '✅ 3/4 Appareil enregistré sur le serveur ({n} appareil{s} pour ton compte).',
    step4: '4/4 Envoi d’une notification de test…',
    pushEnableFailed: '❌ Échec : {msg} — vérifie ta connexion, puis réessaie. Si ça persiste, envoie une capture de ce message.',
    sendingTest: 'Envoi du test…',
    pushIosTestStep: 'Sur iPhone, installe d’abord l’appli sur l’écran d’accueil et ouvre-la depuis son icône.',
    testImpossible: '❌ Test impossible : {msg}',
  },
  he: {
    appName: 'HomeFlow', loading: 'פותחים את הבית…',
    noConnection: 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב. (השרת החינמי יכול לקחת כדקה להתעורר בפעם הראשונה.)',
    error: 'שגיאה', moment: 'רגע…', showPassword: 'הצג סיסמה',
    language: 'שפת האפליקציה', french: 'Français', hebrew: 'עברית',
    createAdminTitle: 'ברוכים הבאים הביתה',
    createAdminSub: 'זו הפעם הראשונה: אתה הופך ל<b>מנהל</b> של המשפחה. אחר כך תוסיף את אמא, יאיר, אלה… מלשונית המשפחה.',
    emptyDbWarning: '⚠️ עדיין אין חשבונות בשרת, והמסד הקבוע לא הוגדר (חסר DATABASE_URL): חשבונות שייווצרו כאן עלולים להיעלם בפריסה הבאה. קודם הגדר את מסד Neon החינמי ב-Render (ראה README), ואז חזור ליצור את חשבון המנהל בפעם האחרונה.',
    yourFirstName: 'השם שלך', firstNameEx: 'לדוגמה יונתן', username: 'שם משתמש', usernameEx: 'לדוגמה papa',
    usernameHint: 'פשוט, בלי רווחים. זה מה שתקליד כדי להתחבר.',
    password: 'סיסמה', passwordMin: 'לפחות 4 תווים', yourPassword: 'הסיסמה שלך',
    createAccount: 'צור את החשבון שלי', login: 'התחבר', register: 'הירשם',
    joinTitle: 'הצטרף למשפחה', joinSub: 'צריך את <b>קוד המשפחה</b> שמנהל נתן לך (אבא או אמא).',
    welcomeBack: 'ברוך שובך', loginSub: 'התחבר עם שם המשתמש והסיסמה שלך.',
    firstNameExYair: 'לדוגמה יאיר', inviteCode: 'קוד משפחה', invitePlaceholder: 'הקוד שהמנהל נתן לך',
    alreadyAccount: 'כבר יש לך חשבון?', noAccount: 'עוד אין לך חשבון?',
    registerWithCode: 'הירשם עם קוד המשפחה',
    errFirstName: 'כתוב את השם שלך.', errUsername: 'כתוב את שם המשתמש.',
    errUsernameSpace: 'שם המשתמש לא יכול להכיל רווח. לדוגמה papa',
    errPassword: 'כתוב את הסיסמה.', errPasswordShort: 'הסיסמה קצרה מדי: לפחות 4 תווים.',
    errInvite: 'כתוב את קוד המשפחה שהמנהל נתן לך.',
    creatingAccount: 'יוצר את החשבון…', loggingIn: 'מתחבר…',
    accountCreated: 'החשבון נוצר, ברוך הבא {name}!', adminHint: ' אתה מנהל: הוסף את המשפחה בלשונית המשפחה.',
    welcome: 'ברוך הבא {name}!',
    badLogin: 'שם המשתמש או הסיסמה לא נכונים. בדוק אותם, או אם עוד אין לך חשבון, לחץ על « הירשם » למעלה.',
    badInvite: 'קוד המשפחה לא נכון. בקש את הקוד הנכון ממנהל (אבא או אמא).',
    usernameTaken: 'שם המשתמש הזה כבר תפוס. בחר אחר, או התחבר אם זה החשבון שלך.',
    installIosTitle: 'התקנה באייפון',
    installIos1: 'פתח את הקישור הזה ב<b>Safari</b>.', installIos2: 'לחץ על <b>שיתוף</b> ⬆️ למטה.',
    installIos3: 'בחר <b>« הוסף למסך הבית »</b>, ואז <b>הוסף</b>.',
    installIos4: 'פתח את האפליקציה מהסמל החדש, התחבר, ואז הפעל התראות בלשונית המשפחה.',
    installIosNote: 'באייפון, ההתראות עובדות רק מהסמל שנוסף למסך הבית (iOS 16.4 ומעלה).',
    installTitle: 'התקנה בטלפון', installApp: 'התקן את האפליקציה',
    installAndroidNote: 'באנדרואיד: תפריט <b>⋮</b> של Chrome ← <b>« התקן את האפליקציה »</b> או « הוסף למסך הבית ». אחר כך פתח את האפליקציה מהסמל שלה והפעל התראות בלשונית המשפחה.',
    admin: '★ מנהל', normal: 'רגיל', tabTasks: 'משימות', tabAdd: 'הוסף', tabFamily: 'משפחה', tabProfile: 'פרופיל', profileTitle: 'הפרופיל שלי', tabCalendar: 'לוח שנה', calendarTitle: 'לוח שנה',
    claimBtn: 'אני מטפל/ת בזה', claimedBy: '{name} מטפל/ת בזה', claimRelease: 'אני כבר לא מטפל/ת בזה', claimAssign: 'להעביר אל…', claimNobody: 'אף אחד', claimYou: 'אתה מטפל/ת בזה',
    calPrev: 'שבוע קודם', calNext: 'שבוע הבא', calThisWeek: 'השבוע', calEmptyDay: 'אין כלום', calDetail: 'פרטי המשימה',
    voiceFullBtn: 'הכתב את כל המשימה', voiceFullNote: 'לדוגמה « מחר בשעה 17 יאיר אוסף את לירוי, תזכורת 30 דקות לפני » או « כל יום שני אלה מוציאה את הפח בשעה 19 ». הטופס מתמלא, אתה בודק, ואז לוחץ על הוסף.',
    voiceParseBtn: 'מלא את הטופס מהטקסט', voiceParsed: 'הטופס מולא מההכתבה שלך. בדוק הכול, תקן אם צריך, ואז לחץ על הוסף.',
    voiceIosNote: 'באייפון, הכתב עם מיקרופון המקלדת 🎙️ בשדה למטה, ואז לחץ על « מלא את הטופס מהטקסט ».',
    voiceTextPlaceholder: 'כתוב או הכתב כאן: מחר בשעה 17 יאיר אוסף את לירוי, תזכורת 30 דקות לפני', voiceUnderstood: '✅ הבנתי: {summary}. בדוק את הטופס למטה, תקן אם צריך, ואז לחץ על הוסף.', voiceNoWho: '⚠️ לא זיהיתי עבור מי. בחר את האדם למטה.', voiceEmpty: '⚠️ כתוב או הכתב קודם את המשימה בשדה למעלה, ואז לחץ על הכפתור.',
    today: 'היום', tomorrow: 'מחר', overdue: 'באיחור', tapToChoose: 'לחץ כדי לשנות',
    secWhat: 'המשימה', secWho: 'עבור מי?', secWhen: 'מתי, ובאיזה קצב?', secReminders: 'התזכורות',
    reminderExact: 'בדיוק בזמן', reminderM10: '10 דקות לפני', reminderM15: '15 דקות לפני',
    reminderM20: '20 דקות לפני', reminderM30: '30 דקות לפני', reminderHeure: 'שעה לפני',
    reminderVeille: 'ערב לפני 20:00', reminderMatin: 'בבוקר 7:00',
    tasksTitle: 'המשימות', todoCount: '{n} לביצוע',
    emptyTitle: 'הכול בוצע, כל הכבוד!',
    emptyTasks: 'אין כאן מה לעשות בינתיים.<br>משימה חדשה? לשונית <b>הוסף</b> למטה.',
    markDone: 'סמן כבוצע', doneBtn: 'בוצע', notDoneBtn: 'לא בוצע', delete: 'מחק', doneBy: 'בוצע על ידי {name}',
    confirmDeleteTask: 'למחוק את המשימה הזו?', taskDeleted: 'המשימה נמחקה.',
    newTask: 'משימה חדשה', editTask: 'עריכת משימה', saveChanges: 'שמור שינויים',
    cancel: 'ביטול', edit: 'ערוך', taskUpdated: 'השינויים נשמרו. לא נשלחה התראה',
    whatToDo: 'מה צריך לעשות?', titleFr: 'כותרת בצרפתית (ניתן לתקן)', titleHe: 'כותרת בעברית (ניתן לתקן)', manualTitlesNote: 'מנהל: תקן את הכותרות בצרפתית/בעברית אם התרגום האוטומטי טועה. התיקון שלך לא יידרס לעולם.',
    taskPlaceholder: 'לדוגמה שיעורי בית במתמטיקה, להוציא את הפח…', dictate: 'הכתב את המשימה',
    forWho: 'עבור מי?', allFamily: 'כל המשפחה', when: 'מתי?',
    remindersLabel: 'תזכורות (אפשר לבחור כמה)',
    checkExact: 'בדיוק בזמן', checkM10: '10 דקות לפני', checkM15: '15 דקות לפני',
    checkM20: '20 דקות לפני', checkM30: '30 דקות לפני', checkHeure: 'שעה לפני',
    checkVeille: 'ערב לפני 20:00', checkMatin: 'בבוקר 7:00',
    recurrenceLabel: 'חזרה', recurrenceNone: 'פעם אחת בלבד', recurrenceDaily: 'כל יום',
    recurrenceWeekly: 'כל שבוע', recurrenceMonthly: 'כל חודש',
    recurrenceDaysLabel: 'באילו ימים?', recurrenceDayOfMonth: 'באיזה יום בחודש? (1 עד 31)',
    recurrenceMonthlyNote: 'אם החודש קצר יותר, זה יהיה היום האחרון של החודש. לדוגמה 31 הופך ל-28/30.',
    errRecurrenceDays: 'בחר לפחות יום אחד בשבוע.',
    errRecurrenceDay: 'בחר יום בחודש בין 1 ל-31.',
    weekdaysShort: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'],
    weekdaysLong: ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'],
    recurDaily: 'כל יום', recurWeekly: 'כל {days}', recurMonthly: 'ב-{day} בכל חודש',
    nextOccurrence: 'הבא: {when}', confirmDeleteSeries: 'למחוק את כל הסדרה החוזרת?',
    diagLastPayload: 'התראה אחרונה: {title} — {body}',
    taskDoneNext: 'בוצע, כל הכבוד! הפעם הבאה: {when}',
    addTask: 'הוסף את המשימה',
    addTaskNote: 'אין התראה ביצירת המשימה: הנמענים יקבלו הודעה רק בתזכורות שנבחרו, ביום ובשעה שנקבעו. המשימה מתורגמת אוטומטית לשפה של כל אחד.',
    voiceAvailable: 'לחץ על המיקרופון והכתב את המשימה.',
    voiceUnavailable: 'הכתבה ישירה לא זמינה בדפדפן הזה: השתמש במיקרופון 🎙️ של המקלדת בשדה למעלה.',
    listening: 'אני מקשיב… דבר, אפשר לעצור באמצע, ואז לחץ על ⏹ עצור כשסיימת 🎙️', voiceStop: '⏹ עצור, סיימתי', voiceNoted: 'נרשם! אפשר לתקן את הטקסט אם צריך.',
    voiceNotHeard: 'לא שמעתי. נסה שוב, או השתמש במיקרופון של המקלדת.',
    errTaskTitle: 'קודם כתוב או הכתב את המשימה.',
    errAssignees: 'בחר עבור מי המשימה: אדם אחד, כמה, או כל המשפחה.',
    errDue: 'בחר תאריך ושעה.', errDuePast: 'השעה הזו כבר עברה היום. בחר שעה עתידית.', adding: 'מוסיף…',
    taskAdded: 'המשימה נוספה. התזכורת תישלח בשעה שנבחרה',
    taskAddedNoDevice: ' ⚠️ שים לב: ל-{names} אין מכשיר מנוי להתראות, התזכורות לא יגיעו אליו. בדוק בלשונית המשפחה.',
    diagDevices: '{n} מכשירים מנויים להתראות',
    diagNoDevice: 'אין מכשיר מנוי להתראות',
    diagLastSent: 'שליחה אחרונה: ✅ נשלחה ב-{when} ({n} מכשירים)',
    diagLastFailed: 'שליחה אחרונה: ❌ נכשלה ב-{when}{detail}',
    diagLastNoDevice: 'שליחה אחרונה: ⚠️ אין מכשיר ב-{when}',
    diagNever: 'עוד לא נשלחה התראה.',
    diagContext: '({context})',
    diagActivationOk: 'הפעלה אחרונה: הצליחה ב-{when}',
    diagActivationErr: 'הפעלה אחרונה: נכשלה ב-{when}, שלב « {step} »{detail}',
    stepPermission: 'אישור', stepSw: 'הכנה (service worker)',
    stepSubscribe: 'רישום הטלפון', stepServer: 'רישום בשרת',
    stepTest: 'התראת בדיקה', stepUnsupported: 'דפדפן לא תומך',
    actFail: 'נכשל בשלב « {step} »: {name} — {msg}',
    hintNotAllowed: 'הטלפון סירב. בדוק את התראות Chrome לאתר הזה (מנעול ← הרשאות ← התראות ← אפשר) ולילד גם את הגדרות Family Link של ההורה.',
    hintAbort: 'שירות ההתראות של Google לא ענה (לרוב Family Link, סוללה או רשת). נסה שוב בעוד דקה, טלפון פתוח, אפליקציה פתוחה.',
    hintInvalidState: 'מנוי ישן לא תואם. נסה שוב: האפליקציה מנקה ומחדשת את המנוי.',
    hintGeneric: 'נסה שוב, ואם זה ממשיך שלח צילום מסך של ההודעה המלאה הזו.',
    actScreenshot: 'אם זה עדיין תקוע, שלח צילום מסך של כל המסך הזה: השלב והשגיאה כתובים בו.',
    familyTitle: 'המשפחה', you: '(אתה)', remove: 'הסר',
    addMemberTitle: 'הוסף חבר',
    addMemberNote: 'צור את החשבון לאמא, ליאיר או לאלה, בחר את השפה שלו, ואז תן לו את שם המשתמש והסיסמה.',
    firstName: 'שם', memberUsernameEx: 'לדוגמה yair', memberPasswordPlaceholder: 'קל לזכור עבורו/ה',
    role: 'תפקיד', roleNormal: 'רגיל (ילד)', roleAdmin: '★ מנהל (הורה)',
    addMember: 'הוסף את החבר', inviteFree: 'או הרשמה חופשית עם קוד המשפחה:',
    onlyAdminsMembers: 'רק מנהלים יכולים להוסיף חברים או לשנות תפקידים.',
    myLanguage: 'השפה שלי', myLanguageNote: 'האפליקציה וההתראות יוצגו בשפה הזו.',
    errMemberName: 'כתוב את השם שלו.', errMemberUsername: 'כתוב שם משתמש, לדוגמה yair.',
    errNoSpace: 'בלי רווח בשם המשתמש.',
    memberAdded: '{name} נוסף/ה. תן לו/ה את שם המשתמש « {username} » ואת הסיסמה.',
    confirmRemoveMember: 'להסיר את החבר הזה מהמשפחה?', languageChanged: 'השפה עודכנה.',
    notifTitle: 'התראות במכשיר הזה', checking: 'בודק…',
    pushEnable: 'הפעל / תקן התראות', pushTestBtn: 'בדוק התראה',
    appInstalled: 'האפליקציה מותקנת במכשיר הזה.',
    iosInstallFirst: '⚠️ באייפון, קודם התקן את האפליקציה במסך הבית, ואז פתח אותה מהסמל שלה.',
    androidInstallNote: 'ℹ️ באנדרואיד, ההתראות עובדות גם ב-Chrome, אבל התקנת האפליקציה (תפריט ⋮ ← « התקן את האפליקציה ») אמינה יותר.',
    logout: 'התנתק ({name})',
    pushUnsupportedIos: 'באייפון, קודם הוסף את האפליקציה למסך הבית (ראה למטה), פתח אותה מהסמל שלה, ואז חזור לכאן.',
    pushUnsupported: 'הדפדפן הזה לא תומך בהתראות push. נסה עם Chrome באנדרואיד.',
    deniedIos: 'ההתראות נדחו. באייפון: הגדרות ← התראות ← HomeFlow ← אפשר, ואז חזור לכאן ונסה שוב.',
    deniedAndroid: 'ההתראות לאתר הזה נדחו. ב-Chrome באנדרואיד: לחץ על המנעול 🔒 ליד הכתובת ← הרשאות ← התראות ← אפשר. אם האפליקציה מותקנת: הגדרות אנדרואיד ← אפליקציות ← משפחה (או Chrome) ← התראות ← אפשר. ואז חזור לכאן ונסה שוב.',
    oldSubReplacing: '♻️ אני מתקן את המנוי של המכשיר הזה…',
    pushSent: '🔔 הבדיקה נשלחה מהשרת ל-{n} מכשירים. ההתראה צריכה להופיע תוך כמה שניות — צא מהאפליקציה או נעל את המסך כדי לראות אותה.',
    pushNoDevice: '⚠️ לשרת אין מכשיר מנוי לחשבון שלך. קודם לחץ על « הפעל / תקן התראות » למעלה.',
    pushFailed: '⚠️ השרת ניסה {n} מכשירים אבל השליחה נכשלה{detail}. לחץ על « הפעל / תקן התראות » כדי לחדש את המנוי, ואז בדוק שוב.',
    pushFailedCode: ' (שגיאה {codes})', pushCleaned: ', והוא ניקה את המנוי הישן',
    pushOutdated: '⚠️ צריך לתקן את ההתראות במכשיר הזה. לחץ על « הפעל / תקן התראות ».',
    pushOn: '✅ ההתראות מופעלות: המכשיר הזה מנוי והשרת מכיר {n} מכשירים לחשבון שלך.',
    pushLocalOnly: '⚠️ המכשיר הזה מנוי בדפדפן, אבל השרת עוד לא מכיר אותו. לחץ על « הפעל / תקן » כדי לרשום אותו.',
    pushOff: 'עוד לא מופעל במכשיר הזה. לחץ על הכפתור למטה ובחר « אפשר ».',
    checkImpossible: 'אי אפשר לבדוק: {msg}',
    activating: 'מפעיל…',
    pushIosStep: 'באייפון: שיתוף ⬆️ ← « הוסף למסך הבית », ואז פתח את האפליקציה מהסמל שלה ונסה שוב כאן.',
    step1: '1/4 מבקש אישור מהטלפון…', step1ok: '✅ 1/4 האישור ניתן.',
    step2: '2/4 מכין את האפליקציה ברקע (service worker)…', step2ok: '✅ 2/4 מוכן.',
    step3: '3/4 רושם את המכשיר הזה לשרת…',
    step3ok: '✅ 3/4 המכשיר נרשם בשרת ({n} מכשירים לחשבון שלך).',
    step4: '4/4 שולח התראת בדיקה…',
    pushEnableFailed: '❌ נכשל: {msg} — בדוק את החיבור ונסה שוב. אם זה ממשיך, שלח צילום מסך של ההודעה הזו.',
    sendingTest: 'שולח בדיקה…',
    pushIosTestStep: 'באייפון, קודם התקן את האפליקציה במסך הבית ופתח אותה מהסמל שלה.',
    testImpossible: '❌ אי אפשר לבדוק: {msg}',
  },
};
let lang = localStorage.getItem('famille-lang') === 'he' ? 'he' : 'fr';
function t(key, vars = {}) {
  let s = (STR[lang] && STR[lang][key]) || STR.fr[key] || key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', v);
  if (s.includes('{s}')) s = s.replaceAll('{s}', vars.n > 1 ? 's' : '');
  return s;
}
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.title = 'HomeFlow';
  localStorage.setItem('famille-lang', lang);
}
function setLang(l) { lang = l === 'he' ? 'he' : 'fr'; applyLang(); }
applyLang();
const locale = () => (lang === 'he' ? 'he-IL' : 'fr-FR');
function languageSelectHtml(id, selected) {
  return `<label for="${id}">${t('language')}</label>
    <select id="${id}">
      <option value="fr" ${selected === 'fr' ? 'selected' : ''}>Français</option>
      <option value="he" ${selected === 'he' ? 'selected' : ''}>עברית</option>
    </select>`;
}
function langToggleHtml() {
  return `<div class="seg-auth lang-toggle" role="group" aria-label="${esc(t('language'))}">
    <button type="button" data-lang="fr" class="${lang === 'fr' ? 'on' : ''}">Français</button>
    <button type="button" data-lang="he" class="${lang === 'he' ? 'on' : ''}">עברית</button>
  </div>`;
}
function bindLangToggle(rerender) {
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    setLang(b.dataset.lang); rerender();
  }));
}

let token = localStorage.getItem('famille-token') || '';
let me = null, users = [], tasks = [], inviteCode = null;
let tab = 'taches', message = null, editingTask = null;
let calWeekOffset = 0, calSelected = null;
let authMode = 'login';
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
  } catch (_) { throw new Error(t('noConnection')); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || t('error') + ' (' + res.status + ')');
    err.key = data.errorKey || null;
    throw err;
  }
  return data;
}
const userById = (id) => users.find((u) => u.id === id);
/* Ordre famille explicite (sortOrder serveur) : Yonathan, Deborah, Yair, Ella. */
const sortFamily = (list) => [...list].sort((a, b) =>
  ((a.sortOrder ?? 999) - (b.sortOrder ?? 999)) || String(a.name).localeCompare(String(b.name)));
const isAdmin = () => me && me.role === 'admin';
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const ICONS = {
  tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.5V3h6v1.5"/><path d="m9 13 2 2 4-4.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  family: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 15c2.2.2 3.6 1.6 4 4.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2.5 3.5 3.5L17 9.5"/><path d="M20.5 6H8a4 4 0 0 0-4 4v1"/><path d="m7 21.5-3.5-3.5L7 14.5"/><path d="M3.5 18H16a4 4 0 0 0 4-4v-1"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.3 3.7M6 8.2A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/><path d="m14.5 6.5 3 3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>',
};
const icon = (name) => ICONS[name] || '';
const emptyArt = `<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="#fffbe0"/><path d="M30 52 60 28l30 24" fill="none" stroke="#fd0000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 72 60 48l30 24" fill="none" stroke="#fee400" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 92 60 68l30 24" fill="none" stroke="#00e147" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const KNOWN_NAMES = { yonathan:['Yonathan','יונתן'], yonatan:['Yonathan','יונתן'], jonathan:['Yonathan','יונתן'], deborah:['Deborah','דבורה'], yair:['Yair','יאיר'], ella:['Ella','אלה'] };
function displayName(u) { if (!u) return ''; const k = KNOWN_NAMES[String(u.name||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')]; return (lang==='he' ? (u.nameHe || k?.[1]) : (u.nameFr || k?.[0])) || u.name; }
function avatar(u, sm) {
  if (!u) return '';
  return `<span class="avatar ${sm ? 'sm' : ''}" style="background:${esc(u.color)}">${esc(displayName(u).trim().charAt(0).toUpperCase())}</span>`;
}
function msgHtml() { return message ? `<div class="msg ${message.kind}" role="alert">${esc(message.text)}</div>` : ''; }
function setMsg(kind, text) { message = text ? { kind, text } : null; }
function setBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) {
    btn.dataset.label = btn.innerHTML; btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> ${esc(busyText || t('moment'))}`;
  } else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}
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
      <img class="auth-logo" src="/icons/icon-192.png?v=5" alt="">
      <h1>${t('appName')}</h1>
    </div>`;
}
function passwordFieldHtml(id, autocomplete, placeholder) {
  return `<div class="pw-wrap">
      <input type="password" id="${id}" autocomplete="${autocomplete}" placeholder="${esc(placeholder)}">
      <button type="button" class="pw-eye" data-eye="${id}" aria-label="${esc(t('showPassword'))}">${icon('eye')}</button>
    </div>
    <p class="field-error" id="${id}-err"></p>`;
}
function bindEyes() {
  document.querySelectorAll('[data-eye]').forEach((b) => b.addEventListener('click', () => {
    const input = document.getElementById(b.dataset.eye);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.innerHTML = icon(show ? 'eyeOff' : 'eye');
    input.focus();
  }));
}

async function renderAuth() {
  $app.innerHTML = `<div class="loading"><div class="spinner"></div>${t('loading')}</div>`;
  let hasUsers = true, bootstrapOk = true, persistent = true;
  try { const boot = await api('/api/bootstrap'); hasUsers = boot.hasUsers; persistent = boot.persistent !== false; }
  catch (_) { bootstrapOk = false; }

  if (bootstrapOk && !hasUsers) {
    $app.innerHTML = `
      ${authHeroHtml()}
      ${msgHtml()}
      <div class="card auth-card">
        ${langToggleHtml()}
        <div class="auth-title">${t('createAdminTitle')}</div>
        <p class="auth-sub">${t('createAdminSub')}</p>
        ${persistent ? '' : `<p class="auth-sub">${t('emptyDbWarning')}</p>`}
        <form id="auth-form" novalidate>
          <label for="f-name">${t('yourFirstName')}</label>
          <input type="text" id="f-name" autocomplete="name" placeholder="${esc(t('firstNameEx'))}">
          <p class="field-error" id="f-name-err"></p>
          <label for="f-username">${t('username')}</label>
          <input type="text" id="f-username" autocomplete="username" autocapitalize="none" autocorrect="off" placeholder="${esc(t('usernameEx'))}" dir="ltr">
          <p class="hint">${t('usernameHint')}</p>
          <p class="field-error" id="f-username-err"></p>
          <label for="f-password">${t('password')}</label>
          ${passwordFieldHtml('f-password', 'new-password', t('passwordMin'))}
          ${languageSelectHtml('f-language', lang)}
          <div class="spacer"></div>
          <button class="btn" type="submit" id="auth-submit">${t('createAccount')}</button>
        </form>
      </div>
      ${installHelpHtml()}`;
    bindEyes(); bindLangToggle(renderAuth);
    document.getElementById('auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth(true, true); });
    bindInstallBtn();
    return;
  }

  const register = authMode === 'register';
  $app.innerHTML = `
    ${authHeroHtml()}
    ${msgHtml()}
    <div class="card auth-card">
      ${langToggleHtml()}
      <div class="seg-auth" role="tablist">
        <button type="button" data-auth="login" class="${register ? '' : 'on'}">${t('login')}</button>
        <button type="button" data-auth="register" class="${register ? 'on' : ''}">${t('register')}</button>
      </div>
      ${register
        ? `<div class="auth-title">${t('joinTitle')}</div><p class="auth-sub">${t('joinSub')}</p>`
        : `<div class="auth-title">${t('welcomeBack')}</div><p class="auth-sub">${t('loginSub')}</p>`}
      <form id="auth-form" novalidate>
        ${register ? `<label for="f-name">${t('yourFirstName')}</label>
          <input type="text" id="f-name" autocomplete="name" placeholder="${esc(t('firstNameExYair'))}">
          <p class="field-error" id="f-name-err"></p>` : ''}
        <label for="f-username">${t('username')}</label>
        <input type="text" id="f-username" autocomplete="username" autocapitalize="none" autocorrect="off" placeholder="${esc(t('usernameEx'))}" dir="ltr">
        <p class="field-error" id="f-username-err"></p>
        <label for="f-password">${t('password')}</label>
        ${passwordFieldHtml('f-password', register ? 'new-password' : 'current-password', register ? t('passwordMin') : t('yourPassword'))}
        ${register ? `<label for="f-invite">${t('inviteCode')}</label>
          <input type="text" id="f-invite" autocapitalize="characters" autocorrect="off" placeholder="${esc(t('invitePlaceholder'))}" dir="ltr">
          <p class="field-error" id="f-invite-err"></p>
          ${languageSelectHtml('f-language', lang)}` : ''}
        <div class="spacer"></div>
        <button class="btn" type="submit" id="auth-submit">${register ? t('createAccount') : t('login')}</button>
      </form>
      <p class="auth-foot">${register
        ? `${t('alreadyAccount')} <button type="button" data-auth="login">${t('login')}</button>`
        : `${t('noAccount')} <button type="button" data-auth="register">${t('registerWithCode')}</button>`}</p>
    </div>
    ${installHelpHtml()}`;
  bindEyes(); bindLangToggle(renderAuth);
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
  const chosenLang = document.getElementById('f-language')?.value || lang;

  if (register && !name) return fieldError('f-name', t('errFirstName'));
  if (!username) return fieldError('f-username', t('errUsername'));
  if (/\s/.test(username)) return fieldError('f-username', t('errUsernameSpace'));
  if (!password) return fieldError('f-password', t('errPassword'));
  if (register && password.length < 4) return fieldError('f-password', t('errPasswordShort'));
  if (register && !firstAdmin && !inviteCode) return fieldError('f-invite', t('errInvite'));

  const btn = document.getElementById('auth-submit');
  setBusy(btn, true, register ? t('creatingAccount') : t('loggingIn'));
  try {
    const data = await api(register ? '/api/register' : '/api/login', {
      method: 'POST',
      body: register ? { name, username, password, inviteCode, language: chosenLang } : { username, password, language: lang },
    });
    token = data.token; localStorage.setItem('famille-token', token);
    setLang(data.user.language || chosenLang);
    setMsg('ok', register
      ? t('accountCreated', { name: displayName(data.user) }) + (firstAdmin ? t('adminHint') : '')
      : t('welcome', { name: displayName(data.user) }));
    await loadAll();
  } catch (err) {
    setBusy(btn, false);
    if (register && err.key === 'badInvite') return fieldError('f-invite', t('badInvite'));
    if (register && err.key === 'usernameTaken') return fieldError('f-username', t('usernameTaken'));
    const text = (!register && err.key === 'badLogin') ? t('badLogin') : err.message;
    const msg = document.createElement('div');
    msg.className = 'msg err'; msg.setAttribute('role', 'alert'); msg.textContent = text;
    document.querySelector('.auth-card').before(msg);
    msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function installHelpHtml() {
  if (isStandalone) return '';
  if (isIOS) {
    return `<div class="card"><h3 style="margin-top:0">${t('installIosTitle')}</h3>
      <ol class="steps">
        <li>${t('installIos1')}</li><li>${t('installIos2')}</li>
        <li>${t('installIos3')}</li><li>${t('installIos4')}</li>
      </ol>
      <p class="small-note">${t('installIosNote')}</p></div>`;
  }
  return `<div class="card"><h3 style="margin-top:0">${t('installTitle')}</h3>
    ${deferredInstall ? `<button class="btn secondary" id="install-btn">${t('installApp')}</button><div class="spacer"></div>` : ''}
    <p class="small-note">${t('installAndroidNote')}</p></div>`;
}
function bindInstallBtn() {
  document.getElementById('install-btn')?.addEventListener('click', () => deferredInstall?.prompt());
}

/* ---------------- Données ---------------- */
let pushSyncedFor = '';
let pushSyncAttemptAt = 0;
/* Si cet appareil est déjà abonné aux notifications (autorisation accordée)
   mais sous un autre compte (ex. Papa a activé, puis Ella se connecte sur
   le même téléphone), on ré-enregistre l'abonnement au compte connecté.
   Sans ça, Ella croit avoir tout autorisé mais ne reçoit rien. */
async function syncPushSubscription() {
  try {
    if (!me || pushSyncedFor === me.id) return;
    if (Date.now() - pushSyncAttemptAt < 60000) return;
    pushSyncAttemptAt = Date.now();
    if (!pushSupported()) return;
    if (Notification.permission !== 'granted') return;
    /* Autorisation déjà accordée : on répare tout seul, sans geste.
       Abonnement absent, périmé ou attaché à un autre compte :
       syncSubscription refait l'abonnement et l'enregistre au
       compte connecté. En cas d'échec (geste requis par le
       navigateur), le bouton « Activer / réparer » reste le recours,
       avec un seul message clair dans l'onglet Famille. */
    const reg = await swReady();
    const { publicKey } = await api('/api/push/public-key');
    await syncSubscription(reg, publicKey, { quiet: true });
    pushSyncedFor = me.id;
    refreshDiagnostics();
    updatePushStatus();
  } catch (_) { /* silencieux : le bouton Activer reste là */ }
}
async function loadAll() {
  try {
    me = (await api('/api/me')).user;
    setLang(me.language || 'fr');
    const u = await api('/api/users'); users = sortFamily(u.users); inviteCode = u.inviteCode;
    tasks = (await api('/api/tasks')).tasks;
    render();
    syncPushSubscription();
  } catch (_) {
    token = ''; localStorage.removeItem('famille-token'); me = null;
    renderAuth();
  }
}
let translatingTitles = false;
async function translatePendingTitlesFromPhone() {
  if (translatingTitles || !tasks?.length) return;
  const need = tasks.filter((task) => (task.translationPending || []).includes(lang) && task.titleLang !== lang);
  if (!need.length) return;
  translatingTitles = true;
  try {
    let changed = false;
    for (const task of need) {
      try {
        const q = encodeURIComponent(task.titleOriginal || task.title);
        const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${task.titleLang}&tl=${lang}&dt=t&q=${q}`);
        if (!r.ok) continue;
        const g = await r.json().catch(() => null);
        let out = Array.isArray(g?.[0]) ? g[0].map((s) => s?.[0] || '').join('').trim() : '';
        /* Glossaire : récupérer un enfant = לאסוף, jamais מחלים (guérir). */
        if (lang === 'he' && /récup|chercher|ramener/i.test(task.titleOriginal || task.title)) {
          out = out.replace(/^(?:להחלים|מחלים|מחלימים|להבריא|מבריא)\s+את\s+/, 'לאסוף את ').replace(/מכדורסל/g, 'מהכדורסל');
          if (/^לאסוף את לירוי/.test(out) && /כדורסל/.test(out)) out = 'לאסוף את לירוי מהכדורסל';
        }
        if (out && out !== (task.titleOriginal || task.title)) {
          await api('/api/tasks/' + task.id + '/translation', { method: 'POST', body: { lang, text: out } });
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) { tasks = (await api('/api/tasks')).tasks; render(); }
  } finally { translatingTitles = false; }
}
async function refresh() {
  const u = await api('/api/users'); users = sortFamily(u.users); inviteCode = u.inviteCode;
  tasks = (await api('/api/tasks')).tasks;
  me = userById(me.id) || me;
  if (me.language && me.language !== lang) setLang(me.language);
  translatePendingTitlesFromPhone();
}

/* ---------------- Rendu principal ---------------- */
function render() {
  if (!me) return renderAuth();
  /* Ella/Yair (non-admins) ne voient pas l'onglet Famille : à la place,
     un onglet Profil avec leurs réglages perso (notifications, langue). */
  if (tab === 'famille' && !isAdmin()) tab = 'profil';
  if (tab === 'profil' && isAdmin()) tab = 'famille';
  $app.innerHTML = `
    <header class="top">
      <div class="brand"><img class="brand-mark" src="/icons/icon-192.png?v=5" alt="">
        <div><h1>${t('appName')}</h1></div></div>
      <div class="me-chip">${avatar(me)}
        <div><div class="me-name">${esc(displayName(me))}</div>
        <span class="badge ${isAdmin() ? '' : 'normal'}">${isAdmin() ? t('admin') : t('normal')}</span></div>
      </div>
    </header>
    ${msgHtml()}
    <main id="tab-content"></main>
    <nav class="tabs"><div class="inner">
      <button data-tab="taches" class="${tab === 'taches' ? 'on' : ''}"><span class="ico">${icon('tasks')}</span>${t('tabTasks')}</button>
      <button data-tab="calendrier" class="${tab === 'calendrier' ? 'on' : ''}"><span class="ico">${icon('cal')}</span>${t('tabCalendar')}</button>
      <button data-tab="ajouter" class="${tab === 'ajouter' ? 'on' : ''}"><span class="ico">${icon('plus')}</span>${t('tabAdd')}</button>
      ${isAdmin()
        ? `<button data-tab="famille" class="${tab === 'famille' ? 'on' : ''}"><span class="ico">${icon('family')}</span>${t('tabFamily')}</button>`
        : `<button data-tab="profil" class="${tab === 'profil' ? 'on' : ''}"><span class="ico">${icon('bell')}</span>${t('tabProfile')}</button>`}
    </div></nav>`;
  document.querySelectorAll('nav.tabs button').forEach((b) =>
    b.addEventListener('click', () => { tab = b.dataset.tab; if (tab !== 'ajouter') editingTask = null; setMsg(null); render(); window.scrollTo(0, 0); }));
  if (tab === 'taches') renderTasks();
  else if (tab === 'calendrier') renderCalendar();
  else if (tab === 'ajouter') renderAdd();
  else if (tab === 'profil' && !isAdmin()) renderProfile();
  else renderFamily();
}

function dayLabel(ts) {
  const d = new Date(ts), today = new Date(), tomorrow = new Date(Date.now() + 86400000);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `${t('today')} · ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `${t('tomorrow')} · ${time}`;
  const s = d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} · ${time}`;
}
const REMINDER_LABEL_KEYS = {
  exact: 'reminderExact', m10: 'reminderM10', m15: 'reminderM15', m20: 'reminderM20',
  m30: 'reminderM30', heure: 'reminderHeure', veille: 'reminderVeille', matin: 'reminderMatin',
};
const reminderLabel = (kind) => t(REMINDER_LABEL_KEYS[kind] || 'reminderExact');
function recurrenceLabel(task) {
  const rec = task.recurrence;
  if (!rec) return '';
  if (rec.type === 'daily') return t('recurDaily');
  if (rec.type === 'monthly') return t('recurMonthly', { day: rec.day });
  if (rec.type === 'weekly') {
    const names = (STR[lang].weekdaysLong || STR.fr.weekdaysLong);
    /* Ordre lundi → dimanche pour l'affichage. */
    const ordered = [...(rec.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return t('recurWeekly', { days: ordered.map((d) => names[d]).join(lang === 'he' ? ' ו' : ' et ') });
  }
  return '';
}

function taskCardHtml(task, occurrenceDueAt) {
  const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
  const names = assignees.map((u) => displayName(u)).join(', ');
  const dueAt = occurrenceDueAt || task.dueAt;
  const overdue = !task.done && dueAt < Date.now() && dueAt === task.dueAt;
  const reminderKinds = task.reminderSpecs?.length ? task.reminderSpecs : [...new Set((task.reminders || []).map((r) => r.kind))];
  const reminders = reminderKinds.map(reminderLabel).join(' · ');
  const recur = recurrenceLabel(task);
  const claim = (task.claim && task.claim.occurrenceDueAt === task.dueAt) ? task.claim : null;
  const claimer = claim ? userById(claim.userId) : null;
  const multi = task.assigneeIds.length > 1;
  return `<div class="card task ${task.done ? 'done' : ''} ${overdue ? 'overdue' : ''}">
    <div class="task-main">
      <div class="title">${esc(task.title)}</div>
      <div class="task-meta">
        <span class="pill"><span class="avatar-stack">${assignees.map((u) => avatar(u, true)).join('')}</span>${esc(names)}</span>
        <span class="pill ${overdue ? 'overdue' : 'when'}">${icon('cal')}${esc(recur && dueAt === task.dueAt ? t('nextOccurrence', { when: dayLabel(dueAt) }) : dayLabel(dueAt))}${overdue ? ' · ' + esc(t('overdue')) : ''}</span>
        ${recur ? `<span class="pill recur">${icon('repeat')}${esc(recur)}</span>` : ''}
        ${reminders ? `<span class="pill">${icon('bell')}${esc(reminders)}</span>` : ''}
        ${multi && claimer ? `<span class="pill claim-pill">${avatar(claimer, true)}${esc(claimer.id === me.id ? t('claimYou') : t('claimedBy', { name: displayName(claimer) }))}</span>` : ''}
        ${task.done && task.doneBy ? `<span class="pill">${icon('check')}${esc(t('doneBy', { name: displayName(userById(task.doneBy)) }))}</span>` : ''}
      </div>
    </div>
    <div class="task-actions">
      ${(isAdmin() || task.assigneeIds.includes(me.id)) ? `<button class="action-btn done-btn ${task.done ? 'on' : ''}" data-done="${task.id}">${icon('check')}${esc(task.done ? t('notDoneBtn') : t('doneBtn'))}</button>` : ''}
      ${multi && !task.done && !claimer && task.assigneeIds.includes(me.id) ? `<button class="action-btn claim-btn" data-claim="${task.id}">🙋 ${esc(t('claimBtn'))}</button>` : ''}
      ${multi && !task.done && claimer && (claimer.id === me.id || isAdmin()) ? `<button class="action-btn" data-claim-release="${task.id}">${esc(t('claimRelease'))}</button>` : ''}
      ${multi && !task.done && isAdmin() ? `<select class="claim-assign" data-claim-assign="${task.id}" aria-label="${esc(t('claimAssign'))}">
        <option value="">${esc(t('claimAssign'))}</option>
        <option value="none">${esc(t('claimNobody'))}</option>
        ${assignees.map((u) => `<option value="${u.id}" ${claimer && claimer.id === u.id ? 'selected' : ''}>${esc(displayName(u))}</option>`).join('')}
      </select>` : ''}
      ${(isAdmin() || task.createdBy === me.id) ? `<button class="action-btn" data-edit="${task.id}">${icon('pencil')}${esc(t('edit'))}</button>` : ''}
      ${isAdmin() ? `<button class="action-btn danger" data-delete="${task.id}">${icon('trash')}${esc(t('delete'))}</button>` : ''}
    </div>
  </div>`;
}
function bindTaskActions(el) {
  el.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', async () => {
    const task = tasks.find((x) => x.id === b.dataset.done);
    b.disabled = true;
    try {
      const data = await api('/api/tasks/' + task.id, { method: 'PATCH', body: { done: !task.done } });
      await refresh();
      if (!task.done && data.nextDueAt) setMsg('ok', t('taskDoneNext', { when: dayLabel(data.nextDueAt) }));
      render();
    }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-claim]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await api('/api/tasks/' + b.dataset.claim, { method: 'PATCH', body: { claim: true } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); await refresh().catch(() => {}); render(); }
  }));
  el.querySelectorAll('[data-claim-release]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await api('/api/tasks/' + b.dataset.claimRelease, { method: 'PATCH', body: { claim: false } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-claim-assign]').forEach((sel) => sel.addEventListener('change', async () => {
    if (!sel.value) return;
    sel.disabled = true;
    try {
      await api('/api/tasks/' + sel.dataset.claimAssign, { method: 'PATCH',
        body: { claimUserId: sel.value === 'none' ? null : sel.value } });
      await refresh(); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    editingTask = tasks.find((x) => x.id === b.dataset.edit) || null;
    tab = 'ajouter'; setMsg(null); render(); window.scrollTo(0, 0);
  }));
  el.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
    const task = tasks.find((x) => x.id === b.dataset.delete);
    if (!confirm(t(task?.recurrence ? 'confirmDeleteSeries' : 'confirmDeleteTask'))) return;
    b.disabled = true;
    try { await api('/api/tasks/' + b.dataset.delete, { method: 'DELETE' }); await refresh(); setMsg('ok', t('taskDeleted')); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
}
function renderTasks() {
  const el = document.getElementById('tab-content');
  const visible = tasks;
  const todo = visible.filter((task) => !task.done).length;
  el.innerHTML = `
    <h2>${t('tasksTitle')} ${visible.length ? `<span class="badge">${t('todoCount', { n: todo })}</span>` : ''}</h2>
    ${visible.length === 0 ? `<div class="empty">${emptyArt}<span class="empty-title">${t('emptyTitle')}</span>${t('emptyTasks')}</div>` : ''}
    ${visible.map((task) => taskCardHtml(task)).join('')}`;
  bindTaskActions(el);
}

/* ---------------- Calendrier semaine ----------------
   Semaine dimanche → samedi (Israël), occurrences récurrentes
   déployées sur la semaine affichée. Toucher une tâche ouvre son
   détail (et Modifier selon les droits). */
function weekStartSunday(offsetWeeks = 0, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - d.getDay() + offsetWeeks * 7);
  return d;
}
function occurrencesInWeek(task, weekStart) {
  const out = [];
  const due = new Date(task.dueAt);
  const rec = task.recurrence;
  for (let i = 0; i < 7; i++) {
    const day = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i,
      due.getHours(), due.getMinutes(), 0, 0);
    let match = false;
    if (!rec) match = day.getFullYear() === due.getFullYear() && day.getMonth() === due.getMonth() && day.getDate() === due.getDate();
    else if (rec.type === 'daily') match = true;
    else if (rec.type === 'weekly') match = (rec.days || []).includes(day.getDay());
    else if (rec.type === 'monthly') {
      const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
      match = day.getDate() === Math.min(rec.day, last);
    }
    if (match) out.push(day.getTime());
  }
  return out;
}
function renderCalendar() {
  const el = document.getElementById('tab-content');
  const start = weekStartSunday(calWeekOffset);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const fmtDay = (d) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const todayStr = new Date().toDateString();
  const selectedTask = calSelected ? tasks.find((x) => x.id === calSelected.id) : null;
  el.innerHTML = `
    <h2>${t('calendarTitle')}</h2>
    <div class="cal-nav">
      <button class="btn ghost small" data-cal="-1">‹ ${esc(t('calPrev'))}</button>
      <button class="btn secondary small" data-cal="0">${esc(t('calThisWeek'))}</button>
      <button class="btn ghost small" data-cal="1">${esc(t('calNext'))} ›</button>
    </div>
    <p class="cal-range">${esc(fmtDay(start))} — ${esc(fmtDay(end))}</p>
    ${selectedTask ? `<h3 class="cal-detail-title">${esc(t('calDetail'))}</h3>${taskCardHtml(selectedTask, calSelected.occurrenceDueAt)}` : ''}
    ${[0,1,2,3,4,5,6].map((i) => {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const items = [];
      for (const task of tasks) {
        for (const occ of occurrencesInWeek(task, start)) {
          if (new Date(occ).getDate() === day.getDate() && new Date(occ).getMonth() === day.getMonth()) {
            items.push({ task, occ });
          }
        }
      }
      items.sort((a, b) => a.occ - b.occ);
      const dayName = (STR[lang].weekdaysLong || STR.fr.weekdaysLong)[day.getDay()];
      return `<div class="card cal-day ${day.toDateString() === todayStr ? 'today' : ''}">
        <div class="cal-day-head"><span>${esc(dayName)}</span><span class="cal-date">${esc(fmtDay(day))}</span>
        ${day.toDateString() === todayStr ? `<span class="badge">${esc(t('today'))}</span>` : ''}</div>
        ${items.length === 0 ? `<p class="cal-empty">${esc(t('calEmptyDay'))}</p>` : items.map(({ task, occ }) => {
          const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
          const claimer = (task.claim && task.claim.occurrenceDueAt === task.dueAt) ? userById(task.claim.userId) : null;
          const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
          return `<button type="button" class="cal-item ${task.done && occ === task.dueAt ? 'done' : ''}" data-cal-task="${task.id}" data-cal-occ="${occ}">
            <span class="cal-time">${esc(time)}</span>
            <span class="cal-item-main"><span class="cal-item-title">${esc(task.title)}</span>
            <span class="cal-item-who"><span class="avatar-stack">${assignees.map((u) => avatar(u, true)).join('')}</span>${esc(assignees.map((u) => displayName(u)).join(', '))}${claimer && task.assigneeIds.length > 1 ? ' · 🙋 ' + esc(displayName(claimer)) : ''}</span></span>
          </button>`;
        }).join('')}
      </div>`;
    }).join('')}`;
  el.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const v = Number(b.dataset.cal);
    calWeekOffset = v === 0 ? 0 : calWeekOffset + v;
    render();
  }));
  el.querySelectorAll('[data-cal-task]').forEach((b) => b.addEventListener('click', () => {
    calSelected = { id: b.dataset.calTask, occurrenceDueAt: Number(b.dataset.calOcc) };
    render(); window.scrollTo(0, 0);
  }));
  bindTaskActions(el);
}

/* ---------------- Ajouter ---------------- */
/* Prochaine heure sensée à partir de maintenant (heure locale du
   téléphone, famille en Israël) : arrondi à la demi-heure suivante,
   avec au moins ~20 min devant soi pour que le rappel ait le temps
   de partir. Ex. 12:32 -> aujourd'hui 13:00. En fin de soirée,
   demain 08:00 plutôt qu'une tâche au milieu de la nuit. */
function nextSensibleDue(now = new Date()) {
  const d = new Date(now);
  d.setSeconds(0, 0);
  const mins = d.getMinutes();
  d.setMinutes(mins < 30 ? 30 : 60);
  if (d.getTime() - now.getTime() < 20 * 60000) d.setMinutes(d.getMinutes() + 30);
  if (d.getHours() >= 22 || d.getHours() < 6) {
    if (d.getHours() >= 22) d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
  }
  return d;
}
/* ---------------- Ajout vocal complet ----------------
   « Demain 17h, Yair récupère Liroy, rappel 30 minutes avant »
   « מחר בשעה 17 יאיר אוסף את לירוי, תזכורת 30 דקות לפני »
   Le parseur remplit le formulaire pour relecture : il n'enregistre
   JAMAIS tout seul. Fonction pure, testée en FR et en HE. */
function parseVoiceTask(rawText, usersList, nowDate, currentUserId) {
  const now = nowDate ? new Date(nowDate) : new Date();
  let text = ' ' + String(rawText || '').trim() + ' ';
  const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let work = text;
  const cut = (re) => { work = work.replace(re, ' '); };
  const result = { title: '', assigneeIds: [], allFamily: false, dueAt: null,
    recurrence: null, reminderSpecs: null, hasTime: false, hasDate: false };

  /* Toute la famille */
  if (/toute la famille|tout le monde|כל המשפחה|כולם/.test(norm(work))) {
    result.allFamily = true;
    cut(/toute la famille|tout le monde|כל המשפחה|כולם/gi);
  }
  /* Destinataires : TOUS les prénoms cités, FR/HE + variantes et
     mauvaises auditions fréquentes de la reconnaissance vocale.
     « Pour qui ? Pour moi, Ella et Liroy et Yair. Allez chercher
     Liroy à 18h » -> moi + Ella + Yair (Liroy n'est pas membre,
     il reste dans le titre). */
  const variants = {
    yonathan: ['yonathan', 'yonatan', 'jonathan', 'yonatane', 'יונתן'],
    deborah: ['deborah', 'debora', 'devorah', 'דבורה', 'ודבורה'],
    yair: ['yair', 'yaïr', 'yaire', 'יאיר', 'ויאיר'],
    ella: ['ella', 'ela', 'אלה', 'ואלה'],
  };
  /* « pour moi » / « בשבילי » = la personne connectée */
  if (currentUserId && /\bpour moi\b|\bmoi aussi\b|בשבילי|עבורי/.test(norm(work) + ' ' + work)) {
    if (!result.assigneeIds.includes(currentUserId)) result.assigneeIds.push(currentUserId);
    cut(/\bpour moi\b|\bmoi aussi\b|בשבילי|עבורי/gi);
  }
  for (const u of (usersList || [])) {
    const names = new Set([u.name, u.nameFr, u.nameHe,
      ...(variants[norm(u.name)] || []), ...(variants[norm(u.nameFr)] || [])].filter(Boolean));
    let found = false;
    for (const name of names) {
      const escRe = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      /* Frontières larges : point, point d'interrogation, etc.
         (« …et Yair. » doit matcher Yair). Comparaison sans accents
         pour Yaïr/Débora, en gardant le texte original pour le titre. */
      const re = new RegExp('(^|[\\s,;:!?\\.])' + escRe + '(?=$|[\\s,;:!?\\.])', 'i');
      const normRe = new RegExp('(^|[\\s,;:!?\\.])' + norm(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s,;:!?\\.])', 'i');
      if (re.test(work) || normRe.test(norm(work))) {
        found = true;
        work = work.replace(new RegExp('(^|[\\s,;:!?\\.])' + escRe + '(?=$|[\\s,;:!?\\.])', 'gi'), '$1 ');
        /* Variante accentuée dans le texte : retirer par position normalisée */
        if (normRe.test(norm(work))) {
          const words = work.split(/(\s+)/);
          for (let i = 0; i < words.length; i++) {
            if (norm(words[i]).replace(/[^a-z\u0590-\u05ff]/g, '') === norm(name)) words[i] = ' ';
          }
          work = words.join('');
        }
      }
    }
    if (found && !result.assigneeIds.includes(u.id)) result.assigneeIds.push(u.id);
  }
  /* Mauvaises auditions dans une liste « pour … » : « elle a » pour
     Ella, « hier » pour Yair — seulement après pour/et, pour ne pas
     voler ces mots au titre dans les autres phrases. */
  const ellaUser = (usersList || []).find((u) => norm(u.nameFr || u.name) === 'ella');
  if (ellaUser && !result.assigneeIds.includes(ellaUser.id)
      && (/\bpour\b[^.]*\belle a\b|\bet elle a\b|(^|[\s,])elle a(?=\s+(?:et|aller|chercher|recuperer))/.test(norm(work)))) {
    result.assigneeIds.push(ellaUser.id);
    cut(/\belle a\b/gi);
  }
  const yairUser = (usersList || []).find((u) => norm(u.nameFr || u.name) === 'yair');
  if (yairUser && !result.assigneeIds.includes(yairUser.id)
      && /\bpour\b[^.]*\bhier\b|\bet hier\b/.test(norm(work))) {
    result.assigneeIds.push(yairUser.id);
    cut(/\bhier\b/gi);
  }
  /* Ordre famille stable (ordre de usersList) dans le résumé */
  result.assigneeIds.sort((a, b) =>
    (usersList || []).findIndex((u) => u.id === a) - (usersList || []).findIndex((u) => u.id === b));

  /* Rappels anticipés */
  const reminders = [];
  const low0 = norm(work);
  const remMin = /(?:rappel|rappelle|previens|תזכורת|להזכיר)?\s*(\d{1,3})\s*(?:minutes?|min|דקות)\s*(?:avant|לפני)/.exec(low0)
    || /(\d{1,3})\s*(?:minutes?|min|דקות)\s*(?:avant|לפני)/.exec(low0);
  if (remMin) {
    const m = Number(remMin[1]);
    const kind = m <= 0 ? 'exact' : m <= 10 ? 'm10' : m <= 15 ? 'm15' : m <= 20 ? 'm20' : m <= 30 ? 'm30' : 'heure';
    reminders.push(kind);
    cut(new RegExp('(?:rappel|rappelle(?:-moi)?|previens(?:-moi)?|תזכורת|להזכיר)?\\s*' + m + '\\s*(?:minutes?|min|דקות)\\s*(?:avant|לפני)', 'gi'));
  }
  if (/une heure avant|1\s*heure avant|שעה לפני/.test(norm(work))) {
    if (!reminders.includes('heure')) reminders.push('heure');
    cut(/une heure avant|1\s*heure avant|שעה לפני/gi);
  }
  if (/veille|ערב לפני/.test(norm(work))) { reminders.push('veille'); cut(/(?:la\s+)?veille(?:\s+20\s*h)?|ערב לפני/gi); }
  if (/matin\s*(?:7\s*h)?|בבוקר/.test(norm(work)) && /rappel|תזכורת|matin 7|בבוקר/.test(norm(work))) {
    /* « matin » seul peut faire partie du titre : seulement si rappel explicite */
    if (/rappel[^.]*matin|matin 7|תזכורת[^.]*בבוקר/.test(norm(work))) {
      reminders.push('matin'); cut(/(?:rappel\s+)?(?:le\s+)?matin(?:\s+7\s*h)?|תזכורת\s+בבוקר|בבוקר/gi);
    }
  }
  if (/a l'heure meme|בדיוק בזמן/.test(norm(work))) { reminders.push('exact'); cut(/a l'heure meme|בדיוק בזמן/gi); }
  if (reminders.length) result.reminderSpecs = [...new Set(reminders)];

  /* Récurrence */
  const frDays = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 };
  const heDays = { 'יום ראשון': 0, 'יום שני': 1, 'יום שלישי': 2, 'יום רביעי': 3, 'יום חמישי': 4, 'יום שישי': 5, 'שבת': 6 };
  let recurrence = null;
  const monthlyDay = /(?:le\s+)?(\d{1,2})\s+de chaque mois|ב-?(\d{1,2})\s+בכל חודש|כל חודש ב-?(\d{1,2})/.exec(norm(work));
  if (monthlyDay) {
    recurrence = { type: 'monthly', day: Number(monthlyDay[1] || monthlyDay[2] || monthlyDay[3]) };
    cut(/(?:le\s+)?\d{1,2}\s+de chaque mois|ב-?\d{1,2}\s+בכל חודש|כל חודש ב-?\d{1,2}/gi);
  } else if (/chaque mois|tous les mois|כל חודש/.test(norm(work))) {
    recurrence = { type: 'monthly', day: now.getDate() };
    cut(/chaque mois|tous les mois|כל חודש/gi);
  } else if (/tous les jours|chaque jour/.test(norm(work)) || (/כל יום/.test(work) && !/כל יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי)/.test(work))) {
    recurrence = { type: 'daily' };
    cut(/tous les jours|chaque jour|כל יום/gi);
  } else {
    const days = [];
    const weeklyFr = /(?:chaque|tous les)\s+((?:dimanches?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?)(?:\s*(?:et|,)\s*(?:dimanches?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?))*)/.exec(norm(work));
    if (weeklyFr) {
      for (const d0 of weeklyFr[1].split(/\s*(?:et|,)\s*/)) { const d = d0.replace(/s$/, ''); if (d in frDays) days.push(frDays[d]); }
      cut(/(?:chaque|tous les)\s+(?:dimanches?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?)(?:\s*(?:et|,)\s*(?:dimanches?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?))*/gi);
    }
    const weeklyHe = /כל\s+((?:יום ראשון|יום שני|יום שלישי|יום רביעי|יום חמישי|יום שישי|שבת)(?:\s*(?:ו|,)\s*(?:יום ראשון|יום שני|יום שלישי|יום רביעי|יום חמישי|יום שישי|שבת))*)/.exec(work);
    if (weeklyHe) {
      for (const [name, d] of Object.entries(heDays)) if (weeklyHe[1].includes(name)) days.push(d);
      cut(/כל\s+(?:יום ראשון|יום שני|יום שלישי|יום רביעי|יום חמישי|יום שישי|שבת)(?:\s*(?:ו|,)\s*(?:יום ראשון|יום שני|יום שלישי|יום רביעי|יום חמישי|יום שישי|שבת))*/g);
    }
    if (days.length) recurrence = { type: 'weekly', days: [...new Set(days)].sort((a, b) => a - b) };
    else if (/chaque semaine|toutes les semaines|כל שבוע/.test(norm(work))) {
      recurrence = { type: 'weekly', days: [now.getDay()] };
      cut(/chaque semaine|toutes les semaines|כל שבוע/gi);
    }
  }
  result.recurrence = recurrence;

  /* Date */
  let date = null;
  const low = norm(work);
  if (/apres[- ]demain|מחרתיים/.test(low)) { date = new Date(now); date.setDate(date.getDate() + 2); cut(/apres[- ]demain|מחרתיים/gi); }
  else if (/demain|מחר/.test(low)) { date = new Date(now); date.setDate(date.getDate() + 1); cut(/demain|מחר/gi); }
  else if (/aujourd\W?hui|היום/.test(low)) { date = new Date(now); cut(/aujourd\W?hui|היום/gi); }
  if (!date) {
    const inDays = /dans\s+(\d{1,2})\s+jours?|בעוד\s+(\d{1,2})\s+ימים/.exec(low);
    if (inDays) {
      date = new Date(now); date.setDate(date.getDate() + Number(inDays[1] || inDays[2]));
      cut(/dans\s+\d{1,2}\s+jours?|בעוד\s+\d{1,2}\s+ימים/gi);
    }
  }
  if (!date) {
    const monthsFr = { janvier: 0, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, aout: 7, septembre: 8, octobre: 9, novembre: 10, decembre: 11 };
    const monthsHe = { 'ינואר': 0, 'פברואר': 1, 'מרץ': 2, 'אפריל': 3, 'מאי': 4, 'יוני': 5, 'יולי': 6, 'אוגוסט': 7, 'ספטמבר': 8, 'אוקטובר': 9, 'נובמבר': 10, 'דצמבר': 11 };
    const dmFr = /(?:le\s+)?(\d{1,2})\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)/.exec(low);
    const dmHe = /(\d{1,2})\s+ב(ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)/.exec(work);
    if (dmFr || dmHe) {
      const day = Number((dmFr || dmHe)[1]);
      const month = dmFr ? monthsFr[dmFr[2]] : monthsHe[dmHe[2]];
      date = new Date(now.getFullYear(), month, day);
      if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) date.setFullYear(date.getFullYear() + 1);
      cut(/(?:le\s+)?\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)/gi);
      cut(/\d{1,2}\s+ב(?:ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)/g);
    }
  }
  if (!date) {
    /* Jour de semaine seul : prochain occurrence (aujourd'hui si même jour) */
    let wd = null;
    for (const [name, d] of Object.entries(frDays)) {
      if (new RegExp('(^|[\\s,])' + name + '(?=$|[\\s,])').test(low)) { wd = d; cut(new RegExp(name, 'gi')); break; }
    }
    if (wd === null) {
      for (const [name, d] of Object.entries(heDays)) {
        if (work.includes(name)) { wd = d; cut(new RegExp(name, 'g')); break; }
      }
    }
    if (wd !== null) {
      date = new Date(now);
      let add = (wd - now.getDay() + 7) % 7;
      date.setDate(date.getDate() + add);
    }
  }
  if (!date && recurrence?.type === 'weekly' && recurrence.days.length) {
    date = new Date(now);
    let add = 7;
    for (const d of recurrence.days) add = Math.min(add, (d - now.getDay() + 7) % 7);
    date.setDate(date.getDate() + add);
  }
  result.hasDate = !!date || !!recurrence;
  if (!date) date = new Date(now);
  if (recurrence?.type === 'monthly') {
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(recurrence.day, last));
  }

  /* Heure */
  let hour = null, minute = 0;
  const timeMatch = /(?:a|à|בשעה|ב-?)\s*(\d{1,2})(?:\s*[:hH]\s*(\d{2})?)?\b/.exec(work)
    || /\b(\d{1,2})\s*[:hH]\s*(\d{2})?\b/.exec(work)
    || /\b(\d{1,2})\s+heures?(?:\s+(\d{1,2}))?\b/.exec(norm(work));
  if (timeMatch && Number(timeMatch[1]) <= 23) {
    hour = Number(timeMatch[1]); minute = Number(timeMatch[2] || 0);
    if (minute > 59) minute = 0;
    result.hasTime = true;
    cut(/(?:à|a|בשעה|ב-?)\s*\d{1,2}(?:\s*[:hH]\s*\d{0,2})?(?:\s*heures?)?\b/g);
    cut(/\b\d{1,2}\s*[:hH]\s*\d{0,2}\b/g);
    cut(/\b\d{1,2}\s+heures?(?:\s+\d{1,2})?\b/gi);
  } else {
    const wordsFr = { une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, 'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19, vingt: 20, 'vingt et une': 21, 'vingt-deux': 22, 'vingt-trois': 23 };
    const wordsHe = { 'אחת': 1, 'שתיים': 2, 'שלוש': 3, 'ארבע': 4, 'חמש': 5, 'שש': 6, 'שבע': 7, 'שמונה': 8, 'תשע': 9, 'עשר': 10 };
    const wmFr = /(?:a|à)\s+(vingt et une|dix-sept|dix-huit|dix-neuf|vingt-deux|vingt-trois|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt)\s+heures?(?:\s+et\s+(demie|quart))?/.exec(norm(work));
    const wmHe = /בשעה\s+(אחת|שתיים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר)/.exec(work);
    if (wmFr || wmHe) {
      hour = wmFr ? wordsFr[wmFr[1]] : wordsHe[wmHe[1]];
      if (wmFr && wmFr[2]) minute = wmFr[2] === 'demie' ? 30 : 15;
      /* « à 5 heures » l'après-midi pour une tâche famille : 17h si déjà passé le matin */
      if (wmFr && hour <= 7) hour += 12;
      result.hasTime = true;
      cut(/(?:à|a)\s+(?:vingt et une|dix-sept|dix-huit|dix-neuf|vingt-deux|vingt-trois|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt)\s+heures?(?:\s+et\s+(?:demie|quart))?/gi);
      cut(/בשעה\s+(?:אחת|שתיים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר)/g);
    }
  }
  if (hour === null) { hour = 17; minute = 0; }
  date.setHours(hour, minute, 0, 0);
  /* Aujourd'hui à une heure déjà passée, sans récurrence : demain même heure */
  if (recurrence?.type === 'monthly' && date.getTime() <= now.getTime()) {
    date.setMonth(date.getMonth() + 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(recurrence.day, last));
  }
  if (!recurrence && date.getTime() <= now.getTime()
      && date.toDateString() === now.toDateString()) {
    date.setDate(date.getDate() + 1);
  }
  result.dueAt = date.getTime();

  /* Titre : ce qui reste, nettoyé */
  let title = work
    .replace(/\bpour qui\b/gi, ' ')
    .replace(/[,;:!?\.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:leroy|liroi|liroy)\b/gi, 'Liroy')
    .replace(/^\s*(?:pour|à|a|de|le|la|les|et|בבקשה|צריך)\s+/i, '')
    .replace(/^\s*(?:pour|et)\s+/i, '')
    .replace(/\s+(?:pour|et|à|a)\s*$/i, '')
    .replace(/^(?:allez|va)\s+(?=chercher|récupérer|recuperer)/i, 'Aller ')
    .trim();
  /* Connecteurs orphelins de la liste des destinataires en tête :
     « et et Aller chercher Liroy » -> « Aller chercher Liroy » */
  title = title.replace(/^(?:et\s+)+/i, '').replace(/\s+et\s+(?=(?:Aller|Récupérer|Recuperer|Chercher)\b)/i, ' ');
  /* Préfixe = reste de la liste « pour qui » (pour/et/Liroy) avant le
     vrai verbe de la tâche : on garde à partir du verbe. */
  const verbAt = title.search(/\b(?:Aller chercher|Allez chercher|Récupérer|Recuperer|Chercher)\b/i);
  if (verbAt > 0 && /^(?:pour|et|liroy|\s)+$/i.test(title.slice(0, verbAt))) {
    title = title.slice(verbAt).replace(/^Allez\b/i, 'Aller');
  }
  if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
  result.title = title || String(rawText || '').trim();
  return result;
}

function renderAdd() {
  const el = document.getElementById('tab-content');
  const editing = editingTask;
  /* Nouvelle tâche : aujourd'hui à la prochaine heure sensée, pas
     demain 08:00. Édition : on garde la date/heure existante. */
  const initialDue = editing ? new Date(editing.dueAt) : nextSensibleDue();
  const local = new Date(initialDue.getTime() - initialDue.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  el.innerHTML = `
    <h2>${editing ? t('editTask') : t('newTask')}</h2>
    ${editing ? '' : `<div class="card voice-card">
      <button type="button" class="btn voice-big" id="voice-full-btn">${icon('mic')}${esc(t('voiceFullBtn'))}</button>
      <p class="small-note" style="margin-top:10px">${esc(t('voiceFullNote'))}</p>
      <textarea id="voice-text" rows="2" placeholder="${esc(t('voiceTextPlaceholder'))}"></textarea>
      <button type="button" class="btn voice-stop" id="voice-stop-btn" hidden>${esc(t('voiceStop'))}</button>
      <button type="button" class="btn ghost" id="voice-parse-btn">${esc(t('voiceParseBtn'))}</button>
      <p class="voice-feedback" id="voice-full-note" role="status"></p>
    </div>`}
    <div class="card form-section">
      <div class="section-head"><span class="section-num">1</span><h3>${t('secWhat')}</h3></div>
      <label for="t-title">${t('whatToDo')}</label>
      <div class="title-row">
        <input type="text" id="t-title" placeholder="${esc(t('taskPlaceholder'))}" value="${esc(editing ? (editing.titleOriginal || editing.title) : '')}">
        <button class="mic" id="mic-btn" title="${esc(t('dictate'))}" aria-label="${esc(t('dictate'))}">${icon('mic')}</button>
      </div>
      <p class="field-error" id="t-title-err"></p>
      <p class="small-note" id="voice-note"></p>
      ${(editing && isAdmin()) ? `
      <label for="t-title-fr">${t('titleFr')}</label>
      <input type="text" id="t-title-fr" value="${esc(editing.titles?.fr || '')}">
      <label for="t-title-he">${t('titleHe')}</label>
      <input type="text" id="t-title-he" dir="rtl" value="${esc(editing.titles?.he || '')}">
      <p class="small-note">${t('manualTitlesNote')}</p>` : ''}
    </div>
    <div class="card form-section">
      <div class="section-head"><span class="section-num">2</span><h3>${t('secWho')}</h3></div>
      <label>${t('forWho')}</label>
      <div class="chips" id="assignees">
        <button type="button" class="chip" id="all-family">${t('allFamily')}</button>
        ${users.map((u) => `<button type="button" class="chip" data-user="${u.id}">${avatar(u, true)} ${esc(displayName(u))}</button>`).join('')}
      </div>
      <p class="field-error" id="assignees-err"></p>
    </div>
    <div class="card form-section">
      <div class="section-head"><span class="section-num">3</span><h3>${t('secWhen')}</h3></div>
      <label for="t-due">${t('when')}</label>
      <div class="due-picker">
        <span class="due-ico">${icon('cal')}</span>
        <span class="due-text"><span class="due-value" id="due-value"></span>
        <span class="due-hint">${t('tapToChoose')}</span></span>
        <input type="datetime-local" id="t-due" value="${local}" aria-label="${esc(t('when'))}">
      </div>
      <div class="chips due-quick">
        <button type="button" class="chip" data-due-day="0">${t('today')}</button>
        <button type="button" class="chip" data-due-day="1">${t('tomorrow')}</button>
        ${['08:00','12:00','17:00','19:00'].map((h) => `<button type="button" class="chip" data-due-time="${h}">${h}</button>`).join('')}
      </div>
      <p class="field-error" id="t-due-err"></p>
      <label for="t-recurrence">${t('recurrenceLabel')}</label>
      <select id="t-recurrence">
        <option value="none" ${!editing?.recurrence ? 'selected' : ''}>${t('recurrenceNone')}</option>
        <option value="daily" ${editing?.recurrence?.type === 'daily' ? 'selected' : ''}>${t('recurrenceDaily')}</option>
        <option value="weekly" ${editing?.recurrence?.type === 'weekly' ? 'selected' : ''}>${t('recurrenceWeekly')}</option>
        <option value="monthly" ${editing?.recurrence?.type === 'monthly' ? 'selected' : ''}>${t('recurrenceMonthly')}</option>
      </select>
      <div id="recurrence-weekly" hidden>
        <label>${t('recurrenceDaysLabel')}</label>
        <div class="chips" id="recurrence-days">
          ${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" class="chip" data-weekday="${d}">${esc((STR[lang].weekdaysShort || STR.fr.weekdaysShort)[d])}</button>`).join('')}
        </div>
        <p class="field-error" id="recurrence-days-err"></p>
      </div>
      <div id="recurrence-monthly" hidden>
        <label for="t-month-day">${t('recurrenceDayOfMonth')}</label>
        <input type="number" id="t-month-day" min="1" max="31" step="1" value="${editing?.recurrence?.day || initialDue.getDate()}" inputmode="numeric">
        <p class="hint">${t('recurrenceMonthlyNote')}</p>
        <p class="field-error" id="t-month-day-err"></p>
      </div>
    </div>
    <div class="card form-section">
      <div class="section-head"><span class="section-num">4</span><h3>${t('secReminders')}</h3></div>
      <label>${t('remindersLabel')}</label>
      <div class="chips" id="reminder-chips">
        ${[['exact', 'checkExact'], ['m10', 'checkM10'], ['m15', 'checkM15'], ['m20', 'checkM20'],
           ['m30', 'checkM30'], ['heure', 'checkHeure'], ['veille', 'checkVeille'], ['matin', 'checkMatin']]
          .map(([kind, key]) => `<button type="button" class="chip ${(editing ? (editing.reminderSpecs || []) : ['m15']).includes(kind) ? 'on' : ''}" data-reminder="${kind}">${t(key)}</button>`).join('')}
      </div>
    </div>
    <div class="sticky-submit"><button class="btn" id="add-btn">${editing ? t('saveChanges') : t('addTask')}</button>
    ${editing ? `<div style="height:10px"></div><button class="btn ghost" id="cancel-edit">${t('cancel')}</button>` : ''}</div>
    <p class="small-note" style="text-align:center;margin-top:14px">${t('addTaskNote')}</p>`;
  const selected = new Set(editing ? editing.assigneeIds : []);
  let allFamily = !!editing && users.length > 0 && editing.assigneeIds.length === users.length;
  const syncChips = () => {
    document.getElementById('all-family').classList.toggle('on', allFamily);
    el.querySelectorAll('[data-user]').forEach((c) => c.classList.toggle('on', !allFamily && selected.has(c.dataset.user)));
  };
  syncChips();
  document.getElementById('all-family').addEventListener('click', () => { allFamily = !allFamily; syncChips(); });
  el.querySelectorAll('[data-user]').forEach((c) => c.addEventListener('click', () => {
    allFamily = false;
    selected.has(c.dataset.user) ? selected.delete(c.dataset.user) : selected.add(c.dataset.user);
    syncChips();
  }));
  const selectedReminders = new Set(editing ? (editing.reminderSpecs || []) : ['m15']);
  el.querySelectorAll('[data-reminder]').forEach((c) => c.addEventListener('click', () => {
    selectedReminders.has(c.dataset.reminder)
      ? selectedReminders.delete(c.dataset.reminder) : selectedReminders.add(c.dataset.reminder);
    c.classList.toggle('on', selectedReminders.has(c.dataset.reminder));
  }));
  const selectedDays = new Set(editing?.recurrence?.days || []);
  el.querySelectorAll('[data-weekday]').forEach((c) =>
    c.classList.toggle('on', selectedDays.has(Number(c.dataset.weekday))));
  el.querySelectorAll('[data-weekday]').forEach((c) => c.addEventListener('click', () => {
    const d = Number(c.dataset.weekday);
    selectedDays.has(d) ? selectedDays.delete(d) : selectedDays.add(d);
    c.classList.toggle('on', selectedDays.has(d));
  }));
  const recurrenceSelect = document.getElementById('t-recurrence');
  const syncRecurrence = () => {
    document.getElementById('recurrence-weekly').hidden = recurrenceSelect.value !== 'weekly';
    document.getElementById('recurrence-monthly').hidden = recurrenceSelect.value !== 'monthly';
    /* Pré-cocher le jour de la date choisie, pour aller vite. */
    if (recurrenceSelect.value === 'weekly' && selectedDays.size === 0) {
      const due = new Date(document.getElementById('t-due').value);
      if (!isNaN(due)) {
        selectedDays.add(due.getDay());
        el.querySelectorAll('[data-weekday]').forEach((c) =>
          c.classList.toggle('on', selectedDays.has(Number(c.dataset.weekday))));
      }
    }
    if (recurrenceSelect.value === 'monthly') {
      const due = new Date(document.getElementById('t-due').value);
      if (!isNaN(due)) document.getElementById('t-month-day').value = due.getDate();
    }
  };
  recurrenceSelect.addEventListener('change', syncRecurrence);
  /* Date/heure lisible : grand libellé dans la langue, choix rapides,
     sélecteur natif au toucher (fiable Android/iOS). */
  const dueInput = document.getElementById('t-due');
  const syncDue = () => {
    const due = new Date(dueInput.value);
    document.getElementById('due-value').textContent = isNaN(due) ? '—' : dayLabel(due.getTime());
    const today = new Date(); today.setHours(0,0,0,0);
    el.querySelectorAll('[data-due-day]').forEach((c) => {
      const d = new Date(today.getTime() + Number(c.dataset.dueDay) * 86400000);
      c.classList.toggle('on', !isNaN(due) && due.toDateString() === d.toDateString());
    });
    el.querySelectorAll('[data-due-time]').forEach((c) => {
      const [h, m] = c.dataset.dueTime.split(':').map(Number);
      c.classList.toggle('on', !isNaN(due) && due.getHours() === h && due.getMinutes() === m);
    });
  };
  const setDue = (mutate) => {
    const due = new Date(dueInput.value);
    const base = isNaN(due) ? new Date() : due;
    mutate(base);
    dueInput.value = new Date(base.getTime() - base.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    syncDue(); syncRecurrence();
  };
  dueInput.addEventListener('change', () => { syncDue(); syncRecurrence(); });
  el.querySelectorAll('[data-due-day]').forEach((c) => c.addEventListener('click', () =>
    setDue((d) => { const t0 = new Date(); t0.setDate(t0.getDate() + Number(c.dataset.dueDay));
      d.setFullYear(t0.getFullYear(), t0.getMonth(), t0.getDate());
      /* Aujourd'hui avec une heure déjà passée (ex. 08:00 à midi) :
         on remonte à la prochaine heure sensée. */
      if (Number(c.dataset.dueDay) === 0 && d.getTime() <= Date.now()) {
        const n = nextSensibleDue(); d.setTime(n.getTime());
      } })));
  el.querySelectorAll('[data-due-time]').forEach((c) => c.addEventListener('click', () =>
    setDue((d) => { const [h, m] = c.dataset.dueTime.split(':').map(Number); d.setHours(h, m, 0, 0);
      /* Heure rapide déjà passée aujourd'hui : même heure demain,
         plutôt qu'une tâche dans le passé. */
      const now = new Date();
      if (d.toDateString() === now.toDateString() && d.getTime() <= now.getTime()
          && recurrenceSelect.value === 'none') d.setDate(d.getDate() + 1); })));
  syncDue();
  /* À l'ouverture en édition, montrer les sections sans écraser le jour
     du mois choisi (ex. le 31 clampé au 28 en février). */
  document.getElementById('recurrence-weekly').hidden = recurrenceSelect.value !== 'weekly';
  document.getElementById('recurrence-monthly').hidden = recurrenceSelect.value !== 'monthly';

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceNote = document.getElementById('voice-note');
  voiceNote.textContent = SR ? t('voiceAvailable') : t('voiceIosNote');
  /* Applique le résultat du parseur vocal au formulaire, pour relecture.
     Jamais d'enregistrement automatique : l'utilisateur vérifie puis
     appuie lui-même sur « Ajouter la tâche ». */
  const applyVoice = (spoken) => {
    const parsed = parseVoiceTask(spoken, users, new Date(), me?.id);
    if (parsed.title) document.getElementById('t-title').value = parsed.title;
    if (parsed.allFamily) { allFamily = true; }
    else if (parsed.assigneeIds.length) {
      allFamily = false; selected.clear();
      parsed.assigneeIds.forEach((id) => selected.add(id));
    }
    syncChips();
    if (parsed.dueAt && (parsed.hasDate || parsed.hasTime || parsed.recurrence)) {
      const d = new Date(parsed.dueAt);
      dueInput.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    recurrenceSelect.value = parsed.recurrence ? parsed.recurrence.type : 'none';
    if (!parsed.recurrence) selectedDays.clear();
    if (parsed.recurrence) {
      selectedDays.clear();
      (parsed.recurrence.days || []).forEach((d) => selectedDays.add(d));
      el.querySelectorAll('[data-weekday]').forEach((c) =>
        c.classList.toggle('on', selectedDays.has(Number(c.dataset.weekday))));
      if (parsed.recurrence.type === 'monthly') {
        document.getElementById('t-month-day').value = parsed.recurrence.day;
      }
    }
    {
      selectedReminders.clear();
      (parsed.reminderSpecs || ['m15']).forEach((k) => selectedReminders.add(k));
      el.querySelectorAll('[data-reminder]').forEach((c) =>
        c.classList.toggle('on', selectedReminders.has(c.dataset.reminder)));
    }
    syncDue();
    document.getElementById('recurrence-weekly').hidden = recurrenceSelect.value !== 'weekly';
    document.getElementById('recurrence-monthly').hidden = recurrenceSelect.value !== 'monthly';
    const who = parsed.allFamily ? t('allFamily')
      : users.filter((u) => parsed.assigneeIds.includes(u.id)).map((u) => displayName(u)).join(', ');
    const summary = [parsed.title, who, dayLabel(parsed.dueAt),
      parsed.recurrence ? t(parsed.recurrence.type === 'daily' ? 'recurrenceDaily'
        : parsed.recurrence.type === 'weekly' ? 'recurrenceWeekly' : 'recurrenceMonthly') : '',
      (parsed.reminderSpecs || ['m15']).map((k) => t('reminder' + k.charAt(0).toUpperCase() + k.slice(1))).join(' + '),
    ].filter(Boolean).join(' · ');
    const feedback = t('voiceUnderstood', { summary }) + (who ? '' : ' ' + t('voiceNoWho'));
    voiceNote.textContent = feedback;
    const fullNote = document.getElementById('voice-full-note');
    if (fullNote) { fullNote.textContent = feedback; fullNote.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  };
  /* Dictée continue : Chrome coupe la reconnaissance à la moindre
     pause. On relance automatiquement tant que l'utilisateur n'a pas
     appuyé sur Stop, on accumule final + interim en direct dans le
     champ, et on ne parse qu'au Stop. */
  let voiceRec = null, voiceWant = false, voiceFinal = '', voiceBtn = null;
  const stopDictation = (parse) => {
    voiceWant = false;
    const spoken = (document.getElementById('voice-text')?.value || voiceFinal).trim();
    try { voiceRec?.stop(); } catch {}
    voiceRec = null;
    voiceBtn?.classList.remove('listening'); voiceBtn = null;
    const stopBtn = document.getElementById('voice-stop-btn'); if (stopBtn) stopBtn.hidden = true;
    if (parse && spoken) applyVoice(spoken);
    else if (parse) voiceNote.textContent = t('voiceNotHeard');
  };
  const dictateFull = (btn) => {
    if (voiceWant) { stopDictation(true); return; }
    if (!SR) {
      voiceNote.textContent = t('voiceIosNote');
      document.getElementById('voice-text')?.focus();
      return;
    }
    voiceWant = true; voiceFinal = ''; voiceBtn = btn;
    btn?.classList.add('listening'); voiceNote.textContent = t('listening');
    const stopBtn = document.getElementById('voice-stop-btn'); if (stopBtn) stopBtn.hidden = false;
    const vt = document.getElementById('voice-text'); if (vt) { vt.value = ''; vt.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    const startRec = () => {
      if (!voiceWant) return;
      const rec = new SR(); voiceRec = rec;
      rec.lang = lang === 'he' ? 'he-IL' : 'fr-FR';
      rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 5;
      /* Indices de contexte si le navigateur les accepte : prénoms de
         la famille + mots-clés tâches. Chrome peut les ignorer. */
      try {
        const GrammarList = window.SpeechGrammarList || window.webkitSpeechGrammarList;
        if (GrammarList) {
          const grammar = '#JSGF V1.0; grammar famille; public <mot> = Yonathan | Deborah | Yair | Ella | Liroy | demain | rappel | récupérer | chercher ;';
          const list = new GrammarList(); list.addFromString(grammar, 1); rec.grammars = list;
        }
      } catch (_) { /* non supporté : on continue sans */ }
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          /* Chrome propose plusieurs transcriptions : on garde celle
             qui ressemble le plus à une tâche de la famille (prénoms,
             Liroy, demain, heure, rappel), pas forcément la 1re. */
          const alts = Array.from(e.results[i], (a) => a.transcript);
          const scoreAlt = (txt) => {
            const low = txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            let score = 0;
            for (const w of ['yonathan','yonatan','deborah','yair','ella','liroy','leroy','demain','aujourd','rappel','heure','chercher','recuperer','pour moi','toute la famille','יאיר','אלה','דבורה','יונתן','לירוי','מחר','תזכורת']) {
              if (low.includes(w) || txt.includes(w)) score += 2;
            }
            return score;
          };
          const txt = alts.sort((a, b) => scoreAlt(b) - scoreAlt(a))[0] || '';
          if (e.results[i].isFinal) voiceFinal = (voiceFinal + ' ' + txt).replace(/\s+/g, ' ').trim();
          else interim += txt;
        }
        const vt2 = document.getElementById('voice-text');
        if (vt2) vt2.value = (voiceFinal + ' ' + interim).replace(/\s+/g, ' ').trim();
      };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          voiceWant = false; voiceNote.textContent = t('voiceNotHeard');
          btn?.classList.remove('listening');
          const sb = document.getElementById('voice-stop-btn'); if (sb) sb.hidden = true;
        }
        /* no-speech / aborted / network : onend relancera tout seul */
      };
      rec.onend = () => {
        if (voiceWant) setTimeout(startRec, 250); /* pause = on repart */
      };
      try { rec.start(); } catch { if (voiceWant) setTimeout(startRec, 400); }
    };
    startRec();
  };
  document.getElementById('voice-stop-btn')?.addEventListener('click', () => stopDictation(true));
  document.getElementById('mic-btn').addEventListener('click', (e) => dictateFull(e.currentTarget));
  document.getElementById('voice-full-btn')?.addEventListener('click', (e) => dictateFull(e.currentTarget));
  document.getElementById('voice-parse-btn')?.addEventListener('click', () => {
    const vt = document.getElementById('voice-text');
    const text = (vt?.value || '').trim() || document.getElementById('t-title').value.trim();
    if (text) { if (vt && !vt.value.trim()) vt.value = text; applyVoice(text); }
    else {
      const fullNote = document.getElementById('voice-full-note');
      if (fullNote) fullNote.textContent = t('voiceEmpty');
      voiceNote.textContent = t('voiceEmpty'); vt?.focus();
    }
  });

  document.getElementById('cancel-edit')?.addEventListener('click', () => {
    editingTask = null; tab = 'taches'; setMsg(null); render(); window.scrollTo(0, 0);
  });
  document.getElementById('add-btn').addEventListener('click', async (e) => {
    clearFieldErrors(['t-title', 't-due']);
    document.getElementById('assignees-err').classList.remove('show');
    const title = document.getElementById('t-title').value.trim();
    const due = new Date(document.getElementById('t-due').value);
    if (!title) return fieldError('t-title', t('errTaskTitle'));
    if (!allFamily && selected.size === 0) {
      const err = document.getElementById('assignees-err');
      err.textContent = t('errAssignees');
      err.classList.add('show'); err.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (isNaN(due)) return fieldError('t-due', t('errDue'));
    /* Pas de tâche unique dans le passé (une série récurrente peut
       démarrer dans le passé, elle avance toute seule ; en édition,
       garder l'heure d'origine d'une tâche en retard reste permis). */
    if (document.getElementById('t-recurrence').value === 'none'
        && due.getTime() <= Date.now()
        && !(editing && due.getTime() === editing.dueAt)) {
      return fieldError('t-due', t('errDuePast'));
    }
    let recurrence = null;
    const recurrenceType = document.getElementById('t-recurrence').value;
    if (recurrenceType === 'daily') recurrence = { type: 'daily' };
    else if (recurrenceType === 'weekly') {
      if (selectedDays.size === 0) {
        const err = document.getElementById('recurrence-days-err');
        err.textContent = t('errRecurrenceDays');
        err.classList.add('show'); err.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      recurrence = { type: 'weekly', days: [...selectedDays] };
    } else if (recurrenceType === 'monthly') {
      const day = Number(document.getElementById('t-month-day').value);
      if (!Number.isInteger(day) || day < 1 || day > 31) {
        return fieldError('t-month-day', t('errRecurrenceDay'));
      }
      recurrence = { type: 'monthly', day };
    }
    const btn = e.currentTarget;
    setBusy(btn, true, t('adding'));
    try {
      const payload = {
        title, dueAt: due.getTime(), assigneeIds: [...selected], allFamily,
        reminderSpecs: [...selectedReminders], recurrence,
      };
      if (editing && isAdmin()) {
        /* N'envoyer que les titres réellement corrigés, sinon un nouveau
           titre principal garderait l'ancien titre manuel pré-rempli. */
        const titles = {};
        const frV = document.getElementById('t-title-fr')?.value.trim() || '';
        const heV = document.getElementById('t-title-he')?.value.trim() || '';
        if (frV && frV !== (editing.titles?.fr || '')) titles.fr = frV;
        if (heV && heV !== (editing.titles?.he || '')) titles.he = heV;
        if (Object.keys(titles).length) payload.titles = titles;
      }
      const data = editing
        ? await api('/api/tasks/' + editing.id, { method: 'PATCH', body: payload })
        : await api('/api/tasks', { method: 'POST', body: payload });
      await refresh();
      tab = 'taches';
      const wasEditing = !!editing;
      editingTask = null;
      const noDevice = data.noDeviceAssignees || [];
      const note = noDevice.length ? t('taskAddedNoDevice', { names: noDevice.join(', ') }) : '';
      setMsg(noDevice.length ? 'info' : 'ok', (wasEditing ? t('taskUpdated') : t('taskAdded')) + note + (note ? '' : '.'));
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
function memberControls(u) {
  if (!isAdmin()) {
    return `<span class="badge ${u.role === 'admin' ? '' : 'normal'}">${u.role === 'admin' ? t('admin') : t('normal')}</span>
      <span class="badge normal">${u.language === 'he' ? 'עברית' : 'Français'}</span>`;
  }
  return `<div class="member-controls">
    <div class="seg">
      <button data-role="${u.id}:admin" class="${u.role === 'admin' ? 'on' : ''}">${t('admin')}</button>
      <button data-role="${u.id}:normal" class="${u.role === 'normal' ? 'on' : ''}">${t('normal')}</button>
    </div>
    <div class="seg" aria-label="${esc(t('language'))}">
      <button data-member-lang="${u.id}:fr" class="${u.language !== 'he' ? 'on' : ''}">FR</button>
      <button data-member-lang="${u.id}:he" class="${u.language === 'he' ? 'on' : ''}">עב</button>
    </div>
    <span class="name-edit"><input data-name-fr="${u.id}" value="${esc(u.nameFr || u.name)}" aria-label="Prénom français" size="9"><input data-name-he="${u.id}" value="${esc(u.nameHe || u.name)}" aria-label="שם בעברית" size="9" dir="rtl"></span>
    ${u.id !== me.id ? `<button class="iconbtn" data-remove="${u.id}" title="${esc(t('remove'))}" aria-label="${esc(t('remove'))}">${icon('trash')}</button>` : ''}
  </div>`;
}
function pushDiagHtml(u) {
  if (u.pushDevices === undefined) return ''; // visible admins + soi-même
  const when = u.lastPush ? new Date(u.lastPush.at).toLocaleString(locale(), {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem',
  }) : '';
  let last = t('diagNever');
  if (u.lastPush?.status === 'sent') last = t('diagLastSent', { when, n: u.lastPush.sent });
  else if (u.lastPush?.status === 'failed') {
    const codes = [...new Set((u.lastPush.errors || []).map((e) => e.statusCode || '?'))].join(', ');
    last = t('diagLastFailed', { when, detail: codes ? ' (' + codes + ')' : '' });
  } else if (u.lastPush?.status === 'no-device') last = t('diagLastNoDevice', { when });
  const devices = u.pushDevices > 0 ? t('diagDevices', { n: u.pushDevices }) : t('diagNoDevice');
  let activation = '';
  if (u.lastActivation) {
    const awhen = new Date(u.lastActivation.at).toLocaleString(locale(), {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem',
    });
    activation = u.lastActivation.status === 'ok'
      ? '<br>' + esc(t('diagActivationOk', { when: awhen }))
      : '<br>' + esc(t('diagActivationErr', {
          when: awhen, step: stepLabel(u.lastActivation.step),
          detail: u.lastActivation.errorName ? ' (' + u.lastActivation.errorName + ')' : '',
        }));
  }
  const payloadLine = u.lastPush?.payloadBody
    ? '<br>' + esc(t('diagLastPayload', { title: u.lastPush.payloadTitle || '', body: u.lastPush.payloadBody })) : '';
  return `<div class="diag"><span class="dot ${u.pushDevices > 0 ? 'ok' : 'warn'}"></span>${esc(devices)}<br>${esc(last)}${u.lastPush?.context ? ' ' + esc(t('diagContext', { context: u.lastPush.context })) : ''}${payloadLine}${activation}</div>`;
}

/* Réglages perso : notifications + langue. Dans Famille pour les admins,
   dans Profil pour Ella/Yair (qui ne voient pas l'onglet Famille). */
function selfSettingsHtml() {
  return `
    <div class="card notif-card">
      <h3 style="margin-top:0">${icon('bell')}${t('notifTitle')}</h3>
      <p class="small-note" id="push-status">${t('checking')}</p>
      <div id="push-steps"></div>
      <button class="btn secondary" id="push-btn">${t('pushEnable')}</button>
      <div style="height:10px"></div>
      <button class="btn ghost" id="push-test">${t('pushTestBtn')}</button>
      <p class="small-note" style="margin-top:12px">${isStandalone ? t('appInstalled') : (isIOS ? t('iosInstallFirst') : t('androidInstallNote'))}</p>
    </div>
    <div class="card">
      <h3 style="margin-top:0">${t('myLanguage')}</h3>
      <p class="small-note">${t('myLanguageNote')}</p>
      <div class="seg-auth lang-toggle">
        <button type="button" data-my-lang="fr" class="${lang === 'fr' ? 'on' : ''}">Français</button>
        <button type="button" data-my-lang="he" class="${lang === 'he' ? 'on' : ''}">עברית</button>
      </div>
    </div>`;
}
function bindSelfSettings(el) {
  el.querySelectorAll('[data-my-lang]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const data = await api('/api/users/' + me.id, { method: 'PATCH', body: { language: b.dataset.myLang } });
      me = data.user; setLang(me.language);
      await refresh(); setMsg('ok', t('languageChanged')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  document.getElementById('logout')?.addEventListener('click', async () => {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (_) {}
    token = ''; localStorage.removeItem('famille-token'); me = null; authMode = 'login'; setMsg(null); renderAuth();
  });
  updatePushStatus();
  document.getElementById('push-btn')?.addEventListener('click', enablePush);
  document.getElementById('push-test')?.addEventListener('click', testPush);
}
function renderProfile() {
  const el = document.getElementById('tab-content');
  el.innerHTML = `
    <h2>${t('profileTitle')}</h2>
    <div class="card member"><div class="member-main">${avatar(me)}
      <div class="grow"><div class="name">${esc(displayName(me))} ${t('you')}</div>
      <div class="user" dir="ltr">@${esc(me.username || '')}</div></div></div></div>
    ${selfSettingsHtml()}
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">${t('logout', { name: displayName(me) })}</button>`;
  bindInstallBtn();
  bindSelfSettings(el);
}

function renderFamily() {
  const el = document.getElementById('tab-content');
  el.innerHTML = `
    <h2>${t('familyTitle')}</h2>
    ${users.map((u) => `<div class="card member">
      <div class="member-main">
        ${avatar(u)}
        <div class="grow"><div class="name">${esc(displayName(u))} ${u.id === me.id ? t('you') : ''}</div>
        <div class="user" dir="ltr">@${esc(u.username)}</div>
        <div data-diag="${u.id}">${pushDiagHtml(u)}</div></div>
      </div>
      ${memberControls(u)}
    </div>`).join('')}
    ${selfSettingsHtml()}
    ${isAdmin() ? `
    <div class="card">
      <h3 style="margin-top:0">${t('addMemberTitle')}</h3>
      <p class="small-note">${t('addMemberNote')}</p>
      <label for="m-name">${t('firstName')}</label><input type="text" id="m-name" placeholder="${esc(t('firstNameExYair'))}">
      <p class="field-error" id="m-name-err"></p>
      <label for="m-username">${t('username')}</label><input type="text" id="m-username" autocapitalize="none" autocorrect="off" placeholder="${esc(t('memberUsernameEx'))}" dir="ltr">
      <p class="field-error" id="m-username-err"></p>
      <label for="m-password">${t('password')}</label>
      ${passwordFieldHtml('m-password', 'new-password', t('memberPasswordPlaceholder'))}
      <label for="m-role">${t('role')}</label>
      <select id="m-role"><option value="normal">${t('roleNormal')}</option><option value="admin">${t('roleAdmin')}</option></select>
      ${languageSelectHtml('m-language', 'fr')}
      <div class="spacer"></div>
      <button class="btn" id="add-member">${t('addMember')}</button>
      ${inviteCode ? `<p class="small-note" style="margin-top:16px;text-align:center">${t('inviteFree')} <code dir="ltr">${esc(inviteCode)}</code></p>` : ''}
    </div>` : `<div class="msg info">${t('onlyAdminsMembers')}</div>`}
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">${t('logout', { name: displayName(me) })}</button>`;
  bindEyes(); bindInstallBtn();
  el.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', async () => {
    const [id, role] = b.dataset.role.split(':');
    try { await api('/api/users/' + id, { method: 'PATCH', body: { role } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-member-lang]').forEach((b) => b.addEventListener('click', async () => {
    const [id, language] = b.dataset.memberLang.split(':');
    try {
      await api('/api/users/' + id, { method: 'PATCH', body: { language } });
      await refresh(); setMsg('ok', t('languageChanged')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-name-fr],[data-name-he]').forEach((inp) => inp.addEventListener('change', async () => {
    const id = inp.dataset.nameFr || inp.dataset.nameHe;
    const body = inp.dataset.nameFr ? { nameFr: inp.value.trim() } : { nameHe: inp.value.trim() };
    try { await api('/api/users/' + id, { method: 'PATCH', body }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(t('confirmRemoveMember'))) return;
    try { await api('/api/users/' + b.dataset.remove, { method: 'DELETE' }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  document.getElementById('add-member')?.addEventListener('click', async (e) => {
    clearFieldErrors(['m-name', 'm-username', 'm-password']);
    const name = document.getElementById('m-name').value.trim();
    const username = document.getElementById('m-username').value.trim().toLowerCase();
    const password = document.getElementById('m-password').value;
    if (!name) return fieldError('m-name', t('errMemberName'));
    if (!username) return fieldError('m-username', t('errMemberUsername'));
    if (/\s/.test(username)) return fieldError('m-username', t('errNoSpace'));
    if (password.length < 4) return fieldError('m-password', t('errPasswordShort'));
    const btn = e.currentTarget;
    setBusy(btn, true, t('adding'));
    try {
      await api('/api/users', {
        method: 'POST',
        body: { name, username, password, role: document.getElementById('m-role').value, language: document.getElementById('m-language').value },
      });
      await refresh(); setMsg('ok', t('memberAdded', { name, username })); render();
    } catch (err) {
      setBusy(btn, false);
      if (err.key === 'usernameTaken') return fieldError('m-username', t('usernameTaken'));
      const msg = document.createElement('div');
      msg.className = 'msg err'; msg.textContent = err.message;
      el.prepend(msg); msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
  bindSelfSettings(el);
}

/* ---------------- Web Push côté client ---------------- */
function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
/* 'unknown' quand le navigateur ne révèle pas la clé de l'abonnement :
   ce n'est PAS un abonnement périmé, ne pas alarmer pour rien. */
function keyState(sub, publicKey) {
  try {
    const current = sub?.options?.applicationServerKey;
    if (!current) return 'unknown';
    const a = new Uint8Array(current);
    const b = urlBase64ToUint8Array(publicKey);
    return a.length === b.length && a.every((v, i) => v === b[i]) ? 'match' : 'mismatch';
  } catch (_) { return 'unknown'; }
}
const keyMatches = (sub, publicKey) => keyState(sub, publicKey) !== 'mismatch';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const deniedHelp = () => t(isIOS ? 'deniedIos' : 'deniedAndroid');
const STEP_KEYS = {
  permission: 'stepPermission', 'service-worker': 'stepSw', subscribe: 'stepSubscribe',
  'subscribe-server': 'stepServer', test: 'stepTest', unsupported: 'stepUnsupported',
};
const stepLabel = (step) => t(STEP_KEYS[step] || 'stepSubscribe');
function errHint(err) {
  if (!err) return t('hintGeneric');
  if (err.name === 'NotAllowedError') return t('hintNotAllowed');
  if (err.name === 'AbortError') return t('hintAbort');
  if (err.name === 'InvalidStateError') return t('hintInvalidState');
  return t('hintGeneric');
}
/* Chaque étape d'activation est rapportée au serveur (succès ou échec +
   nom d'erreur) : visible par les admins dans le diagnostic Famille. */
function reportActivation(step, status, err) {
  if (!token) return;
  api('/api/push/activation-log', {
    method: 'POST',
    body: {
      step, status,
      errorName: err?.name || null,
      errorMessage: err?.message || null,
      permission: 'Notification' in window ? Notification.permission : null,
      standalone: isStandalone,
    },
  }).catch(() => {});
}
function tagged(step, err) { err.step = step; return err; }
/* Après activation, rafraîchir les lignes de diagnostic sur place
   (sans re-rendre la page, pour garder les étapes visibles). */
async function refreshDiagnostics() {
  try {
    const u = await api('/api/users');
    users = sortFamily(u.users); inviteCode = u.inviteCode;
    document.querySelectorAll('[data-diag]').forEach((el) => {
      const user = userById(el.dataset.diag);
      if (user) el.innerHTML = pushDiagHtml(user);
    });
  } catch (_) {}
}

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
function clearPushSteps() { const box = document.getElementById('push-steps'); if (box) box.innerHTML = ''; }
async function swReady() {
  const reg = await navigator.serviceWorker.register('/sw.js');
  try { await reg.update(); } catch (_) {}
  const ready = await navigator.serviceWorker.ready;
  if (!ready.active) {
    await new Promise((resolve) => {
      const worker = ready.installing || ready.waiting;
      if (!worker) return resolve();
      worker.addEventListener('statechange', () => { if (worker.state === 'activated') resolve(); });
      setTimeout(resolve, 5000);
    });
  }
  return ready;
}
async function syncSubscription(reg, publicKey, { quiet = false } = {}) {
  let sub = await reg.pushManager.getSubscription();
  if (sub && !keyMatches(sub, publicKey)) {
    if (!quiet) pushStep(t('oldSubReplacing'), 'warn');
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
    } catch (err) {
      if (err.name === 'InvalidStateError') {
        const old = await reg.pushManager.getSubscription();
        if (old) await old.unsubscribe().catch(() => {});
        try {
          sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
        } catch (err2) { throw tagged('subscribe', err2); }
      } else throw tagged('subscribe', err);
    }
  }
  let data;
  try {
    data = await api('/api/push/subscribe', {
      method: 'POST', body: { subscription: sub.toJSON(), vapidPublicKey: publicKey },
    });
  } catch (err) { throw tagged('subscribe-server', err); }
  return { sub, devices: data.devices };
}
function describePushResult(data) {
  if (data.sent > 0) return t('pushSent', { n: data.sent });
  if (!data.devices) return t('pushNoDevice');
  const codes = (data.errors || []).map((e) => e.statusCode).filter(Boolean).join(', ');
  const detail = (codes ? t('pushFailedCode', { codes }) : '') + (data.removed ? t('pushCleaned') : '');
  return t('pushFailed', { n: data.devices, detail });
}
async function updatePushStatus() {
  const el = document.getElementById('push-status');
  if (!el) return;
  if (!pushSupported()) {
    el.textContent = isIOS && !isStandalone ? t('pushUnsupportedIos') : t('pushUnsupported');
    return;
  }
  try {
    await syncPushSubscription();
    const reg = await swReady();
    const sub = await reg.pushManager.getSubscription();
    const status = await api('/api/push/status').catch(() => null);
    if (Notification.permission === 'denied') el.textContent = '🔕 ' + deniedHelp();
    else if (sub && status && !keyMatches(sub, status.publicKey)) el.textContent = t('pushOutdated');
    else if (sub && status?.devices > 0) el.textContent = t('pushOn', { n: status.devices });
    else if (sub) el.textContent = t('pushLocalOnly');
    else el.textContent = t('pushOff');
  } catch (err) { el.textContent = t('checkImpossible', { msg: err.message }); }
}
async function enablePush(e) {
  const btn = e?.currentTarget;
  clearPushSteps();
  setBusy(btn, true, t('activating'));
  let step = 'unsupported';
  try {
    if (!pushSupported()) {
      reportActivation('unsupported', 'error', new Error(isIOS && !isStandalone ? 'iPhone non installé' : 'PushManager absent'));
      pushStep(isIOS && !isStandalone ? t('pushIosStep') : t('pushUnsupported'), 'warn');
      return;
    }
    step = 'permission';
    pushStep(t('step1'));
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      reportActivation('permission', 'error', new Error('permission=' + permission));
      pushStep('🔕 ' + deniedHelp(), 'warn');
      return;
    }
    pushStep(t('step1ok'), 'ok');
    step = 'service-worker';
    pushStep(t('step2'));
    let reg;
    try { reg = await swReady(); } catch (err) { throw tagged('service-worker', err); }
    pushStep(t('step2ok'), 'ok');
    step = 'subscribe';
    pushStep(t('step3'));
    let publicKey;
    try { ({ publicKey } = await api('/api/push/public-key')); }
    catch (err) { throw tagged('subscribe-server', err); }
    const { devices } = await syncSubscription(reg, publicKey);
    pushStep(t('step3ok', { n: devices }), 'ok');
    await refreshDiagnostics();
    step = 'test';
    pushStep(t('step4'));
    const data = await api('/api/push/test', { method: 'POST', body: {} });
    if (!data.sent) reportActivation('test', 'error', new Error('sent=0 devices=' + data.devices));
    pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
    await refreshDiagnostics();
  } catch (err) {
    const failedStep = err.step || step;
    reportActivation(failedStep, 'error', err);
    pushStep(t('actFail', { step: stepLabel(failedStep), name: err.name || 'Error', msg: err.message || '' }), 'err');
    pushStep(errHint(err), 'warn');
    pushStep(t('actScreenshot'), 'info');
    await refreshDiagnostics();
  } finally { setBusy(btn, false); updatePushStatus(); }
}
async function testPush(e) {
  const btn = e?.currentTarget;
  clearPushSteps();
  setBusy(btn, true, t('sendingTest'));
  try {
    if (!pushSupported()) {
      pushStep(isIOS && !isStandalone ? t('pushIosTestStep') : t('pushUnsupported'), 'warn');
      return;
    }
    if (Notification.permission === 'denied') { pushStep('🔕 ' + deniedHelp(), 'warn'); return; }
    const reg = await swReady();
    if (Notification.permission === 'granted') {
      /* Répare/enregistre l'abonnement de cet appareil en silence,
         puis envoie le test. Un seul message en cas d'échec. */
      const { publicKey } = await api('/api/push/public-key');
      await syncSubscription(reg, publicKey, { quiet: true });
      pushSyncedFor = me.id;
      await refreshDiagnostics();
    }
    const data = await api('/api/push/test', { method: 'POST', body: {} });
    if (!data.sent) reportActivation('test', 'error', new Error('sent=0 devices=' + data.devices));
    pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
    await refreshDiagnostics();
  } catch (err) {
    reportActivation(err.step || 'test', 'error', err);
    pushStep(t('actFail', { step: stepLabel(err.step || 'test'), name: err.name || 'Error', msg: err.message || '' }), 'err');
    pushStep(errHint(err), 'warn');
  } finally { setBusy(btn, false); updatePushStatus(); }
}

/* ---------------- Démarrage ---------------- */
/* Mise à jour forcée : si le serveur sert une version plus récente que
   celle chargée sur ce téléphone, on recharge une seule fois (garde
   anti-boucle par version) pour ne jamais rester bloqué sur un cache. */
async function checkForUpdate() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    const data = await res.json();
    if (data.version && data.version !== APP_VERSION
        && sessionStorage.getItem('qfq-reloaded-for') !== data.version) {
      sessionStorage.setItem('qfq-reloaded-for', data.version);
      location.reload();
    }
  } catch (_) { /* hors ligne : on garde la version actuelle */ }
}
checkForUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
if ('serviceWorker' in navigator) {
  let reloadingForSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForSw) return;
    if (sessionStorage.getItem('qfq-sw-reloaded') === APP_VERSION) return;
    reloadingForSw = true;
    sessionStorage.setItem('qfq-sw-reloaded', APP_VERSION);
    location.reload();
  });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => reg.update())
    .catch((e) => console.error('SW', e));
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data?.type === 'push-subscription-changed' && e.data.subscription && token) {
      try {
        const { publicKey } = await api('/api/push/public-key');
        await api('/api/push/subscribe', { method: 'POST', body: { subscription: e.data.subscription, vapidPublicKey: publicKey } });
        updatePushStatus();
      } catch (_) {}
    }
  });
}
if (token) loadAll(); else renderAuth();
