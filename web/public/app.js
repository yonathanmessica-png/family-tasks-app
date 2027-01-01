'use strict';
/* HomeFlow — PWA bilingue français / hébreu (RTL). Onglets Tâches / Ajouter / Famille. */
const APP_VERSION = '2027-01-01-199';
const $app = document.getElementById('app');
/* Ouverture (יונתן 2026-12-31) : l'animation est un petit loader
   simple, blanc, HomeFlow + toit qui monte/descend. Le point dur
   n'est pas l'animation, ce sont les couches Android/Chrome/MIUI
   avant et après le JS. Sur la vidéo APK 1.10, Tâches était prêt
   si vite que le loader disparaissait pendant la transition du
   téléphone, laissant un blanc vide. On lui laisse donc un cycle
   visible (1,15 s depuis son départ), puis retrait sec, sans fondu,
   seulement quand le premier écran est rendu et le CSS appliqué. */
const HOMEFLOW_LOADER_MIN_MS = 1150;
let firstScreenDone = false;
let bootRendersRemaining = 2;
function suppressBootAnimation() {
  if (document.getElementById('homeflow-loader')) {
    document.querySelectorAll('main>*').forEach((el) => { el.style.animation = 'none'; });
    return;
  }
  if (bootRendersRemaining <= 0) return;
  bootRendersRemaining -= 1;
  document.querySelectorAll('main>*').forEach((el) => { el.style.animation = 'none'; });
}
function firstScreenReady() {
  if (firstScreenDone) return;
  firstScreenDone = true;
  applyVisualSettings(me?.visual || VISUAL_DEFAULTS);
  const loader = document.getElementById('homeflow-loader');
  if (!loader) return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const startedAt = window.__homeflowLoaderStartedAt || performance.now();
  const remaining = reducedMotion ? 0 : Math.max(0, HOMEFLOW_LOADER_MIN_MS - (performance.now() - startedAt));
  Promise.all([
    Promise.resolve(window.__homeflowStylesReady),
    new Promise((resolve) => setTimeout(resolve, remaining)),
  ]).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      loader.remove();
      applyVisualSettings(me?.visual || VISUAL_DEFAULTS);
    }));
  });
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Titre mixte FR/HE : isoler les mots hébreux (<bdi>) seulement dans un
   titre qui commence en latin, pour que « Devoirs de מקרא : 5 questions »
   ne se réordonne pas. Un titre qui commence en hébreu reste en texte
   brut : le découper en <bdi> inverse les segments autour des chiffres
   et des deux-points (« שיעורי בית במקרא: 5 שאלות » s'affichait à
   l'envers). dir="auto" sur le conteneur donne le sens RTL naturel. */
const bidiText = (v) => {
  const str = String(v ?? '');
  const firstStrong = str.match(/[A-Za-zÀ-ÿ\u0590-\u05FF]/);
  if (firstStrong && /[\u0590-\u05FF]/.test(firstStrong[0])) return esc(str);
  return esc(str).replace(/[\u0590-\u05FF]+(?:[ \u0590-\u05FF]*[\u0590-\u05FF])?/g, (w) => `<bdi>${w}</bdi>`);
};

const STR = {
  fr: {
    appName: 'HomeFlow', loading: 'On ouvre la maison…',
    noConnection: 'Pas de connexion au serveur. Vérifie ton internet et réessaie. (Le serveur gratuit peut mettre ~1 minute à se réveiller la première fois.)',
    error: 'Erreur', moment: 'Un instant…', showPassword: 'Voir le mot de passe',
    language: 'Langue de l’application', languageShort: 'Langue', nameFrLabel: 'Nom en français', nameHeLabel: 'Nom en hébreu', french: 'Français', hebrew: 'עברית',
    createAdminTitle: 'Bienvenue à la maison',
    createAdminSub: 'C’est la première fois : tu deviens l’<b>admin</b> de la famille. Tu ajouteras ensuite Maman, Yair, Ella… depuis l’onglet Paramètres.',
    emptyDbWarning: '⚠️ Aucun compte n’existe encore sur le serveur, et la base persistante n’est pas configurée (DATABASE_URL manquant) : les comptes créés ici risquent de disparaître au prochain redéploiement. Configure d’abord la base gratuite Neon dans Render (voir README), puis reviens créer ton compte admin une dernière fois.',
    yourFirstName: 'Ton prénom', firstNameEx: 'Ex. Yonathan', username: 'Identifiant', usernameEx: 'Ex. papa',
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
    accountCreated: 'Compte créé, bienvenue {name} !', adminHint: ' Tu es admin : ajoute la famille dans l’onglet Paramètres.',
    welcome: 'Bienvenue {name} !',
    badLogin: 'Identifiant ou mot de passe incorrect. Vérifie-les, ou si tu n’as pas encore de compte, appuie sur « S’inscrire » en haut.',
    badInvite: 'Code famille incorrect. Demande le bon code à un admin (Papa ou Maman).',
    usernameTaken: 'Cet identifiant est déjà pris. Choisis-en un autre, ou connecte-toi si c’est ton compte.',
    installIosTitle: 'Installer sur iPhone',
    installIos1: 'Ouvre ce lien dans <b>Safari</b>.', installIos2: 'Appuie sur <b>Partager</b> ⬆️ en bas.',
    installIos3: 'Choisis <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.',
    installIos4: 'Ouvre l’appli depuis la nouvelle icône, connecte-toi, puis active les notifications dans l’onglet Paramètres.',
    installIosNote: 'Sur iPhone, les notifications ne marchent que depuis l’icône ajoutée à l’écran d’accueil (iOS 16.4 ou plus récent).',
    installTitle: 'Installer sur le téléphone', installApp: 'Installer l’appli',
    installAndroidNote: 'Sur Android : menu <b>⋮</b> de Chrome → <b>« Installer l’application »</b> ou « Ajouter à l’écran d’accueil ». Ensuite ouvre l’appli depuis son icône et active les notifications dans l’onglet Paramètres.',
    admin: '★ Admin', superAdmin: '★ Super admin', normal: 'Normal',
    superAdminTitle: 'Super admin', superNotifHealth: 'Santé des notifications', superBirthdays: 'Anniversaires', superBackup: 'Sauvegarde famille',
    superNotifNote: 'Dernier envoi accepté par le service de notifications. Cela ne prouve pas que le téléphone l’a bien reçu et affiché.',
    superLastAccepted: 'Dernier envoi accepté : {when}', superLastNone: 'Dernier envoi accepté : —', superTest: 'Tester', superTestSent: 'Test envoyé à {name}.', superTestNoDevice: '{name} n’a aucun appareil connecté.',
    superBirthdayNote: 'Notification le jour même à 15:00, pour toute la famille.',
    superBirthdayAdd: 'Ajouter un anniversaire', superBirthdayNameFr: 'Prénom en français', superBirthdayNameHe: 'Prénom en hébreu', superBirthdayDay: 'Jour', superBirthdayMonth: 'Mois',
    superBirthdaySave: 'Enregistrer', superBirthdayAdded: 'Anniversaire ajouté.', superBirthdayUpdated: 'Anniversaire modifié.', superBirthdayDeleted: 'Anniversaire supprimé.',
    superBirthdayConfirmDelete: 'Supprimer cet anniversaire ?', superBirthdayEdit: 'Modifier l’anniversaire',
    superBackupNote: 'Tâches et calendrier, école, courses, anniversaires, contacts, lieux et adresses. Aucun mot de passe, aucune session, aucun abonnement notification.',
    superBackupExport: 'Exporter la sauvegarde', superBackupDone: 'Sauvegarde exportée.', superLoading: 'Chargement…', tabTasks: 'Tâches', tabAdd: 'Ajouter', tabFamily: 'Famille', tabProfile: 'Paramètres', profileTitle: 'Paramètres', photoAdd: 'Ajouter une photo', photoChange: 'Changer la photo', photoRemove: 'Retirer la photo', photoSaved: 'Photo de profil enregistrée.', photoRemoved: 'Photo retirée.', photoError: 'Impossible de lire cette image.', tabCalendar: 'Calendrier', calendarTitle: 'Calendrier',
    tabShopping: 'Courses', shoppingTitle: 'Liste de courses', shopAdd: 'Ajouter à la liste', shopAddTitle: 'Ajouter un article',
    tabExams: 'École', examsTitle: 'École',
    tabLocation: 'Position', locationTitle: 'Position',
    locNames: '{a} et {b}',
    locWhereM: 'Où es-tu ?', locWhereF: 'Où es-tu ?', locWhere: 'Où es-tu ?', locAsking: 'Demande envoyée…', locAsked: 'Demande envoyée à {name}. Dès qu’il/elle appuie sur « Partager ma position », tu la verras ici.',
    locNoDevice: '⚠️ {name} n’a pas d’appareil abonné aux notifications : appelle-le/la ou dis-lui d’ouvrir HomeFlow, onglet Position.',
    locNever: 'Aucune position partagée pour le moment.', locNotToday: 'Pas encore partagé aujourd’hui',
    locJustNow: 'À l’instant', locMinutesAgo: 'Il y a {n} min', locHoursAgo: 'Il y a {n} h', locDaysAgo: 'Il y a {n} j',
    locSharedAt: 'Partagée le {when}', locAccuracy: 'Précision : environ {n} m', locPrecisionShort: 'précision {n} m',
    locOpenMap: 'Google Maps', locWaze: 'Aller avec Waze', locMoovit: 'Aller avec Moovit',
    locWaiting: 'En attente de sa réponse…',
    locRequestFrom: '{name} te demande où tu es.',
    locRequestFromFather: 'Papa te demande où tu es.',
    locRequestFromMother: 'Maman te demande où tu es.',
    locShareBtn: 'Partager ma position', locSharing: 'Localisation en cours…',
    locSharedOk: 'Position partagée. Ta famille peut la voir dans HomeFlow.',
    locMyLast: 'Ta dernière position partagée : {when}',
    locDenied: 'Position refusée. Autorise la localisation pour HomeFlow : sur iPhone, Réglages, Confidentialité, Service de localisation, Safari ou HomeFlow, Pendant l’utilisation. Sur Android, cadenas ou réglages de l’appli, Autorisations, Position, Autoriser. Puis réessaie.',
    locUnavailable: 'Position introuvable. Sors dehors ou près d’une fenêtre, active le GPS, puis réessaie.',
    locTimeout: 'Ça prend trop de temps. Réessaie dehors, GPS activé.',
    locUnsupported: 'Ce téléphone ne donne pas la position à cette appli. Essaie depuis l’icône HomeFlow installée.',
    examAddTitle: 'Ajouter un contrôle', examEditTitle: 'Modifier le contrôle', homeworkAddTitle: 'Ajouter un devoir important', homeworkEditTitle: 'Modifier le devoir important', addModeTask: 'Tâche', examWhatHomework: 'Quoi rendre ?', examDayHomework: 'À rendre quel jour ?', examAddExamBtn: 'Ajouter le contrôle', examAddHomeworkBtn: 'Ajouter le devoir important',
    examTypeExam: 'Contrôle', examTypeHomework: 'Devoir important',
    examChild: 'Pour qui ?', examSubject: 'Matière', examSubjectEx: 'Ex. Maths, Anglais, Mikra…',
    examDay: 'Quel jour ?', examTime: 'Heure (optionnel)',
    examAdd: 'Ajouter', examSave: 'Enregistrer', examAdded: 'Contrôle ajouté avec tes rappels choisis.',
    examUpdated: 'Changements enregistrés.', examDeleted: 'Contrôle supprimé.',
    examConfirmDelete: 'Supprimer ce contrôle ?', examErrSubject: 'Écris la matière.', examErrChild: 'Choisis Yair ou Ella.',
    examErrDay: 'Choisis le jour.', examEmptyTitle: 'Aucun contrôle à venir, bravo !',
    examPastTitle: 'Déjà passés', examInDays: 'dans {n} jours', examInOneDay: 'dans 1 jour',
examReminders: 'Rappels', examRemD7: '7 jours avant', examRemD6: '6 jours avant', examRemD5: '5 jours avant', examRemD4: '4 jours avant', examRemD3: '3 jours avant', examRemD2: '2 jours avant', examRemVeille: '1 jour avant (veille 20h)', examRemDaily1430: 'chaque jour à 14h30, sauf Shabbat',
    examUpcomingBadge: '{n} dans les 7 jours',
    ttMine: 'Mon planning', ttOf: 'Planning de {name}', ttOfVowel: 'Planning d’{name}', ttTodayDone: 'Aujourd’hui fini à {time}', ttTodayLessons: '{n} cours aujourd’hui', ttNoSchoolToday: 'Pas d’école aujourd’hui', ttMissing: 'Vendredi à compléter', ttLesson: 'Cours {n}', ttUpcoming: 'À venir', zoneNotes: 'Notes', zonePlanning: 'Planning', zoneContacts: 'Contacts école', contactsSummary: '{n} contacts · appel ou mail en 1 tap', contactCall: 'Appeler {name}', contactMail: 'Écrire un mail', gradesMine: 'Mes notes', gradesOf: 'Notes de {name}', gradesSummary: '{n} notes · {m} matières', gradesCount: '{n} notes', gradesAverage: 'Moy. {n}', gradeUp: 'Progression par rapport à la note précédente', gradeDown: 'Régression par rapport à la note précédente', gradeSame: 'Même note que la précédente',
    shopPlaceholder: 'Qu’est-ce qui manque à la maison ? Ex. lait, œufs, pain…',
    shopQty: 'Quantité', shopQtyEx: '1', shopQtyInvalid: 'La quantité doit être un nombre de 1 à 100.',
    shopStore: 'Magasin', storeCarrefour: 'Carrefour', storeRami: 'Rami Levy', storeOther: 'Autre',
    shopCategory: 'Rayon', catAuto: 'Automatique',
    catDrinks: 'Boissons', catProduce: 'Fruits et légumes', catSnacks: 'Apéro / snacks',
    catBread: 'Pain', catCanned: 'Conserves et sauces', catFrozen: 'Congelé', catEggs: 'Œufs',
    catDry: 'Sec : riz, pâtes, couscous', catMeat: 'Viande et charcuterie', catHousehold: 'Maison', catOther: 'Autre', catDairy: 'Fromage, lait et yaourts',
    shopEmptyTitle: 'Rien ne manque, bravo !',
    shopAddedBy: 'Ajouté par {name}', shopBoughtBy: 'Acheté par {name}',
    shopAdded: 'Ajouté à la liste de courses.', shopErrName: 'Écris ce qui manque à la maison.',
    shopEditQty: 'Modifier la quantité', shopQtyUpdated: 'Quantité modifiée.',
    shopClearChecked: 'Vider les articles achetés', shopConfirmClear: 'Vider tous les articles déjà achetés ?',
    shopCleared: 'Articles achetés enlevés de la liste.', shopDeleted: 'Article enlevé de la liste.',
    shopConfirmDelete: 'Enlever cet article de la liste ?', shopToBuy: '{n} à acheter',
    claimBtn: 'Je m’en occupe', pickupQuestion: 'Tu vas chercher Liroy ?', pickupYes: 'Oui, je m’en occupe', pickupNo: 'Non, pas aujourd’hui', pickupClose: 'Fermer', claimedBy: '{name} s’en occupe', claimRelease: 'Je ne m’en occupe plus', claimAssign: 'Assigner à…', claimNobody: 'Personne', claimYou: 'Tu t’en occupes',
    calPrev: 'Semaine précédente', calNext: 'Semaine suivante', calThisWeek: 'Cette semaine', calEmptyDay: 'Rien', calDetail: 'Détail de la tâche', calViewMonth: 'Mois', calViewWeek: 'Semaine', calViewList: 'Liste', calPrevMonth: 'Mois précédent', calNextMonth: 'Mois suivant', calThisMonth: 'Ce mois', calListEmpty: 'Aucune tâche à venir.', calLegendTask: 'Tâche', calLegendExam: 'Contrôle', calLegendBirthday: 'Anniversaire', calExamTomorrow: 'Contrôle demain', calHomeworkTomorrow: 'Devoir important demain',
    today: 'Aujourd’hui', tomorrow: 'Demain', overdue: 'En retard', secLater: 'Plus tard', secPastDone: 'Passées et faites', secExamPastDone: 'Passés et faits', tapToChoose: 'Appuie pour changer',
    secWhat: 'La tâche', secWho: 'Pour qui ?', secWhen: 'Quand, et à quel rythme ?', secReminders: 'Les rappels',
    reminderExact: 'À l’heure même', reminderM10: '10 min avant', reminderM15: '15 min avant',
    reminderM20: '20 min avant', reminderM30: '30 min avant', reminderHeure: '1h avant', reminderH3: '3h avant',
    reminderD2: '2 jours avant 20h', reminderVeille: '1 jour avant 20h', reminderMatin: 'Matin 7h',
    tasksTitle: 'Les tâches', todoCount: '{n} à faire', filterAll: 'Tout', filterShowing: 'Affiché : {name} · {n} tâches', filterShowingExams: 'Affiché : {name} · {n} contrôles', filterShowAll: '✕ Tout afficher', filterLabel: 'Filtrer par personne',
    emptyTitle: 'Tout est fait, bravo !',
    markDone: 'Marquer fait', doneBtn: 'Fait', notDoneBtn: 'Annuler', delete: 'Supprimer', doneBy: 'Fait par {name}',
    confirmDeleteTask: 'Supprimer cette tâche ?', taskDeleted: 'Tâche supprimée.',
    newTask: 'Nouvelle tâche', editTask: 'Modifier la tâche', saveChanges: 'Enregistrer les changements',
    cancel: 'Annuler', edit: 'Modifier', taskUpdated: 'Changements enregistrés. Aucune notification envoyée',
    whatToDo: 'Quoi faire ?', taskAddress: 'Adresse / lieu', taskAddressOptional: 'optionnel', taskAddressPlaceholder: 'Ex. Drive In, רחוב אייזיק רמבה 7, Tel Aviv', titleFr: 'Titre en français (corrigeable)', titleHe: 'Titre en hébreu (corrigeable)',
    taskPlaceholder: 'Ex. Devoirs de maths, sortir les poubelles…',
    forWho: 'Pour qui ?', allFamily: 'Toute la famille', when: 'Quand ?',
    remindersLabel: 'Rappels',
    checkExact: 'À l’heure même', checkM10: '10 min avant', checkM15: '15 min avant',
    checkM20: '20 min avant', checkM30: '30 min avant', checkHeure: '1 heure avant', checkH3: '3 heures avant',
    checkD2: '2 jours avant 20h', checkVeille: '1 jour avant 20h', checkMatin: 'Matin 7h',
    recurrenceLabel: 'Répétition', recurrenceNone: 'Une seule fois', recurrenceDaily: 'Tous les jours',
    recurrenceWeekly: 'Chaque semaine', recurrenceMonthly: 'Chaque mois', recurrenceYearly: 'Chaque année',
    recurrenceDaysLabel: 'Quels jours ?', recurrenceDayOfMonth: 'Quel jour du mois ? (1 à 31)',
    recurrenceMonthlyNote: 'Si le mois est plus court, ce sera le dernier jour du mois. Ex. le 31 devient le 28/30.',
    errRecurrenceDays: 'Choisis au moins un jour de la semaine.',
    errRecurrenceDay: 'Choisis un jour du mois entre 1 et 31.',
    weekdaysShort: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    weekdaysLong: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
    recurringBadge: 'Récurrent', recurDaily: 'Tous les jours', recurWeekly: 'Chaque {days}', recurMonthly: 'Le {day} de chaque mois', recurYearly: 'Chaque année le {day}/{month}',
    nextOccurrence: 'Prochaine : {when}', confirmDeleteSeries: 'Supprimer toute la série récurrente ?',
    diagLast: 'Dernière notification : {when}',
    taskDoneNext: 'Fait, bravo ! Prochaine fois : {when}',
    addTask: 'Ajouter la tâche',
    errTaskTitle: 'Écris ou dicte la tâche d’abord.',
    errAssignees: 'Choisis pour qui est la tâche : une personne, plusieurs, ou toute la famille.',
    errDue: 'Choisis une date et une heure.', errDuePast: 'Cette heure est déjà passée aujourd’hui. Choisis une heure à venir.', adding: 'Ajout en cours…',
    taskAdded: 'Tâche ajoutée. Le rappel partira à l’heure choisie',
    taskAddedNoDevice: ' ⚠️ Attention : {names} n’a pas d’appareil abonné aux notifications, les rappels ne lui arriveront pas. Vérifie dans l’onglet Paramètres.',
    diagDevices: '{n} appareil{s} abonné{s} aux notifications',
    diagNoDevice: 'Aucun appareil abonné aux notifications',
    stepPermission: 'autorisation', stepSw: 'préparation (service worker)',
    stepSubscribe: 'abonnement du téléphone', stepServer: 'enregistrement sur le serveur',
    stepTest: 'notification de test', stepUnsupported: 'navigateur non compatible',
    actFail: '❌ Échec à l’étape « {step} » : {name} — {msg}',
    hintNotAllowed: 'Le téléphone a refusé. Vérifie les notifications de Chrome pour ce site (cadenas 🔒 → Autorisations → Notifications → Autoriser) et, pour un enfant, les réglages Family Link du parent.',
    hintAbort: 'Le service de notifications de Google n’a pas répondu (souvent Family Link, batterie ou réseau). Réessaie dans une minute, téléphone déverrouillé, appli ouverte.',
    hintInvalidState: 'Ancien abonnement incompatible. Réessaie : l’appli nettoie et refait l’abonnement.',
    hintGeneric: 'Réessaie, et si ça persiste envoie une capture de ce message complet.',
    hintTimeout: 'Le téléphone n’a pas répondu à temps. Ferme HomeFlow, rouvre-la depuis la même icône, puis appuie à nouveau sur « Activer / réparer les notifications ».',
    hintPermissionTimeout: 'Le téléphone n’a pas affiché la fenêtre d’autorisation. Active-la à la main : Réglages Android → Applications → HomeFlow → Notifications → Autoriser (et aussi Chrome → Notifications → Autoriser), puis reviens ici et appuie à nouveau sur « Activer / réparer les notifications ». Si HomeFlow vient d’un ancien fichier APK, installe la nouvelle version de l’appli, elle déclare l’autorisation notifications.',
    actScreenshot: '📸 Si ça bloque encore, envoie une capture de tout cet écran : l’étape et l’erreur y sont écrites.',
    familyTitle: 'La famille', you: '(toi)', remove: 'Retirer',
    addMemberTitle: 'Ajouter un membre',
    firstName: 'Prénom', memberUsernameEx: 'Ex. yair', memberPasswordPlaceholder: 'Simple à retenir pour lui/elle',
    role: 'Rôle', gender: 'Genre', genderMale: 'Garçon', genderFemale: 'Fille', genderChanged: 'Genre mis à jour.', roleNormal: 'Normal (enfant)', roleAdmin: '★ Admin (parent)',
    addMember: 'Ajouter le membre', inviteFree: 'Ou inscription libre avec le code famille :',
    onlyAdminsMembers: 'Seuls les admins peuvent ajouter des membres ou changer les rôles.',
    myLanguage: 'Ma langue',
    visualTitle: 'Confort visuel', visualTextSize: 'Taille du texte', visualXsmall: 'Très petit', visualSmall: 'Petit', visualNormal: 'Normal', visualLarge: 'Grand', visualXlarge: 'Très grand',
    visualContrast: 'Contraste', visualContrastHigh: 'Renforcé', visualTheme: 'Mode soir', visualAuto: 'Automatique', visualLight: 'Clair', visualDark: 'Sombre',
    visualSaved: 'Confort visuel enregistré pour toi.',
    errMemberName: 'Écris son prénom.', errMemberUsername: 'Écris un identifiant, ex. yair.',
    errNoSpace: 'Pas d’espace dans l’identifiant.',
    memberAdded: '{name} ajouté(e). Donne-lui son identifiant « {username} » et son mot de passe.',
    confirmRemoveMember: 'Retirer ce membre de la famille ?', languageChanged: 'Langue mise à jour.',
    confirmRoleChange: 'Changer le rôle de {name} ?', membersPhotosTitle: 'Membres et photos',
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
    pushOtherDevice: '✅ Notifications actives pour ton compte : le serveur connaît {n} appareil{s} (le test peut arriver via une autre appli/navigateur de ce téléphone). Pour lier aussi cette appli-ci, appuie sur « Activer / réparer les notifications ».',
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
    language: 'שפת האפליקציה', languageShort: 'שפה', nameFrLabel: 'Nom en français', nameHeLabel: 'שם בעברית', french: 'Français', hebrew: 'עברית',
    createAdminTitle: 'ברוכים הבאים הביתה',
    createAdminSub: 'זו הפעם הראשונה: אתה הופך ל<b>מנהל</b> של המשפחה. אחר כך תוסיף את אמא, יאיר, אלה… מלשונית ההגדרות.',
    emptyDbWarning: '⚠️ עדיין אין חשבונות בשרת, והמסד הקבוע לא הוגדר (חסר DATABASE_URL): חשבונות שייווצרו כאן עלולים להיעלם בפריסה הבאה. קודם הגדר את מסד Neon החינמי ב-Render (ראה README), ואז חזור ליצור את חשבון המנהל בפעם האחרונה.',
    yourFirstName: 'השם שלך', firstNameEx: 'לדוגמה יונתן', username: 'שם משתמש', usernameEx: 'לדוגמה papa',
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
    accountCreated: 'החשבון נוצר, ברוך הבא {name}!', adminHint: ' אתה מנהל: הוסף את המשפחה בלשונית ההגדרות.',
    welcome: 'ברוך הבא {name}!',
    badLogin: 'שם המשתמש או הסיסמה לא נכונים. בדוק אותם, או אם עוד אין לך חשבון, לחץ על « הירשם » למעלה.',
    badInvite: 'קוד המשפחה לא נכון. בקש את הקוד הנכון ממנהל (אבא או אמא).',
    usernameTaken: 'שם המשתמש הזה כבר תפוס. בחר אחר, או התחבר אם זה החשבון שלך.',
    installIosTitle: 'התקנה באייפון',
    installIos1: 'פתח את הקישור הזה ב<b>Safari</b>.', installIos2: 'לחץ על <b>שיתוף</b> ⬆️ למטה.',
    installIos3: 'בחר <b>« הוסף למסך הבית »</b>, ואז <b>הוסף</b>.',
    installIos4: 'פתח את האפליקציה מהסמל החדש, התחבר, ואז הפעל התראות בלשונית ההגדרות.',
    installIosNote: 'באייפון, ההתראות עובדות רק מהסמל שנוסף למסך הבית (iOS 16.4 ומעלה).',
    installTitle: 'התקנה בטלפון', installApp: 'התקן את האפליקציה',
    installAndroidNote: 'באנדרואיד: תפריט <b>⋮</b> של Chrome ← <b>« התקן את האפליקציה »</b> או « הוסף למסך הבית ». אחר כך פתח את האפליקציה מהסמל שלה והפעל התראות בלשונית ההגדרות.',
    admin: '★ מנהל', superAdmin: '★ מנהל על', normal: 'רגיל',
    superAdminTitle: 'מנהל על', superNotifHealth: 'מצב ההתראות', superBirthdays: 'ימי הולדת', superBackup: 'גיבוי משפחה',
    superNotifNote: 'השליחה האחרונה שהתקבלה בשירות ההתראות. זה לא מוכיח שהטלפון קיבל והציג אותה.',
    superLastAccepted: 'שליחה אחרונה שהתקבלה: {when}', superLastNone: 'שליחה אחרונה שהתקבלה: —', superTest: 'בדוק', superTestSent: 'הבדיקה נשלחה ל{name}.', superTestNoDevice: 'ל{name} אין מכשיר מחובר.',
    superBirthdayNote: 'התראה באותו יום ב־15:00, לכל המשפחה.',
    superBirthdayAdd: 'הוסף יום הולדת', superBirthdayNameFr: 'שם בצרפתית', superBirthdayNameHe: 'שם בעברית', superBirthdayDay: 'יום', superBirthdayMonth: 'חודש',
    superBirthdaySave: 'שמור', superBirthdayAdded: 'יום ההולדת נוסף.', superBirthdayUpdated: 'יום ההולדת שונה.', superBirthdayDeleted: 'יום ההולדת נמחק.',
    superBirthdayConfirmDelete: 'למחוק את יום ההולדת הזה?', superBirthdayEdit: 'עריכת יום הולדת',
    superBackupNote: 'משימות ולוח שנה, בית ספר, קניות, ימי הולדת, אנשי קשר, מקומות וכתובות. בלי סיסמאות, בלי חיבורים ובלי מנויי התראות.',
    superBackupExport: 'ייצוא הגיבוי', superBackupDone: 'הגיבוי יוצא.', superLoading: 'טוען…', tabTasks: 'משימות', tabAdd: 'הוסף', tabFamily: 'משפחה', tabProfile: 'הגדרות', profileTitle: 'הגדרות', photoAdd: 'הוסף תמונה', photoChange: 'החלף תמונה', photoRemove: 'הסר תמונה', photoSaved: 'תמונת הפרופיל נשמרה.', photoRemoved: 'התמונה הוסרה.', photoError: 'אי אפשר לקרוא את התמונה הזו.', tabCalendar: 'לוח שנה', calendarTitle: 'לוח שנה',
    tabShopping: 'קניות', shoppingTitle: 'רשימת קניות', shopAdd: 'הוסף לרשימה', shopAddTitle: 'הוספת פריט',
    tabExams: 'בית ספר', examsTitle: 'בית ספר',
    tabLocation: 'מיקום', locationTitle: 'מיקום',
    locNames: '{a} ו{b}',
    locWhereM: 'איפה אתה ?', locWhereF: 'איפה את ?', locWhere: 'איפה אתה/את ?', locAsking: 'שולח בקשה…', locAsked: 'הבקשה נשלחה ל{name}.',
    locNoDevice: '⚠️ ל{name} אין מכשיר מנוי להתראות.',
    locRequestFrom: '{name} שואל איפה אתה.',
    locRequestFromFather: 'אבא שואל איפה אתה.',
    locRequestFromMother: 'אמא שואלת איפה אתה.',
    
    locNever: 'עוד לא שותף מיקום.', locNotToday: 'עוד לא שותף היום',
    locJustNow: 'עכשיו', locMinutesAgo: 'לפני {n} דק׳', locHoursAgo: 'לפני {n} שע׳', locDaysAgo: 'לפני {n} ימים',
    locSharedAt: 'שותף ב{when}', locAccuracy: 'דיוק: כ-{n} מטר', locPrecisionShort: 'דיוק {n} מטר',
    locOpenMap: 'Google Maps', locWaze: 'לנסוע עם Waze', locMoovit: 'לנסוע עם Moovit',
    locWaiting: 'מחכה לתשובה…',
    
    locShareBtn: 'שתף את המיקום שלי', locSharing: 'מאתר מיקום…',
    locSharedOk: 'המיקום שותף. המשפחה שלך יכולה לראות אותו ב-HomeFlow.',
    locMyLast: 'המיקום האחרון ששיתפת: {when}',
    locDenied: 'המיקום נדחה. אפשר מיקום ל-HomeFlow: באייפון, הגדרות, פרטיות, שירותי מיקום, Safari או HomeFlow, בזמן השימוש. באנדרואיד, הגדרות האפליקציה, הרשאות, מיקום, אפשר. ואז נסה שוב.',
    locUnavailable: 'אי אפשר למצוא מיקום. צא החוצה או ליד חלון, הפעל GPS, ונסה שוב.',
    locTimeout: 'זה לוקח יותר מדי זמן. נסה שוב בחוץ, עם GPS פעיל.',
    locUnsupported: 'הטלפון הזה לא נותן מיקום לאפליקציה הזו. נסה מהסמל של HomeFlow המותקן.',
    examAddTitle: 'הוספת מבחן', examEditTitle: 'עריכת מבחן', homeworkAddTitle: 'הוספת עבודת בית להגשה', homeworkEditTitle: 'עריכת עבודת בית להגשה', addModeTask: 'משימה', examWhatHomework: 'מה להגיש?', examDayHomework: 'מתי להגיש?', examAddExamBtn: 'הוסף מבחן', examAddHomeworkBtn: 'הוסף עבודת בית להגשה',
    examTypeExam: 'מבחן', examTypeHomework: 'עבודת בית להגשה',
    examChild: 'עבור מי?', examSubject: 'מקצוע', examSubjectEx: 'לדוגמה מתמטיקה, אנגלית, מקרא…',
    examDay: 'באיזה יום?', examTime: 'שעה (לא חובה)',
    examAdd: 'הוסף', examSave: 'שמור', examAdded: 'המבחן נוסף עם התזכורות שבחרת.',
    examUpdated: 'השינויים נשמרו.', examDeleted: 'המבחן נמחק.',
    examConfirmDelete: 'למחוק את המבחן הזה?', examErrSubject: 'כתוב את המקצוע.', examErrChild: 'בחר יאיר או אלה.',
    examErrDay: 'בחר את היום.', examEmptyTitle: 'אין מבחנים קרובים, כל הכבוד!',
    examPastTitle: 'כבר עברו', examInDays: 'בעוד {n} ימים', examInOneDay: 'בעוד יום אחד',
examReminders: 'תזכורות', examRemD7: '7 ימים לפני', examRemD6: '6 ימים לפני', examRemD5: '5 ימים לפני', examRemD4: '4 ימים לפני', examRemD3: '3 ימים לפני', examRemD2: 'יומיים לפני', examRemVeille: 'יום אחד לפני (ערב לפני 20:00)', examRemDaily1430: 'כל יום ב־14:30, חוץ משבת',
    examUpcomingBadge: '{n} ב-7 הימים הקרובים',
    ttMine: 'המערכת שלי', ttOf: 'מ. שעות של {name}', ttTodayDone: 'היום מסתיים ב-{time}', ttTodayLessons: '{n} שיעורים היום', ttNoSchoolToday: 'אין בית ספר היום', ttMissing: 'יום שישי להשלמה', ttLesson: 'שיעור {n}', ttUpcoming: 'בהמשך', zoneNotes: 'ציונים', zonePlanning: 'מ. שעות', zoneContacts: 'אנשי קשר', contactsSummary: '{n} אנשי קשר · חיוג או מייל בלחיצה אחת', contactCall: 'להתקשר ל{name}', contactMail: 'לשלוח מייל', gradesMine: 'הציונים שלי', gradesOf: 'ציונים של {name}', gradesSummary: '{n} ציונים · {m} מקצועות', gradesCount: '{n} ציונים', gradesAverage: 'ממוצע {n}', gradeUp: 'שיפור לעומת הציון הקודם', gradeDown: 'ירידה לעומת הציון הקודם', gradeSame: 'אותו ציון כמו הקודם',
    shopPlaceholder: 'מה חסר בבית? לדוגמה חלב, ביצים, לחם…',
    shopQty: 'כמות', shopQtyEx: '1', shopQtyInvalid: 'הכמות חייבת להיות מספר מ־1 עד 100.',
    shopStore: 'חנות', storeCarrefour: 'קרפור', storeRami: 'רמי לוי', storeOther: 'אחר',
    shopCategory: 'מחלקה', catAuto: 'אוטומטי',
    catDrinks: 'שתייה', catProduce: 'פירות וירקות', catSnacks: 'חטיפים',
    catBread: 'לחם', catCanned: 'שימורים ורטבים', catFrozen: 'קפואים', catEggs: 'ביצים',
    catDry: 'יבש: אורז, פסטה, קוסקוס', catMeat: 'בשר ונקניקים', catHousehold: 'בית', catOther: 'אחר', catDairy: 'גבינה, חלב ויוגורט',
    shopEmptyTitle: 'לא חסר כלום, כל הכבוד!',
    shopAddedBy: 'נוסף על ידי {name}', shopBoughtBy: 'נקנה על ידי {name}',
    shopAdded: 'נוסף לרשימת הקניות.', shopErrName: 'כתוב מה חסר בבית.',
    shopEditQty: 'עריכת הכמות', shopQtyUpdated: 'הכמות שונתה.',
    shopClearChecked: 'רוקן את מה שנקנה', shopConfirmClear: 'לרוקן את כל המוצרים שכבר נקנו?',
    shopCleared: 'המוצרים שנקנו הוסרו מהרשימה.', shopDeleted: 'המוצר הוסר מהרשימה.',
    shopConfirmDelete: 'להסיר את המוצר הזה מהרשימה?', shopToBuy: '{n} לקנות',
    claimBtn: 'אני מטפל בזה', pickupQuestionM: 'אתה הולך לאסוף את לירוי?', pickupQuestionF: 'את הולכת לאסוף את לירוי?', pickupYesM: 'כן, אני מטפל בזה', pickupYesF: 'כן, אני מטפלת בזה', pickupNoM: 'לא יכול היום', pickupNoF: 'לא יכולה היום', pickupClose: 'סגור', claimedBy: '{name} מטפל בזה', claimRelease: 'אני כבר לא מטפל בזה', claimAssign: 'להעביר אל…', claimNobody: 'אף אחד', claimYou: 'אתה מטפל בזה',
    calPrev: 'שבוע קודם', calNext: 'שבוע הבא', calThisWeek: 'השבוע', calEmptyDay: 'אין כלום', calDetail: 'פרטי המשימה', calViewMonth: 'חודש', calViewWeek: 'שבוע', calViewList: 'רשימה', calPrevMonth: 'חודש קודם', calNextMonth: 'חודש הבא', calThisMonth: 'החודש', calListEmpty: 'אין משימות קרובות.', calLegendTask: 'משימה', calLegendExam: 'מבחן', calLegendBirthday: 'יום הולדת', calExamTomorrow: 'מבחן מחר', calHomeworkTomorrow: 'עבודת בית להגשה מחר',
    today: 'היום', tomorrow: 'מחר', overdue: 'באיחור', secLater: 'בהמשך', secPastDone: 'עברו ובוצעו', secExamPastDone: 'עברו ובוצעו', tapToChoose: 'לחץ כדי לשנות',
    secWhat: 'המשימה', secWho: 'עבור מי?', secWhen: 'מתי, ובאיזה קצב?', secReminders: 'התזכורות',
    reminderExact: 'בדיוק בזמן', reminderM10: '10 דקות לפני', reminderM15: '15 דקות לפני',
    reminderM20: '20 דקות לפני', reminderM30: '30 דקות לפני', reminderHeure: 'שעה לפני', reminderH3: '3 שעות לפני',
    reminderD2: 'יומיים לפני 20:00', reminderVeille: 'יום לפני 20:00', reminderMatin: 'בבוקר 7:00',
    tasksTitle: 'המשימות', todoCount: '{n} לביצוע', filterAll: 'הכל', filterShowing: 'מציג: {name} · {n} משימות', filterShowingExams: 'מציג: {name} · {n} מבחנים', filterShowAll: '✕ הצג הכל', filterLabel: 'סנן לפי אדם',
    emptyTitle: 'הכול בוצע, כל הכבוד!',
    markDone: 'סמן כבוצע', doneBtn: 'בוצע', notDoneBtn: 'בטל ביצוע', delete: 'מחק', doneBy: 'בוצע על ידי {name}',
    confirmDeleteTask: 'למחוק את המשימה הזו?', taskDeleted: 'המשימה נמחקה.',
    newTask: 'משימה חדשה', editTask: 'עריכת משימה', saveChanges: 'שמור שינויים',
    cancel: 'ביטול', edit: 'ערוך', taskUpdated: 'השינויים נשמרו. לא נשלחה התראה',
    whatToDo: 'מה צריך לעשות?', taskAddress: 'כתובת / מקום', taskAddressOptional: 'לא חובה', taskAddressPlaceholder: 'לדוגמה הדרייבאן, רחוב אייזיק רמבה 7, תל אביב', titleFr: 'כותרת בצרפתית (ניתן לתקן)', titleHe: 'כותרת בעברית (ניתן לתקן)',
    taskPlaceholder: 'לדוגמה שיעורי בית במתמטיקה, להוציא את הפח…',
    forWho: 'עבור מי?', allFamily: 'כל המשפחה', when: 'מתי?',
    remindersLabel: 'תזכורות',
    checkExact: 'בדיוק בזמן', checkM10: '10 דקות לפני', checkM15: '15 דקות לפני',
    checkM20: '20 דקות לפני', checkM30: '30 דקות לפני', checkHeure: 'שעה לפני', checkH3: '3 שעות לפני',
    checkD2: 'יומיים לפני 20:00', checkVeille: 'יום לפני 20:00', checkMatin: 'בבוקר 7:00',
    recurrenceLabel: 'חזרה', recurrenceNone: 'פעם אחת בלבד', recurrenceDaily: 'כל יום',
    recurrenceWeekly: 'כל שבוע', recurrenceMonthly: 'כל חודש', recurrenceYearly: 'כל שנה',
    recurrenceDaysLabel: 'באילו ימים?', recurrenceDayOfMonth: 'באיזה יום בחודש? (1 עד 31)',
    recurrenceMonthlyNote: 'אם החודש קצר יותר, זה יהיה היום האחרון של החודש. לדוגמה 31 הופך ל-28/30.',
    errRecurrenceDays: 'בחר לפחות יום אחד בשבוע.',
    errRecurrenceDay: 'בחר יום בחודש בין 1 ל-31.',
    weekdaysShort: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'],
    weekdaysLong: ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'],
    recurringBadge: 'חוזר', recurDaily: 'כל יום', recurWeekly: 'כל {days}', recurMonthly: 'ב-{day} בכל חודש', recurYearly: 'כל שנה ב-{day}/{month}',
    nextOccurrence: 'הבא: {when}', confirmDeleteSeries: 'למחוק את כל הסדרה החוזרת?',
    diagLast: 'התראה אחרונה: {when}',
    taskDoneNext: 'בוצע, כל הכבוד! הפעם הבאה: {when}',
    addTask: 'הוסף את המשימה',
    errTaskTitle: 'קודם כתוב או הכתב את המשימה.',
    errAssignees: 'בחר עבור מי המשימה: אדם אחד, כמה, או כל המשפחה.',
    errDue: 'בחר תאריך ושעה.', errDuePast: 'השעה הזו כבר עברה היום. בחר שעה עתידית.', adding: 'מוסיף…',
    taskAdded: 'המשימה נוספה. התזכורת תישלח בשעה שנבחרה',
    taskAddedNoDevice: ' ⚠️ שים לב: ל-{names} אין מכשיר מנוי להתראות, התזכורות לא יגיעו אליו. בדוק בלשונית ההגדרות.',
    diagDevices: '{n} מכשירים מנויים להתראות',
    diagNoDevice: 'אין מכשיר מנוי להתראות',
    stepPermission: 'אישור', stepSw: 'הכנה (service worker)',
    stepSubscribe: 'רישום הטלפון', stepServer: 'רישום בשרת',
    stepTest: 'התראת בדיקה', stepUnsupported: 'דפדפן לא תומך',
    actFail: 'נכשל בשלב « {step} »: {name} — {msg}',
    hintNotAllowed: 'הטלפון סירב. בדוק את התראות Chrome לאתר הזה (מנעול ← הרשאות ← התראות ← אפשר) ולילד גם את הגדרות Family Link של ההורה.',
    hintAbort: 'שירות ההתראות של Google לא ענה (לרוב Family Link, סוללה או רשת). נסה שוב בעוד דקה, טלפון פתוח, אפליקציה פתוחה.',
    hintInvalidState: 'מנוי ישן לא תואם. נסה שוב: האפליקציה מנקה ומחדשת את המנוי.',
    hintGeneric: 'נסה שוב, ואם זה ממשיך שלח צילום מסך של ההודעה המלאה הזו.',
    hintTimeout: 'הטלפון לא ענה בזמן. סגור את HomeFlow, פתח אותה שוב מאותו סמל, ולחץ שוב על « הפעל / תקן התראות ».',
    hintPermissionTimeout: 'הטלפון לא הציג את חלון האישור. הפעל ידנית: הגדרות אנדרואיד ← אפליקציות ← HomeFlow ← התראות ← אפשר (וגם Chrome ← התראות ← אפשר), ואז חזור לכאן ולחץ שוב על « הפעל / תקן התראות ». אם HomeFlow הגיע מקובץ APK ישן, התקן את הגרסה החדשה של האפליקציה, היא מצהירה על הרשאת ההתראות.',
    actScreenshot: 'אם זה עדיין תקוע, שלח צילום מסך של כל המסך הזה: השלב והשגיאה כתובים בו.',
    familyTitle: 'המשפחה', you: '(אתה)', remove: 'הסר',
    addMemberTitle: 'הוסף חבר',
    firstName: 'שם', memberUsernameEx: 'לדוגמה yair', memberPasswordPlaceholder: 'קל לזכור עבורו/ה',
    role: 'תפקיד', gender: 'מין', genderMale: 'זכר', genderFemale: 'נקבה', genderChanged: 'המין עודכן.', roleNormal: 'רגיל (ילד)', roleAdmin: '★ מנהל (הורה)',
    addMember: 'הוסף את החבר', inviteFree: 'או הרשמה חופשית עם קוד המשפחה:',
    onlyAdminsMembers: 'רק מנהלים יכולים להוסיף חברים או לשנות תפקידים.',
    myLanguage: 'השפה שלי',
    visualTitle: 'נוחות חזותית', visualTextSize: 'גודל הטקסט', visualXsmall: 'קטן מאוד', visualSmall: 'קטן', visualNormal: 'רגיל', visualLarge: 'גדול', visualXlarge: 'גדול מאוד',
    visualContrast: 'ניגודיות', visualContrastHigh: 'מחוזקת', visualTheme: 'מצב ערב', visualAuto: 'אוטומטי', visualLight: 'בהיר', visualDark: 'כהה',
    visualSaved: 'הנוחות החזותית נשמרה עבורך.',
    errMemberName: 'כתוב את השם שלו.', errMemberUsername: 'כתוב שם משתמש, לדוגמה yair.',
    errNoSpace: 'בלי רווח בשם המשתמש.',
    memberAdded: '{name} נוסף/ה. תן לו/ה את שם המשתמש « {username} » ואת הסיסמה.',
    confirmRemoveMember: 'להסיר את החבר הזה מהמשפחה?', languageChanged: 'השפה עודכנה.',
    confirmRoleChange: 'לשנות את התפקיד של {name}?', membersPhotosTitle: 'חברים ותמונות',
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
    pushOtherDevice: '✅ ההתראות פעילות לחשבון שלך: השרת מכיר {n} מכשירים (הבדיקה יכולה להגיע דרך אפליקציה/דפדפן אחר בטלפון הזה). כדי לחבר גם את האפליקציה הזו, לחץ על « הפעל / תקן התראות ».',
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
/* Confort visuel personnel : appliqué seulement au membre connecté.
   Automatique = sombre le soir/nuit (19h-7h, heure du téléphone). */
const VISUAL_DEFAULTS = { textSize: 'normal', contrast: 'normal', theme: 'auto' };
function normVisualClient(v) {
  const src = v && typeof v === 'object' ? v : {};
  return {
    textSize: ['xsmall', 'small', 'normal', 'large', 'xlarge'].includes(src.textSize) ? src.textSize : 'normal',
    contrast: ['normal', 'high'].includes(src.contrast) ? src.contrast : 'normal',
    theme: ['auto', 'light', 'dark'].includes(src.theme) ? src.theme : 'auto',
  };
}
function resolvedVisualTheme(pref, now = new Date()) {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  const h = now.getHours();
  return (h >= 19 || h < 7) ? 'dark' : 'light';
}
function applyVisualSettings(v) {
  const visual = normVisualClient(v);
  const root = document.documentElement;
  root.dataset.textSize = visual.textSize;
  root.dataset.contrast = visual.contrast;
  root.dataset.themePreference = visual.theme;
  root.dataset.theme = resolvedVisualTheme(visual.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', document.getElementById('homeflow-loader') ? '#ffffff' : (root.dataset.theme === 'dark' ? '#0b0b0d' : '#0176d3'));
  return visual;
}
applyVisualSettings(VISUAL_DEFAULTS);
setInterval(() => { if (me?.visual) applyVisualSettings(me.visual); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && me?.visual) applyVisualSettings(me.visual); });
const locale = () => (lang === 'he' ? 'he-IL' : 'fr-FR');
function languageSelectHtml(id, selected) {
  return `<label for="${id}">${t('language')}</label>
    <select id="${id}">
      <option value="fr" ${selected === 'fr' ? 'selected' : ''}>Français</option>
      <option value="he" ${selected === 'he' ? 'selected' : ''}>עברית</option>
    </select>`;
}
function genderSelectHtml(id, selected = 'm') {
  return `<label for="${id}">${t('gender')}</label>
    <select id="${id}">
      <option value="m" ${selected === 'm' ? 'selected' : ''}>${t('genderMale')}</option>
      <option value="f" ${selected === 'f' ? 'selected' : ''}>${t('genderFemale')}</option>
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
let me = null, users = [], tasks = [], shopping = [], exams = [], grades = [], timetables = [], schoolContacts = [], locations = [], inviteCode = null;
let editingExam = null;
let editingShopQtyId = null; // Courses : modification quantité en ligne (יונתן 2026-12-29)
let addMode = 'task'; // יונתן 2026-12-27 22:04 : le + du milieu ajoute tout (משימה / מבחן / עבודת בית להגשה)
let tab = new URLSearchParams(location.search).get('tab') === 'localisation' ? 'localisation' : 'taches', message = null, editingTask = null;
let calWeekOffset = 0, calSelected = null, calWeekSelectedDay = null;
let calView = 'week', calMonthOffset = 0, calSelectedDay = null;
let authMode = 'login';
let openMemberId = null; // Paramètres accordéon : un seul profil ouvert à la fois
let openSuperAdminCard = null; // Super admin : une seule card ouverte à la fois
let superAdminData = null, superAdminLoading = false, editingBirthday = null;
let taskFilterUserId = null, examFilterUserId = null; // Filtre avatar 1 tap (validé 2026-12-27 21:09)
let deferredInstall = null;

/* Ouverture rapide (יונתן 2026-12-30 23:38, « catastrophe » : ancien
   écran, noir, blanc, encore blanc, très long) : on réaffiche
   instantanément le dernier état connu de CE téléphone, puis le
   réseau rafraîchit en arrière-plan. Un seul splash, très court.
   Pas de code famille ni de positions dans le cache local. */
const SNAPSHOT_KEY = 'homeflow-snapshot-v1';
let snapshotShown = false, userInteracted = false;
window.addEventListener('pointerdown', () => { userInteracted = true; }, { passive: true });
window.addEventListener('keydown', () => { userInteracted = true; });
function saveSnapshot() {
  if (!me) return;
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({
      me, users, tasks, shopping, exams, grades, timetables, schoolContacts,
    }));
  } catch (_) { /* quota plein : l'ouverture réseau reste le repli */ }
}
function clearSnapshot() { try { localStorage.removeItem(SNAPSHOT_KEY); } catch (_) {} }
function restoreSnapshot() {
  try {
    const snap = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || 'null');
    if (!snap || !snap.me || !snap.me.id) return false;
    me = snap.me; users = snap.users || []; tasks = snap.tasks || [];
    shopping = snap.shopping || []; exams = snap.exams || [];
    grades = snap.grades || []; timetables = snap.timetables || [];
    schoolContacts = snap.schoolContacts || []; locations = [];
    applyVisualSettings(me.visual);
    setLang(me.language || lang);
    snapshotShown = true;
    render(); // premier écran prêt derrière le loader, données fraîches ensuite
    return true;
  } catch (_) { return false; }
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (me) render(); });

async function api(path, opts = {}) {
  let res;
  const controller = opts.timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs) : null;
  try {
    res = await fetch(path, {
      credentials: 'same-origin', // cookie de session toujours envoyé
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller?.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError' && controller?.signal.aborted) {
      const timeout = new Error('Délai dépassé (' + Math.round(opts.timeoutMs / 1000) + ' s)');
      timeout.name = 'TimeoutError';
      throw timeout;
    }
    throw new Error(t('noConnection'));
  } finally { if (timer) clearTimeout(timer); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || t('error') + ' (' + res.status + ')');
    err.key = data.errorKey || null; err.status = res.status;
    throw err;
  }
  return data;
}
const userById = (id) => users.find((u) => u.id === id);
/* Ordre famille explicite (sortOrder serveur) : Yonathan, Deborah, Yair, Ella. */
const sortFamily = (list) => [...list].sort((a, b) =>
  ((a.sortOrder ?? 999) - (b.sortOrder ?? 999)) || String(a.name).localeCompare(String(b.name)));
const isAdmin = () => !!me && (me.role === 'admin' || me.role === 'superadmin');
const isSuperAdmin = () => !!me && me.role === 'superadmin';
const isParent = () => { if (!me) return false; if (isAdmin()) return true;
  const names = [me.username, me.name, me.nameFr].map((n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  return names.some((n) => ['yonathan','yonatan','jonathan','deborah','papa','maman'].includes(n)) || ['יונתן','דבורה','אבא','אמא'].includes(me.nameHe); };
/* Localisation famille : tout le monde voit tout le monde (Papa, Maman, Yair, Ella). */
const isLocationChildUser = (u) => isNamedUser(u, ['yair','ella'], ['יאיר','אלה']);
const isLocationParentUser = (u) => !!u && !isLocationChildUser(u)
  && (u.role === 'admin' || u.role === 'superadmin' || isNamedUser(u, ['yonathan','yonatan','jonathan','deborah','papa','maman'], ['יונתן','דבורה','אבא','אמא']));
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const ICONS = {
  tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.5V3h6v1.5"/><path d="m9 13 2 2 4-4.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  family: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 15c2.2.2 3.6 1.6 4 4.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2.5 3.5 3.5L17 9.5"/><path d="M20.5 6H8a4 4 0 0 0-4 4v1"/><path d="m7 21.5-3.5-3.5L7 14.5"/><path d="M3.5 18H16a4 4 0 0 0 4-4v-1"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16"/><path d="M9.9 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.3 3.7M6 8.2A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/><path d="m14.5 6.5 3 3"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2.5 3.5h2l2.6 12.5a2 2 0 0 0 2 1.5h8.7a2 2 0 0 0 2-1.6L21.5 7H6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.5 20.5h17v1.8h-17z"/><rect x="5.2" y="15.2" width="2.7" height="4.2" rx=".6"/><rect x="10.6" y="12.4" width="2.7" height="7" rx=".6"/><rect x="16" y="9.6" width="2.7" height="9.8" rx=".6"/><path d="m4.2 12.8 11.9-7.2-1-1.7L3.2 11.1z"/><path d="M14.7 2.8h6.5v6.5h-2.1V6.4l-4.4 2.7-1.1-1.8 4.4-2.7h-3.3z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.6-7-11a7 7 0 0 1 14 0c0 5.4-7 11-7 11Z"/><circle cx="12" cy="10" r="2.8"/></svg>',
  waze: '<img class="loc-app-icon" src="https://icons.appfigures.com/5934566/512" alt="" aria-hidden="true" loading="lazy" referrerpolicy="no-referrer">',
  moovit: '<img class="loc-app-icon" src="https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/14/a0/59/14a05957-55ef-72cf-16ef-896305b15fb4/Placeholder.mill/400x400bb.webp" alt="" aria-hidden="true" loading="lazy" referrerpolicy="no-referrer">',
  gmap: '<img class="loc-app-icon" src="https://www.gstatic.com/images/branding/productlogos/maps_2025/v1/web-96dp/logo_maps_2025_color_2x_web_96dp.png" alt="" aria-hidden="true" loading="lazy" referrerpolicy="no-referrer">',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>',
  cake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6M5 17c2 1.5 4-1.5 7 0s5-1.5 7 0M12 9V6M12 3.5h.01M8.5 10V7.5M15.5 10V7.5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
  gmail: '<svg viewBox="0 0 48 36" aria-hidden="true"><path fill="#4285f4" d="M9 36V14.2L0 7.5V33c0 1.7 1.3 3 3 3z"/><path fill="#34a853" d="M39 36h6c1.7 0 3-1.3 3-3V7.5l-9 6.7z"/><path fill="#fbbc04" d="M39 14.2V7.6l4.5-3.4c2-1.5 4.5-.1 4.5 2.4v.9z"/><path fill="#ea4335" d="M9 14.2V7.6L24 18.8 39 7.6v6.6L24 25.4z"/><path fill="#c5221f" d="M0 7.5l9 6.7V7.6L4.5 4.2C2.5 2.7 0 4.1 0 6.6z"/></svg>',
};
const icon = (name) => ICONS[name] || '';
const emptyArt = `<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="#fffbe0"/><path d="M30 52 60 28l30 24" fill="none" stroke="#fd0000" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 72 60 48l30 24" fill="none" stroke="#fee400" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 92 60 68l30 24" fill="none" stroke="#00e147" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const KNOWN_NAMES = { yonathan:['Yonathan','יונתן'], yonatan:['Yonathan','יונתן'], jonathan:['Yonathan','יונתן'], deborah:['Deborah','דבורה'], yair:['Yair','יאיר'], ella:['Ella','אלה'], liroy:['Liroy','לירוי'] };
/* Noms selon le spectateur (יונתן 2026-12-26 21:21 + 21:24) :
   chacun voit אני / Moi à la place de son propre nom, partout
   (Pour qui, tâches, calendrier, courses, contrôles, position…).
   Ella et Yair (et לירוי) voient אבא/אמא, Papa/Maman en français,
   pour leurs parents. Yonathan et Deborah voient les vrais prénoms
   des autres. La gestion admin des membres garde les vrais noms
   (realDisplayName + champs d'édition inchangés). */
const normKey = (n) => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function isNamedUser(u, latin, hebrew) {
  if (!u) return false;
  const names = [u.username, u.name, u.nameFr].map(normKey);
  return names.some((n) => latin.includes(n)) || hebrew.includes(u.nameHe) || hebrew.includes(u.name);
}
const isFatherUser = (u) => isNamedUser(u, ['yonathan','yonatan','jonathan'], ['יונתן']);
const isMotherUser = (u) => isNamedUser(u, ['deborah','maman'], ['דבורה','אמא']);
const isChildViewer = () => isNamedUser(me, ['yair','ella','liroy'], ['יאיר','אלה','לירוי']);
/* Genre hébreu (יונתן 2026-12-27 21:44) : garçons מטפל, filles מטפלת. */
function defaultGender(u) {
  if (isNamedUser(u, ['yonathan','yonatan','jonathan','papa','yair','liroy'], ['יונתן','אבא','יאיר','לירוי'])) return 'm';
  if (isNamedUser(u, ['deborah','maman','ella'], ['דבורה','אמא','אלה'])) return 'f';
  return null;
}
function genderOf(u) { return u?.gender === 'm' || u?.gender === 'f' ? u.gender : defaultGender(u); }
const heVerb = (u, m, f) => genderOf(u) === 'f' ? f : genderOf(u) === 'm' ? m : `${m}/${f.slice(m.length)}`;
function claimBtnText() { return lang === 'he' ? `אני ${heVerb(me, 'מטפל', 'מטפלת')} בזה` : t('claimBtn'); }
function claimedByText(u) { return lang === 'he' ? `${displayName(u)} ${heVerb(u, 'מטפל', 'מטפלת')} בזה` : t('claimedBy', { name: displayName(u) }); }
function claimYouText() { return lang === 'he' ? `${genderOf(me) === 'f' ? 'את' : genderOf(me) === 'm' ? 'אתה' : 'אתה/את'} ${heVerb(me, 'מטפל', 'מטפלת')} בזה` : t('claimYou'); }
function claimReleaseText() { return lang === 'he' ? `אני כבר לא ${heVerb(me, 'מטפל', 'מטפלת')} בזה` : t('claimRelease'); }
function realDisplayName(u) { if (!u) return ''; const k = KNOWN_NAMES[normKey(u.name)] || KNOWN_NAMES[normKey(u.nameFr)]; return (lang==='he' ? (u.nameHe || k?.[1]) : (u.nameFr || k?.[0])) || u.name; }
function displayName(u) {
  if (!u) return '';
  if (me && u.id === me.id) return lang === 'he' ? 'אני' : 'Moi';
  if (isChildViewer()) {
    if (isFatherUser(u)) return lang === 'he' ? 'אבא' : 'Papa';
    if (isMotherUser(u)) return lang === 'he' ? 'אמא' : 'Maman';
  }
  return realDisplayName(u);
}
function avatar(u, sm, real, badge) {
  if (!u) return '';
  const shown = real ? realDisplayName(u) : displayName(u);
  const inner = u.photo
    ? `<span class="avatar ${sm ? 'sm' : ''} has-photo" style="--avatar-ring:${locColor(u)}"><img src="${esc(u.photo)}" alt="${esc(shown)}"></span>`
    : `<span class="avatar ${sm ? 'sm' : ''}" style="background:${esc(u.color)};--avatar-ring:${locColor(u)}">${esc(shown.trim().charAt(0).toUpperCase())}</span>`;
  return badge ? `<span class="avatar-wrap">${inner}<span class="avatar-badge" aria-hidden="true">${icon('camera')}</span></span>` : inner;
}
/* Même petit cercle que les photos des membres, avec l'icône famille. */
function familyAvatar() {
  return `<span class="avatar sm family-avatar" aria-hidden="true">${icon('family')}</span>`;
}
function photoControlsHtml(u) {
  return `<span class="photo-controls">
    <label class="btn ghost small photo-btn">${icon('camera')}${u.photo ? t('photoChange') : t('photoAdd')}
      <input type="file" accept="image/*" data-photo-input="${u.id}" hidden></label>
    ${u.photo ? `<button type="button" class="btn ghost small photo-remove" data-photo-remove="${u.id}">${icon('trash')}${t('photoRemove')}</button>` : ''}
  </span>`;
}
async function resizePhotoFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url;
    });
    const size = 256, side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
    canvas.getContext('2d').drawImage(img,
      (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
function bindPhotoControls(el) {
  el.querySelectorAll('[data-photo-input]').forEach((inp) => inp.addEventListener('change', async () => {
    const file = inp.files && inp.files[0]; if (!file) return;
    try {
      const photo = await resizePhotoFile(file);
      await api('/api/users/' + inp.dataset.photoInput, { method: 'PATCH', body: { photo } });
      await refresh(); setMsg('ok', t('photoSaved')); render();
    } catch (err) { setMsg('err', err.message || t('photoError')); render(); }
  }));
  el.querySelectorAll('[data-photo-remove]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await api('/api/users/' + b.dataset.photoRemove, { method: 'PATCH', body: { photo: null } });
      await refresh(); setMsg('ok', t('photoRemoved')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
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
      <img class="auth-logo" src="/icons/icon-192.png?v=9" alt="">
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
          <p class="field-error" id="f-username-err"></p>
          <label for="f-password">${t('password')}</label>
          ${passwordFieldHtml('f-password', 'new-password', t('passwordMin'))}
          ${languageSelectHtml('f-language', lang)}
          ${genderSelectHtml('f-gender', 'm')}
          <div class="spacer"></div>
          <button class="btn" type="submit" id="auth-submit">${t('createAccount')}</button>
        </form>
      </div>
      ${installHelpHtml()}`;
    bindEyes(); bindLangToggle(renderAuth);
    document.getElementById('auth-form').addEventListener('submit', (e) => { e.preventDefault(); submitAuth(true, true); });
    bindInstallBtn();
    suppressBootAnimation();
  firstScreenReady();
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
          ${languageSelectHtml('f-language', lang)}${genderSelectHtml('f-gender', 'm')}` : ''}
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
  suppressBootAnimation();
  firstScreenReady();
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
      body: register ? { name, username, password, inviteCode, language: chosenLang, gender: document.getElementById('f-gender')?.value || 'm' } : { username, password, language: lang },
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
let pushSyncPromise = null;
/* Si cet appareil est déjà abonné aux notifications (autorisation accordée)
   mais sous un autre compte (ex. Papa a activé, puis Ella se connecte sur
   le même téléphone), on ré-enregistre l'abonnement au compte connecté.
   Sans ça, Ella croit avoir tout autorisé mais ne reçoit rien. */
async function syncPushSubscription({ force = false } = {}) {
  if (!me || !pushSupported() || Notification.permission !== 'granted') return false;
  if (pushSyncPromise) return pushSyncPromise;
  if (!force && pushSyncedFor === me.id) return true;
  if (!force && Date.now() - pushSyncAttemptAt < 60000) return false;
  pushSyncAttemptAt = Date.now();
  const userId = me.id;
  pushSyncPromise = (async () => {
    try {
      const reg = await swReady();
      const { publicKey } = await api('/api/push/public-key', { timeoutMs: 20000 });
      await syncSubscription(reg, publicKey, { quiet: true });
      if (me?.id === userId) pushSyncedFor = userId;
      refreshDiagnostics();
      return true;
    } catch (_) {
      if (me?.id === userId) pushSyncedFor = '';
      return false;
    } finally {
      pushSyncPromise = null;
    }
  })();
  return pushSyncPromise;
}
async function loadAll() {
  try {
    /* Tous les appels en parallèle, jamais en série : en série, le
       splash blanc restait affiché le temps de 8 allers-retours. */
    const [meData, u, tasksData, shoppingData, examsData, gradesData,
      timetablesData, contactsData, locationsData] = await Promise.all([
      api('/api/me'),
      api('/api/users', { timeoutMs: 15000 }),
      api('/api/tasks'),
      api('/api/shopping'),
      api('/api/exams'),
      api('/api/grades').catch(() => ({ grades: [] })),
      api('/api/timetables').catch(() => ({ timetables: [] })),
      api('/api/school-contacts').catch(() => ({ contacts: [] })),
      api('/api/locations').catch(() => ({ locations: [] })),
    ]);
    if (meData.token) { token = meData.token; localStorage.setItem('famille-token', token); }
    me = meData.user;
    applyVisualSettings(me.visual);
    setLang(me.language || 'fr');
    users = sortFamily(u.users); inviteCode = u.inviteCode;
    tasks = tasksData.tasks;
    shopping = shoppingData.items || [];
    exams = examsData.exams || [];
    grades = gradesData.grades || [];
    timetables = timetablesData.timetables || [];
    schoolContacts = contactsData.contacts || [];
    locations = locationsData.locations || [];
    loadAll.retriedWithoutToken = false;
    saveSnapshot();
    /* Si l'état en cache est déjà à l'écran et que la personne a
       commencé à toucher/écrire, ne pas re-rendre sous ses doigts :
       les données fraîches apparaîtront à la prochaine navigation. */
    if (!snapshotShown || !userInteracted) render();
    snapshotShown = false;
    syncPushSubscription();
  } catch (err) {
    /* Pendant un redéploiement Render, l'API peut répondre 502/503 ou
       être injoignable quelques secondes : surtout ne pas effacer la
       session (cause des déconnexions iPhone après chaque push).
       On ne déconnecte que sur un vrai 401, sinon on réessaie. */
    if (err.status === 401 && token && !loadAll.retriedWithoutToken) {
      // Token local périmé mais cookie peut-être valide : un essai
      // sans token avant de déconnecter l'enfant.
      loadAll.retriedWithoutToken = true; token = ''; localStorage.removeItem('famille-token');
      setTimeout(loadAll, 300);
    } else if (err.status === 401) { loadAll.retriedWithoutToken = false; token = ''; localStorage.removeItem('famille-token'); clearSnapshot(); snapshotShown = false; me = null; applyVisualSettings(VISUAL_DEFAULTS); renderAuth(); }
    else setTimeout(loadAll, 4000);
  }
}
/* Langue réellement écrite, pas celle de l'interface (יונתן 23:42) :
   écrire en français en interface hébreu doit traduire vers l'hébreu,
   et inversement. */
function detectWrittenLang(text, fallback) {
  const str = String(text || '');
  const he = (str.match(/[\u0590-\u05FF]/g) || []).length;
  const latin = (str.match(/[A-Za-z\u00C0-\u00FF]/g) || []).length;
  if (!he && !latin) return fallback || lang;
  return he > latin ? 'he' : 'fr';
}
let translatingTitles = false;
async function translatePendingTitlesFromPhone() {
  if (translatingTitles || !tasks?.length) return;
  const need = tasks.filter((task) => (task.translationPending || []).includes(lang) && detectWrittenLang(task.titleOriginal || task.title, task.titleLang) !== lang);
  if (!need.length) return;
  translatingTitles = true;
  try {
    let changed = false;
    for (const task of need) {
      try {
        const q = encodeURIComponent(task.titleOriginal || task.title);
        const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${detectWrittenLang(task.titleOriginal || task.title, task.titleLang)}&tl=${lang}&dt=t&q=${q}`);
        if (!r.ok) continue;
        const g = await r.json().catch(() => null);
        let out = Array.isArray(g?.[0]) ? g[0].map((s) => s?.[0] || '').join('').trim() : '';
        /* Glossaire : récupérer un enfant = לאסוף, jamais מחלים (guérir). */
        if (lang === 'he' && /récup|chercher|ramener/i.test(task.titleOriginal || task.title)) {
          out = out.replace(/^(?:להחלים|מחלים|מחלימים|להבריא|מבריא)\s+את\s+/, 'לאסוף את ').replace(/מכדורסל/g, 'מהכדורסל');
          if (/^לאסוף את לירוי/.test(out) && /כדורסל/.test(out)) out = 'לאסוף את לירוי מהכדורסל';
        }
        /* Glossaire école : pas de mélange FR/HE (Mikra, secrétariat…). */
        if (lang === 'fr') {
          out = out.replace(/שיעורי בית/g, 'devoirs').replace(/מקרא/g, 'Mikra')
            .replace(/מזכירות/g, 'secrétariat').replace(/אישור/g, 'autorisation')
            .replace(/שבירת שורש כף היד/g, 'fracture du poignet')
            .replace(/שורש כף היד/g, 'poignet').replace(/מכבי/g, 'Maccabi')
            .replace(/מדעי המחשב|מדעי מחשב/g, 'Informatique')
            .replace(/פיזיקה/g, 'Physique')
            .replace(/כישורי שפה/g, 'Compétences de langue')
            .replace(/כישורי חיים/g, 'Compétences de vie')
            .replace(/חנ"ג|חנ״ג|חינוך גופני/g, 'Sport')
            .replace(/תיאטרון/g, 'Théâtre')
            .replace(/מפתח הלב/g, 'Miftach Halev')
            .replace(/שבילי מורשת/g, 'Patrimoine')
            .replace(/מולדת/g, 'Moledet')
            .replace(/מתמטיקה/g, 'Maths').replace(/אנגלית/g, 'Anglais')
            .replace(/היסטוריה/g, 'Histoire').replace(/גיאוגרפיה|גאוגרפיה/g, 'Géographie')
            .replace(/גיאומטריה|גאומטריה/g, 'Géométrie').replace(/מדעים/g, 'Sciences')
            .replace(/מבחן/g, 'contrôle');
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

let translatingShopping = false;
async function translatePendingShoppingFromPhone() {
  if (translatingShopping || !shopping?.length) return;
  const need = shopping.filter((i) => (i.translationPending || []).includes(lang) && detectWrittenLang(i.nameOriginal || i.name, i.nameLang) !== lang);
  if (!need.length) return;
  translatingShopping = true;
  try {
    let changed = false;
    for (const item of need) {
      try {
        const q = encodeURIComponent(item.nameOriginal || item.name);
        const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${detectWrittenLang(item.nameOriginal || item.name, item.nameLang)}&tl=${lang}&dt=t&q=${q}`);
        if (!r.ok) continue;
        const g = await r.json().catch(() => null);
        let out = Array.isArray(g?.[0]) ? g[0].map((x) => x?.[0] || '').join('').trim() : '';
        if (/milky|מילקי/i.test(item.nameOriginal || item.name)) out = lang === 'fr' ? 'Milky différentes saveurs' : 'מילקי בטעמים שונים';
        if (out && out !== (item.nameOriginal || item.name)) {
          await api('/api/shopping/' + item.id + '/translation', { method: 'POST', body: { lang, text: out } });
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) { shopping = (await api('/api/shopping')).items || []; if (tab === 'courses') render(); }
  } finally { translatingShopping = false; }
}
let translatingExams = false;
async function translatePendingExamsFromPhone() {
  if (translatingExams || !exams?.length) return;
  const need = exams.filter((e) => (e.translationPending || []).includes(lang) && detectWrittenLang(e.subjectOriginal || e.subject, e.subjectLang) !== lang);
  if (!need.length) return;
  translatingExams = true;
  try {
    let changed = false;
    for (const exam of need) {
      try {
        const q = encodeURIComponent(exam.subjectOriginal || exam.subject);
        const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${detectWrittenLang(exam.subjectOriginal || exam.subject, exam.subjectLang)}&tl=${lang}&dt=t&q=${q}`);
        if (!r.ok) continue;
        const g = await r.json().catch(() => null);
        let out = Array.isArray(g?.[0]) ? g[0].map((x) => x?.[0] || '').join('').trim() : '';
        if (out && out !== (exam.subjectOriginal || exam.subject)) {
          await api('/api/exams/' + exam.id + '/translation', { method: 'POST', body: { lang, text: out } });
          changed = true;
        }
      } catch (_) {}
    }
    if (changed) { exams = (await api('/api/exams')).exams || []; if (tab === 'controles') render(); }
  } finally { translatingExams = false; }
}
async function refresh() {
  const [u, tasksData, shoppingData, examsData, locationsData] = await Promise.all([
    api('/api/users', { timeoutMs: 15000 }),
    api('/api/tasks'),
    api('/api/shopping'),
    api('/api/exams'),
    api('/api/locations').catch(() => ({ locations: [] })),
  ]);
  users = sortFamily(u.users); inviteCode = u.inviteCode;
  tasks = tasksData.tasks;
  shopping = shoppingData.items || [];
  exams = examsData.exams || [];
  locations = locationsData.locations || [];
  me = userById(me.id) || me;
  applyVisualSettings(me.visual);
  if (me.language && me.language !== lang) setLang(me.language);
  saveSnapshot();
  translatePendingTitlesFromPhone();
  translatePendingShoppingFromPhone();
  translatePendingExamsFromPhone();
}


/* En-tête compact partout + filtre avatar (maquette validée par
   יונתן le 2026-12-27 21:09) : petit logo en haut à gauche,
   HomeFlow en petit, titre de l'écran sur la même ligne. */
/* Anniversaires dans l'agenda seulement (יונתן 2026-12-30 20:48) :
   point vert au Calendrier (semaine/mois/liste), notification à
   toute la famille, mais jamais dans la liste Tâches, ses compteurs
   ni le filtre avatar, et aucun bouton Je m'en occupe / Fait. */
function isBirthdayTask(task) {
  if (!task || task.notificationOnly !== true) return false;
  return [task.title, task.titleOriginal, task.titles?.fr, task.titles?.he]
    .some((title) => /^\s*(anniversaire de\s|יום הולדת (?:ל|של\s))/i.test(String(title || '')));
}
function displayTasks() {
  return tasks.filter((task) => !isBirthdayTask(task));
}
function birthdayTasks() {
  return tasks.filter((task) => isBirthdayTask(task));
}
function screenHeaderInfo() {
  if (tab === 'taches') {
    const shown = displayTasks();
    const todo = shown.filter((task) => !task.done).length;
    return { title: t('tasksTitle'), badge: shown.length ? t('todoCount', { n: todo }) : '' };
  }
  if (tab === 'calendrier') return { title: t('calendarTitle'), badge: '' };
  if (tab === 'controles') {
    const n = examsUpcoming7();
    return { title: t('tabExams'), badge: n ? t('examUpcomingBadge', { n }) : '' };
  }
  if (tab === 'ajouter') return { title: editingTask ? t('editTask')
    : editingExam ? t(editingExam.type === 'homework' ? 'homeworkEditTitle' : 'examEditTitle')
    : addMode === 'exam' ? t('examAddTitle') : addMode === 'homework' ? t('homeworkAddTitle') : t('newTask'), badge: '' };
  if (tab === 'courses') {
    const n = shopping.filter((i) => !i.bought).length;
    return { title: t('shoppingTitle'), badge: shopping.length ? t('shopToBuy', { n }) : '' };
  }
  if (tab === 'localisation') return { title: t('locationTitle'), badge: '', iconName: 'pin' };
  return { title: t('profileTitle'), badge: '' };
}
function isExamChildUser(u) {
  if (!u) return false;
  const names = [u.username, u.name, u.nameFr].map(normKey);
  if (names.some((n) => ['yonathan','yonatan','jonathan','deborah','papa','maman'].includes(n))) return false;
  if (['יונתן','דבורה'].includes(u.nameHe) || ['יונתן','דבורה'].includes(u.name)) return false;
  /* יונתן 2026-12-27 21:38 : לירוי aussi dans le filtre מבחנים
     et dans « Pour qui ? », jamais les parents. */
  return names.some((n) => ['yair','ella','liroy'].includes(n)) || ['יאיר','אלה','לירוי'].includes(u.nameHe) || ['יאיר','אלה','לירוי'].includes(u.name);
}
function avatarFilterHtml(kind, people, selectedId, countFor) {
  const allCount = countFor(null);
  const btn = (id, label, inner, count, color) => {
    const selected = (id || null) === (selectedId || null);
    return `<button type="button" class="avatar-filter-btn ${selected ? 'on' : ''}" data-avatar-filter="${kind}" data-filter-user="${id || ''}" aria-pressed="${selected}" aria-label="${esc(label)}" style="--filter-color:${esc(color || '#0176d3')}">
      <span class="avatar-filter-photo">${inner}${count ? `<span class="avatar-filter-count">${count}</span>` : ''}</span>
      <span class="avatar-filter-name">${esc(label)}</span></button>`;
  };
  return `<div class="avatar-filter" role="group" aria-label="${esc(t('filterLabel'))}">
    ${btn(null, t('filterAll'), familyAvatar(), allCount, '#0176d3')}
    ${people.map((u) => btn(u.id, displayName(u), avatar(u), countFor(u.id), locColor(u))).join('')}
  </div>`;
}
function avatarFilterSummaryHtml(kind, selectedId, count) {
  if (!selectedId) return '';
  const person = userById(selectedId);
  if (!person) return '';
  const key = kind === 'exams' ? 'filterShowingExams' : 'filterShowing';
  return `<div class="avatar-filter-summary"><span>${esc(t(key, { name: displayName(person), n: count }))}</span>
    <button type="button" data-avatar-filter-clear="${kind}">${esc(t('filterShowAll'))}</button></div>`;
}
function bindAvatarFilter(el, kind, rerender) {
  el.querySelectorAll(`[data-avatar-filter="${kind}"]`).forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.filterUser || null;
    if (kind === 'tasks') taskFilterUserId = (taskFilterUserId === id) ? null : id;
    else examFilterUserId = (examFilterUserId === id) ? null : id;
    rerender();
  }));
  el.querySelectorAll(`[data-avatar-filter-clear="${kind}"]`).forEach((b) => b.addEventListener('click', () => {
    if (kind === 'tasks') taskFilterUserId = null; else examFilterUserId = null;
    rerender();
  }));
}


/* Écran de réponse « récupérer לירוי » (tap notification, surtout
   iPhone où Apple ne donne pas de boutons web push) : deux gros
   boutons, même logique serveur que les boutons Android. */
let pickupPromptId = new URLSearchParams(location.search).get('pickup');
function pickupOverlayHtml() {
  if (!pickupPromptId || !me) return '';
  const task = tasks.find((x) => x.id === pickupPromptId);
  if (!task) return '';
  const dueAt = task.dueAt;
  const claimer = (task.claim && task.claim.occurrenceDueAt === dueAt)
    ? userById(task.claim.userId) : null;
  const q = lang === 'he'
    ? (genderOf(me) === 'f' ? t('pickupQuestionF') : t('pickupQuestionM'))
    : t('pickupQuestion');
  const yes = lang === 'he' ? (genderOf(me) === 'f' ? t('pickupYesF') : t('pickupYesM')) : t('pickupYes');
  const no = lang === 'he' ? (genderOf(me) === 'f' ? t('pickupNoF') : t('pickupNoM')) : t('pickupNo');
  const body = claimer
    ? `<p class="pickup-claimed">${esc(claimer.id === me.id ? claimYouText() : claimedByText(claimer))}</p>`
    : `<div class="pickup-actions">
        <button type="button" class="pickup-yes" data-pickup-answer="yes">${esc(yes)}</button>
        <button type="button" class="pickup-no" data-pickup-answer="no">${esc(no)}</button>
      </div>`;
  return `<div class="pickup-overlay" role="dialog" aria-modal="true" aria-label="${esc(q)}">
    <div class="pickup-card">
      <button type="button" class="pickup-close" data-pickup-close aria-label="${esc(t('pickupClose'))}">✕</button>
      <h3>${esc(q)}</h3>
      <p class="pickup-task">${esc(task.title)} · ${esc(dayLabel(task.dueAt))}</p>
      ${body}
    </div>
  </div>`;
}
function bindPickupOverlay() {
  const close = () => {
    pickupPromptId = null;
    history.replaceState(null, '', location.pathname);
    render();
  };
  document.querySelector('[data-pickup-close]')?.addEventListener('click', close);
  document.querySelectorAll('[data-pickup-answer]').forEach((b) => b.addEventListener('click', async () => {
    const task = tasks.find((x) => x.id === pickupPromptId);
    if (!task) return close();
    setBusy(b, true);
    try {
      const data = await api('/api/tasks/' + task.id + '/pickup-answer', {
        method: 'POST',
        body: { answer: b.dataset.pickupAnswer, occurrenceDueAt: task.dueAt },
      });
      pickupPromptId = null;
      history.replaceState(null, '', location.pathname);
      await refresh();
      setMsg('ok', data.message || '');
      render();
    } catch (err) {
      setMsg('err', err.message);
      pickupPromptId = null;
      history.replaceState(null, '', location.pathname);
      await refresh().catch(() => {});
      render();
    }
  }));
}

/* ---------------- Rendu principal ---------------- */
function render() {
  if (!me) return renderAuth();
  /* Onglet Paramètres pour tout le monde (modèle mental de יונתן) :
     admins = hub complet (membres, photos, rôles, ajout/suppression,
     diagnostics, code famille + réglages perso) ; Ella/Yair non-admins
     = leurs réglages perso seulement (photo, langue, notifications). */
  if (tab === 'famille') tab = 'profil';
  const head = screenHeaderInfo();
  $app.innerHTML = `
    <header class="top compact screen-${tab}">
      <button type="button" class="brand" data-brand-home aria-label="HomeFlow">
        <img class="brand-mark" src="/icons/icon-192.png?v=9" alt="">
        <span class="brand-name">${t('appName')}</span>
      </button>
      <h2 class="screen-title">${head.iconName ? icon(head.iconName) : ''}<span>${esc(head.title)}</span>${head.badge ? `<span class="badge">${esc(head.badge)}</span>` : ''}</h2>
    </header>
    ${msgHtml()}
    <main id="tab-content" class="screen-${tab}"></main>
    <nav class="tabs"><div class="inner">
      <button data-tab="taches" class="${tab === 'taches' ? 'on' : ''}"><span class="ico">${icon('tasks')}</span>${t('tabTasks')}</button>
      <button data-tab="calendrier" class="${tab === 'calendrier' ? 'on' : ''}"><span class="ico">${icon('cal')}</span>${t('tabCalendar')}</button>
      <button data-tab="controles" class="${tab === 'controles' ? 'on' : ''}"><span class="ico">${icon('book')}${examsUpcoming7() ? `<span class="tab-badge">${examsUpcoming7()}</span>` : ''}</span>${t('tabExams')}</button>
      <button data-tab="ajouter" class="${tab === 'ajouter' ? 'on' : ''}"><span class="ico">${icon('plus')}</span>${t('tabAdd')}</button>
      <button data-tab="courses" class="${tab === 'courses' ? 'on' : ''}"><span class="ico">${icon('cart')}${shopping.some((i) => !i.bought) ? `<span class="tab-badge">${shopping.filter((i) => !i.bought).length}</span>` : ''}</span>${t('tabShopping')}</button>
      <button data-tab="localisation" class="${tab === 'localisation' ? 'on' : ''}"><span class="ico">${icon('pin')}${locations.some((l) => l.pendingRequest && l.userId === me.id) ? '<span class="tab-badge">1</span>' : ''}</span>${t('tabLocation')}</button>
      <button data-tab="profil" class="${tab === 'profil' ? 'on' : ''}"><span class="ico">${icon('bell')}</span>${t('tabProfile')}</button>
    </div></nav>`;
  document.querySelectorAll('nav.tabs button').forEach((b) =>
    b.addEventListener('click', async () => { tab = b.dataset.tab; if (tab !== 'ajouter') { editingTask = null; editingExam = null; } else if (!editingTask && !editingExam) addMode = 'task';
      /* Agenda toujours comme la première photo de יונתן
         (2026-12-30) : à chaque entrée, vue Semaine, semaine
         actuelle, aujourd'hui choisi. Mois/Liste restent
         accessibles pendant la visite. */
      if (tab === 'calendrier') { calView = 'week'; calWeekOffset = 0; calWeekSelectedDay = null; calSelected = null; }
      setMsg(null); render(); window.scrollTo(0, 0);
      if (tab === 'courses') { try { shopping = (await api('/api/shopping')).items || []; render(); translatePendingShoppingFromPhone(); } catch (_) {} }
      if (tab === 'controles') { try { exams = (await api('/api/exams')).exams || []; grades = (await api('/api/grades').catch(() => ({ grades: [] }))).grades || []; timetables = (await api('/api/timetables').catch(() => ({ timetables: [] }))).timetables || []; schoolContacts = (await api('/api/school-contacts').catch(() => ({ contacts: [] }))).contacts || []; render(); translatePendingExamsFromPhone(); } catch (_) {} }
      if (tab === 'localisation') { try { locations = (await api('/api/locations')).locations || []; render(); } catch (_) {} } }));
  document.querySelector('[data-brand-home]')?.addEventListener('click', () => {
    taskFilterUserId = null; examFilterUserId = null; setMsg(null); render(); window.scrollTo(0, 0);
  });
  if (tab === 'taches') renderTasks();
  else if (tab === 'calendrier') renderCalendar();
  else if (tab === 'ajouter') renderAdd();
  else if (tab === 'courses') renderShopping();
  else if (tab === 'controles') renderExams();
  else if (tab === 'localisation') renderLocation();
  else if (tab === 'profil' && isAdmin()) renderFamily();
  else renderProfile();
  const pickupHtml = pickupOverlayHtml();
  if (pickupHtml) { $app.insertAdjacentHTML('beforeend', pickupHtml); bindPickupOverlay(); }
  suppressBootAnimation();
  firstScreenReady();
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
  m30: 'reminderM30', heure: 'reminderHeure', h3: 'reminderH3', d2: 'reminderD2', veille: 'reminderVeille', matin: 'reminderMatin',
};
const reminderLabel = (kind) => t(REMINDER_LABEL_KEYS[kind] || 'reminderExact');
function recurrenceLabel(task) {
  const rec = task.recurrence;
  if (!rec) return '';
  if (rec.type === 'daily') return t('recurDaily');
  if (rec.type === 'monthly') return t('recurMonthly', { day: rec.day });
  if (rec.type === 'yearly') return t('recurYearly', { day: rec.day, month: rec.month });
  if (rec.type === 'weekly') {
    const names = (STR[lang].weekdaysLong || STR.fr.weekdaysLong);
    /* Ordre lundi → dimanche pour l'affichage. */
    const ordered = [...(rec.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return t('recurWeekly', { days: ordered.map((d) => names[d]).join(lang === 'he' ? ' ו' : ' et ') });
  }
  return '';
}

/* Adresse / lieu optionnel (maquette validée par יונתן le
   2027-01-01) : petite icône dans le coin, Waze pour Yonathan et
   Deborah, Moovit pour Yair, Ella et לירוי. Aucune adresse = rien. */
function taskLocation(task) {
  const raw = task?.location;
  if (!raw) return null;
  const loc = typeof raw === 'string' ? { address: raw } : raw;
  const name = String(loc.name || loc.placeName || loc.place || '').trim();
  const address = String(loc.address || '').trim();
  const lat = Number(loc.lat ?? loc.latitude);
  const lng = Number(loc.lng ?? loc.lon ?? loc.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  if (!name && !address && !hasCoords) return null;
  return { name, address, lat: hasCoords ? lat : null, lng: hasCoords ? lng : null };
}
function taskLocationText(task) {
  const loc = taskLocation(task);
  if (!loc) return '';
  return [loc.name, loc.address].filter(Boolean).join(' · ');
}
function taskNavHtml(task) {
  const loc = taskLocation(task);
  if (!loc) return '';
  const destName = loc.name || loc.address;
  const query = [loc.name, loc.address].filter(Boolean).join(' ');
  if (isLocationParentUser(me)) {
    const url = loc.lat !== null
      ? `https://waze.com/ul?ll=${loc.lat}%2C${loc.lng}&navigate=yes&utm_source=homeflow`
      : `https://waze.com/ul?q=${encodeURIComponent(query)}&navigate=yes&utm_source=homeflow`;
    return `<a class="task-nav-icon waze" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(t('locWaze'))} — ${esc(query)}" title="${esc(t('locWaze'))}">${icon('waze')}</a>`;
  }
  const url = loc.lat !== null
    ? `moovit://directions?dest_lat=${loc.lat}&dest_lon=${loc.lng}&dest_name=${encodeURIComponent(destName)}&auto_run=true&partner_id=HomeFlow`
    : `moovit://directions?dest_name=${encodeURIComponent(query)}&auto_run=true&partner_id=HomeFlow`;
  return `<a class="task-nav-icon moovit" href="${esc(url)}" aria-label="${esc(t('locMoovit'))} — ${esc(query)}" title="${esc(t('locMoovit'))}">${icon('moovit')}</a>`;
}
function recurrenceBadge(task) {
  return task.recurrence ? `<span class="recur-badge" title="${esc(t('recurringBadge'))}" aria-label="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : '';
}
function taskCardHtml(task, occurrenceDueAt) {
  const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
  const names = assignees.map((u) => displayName(u)).join(', ');
  const dueAt = occurrenceDueAt || task.dueAt;
  const overdue = !task.done && dueAt < Date.now() && dueAt === task.dueAt;
  const reminderKinds = task.reminderSpecs?.length ? task.reminderSpecs : [...new Set((task.reminders || []).map((r) => r.kind))];
  const reminders = reminderKinds.map(reminderLabel).join(' · ');
  const recur = recurrenceLabel(task);
  /* יונתן 2026-12-27 17:10 : Ella a pris « récupérer לירוי » AUJOURD'HUI,
     l'occurrence de demain ne doit pas apparaître prise. Le claim ne
     vaut que pour SON occurrence (occurrenceDueAt), jamais les suivantes
     affichées au calendrier. Boutons Fait/Je m'en occupe seulement sur
     l'occurrence courante, pas sur une occurrence future. */
  const isCurrentOccurrence = dueAt === task.dueAt;
  const notificationOnly = task.notificationOnly === true;
  const claim = (!notificationOnly && task.claim && task.claim.occurrenceDueAt === dueAt) ? task.claim : null;
  const claimer = claim ? userById(claim.userId) : null;
  const multi = task.assigneeIds.length > 1;
  const canDone = !notificationOnly && isCurrentOccurrence && (isAdmin() || task.assigneeIds.includes(me.id) || (claim && claim.userId === me.id));
  const canClaim = !notificationOnly && multi && !task.done && isCurrentOccurrence;
  /* יונתן 2026-12-27 18:29-18:32 : sur une tâche à plusieurs, un
     seul bouton, « אני מטפל/ת בזה », pas de « בוצע » séparé : avant
     l'heure il réserve, à/après l'heure il vaut aussi « fait » et
     la tâche passe en faites / à l'occurrence suivante. « בוצע »
     caché sur toutes les tâches à plusieurs non terminées. Tâche à
     une seule personne : « בוצע » toujours là, comme avant. Une
     tâche déjà faite garde « לא בוצע » pour la rouvrir. */
  const showDone = canDone && !(multi && !task.done);
  const canRelease = canClaim && claimer && (claimer.id === me.id || isAdmin());
  const canAssign = canClaim && isAdmin();
  /* יונתן 2026-12-27 21:36 : « Assigner à… » doit aussi proposer
     Deborah et Moi, même si la tâche récurrente n'est destinée qu'à
     Yair et Ella, pour que les parents puissent dire Je m'en occupe.
     Ordre famille : Moi/Yonathan, Deborah, puis les destinataires.
     displayName donne Moi/אני à soi, Deborah/דבורה à l'autre parent,
     Papa/Maman ou אבא/אמא si un enfant regarde. */
  const assignable = sortFamily(users.filter((u) =>
    task.assigneeIds.includes(u.id) || isLocationParentUser(u)));
  const canEdit = isAdmin() || task.createdBy === me.id;
  const canDelete = isAdmin();
  const hasSecondary = canEdit || canDelete;
  const claimWide = canClaim && !showDone && !canAssign && !hasSecondary;
  /* Moitié-moitié demandé par יונתן : Je m'en occupe | Assigner à…
     ou Modifier+Supprimer, sans trou dans la grille maintenant que
     « בוצע » est caché sur les tâches à plusieurs. */
  const secondaryWide = canClaim && hasSecondary && (showDone || canAssign);
  const primaryWide = !canClaim && !hasSecondary && !canAssign;
  const navHtml = taskNavHtml(task);
  return `<div class="card task ${task.done ? 'done' : ''} ${overdue ? 'overdue' : ''}${navHtml ? ' has-task-nav' : ''}${task.recurrence ? ' has-recur' : ''}">${(navHtml || task.recurrence) ? `<span class="task-corner">${navHtml}${recurrenceBadge(task)}</span>` : ''}
    <div class="task-main">
      <div class="title" dir="auto">${bidiText(task.title)}</div>
      <div class="task-meta">
        <span class="pill"><span class="avatar-stack">${assignees.map((u) => avatar(u, true)).join('')}</span>${esc(names)}</span>
        <span class="pill ${overdue ? 'overdue' : 'when'}">${icon('cal')}${esc(recur && dueAt === task.dueAt ? t('nextOccurrence', { when: dayLabel(dueAt) }) : dayLabel(dueAt))}${overdue ? ' · ' + esc(t('overdue')) : ''}</span>
        ${recur ? `<span class="pill recur">${esc(recur)}</span>` : ''}
        ${reminders ? `<span class="pill">${icon('bell')}${esc(reminders)}</span>` : ''}
        ${multi && claimer ? `<span class="pill claim-pill">${avatar(claimer, true)}${esc(claimer.id === me.id ? claimYouText() : claimedByText(claimer))}</span>` : ''}
        ${task.done && task.doneBy ? `<span class="pill">${icon('check')}${esc(t('doneBy', { name: displayName(userById(task.doneBy)) }))}</span>` : ''}
      </div>
    </div>
    <div class="task-actions task-card-actions">
      ${showDone ? `<button class="action-btn done-btn${primaryWide ? ' action-wide' : ''}" data-done="${task.id}">${task.done ? '' : icon('check')}${esc(task.done ? t('notDoneBtn') : t('doneBtn'))}</button>` : ''}
      ${canClaim && !claimer ? `<button class="action-btn claim-btn${claimWide ? ' action-wide' : ''}" data-claim="${task.id}">🙋 ${esc(claimBtnText())}</button>` : ''}
      ${canClaim && claimer && claimer.id === me.id ? `<button class="action-btn claim-btn on${claimWide ? ' action-wide' : ''}" data-claim="${task.id}">✓ ${esc(claimBtnText())}</button>` : ''}
      ${canClaim && claimer && claimer.id !== me.id ? `<button class="action-btn claim-btn muted${claimWide ? ' action-wide' : ''}" disabled>${avatar(claimer, true)}${esc(claimedByText(claimer))}</button>` : ''}
      ${canAssign ? `<select class="claim-assign" data-claim-assign="${task.id}" aria-label="${esc(t('claimAssign'))}">
        <option value="">${esc(t('claimAssign'))}</option>
        <option value="none">${esc(t('claimNobody'))}</option>
        ${assignable.map((u) => `<option value="${u.id}" ${claimer && claimer.id === u.id ? 'selected' : ''}>${esc(displayName(u))}</option>`).join('')}
      </select>` : ''}
      ${hasSecondary ? `<div class="task-actions-secondary${secondaryWide ? ' action-wide' : ''}">
        ${canEdit ? `<button class="action-btn" data-edit="${task.id}">${icon('pencil')}${esc(t('edit'))}</button>` : ''}
        ${canDelete ? `<button class="action-btn danger" data-delete="${task.id}">${icon('trash')}${esc(t('delete'))}</button>` : ''}
      </div>` : ''}
      ${canRelease ? `<button class="action-btn action-wide" data-claim-release="${task.id}">${esc(claimReleaseText())}</button>` : ''}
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
    try {
      const data = await api('/api/tasks/' + b.dataset.claim, { method: 'PATCH', body: { claim: true } });
      await refresh();
      if (data.completedOccurrenceDueAt && data.nextDueAt) setMsg('ok', t('taskDoneNext', { when: dayLabel(data.nextDueAt) }));
      render();
    }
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
    editingExam = null; addMode = 'task'; tab = 'ajouter'; setMsg(null); render(); window.scrollTo(0, 0);
  }));
  el.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
    const task = tasks.find((x) => x.id === b.dataset.delete);
    if (!confirm(t(task?.recurrence ? 'confirmDeleteSeries' : 'confirmDeleteTask'))) return;
    b.disabled = true;
    try { await api('/api/tasks/' + b.dataset.delete, { method: 'DELETE' }); await refresh(); setMsg('ok', t('taskDeleted')); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
}
let taskPastOpen = false;
function taskSections(list, now = Date.now()) {
  const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
  const startTomorrow = startToday.getTime() + 86400000;
  const startLater = startTomorrow + 86400000;
  const sections = { overdue: [], today: [], tomorrow: [], later: [], pastDone: [] };
  for (const task of list) {
    if (task.done) sections.pastDone.push(task);
    else if (task.dueAt < now) sections.overdue.push(task);
    else if (task.dueAt < startTomorrow) sections.today.push(task);
    else if (task.dueAt < startLater) sections.tomorrow.push(task);
    else sections.later.push(task);
  }
  for (const key of ['overdue', 'today', 'tomorrow', 'later']) sections[key].sort((a, b) => a.dueAt - b.dueAt);
  sections.pastDone.sort((a, b) => b.dueAt - a.dueAt);
  return sections;
}
function taskSectionHtml(key, label, list) {
  if (!list.length) return '';
  return `<h3 class="task-section-head ${key === 'overdue' ? 'overdue' : ''}">${esc(label)}<span class="badge ${key === 'overdue' ? 'danger' : ''}">${list.length}</span></h3>`
    + list.map((task) => taskCardHtml(task)).join('');
}
function renderTasks() {
  const el = document.getElementById('tab-content');
  /* Filtre avatar : admins seulement (Yonathan/Deborah voient tout).
     Les enfants ne voient que leurs affaires, aucun filtre chez eux. */
  if (!isAdmin()) taskFilterUserId = null;
  if (taskFilterUserId && !userById(taskFilterUserId)) taskFilterUserId = null;
  /* Un parent assigné via « Assigner à… » n'est pas forcément
     destinataire : le filtre avatar doit quand même retrouver la
     tâche sous Moi/Deborah tant qu'il s'en occupe. */
  const taskMatchesPerson = (task, id) => {
    const claimDueAt = task.claim?.occurrenceDueAt;
    return task.assigneeIds.includes(id)
      || (task.claim && task.claim.userId === id && claimDueAt === task.dueAt);
  };
  const shown = displayTasks();
  const visible = taskFilterUserId ? shown.filter((task) => taskMatchesPerson(task, taskFilterUserId)) : shown;
  const todo = visible.filter((task) => !task.done).length;
  const sec = taskSections(visible);
  const taskCountFor = (id) => shown.filter((task) => !task.done && (!id || taskMatchesPerson(task, id))).length;
  el.innerHTML = `
    ${isAdmin() ? avatarFilterHtml('tasks', [me, ...sortFamily(users).filter((u) => u.id !== me.id)].filter(Boolean), taskFilterUserId, taskCountFor) : ''}
    ${isAdmin() ? avatarFilterSummaryHtml('tasks', taskFilterUserId, todo) : ''}
    ${visible.length === 0 || todo === 0 ? `<div class="empty">${emptyArt}<span class="empty-title">${t('emptyTitle')}</span></div>` : ''}
    ${taskSectionHtml('overdue', t('overdue'), sec.overdue)}
    ${taskSectionHtml('today', t('today'), sec.today)}
    ${taskSectionHtml('tomorrow', t('tomorrow'), sec.tomorrow)}
    ${taskSectionHtml('later', t('secLater'), sec.later)}
    ${sec.pastDone.length ? `
      <button type="button" class="task-past-toggle" data-past-toggle aria-expanded="${taskPastOpen}">
        <span>${esc(t('secPastDone'))} (${sec.pastDone.length})</span>
        <span class="task-past-chevron ${taskPastOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
      </button>
      ${taskPastOpen ? sec.pastDone.map((task) => taskCardHtml(task)).join('') : ''}` : ''}`;
  bindAvatarFilter(el, 'tasks', renderTasks);
  const toggle = el.querySelector('[data-past-toggle]');
  if (toggle) toggle.addEventListener('click', () => { taskPastOpen = !taskPastOpen; renderTasks(); });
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
function occurrencesInRange(task, rangeStart, days) {
  const out = [];
  const due = new Date(task.dueAt);
  const rec = task.recurrence;
  for (let i = 0; i < days; i++) {
    const day = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate() + i,
      due.getHours(), due.getMinutes(), 0, 0);
    let match = false;
    if (!rec) match = day.getFullYear() === due.getFullYear() && day.getMonth() === due.getMonth() && day.getDate() === due.getDate();
    else if (rec.type === 'daily') match = true;
    else if (rec.type === 'weekly') match = (rec.days || []).includes(day.getDay());
    else if (rec.type === 'monthly') {
      const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
      match = day.getDate() === Math.min(rec.day, last);
    }
    else if (rec.type === 'yearly') {
      const last = new Date(day.getFullYear(), rec.month, 0).getDate();
      match = day.getMonth() === rec.month - 1 && day.getDate() === Math.min(rec.day, last);
    }
    if (match) out.push(day.getTime());
  }
  return out;
}
function occurrencesInWeek(task, weekStart) { return occurrencesInRange(task, weekStart, 7); }
function calItemsForDay(day) {
  const items = [];
  for (const task of displayTasks()) {
    for (const occ of occurrencesInRange(task, day, 1)) items.push({ task, occ });
  }
  return items.sort((a, b) => a.occ - b.occ);
}
function calBirthdayItemsForDay(day) {
  const items = [];
  for (const task of birthdayTasks()) {
    for (const occ of occurrencesInRange(task, day, 1)) items.push({ task, occ });
  }
  return items.sort((a, b) => a.occ - b.occ);
}
/* Proposition 2 validée 2026-12-26, anniversaires verts ajoutés
   2026-12-30, courses retirées de l'agenda le même jour (inutiles
   là, יונתן) : points bleu tâche / orange contrôle / vert
   anniversaire, tous exactement même taille, jour choisi
   = seulement l'essentiel en dessous. L'onglet Courses ne change pas. */
function calExamsForDay(day) {
  return exams.filter((e) => { const d = new Date(e.dueAt);
    return d.getFullYear() === day.getFullYear() && d.getMonth() === day.getMonth() && d.getDate() === day.getDate(); })
    .sort((a, b) => a.dueAt - b.dueAt);
}
function calDotsHtml(day) {
  const dots = [];
  if (calItemsForDay(day).length) dots.push('<span class="cal-dot task" title="' + esc(t('calLegendTask')) + '"></span>');
  if (calExamsForDay(day).length) dots.push('<span class="cal-dot exam" title="' + esc(t('calLegendExam')) + '"></span>');
  if (calBirthdayItemsForDay(day).length) dots.push('<span class="cal-dot birthday" title="' + esc(t('calLegendBirthday')) + '"></span>');
  return dots.length ? `<span class="cal-dots">${dots.join('')}</span>` : '<span class="cal-dots cal-dots-none"></span>';
}
function calLegendHtml() {
  return `<div class="cal-legend">
    <span><span class="cal-dot task"></span>${esc(t('calLegendTask'))}</span>
    <span><span class="cal-dot exam"></span>${esc(t('calLegendExam'))}</span>
    <span><span class="cal-dot birthday"></span>${esc(t('calLegendBirthday'))}</span>
  </div>`;
}
function calEssentialHtml(day, fmtDay, todayStr) {
  const items = calItemsForDay(day);
  const dayExams = calExamsForDay(day);
  const dayBirthdays = calBirthdayItemsForDay(day);
  const dayName = (STR[lang].weekdaysLong || STR.fr.weekdaysLong)[day.getDay()];
  const rows = [];
  for (const { task, occ } of items) {
    const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
    const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    rows.push(`<div class="cal-essential-row ${task.done && occ === task.dueAt ? 'done' : ''}">
      <button type="button" class="cal-row-open" data-cal-task="${task.id}" data-cal-occ="${occ}">
      <span class="cal-dot task big"></span><span class="cal-time">${esc(time)}</span>
      <span class="cal-essential-title" dir="auto">${assignees.length ? esc(assignees.map((u) => displayName(u)).join(', ')) + ' · ' : ''}${bidiText(task.title)}</span>
      ${task.recurrence ? `<span class="recur-badge cal" title="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : ''}
      </button>${taskNavHtml(task)}
    </div>`);
  }
  for (const exam of dayExams) {
    const child = userById(exam.childId);
    rows.push(`<div class="cal-essential-row ${exam.done ? 'done' : ''}">
      <span class="cal-dot exam big"></span><span class="cal-time">${esc(exam.time || '')}</span>
      <span class="cal-essential-title" dir="auto">${child ? esc(displayName(child)) + ' · ' : ''}${esc(exam.type === 'homework' ? t('examTypeHomework') : t('examTypeExam'))} · ${bidiText(exam.subject)}</span>
    </div>`);
  }
  for (const { task, occ } of dayBirthdays) {
    const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    rows.push(`<div class="cal-essential-row birthday">
      <span class="cal-dot birthday big"></span><span class="cal-time">${esc(time)}</span>
      <span class="cal-essential-title" dir="auto">🎂 ${bidiText(task.title)}</span>
    </div>`);
  }
  return `<h3 class="cal-essential-head">${esc(dayName)} ${day.getDate()}<span class="cal-date">${esc(fmtDay(day))}</span>
    ${day.toDateString() === todayStr ? `<span class="badge">${esc(t('today'))}</span>` : ''}</h3>
    ${rows.length ? rows.join('') : `<p class="cal-empty">${esc(t('calEmptyDay'))}</p>`}`;
}

/* Proposition A validée 2026-12-26 23:03 : semaine d'abord.
   7 jours en gros en haut (dimanche → samedi, RTL en hébreu),
   jour choisi en bleu, timeline du jour (heure, tâche, enfant,
   barre de couleur), bandeau orange si contrôle/devoir demain. */
function calBarColor(u) {
  const c = String(u?.color || '');
  return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : '#0176d3';
}
function calExamTomorrowBannerHtml() {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const list = calExamsForDay(tomorrow).filter((e) => !e.done);
  if (!list.length) return '';
  return list.map((exam) => {
    const child = userById(exam.childId);
    const label = exam.type === 'homework' ? t('calHomeworkTomorrow') : t('calExamTomorrow');
    return `<div class="cal-exam-banner" role="alert">
      <span class="cal-exam-banner-ico" aria-hidden="true">${icon('book')}</span>
      <span class="cal-exam-banner-text"><strong>${esc(label)}</strong>
      <span dir="auto">${child ? esc(displayName(child)) + ' · ' : ''}${bidiText(exam.subject)}${exam.time ? ' · ' + esc(exam.time) : ''}</span></span>
    </div>`;
  }).join('');
}
function calTimelineHtml(day, fmtDay, todayStr) {
  const entries = [];
  for (const { task, occ } of calItemsForDay(day)) {
    entries.push({ kind: 'task', task, occ, sort: occ });
  }
  for (const exam of calExamsForDay(day)) {
    let sort = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59).getTime();
    if (exam.time && /^\d{1,2}:\d{2}$/.test(exam.time)) {
      const [h, m] = exam.time.split(':').map(Number);
      sort = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime();
    }
    entries.push({ kind: 'exam', exam, occ: sort, sort });
  }
  for (const { task, occ } of calBirthdayItemsForDay(day)) {
    entries.push({ kind: 'birthday', task, occ, sort: occ });
  }
  entries.sort((a, b) => a.sort - b.sort);
  const dayName = (STR[lang].weekdaysLong || STR.fr.weekdaysLong)[day.getDay()];
  const rows = entries.map((entry) => {
    if (entry.kind === 'exam') {
      const exam = entry.exam;
      const child = userById(exam.childId);
      return `<div class="cal-timeline-row exam ${exam.done ? 'done' : ''}" style="--bar:#f59e0b">
        <span class="cal-timeline-time">${esc(exam.time || '—')}</span>
        <span class="cal-timeline-bar" aria-hidden="true"></span>
        <span class="cal-timeline-main">
          <span class="cal-timeline-title" dir="auto">${esc(exam.type === 'homework' ? t('examTypeHomework') : t('examTypeExam'))} · ${bidiText(exam.subject)}</span>
          <span class="cal-timeline-who">${child ? avatar(child, true) + esc(displayName(child)) : ''}</span>
        </span>
      </div>`;
    }
    if (entry.kind === 'birthday') {
      const { task, occ } = entry;
      const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
      return `<div class="cal-timeline-row birthday" style="--bar:#00a651">
        <span class="cal-timeline-time">${esc(time)}</span>
        <span class="cal-timeline-bar" aria-hidden="true"></span>
        <span class="cal-timeline-main">
          <span class="cal-timeline-title" dir="auto">🎂 ${bidiText(task.title)}</span>
        </span>
        ${task.recurrence ? `<span class="recur-badge cal" title="${esc(t('recurringBadge'))}" aria-label="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : ''}
      </div>`;
    }
    const { task, occ } = entry;
    const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
    const claimer = (task.claim && task.claim.occurrenceDueAt === occ) ? userById(task.claim.userId) : null;
    const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    const bar = assignees.length === 1 ? calBarColor(assignees[0]) : '#0176d3';
    return `<div class="cal-timeline-row ${task.done && occ === task.dueAt ? 'done' : ''}" style="--bar:${bar}">
      <button type="button" class="cal-row-open" data-cal-task="${task.id}" data-cal-occ="${occ}">
      <span class="cal-timeline-time">${esc(time)}</span>
      <span class="cal-timeline-bar" aria-hidden="true"></span>
      <span class="cal-timeline-main">
        <span class="cal-timeline-title" dir="auto">${bidiText(task.title)}</span>
        <span class="cal-timeline-who"><span class="avatar-stack">${assignees.map((u) => avatar(u, true)).join('')}</span>${esc(assignees.map((u) => displayName(u)).join(', '))}${claimer && task.assigneeIds.length > 1 ? ' · 🙋 ' + esc(displayName(claimer)) : ''}</span>
      </span>
      ${task.recurrence ? `<span class="recur-badge cal" title="${esc(t('recurringBadge'))}" aria-label="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : ''}
      </button>${taskNavHtml(task)}
    </div>`;
  });
  return `<h3 class="cal-essential-head">${esc(dayName)} ${day.getDate()}<span class="cal-date">${esc(fmtDay(day))}</span>
    ${day.toDateString() === todayStr ? `<span class="badge">${esc(t('today'))}</span>` : ''}</h3>
    ${rows.length ? `<div class="cal-timeline">${rows.join('')}</div>` : `<p class="cal-empty">${esc(t('calEmptyDay'))}</p>`}`;
}
function calWeekStripHtml(start, selectedDay, todayStr) {
  const short = STR[lang].weekdaysShort || STR.fr.weekdaysShort;
  return `<div class="card cal-week-strip" role="group" aria-label="${esc(t('calViewWeek'))}">
    ${[0,1,2,3,4,5,6].map((i) => {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const sel = day.toDateString() === selectedDay.toDateString();
      return `<button type="button" class="cal-week-day ${day.toDateString() === todayStr ? 'today' : ''} ${sel ? 'sel' : ''}" data-cal-week-day="${day.getTime()}" aria-pressed="${sel}">
        <span class="cal-week-day-name">${esc(short[day.getDay()])}</span>
        <span class="cal-week-day-num">${day.getDate()}</span>
        ${calDotsHtml(day)}
      </button>`;
    }).join('')}
  </div>`;
}
function calDayCardHtml(day, items, fmtDay, todayStr) {
  const dayName = (STR[lang].weekdaysLong || STR.fr.weekdaysLong)[day.getDay()];
  return `<div class="card cal-day ${day.toDateString() === todayStr ? 'today' : ''}">
    <div class="cal-day-head"><span>${esc(dayName)}</span><span class="cal-date">${esc(fmtDay(day))}</span>
    ${day.toDateString() === todayStr ? `<span class="badge">${esc(t('today'))}</span>` : ''}</div>
    ${items.length === 0 ? `<p class="cal-empty">${esc(t('calEmptyDay'))}</p>` : items.map(({ task, occ }) => {
      if (isBirthdayTask(task)) {
        const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
        return `<div class="cal-item birthday">
          <span class="cal-dot birthday big"></span>
          <span class="cal-time">${esc(time)}</span>
          <span class="cal-item-main"><span class="cal-item-title" dir="auto">🎂 ${bidiText(task.title)}</span></span>
          ${task.recurrence ? `<span class="recur-badge cal" title="${esc(t('recurringBadge'))}" aria-label="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : ''}
        </div>`;
      }
      const assignees = users.filter((u) => task.assigneeIds.includes(u.id));
      const claimer = (task.claim && task.claim.occurrenceDueAt === occ) ? userById(task.claim.userId) : null;
      const time = new Date(occ).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
      return `<div class="cal-item ${task.done && occ === task.dueAt ? 'done' : ''}">
        <button type="button" class="cal-row-open" data-cal-task="${task.id}" data-cal-occ="${occ}">
        <span class="cal-time">${esc(time)}</span>
        <span class="cal-item-main"><span class="cal-item-title" dir="auto">${bidiText(task.title)}</span>
        <span class="cal-item-who"><span class="avatar-stack">${assignees.map((u) => avatar(u, true)).join('')}</span>${esc(assignees.map((u) => displayName(u)).join(', '))}${claimer && task.assigneeIds.length > 1 ? ' · 🙋 ' + esc(displayName(claimer)) : ''}</span></span>
        ${task.recurrence ? `<span class="recur-badge cal" title="${esc(t('recurringBadge'))}" aria-label="${esc(t('recurringBadge'))}">${icon('repeat')}</span>` : ''}
        </button>${taskNavHtml(task)}
      </div>`;
    }).join('')}
  </div>`;
}
let calPastOpen = false;
/* Vue Liste du calendrier, même rangement que les tâches et les
   contrôles : à venir d'abord (aujourd'hui / demain / plus tard),
   tout ce qui est passé ou fait replié en bas, fermé par défaut. */
function calListSections(items, now = Date.now()) {
  const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
  const startTomorrow = startToday.getTime() + 86400000;
  const startLater = startTomorrow + 86400000;
  const sections = { today: [], tomorrow: [], later: [], pastDone: [] };
  for (const item of items) {
    const doneOcc = item.task.done && item.occ === item.task.dueAt;
    if (doneOcc || item.occ < now) sections.pastDone.push(item);
    else if (item.occ < startTomorrow) sections.today.push(item);
    else if (item.occ < startLater) sections.tomorrow.push(item);
    else sections.later.push(item);
  }
  for (const key of ['today', 'tomorrow', 'later']) sections[key].sort((a, b) => a.occ - b.occ);
  sections.pastDone.sort((a, b) => b.occ - a.occ);
  return sections;
}
function calListSectionHtml(label, items, fmtDay, todayStr, desc = false, hideHead = false) {
  if (!items.length) return '';
  const byDay = new Map();
  for (const item of items) {
    const d = new Date(item.occ);
    const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(item);
  }
  const days = [...byDay.keys()].sort((a, b) => desc ? b - a : a - b);
  return (hideHead ? '' : `<h3 class="task-section-head">${esc(label)}<span class="badge">${items.length}</span></h3>`)
    + days.map((key) => calDayCardHtml(new Date(key),
      byDay.get(key).sort((a, b) => desc ? b.occ - a.occ : a.occ - b.occ), fmtDay, todayStr)).join('');
}
function renderCalendar() {
  const el = document.getElementById('tab-content');
  const fmtDay = (d) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const today = new Date(); const todayStr = today.toDateString();
  const selectedTask = calSelected ? displayTasks().find((x) => x.id === calSelected.id) : null;
  const switcher = `<div class="seg-auth cal-switch" role="group" aria-label="${esc(t('calendarTitle'))}">
    ${[['month','calViewMonth'],['week','calViewWeek'],['list','calViewList']].map(([v,k]) =>
      `<button type="button" data-cal-view="${v}" class="${calView === v ? 'on' : ''}">${esc(t(k))}</button>`).join('')}
  </div>`;
  let body = '';
  if (calView === 'month') {
    const base = new Date(today.getFullYear(), today.getMonth() + calMonthOffset, 1);
    const gridStart = new Date(base.getFullYear(), base.getMonth(), 1 - base.getDay());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const day = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const sel = (calSelectedDay ? new Date(calSelectedDay) : (calMonthOffset === 0 ? today : base)).toDateString() === day.toDateString();
      cells.push(`<button type="button" class="cal-cell ${day.getMonth() !== base.getMonth() ? 'other' : ''} ${day.toDateString() === todayStr ? 'today' : ''} ${sel ? 'sel' : ''}" data-cal-day="${day.getTime()}">
        <span class="cal-cell-num">${day.getDate()}</span>
        ${calDotsHtml(day)}
      </button>`);
      if (i >= 35 && day.getMonth() !== base.getMonth() && day.getDay() === 6) break;
    }
    const selDay = calSelectedDay ? new Date(calSelectedDay)
      : (calMonthOffset === 0 ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : base);
    body = `
    <div class="cal-nav">
      <button class="btn ghost small" data-cal-month="-1">‹ ${esc(t('calPrevMonth'))}</button>
      <button class="btn secondary small" data-cal-month="0">${esc(t('calThisMonth'))}</button>
      <button class="btn ghost small" data-cal-month="1">${esc(t('calNextMonth'))} ›</button>
    </div>
    <p class="cal-range">${esc(base.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))}</p>
    <div class="card cal-month">
      <div class="cal-weekdays">${[0,1,2,3,4,5,6].map((d) => `<span>${esc((STR[lang].weekdaysShort || STR.fr.weekdaysShort)[d])}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
      ${calLegendHtml()}
    </div>
    ${calEssentialHtml(selDay, fmtDay, todayStr)}`;
  } else if (calView === 'list') {
    const startDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const items = [];
    for (let i = -60; i < 60; i++) {
      const day = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + i);
      items.push(...calItemsForDay(day), ...calBirthdayItemsForDay(day));
    }
    const sec = calListSections(items);
    const upcoming = sec.today.length + sec.tomorrow.length + sec.later.length;
    body = `
    ${upcoming === 0 ? `<div class="empty"><span class="empty-title">${esc(t('calListEmpty'))}</span></div>` : ''}
    ${calListSectionHtml(t('today'), sec.today, fmtDay, todayStr)}
    ${calListSectionHtml(t('tomorrow'), sec.tomorrow, fmtDay, todayStr)}
    ${calListSectionHtml(t('secLater'), sec.later, fmtDay, todayStr)}
    ${sec.pastDone.length ? `
      <button type="button" class="task-past-toggle" data-cal-past-toggle aria-expanded="${calPastOpen}">
        <span>${esc(t('secPastDone'))} (${sec.pastDone.length})</span>
        <span class="task-past-chevron ${calPastOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
      </button>
      ${calPastOpen ? calListSectionHtml(t('secPastDone'), sec.pastDone, fmtDay, todayStr, true, true) : ''}` : ''}`;
  } else {
    /* Proposition A : semaine d'abord, 7 jours en gros, timeline. */
    const start = weekStartSunday(calWeekOffset);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    let selDay = calWeekSelectedDay ? new Date(calWeekSelectedDay) : null;
    if (!selDay || selDay < start || selDay > new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59)) {
      selDay = calWeekOffset === 0
        ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
        : new Date(start.getFullYear(), start.getMonth(), start.getDate());
    }
    body = `
    ${calExamTomorrowBannerHtml()}
    <div class="cal-nav cal-week-nav">
      <button class="btn ghost small" data-cal="-1" aria-label="${esc(t('calPrev'))}">‹</button>
      <button class="btn secondary small" data-cal="0">${esc(t('calThisWeek'))}</button>
      <button class="btn ghost small" data-cal="1" aria-label="${esc(t('calNext'))}">›</button>
    </div>
    <p class="cal-range">${esc(fmtDay(start))} — ${esc(fmtDay(end))}</p>
    ${calWeekStripHtml(start, selDay, todayStr)}
    ${calLegendHtml()}
    ${calTimelineHtml(selDay, fmtDay, todayStr)}`;
  }
  el.innerHTML = `
    ${switcher}
    ${selectedTask ? `<h3 class="cal-detail-title">${esc(t('calDetail'))}</h3>${taskCardHtml(selectedTask, calSelected.occurrenceDueAt)}` : ''}
    ${body}`;
  el.querySelectorAll('[data-cal-view]').forEach((b) => b.addEventListener('click', () => { calView = b.dataset.calView; render(); }));
  const calToggle = el.querySelector('[data-cal-past-toggle]');
  if (calToggle) calToggle.addEventListener('click', () => { calPastOpen = !calPastOpen; renderCalendar(); });
  el.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const v = Number(b.dataset.cal);
    calWeekOffset = v === 0 ? 0 : calWeekOffset + v;
    calWeekSelectedDay = null;
    render();
  }));
  el.querySelectorAll('[data-cal-month]').forEach((b) => b.addEventListener('click', () => {
    const v = Number(b.dataset.calMonth);
    calMonthOffset = v === 0 ? 0 : calMonthOffset + v;
    calSelectedDay = null;
    render();
  }));
  el.querySelectorAll('[data-cal-week-day]').forEach((b) => b.addEventListener('click', () => {
    calWeekSelectedDay = Number(b.dataset.calWeekDay);
    render();
  }));
  el.querySelectorAll('[data-cal-day]').forEach((b) => b.addEventListener('click', () => {
    calSelectedDay = Number(b.dataset.calDay);
    render();
  }));
  el.querySelectorAll('[data-cal-task]').forEach((b) => b.addEventListener('click', () => {
    calSelected = { id: b.dataset.calTask, occurrenceDueAt: Number(b.dataset.calOcc) };
    render(); window.scrollTo(0, 0);
  }));
  bindTaskActions(el);
}

/* ---------------- Liste de courses ----------------
   Tout le monde ajoute ce qui manque ; listes séparées Carrefour /
   Rami Levy / Autre. Rami Levy suit le nouvel ordre de יונתן
   (2026-12-27) : fruits/légumes, pain, conserves/sauces, sec,
   boissons/snacks/maison/autre, congelé, viande/charcuterie,
   fromage/lait/yaourts, œufs tout à la fin. Carrefour et Autre
   gardent l'ancien ordre. Au magasin on coche ce qui est acheté. */
const SHOP_STORES = ['carrefour', 'rami', 'other'];
const SHOP_CATS = ['drinks', 'produce', 'snacks', 'dry', 'meat', 'household', 'other', 'dairy'];
const RAMI_SHOP_CATS = ['produce', 'bread', 'canned', 'dry', 'drinks', 'snacks', 'household', 'other', 'frozen', 'meat', 'dairy', 'eggs'];
const SHOP_ALL_CATS = [...new Set([...RAMI_SHOP_CATS, ...SHOP_CATS])];
const SHOP_STORE_KEYS = { carrefour: 'storeCarrefour', rami: 'storeRami', other: 'storeOther' };
/* Petits logos magasins (יונתן 2026-12-29) : vraies marques, badge blanc. */
const SHOP_STORE_LOGOS = {
  carrefour: '//thumb.wikimedia.org/wikipedia/en/thumb/6/65/Carrefour_Groupe.svg/250px-Carrefour_Groupe.svg.png?utm_source=en.wikipedia.org&utm_campaign=parser&utm_content=thumbnail',
  rami: '//thumb.wikimedia.org/wikipedia/he/thumb/7/7a/RAMILEVI.png/250px-RAMILEVI.png?utm_source=he.wikipedia.org&utm_campaign=parser&utm_content=thumbnail',
};
const SHOP_CAT_KEYS = { drinks: 'catDrinks', produce: 'catProduce', snacks: 'catSnacks', bread: 'catBread', canned: 'catCanned', frozen: 'catFrozen', eggs: 'catEggs', dry: 'catDry', meat: 'catMeat', household: 'catHousehold', other: 'catOther', dairy: 'catDairy' };
function shopCatsForStore(store) { return store === 'rami' ? RAMI_SHOP_CATS : SHOP_CATS; }
function shopItemCategory(item) {
  return item.store === 'rami' ? (item.ramiCategory || item.category || 'other') : (item.category || 'other');
}
function shopItemHtml(item) {
  const adder = userById(item.addedBy);
  const buyer = item.boughtBy ? userById(item.boughtBy) : null;
  const canDelete = isAdmin() || item.addedBy === me.id;
  const editingQty = editingShopQtyId === item.id;
  return `<div class="shop-item ${item.bought ? 'bought' : ''}">
    <button type="button" class="shop-check ${item.bought ? 'on' : ''}" data-shop-toggle="${item.id}" aria-label="${esc(item.name)}">${item.bought ? icon('check') : ''}</button>
    ${item.imageUrl ? `<img class="shop-product-photo" src="${esc(item.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
    <div class="shop-main">
      <div class="shop-name" dir="auto">${bidiText(item.name)}${item.quantity ? ` <span class="pill">${esc(item.quantity)}</span>` : ''}</div>
      <div class="shop-meta">${adder ? avatar(adder, true) + esc(t('shopAddedBy', { name: displayName(adder) })) : ''}${item.bought && buyer ? ' · ' + esc(t('shopBoughtBy', { name: displayName(buyer) })) : ''}</div>
      ${editingQty ? `<div class="shop-qty-editor">
        <input type="number" id="shop-qty-edit-${item.id}" value="${esc((String(item.quantity || '').match(/\d+/) || ['1'])[0])}" min="1" max="100" step="1" inputmode="numeric" autocomplete="off" aria-label="${esc(t('shopEditQty'))}">
        <button type="button" class="action-btn shop-qty-save" data-shop-qty-save="${item.id}">${esc(t('examSave'))}</button>
        <button type="button" class="action-btn" data-shop-qty-cancel="${item.id}">${esc(t('cancel'))}</button>
      </div>` : ''}
    </div>
    <div class="shop-actions">
      <button type="button" class="iconbtn shop-edit-btn" data-shop-edit-qty="${item.id}" aria-label="${esc(t('shopEditQty'))}" title="${esc(t('shopEditQty'))}">${icon('pencil')}</button>
      ${canDelete ? `<button type="button" class="iconbtn" data-shop-delete="${item.id}" aria-label="${esc(t('delete'))}">${icon('trash')}</button>` : ''}
    </div>
  </div>`;
}
function renderShopping() {
  const el = document.getElementById('tab-content');
  const toBuy = shopping.filter((i) => !i.bought).length;
  const hasBought = shopping.some((i) => i.bought);
  el.innerHTML = `
    ${shopping.length === 0 ? `<div class="empty">${emptyArt}<span class="empty-title">${t('shopEmptyTitle')}</span></div>` : ''}
    ${SHOP_STORES.map((store) => {
      const items = shopping.filter((i) => i.store === store);
      if (!items.length) return '';
      return `<h3 class="shop-store-title">${SHOP_STORE_LOGOS[store] ? `<span class="shop-store-logo"><img src="${SHOP_STORE_LOGOS[store]}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></span>` : ''}<span>${esc(t(SHOP_STORE_KEYS[store]))}</span></h3>` +
        shopCatsForStore(store).map((cat) => {
          const catItems = items.filter((i) => shopItemCategory(i) === cat);
          if (!catItems.length) return '';
          const ordered = [...catItems].sort((a, b) => (a.bought - b.bought) || (a.createdAt - b.createdAt));
          return `<div class="card shop-group"><div class="shop-cat-title">${esc(t(SHOP_CAT_KEYS[cat]))}</div>${ordered.map(shopItemHtml).join('')}</div>`;
        }).join('');
    }).join('')}
    ${(isAdmin() && hasBought) ? `<button type="button" class="btn danger" id="shop-clear">${esc(t('shopClearChecked'))}</button>` : ''}
    <div class="card form-section">
      <h3 class="form-title">${esc(t('shopAddTitle'))}</h3>
      <label for="shop-name">${t('shopPlaceholder')}</label>
      <input type="text" id="shop-name" placeholder="${esc(t('shopPlaceholder'))}" autocomplete="off">
      <p class="field-error" id="shop-name-err"></p>
      <div class="row">
        <div><label for="shop-qty">${t('shopQty')}</label>
        <input type="number" id="shop-qty" placeholder="${esc(t('shopQtyEx'))}" min="1" max="100" step="1" inputmode="numeric" autocomplete="off"></div>
        <div><label for="shop-store">${t('shopStore')}</label>
        <select id="shop-store">${SHOP_STORES.map((st) => `<option value="${st}">${esc(t(SHOP_STORE_KEYS[st]))}</option>`).join('')}</select></div>
      </div>
      <label for="shop-cat">${t('shopCategory')}</label>
      <select id="shop-cat"><option value="">${esc(t('catAuto'))}</option>
        ${SHOP_ALL_CATS.map((c) => `<option value="${c}">${esc(t(SHOP_CAT_KEYS[c]))}</option>`).join('')}</select>
      <div class="spacer"></div>
      <button type="button" class="btn" id="shop-add">${icon('cart')}${esc(t('shopAdd'))}</button>
    </div>
`;
  const addBtn = document.getElementById('shop-add');
  const submit = async () => {
    const name = document.getElementById('shop-name').value.trim();
    if (!name) { fieldError('shop-name', t('shopErrName')); return; }
    fieldError('shop-name', '');
    const qtyRaw = document.getElementById('shop-qty').value.trim();
    if (qtyRaw && (!/^\d{1,3}$/.test(qtyRaw) || Number(qtyRaw) < 1 || Number(qtyRaw) > 100)) {
      setMsg('err', t('shopQtyInvalid')); document.getElementById('shop-qty').focus(); return;
    }
    setBusy(addBtn, true);
    try {
      await api('/api/shopping', { method: 'POST', body: {
        name, quantity: document.getElementById('shop-qty').value.trim(),
        store: document.getElementById('shop-store').value,
        category: document.getElementById('shop-cat').value || undefined,
      } });
      shopping = (await api('/api/shopping')).items || [];
      setMsg('ok', t('shopAdded')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  };
  addBtn.addEventListener('click', submit);
  document.getElementById('shop-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  el.querySelectorAll('[data-shop-toggle]').forEach((b) => b.addEventListener('click', async () => {
    const item = shopping.find((x) => x.id === b.dataset.shopToggle);
    b.disabled = true;
    try {
      await api('/api/shopping/' + item.id, { method: 'PATCH', body: { bought: !item.bought } });
      shopping = (await api('/api/shopping')).items || []; render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-shop-edit-qty]').forEach((b) => b.addEventListener('click', () => {
    editingShopQtyId = editingShopQtyId === b.dataset.shopEditQty ? null : b.dataset.shopEditQty;
    render();
    const input = document.getElementById('shop-qty-edit-' + b.dataset.shopEditQty);
    if (input) { input.focus(); input.select(); }
  }));
  const saveShopQty = async (id) => {
    const input = document.getElementById('shop-qty-edit-' + id);
    if (!input) return;
    const qtyRaw = input.value.trim();
    if (!/^\d{1,3}$/.test(qtyRaw) || Number(qtyRaw) < 1 || Number(qtyRaw) > 100) {
      setMsg('err', t('shopQtyInvalid')); input.focus(); input.select(); return;
    }
    input.disabled = true;
    try {
      await api('/api/shopping/' + id, { method: 'PATCH', body: { quantity: String(Number(qtyRaw)) } });
      editingShopQtyId = null;
      shopping = (await api('/api/shopping')).items || [];
      setMsg('ok', t('shopQtyUpdated')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  };
  el.querySelectorAll('[data-shop-qty-save]').forEach((b) => b.addEventListener('click', () => saveShopQty(b.dataset.shopQtySave)));
  el.querySelectorAll('[data-shop-qty-cancel]').forEach((b) => b.addEventListener('click', () => { editingShopQtyId = null; render(); }));
  el.querySelectorAll('.shop-qty-editor input').forEach((input) => input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveShopQty(input.id.replace('shop-qty-edit-', ''));
    if (e.key === 'Escape') { editingShopQtyId = null; render(); }
  }));
  el.querySelectorAll('[data-shop-delete]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(t('shopConfirmDelete'))) return;
    b.disabled = true;
    try {
      await api('/api/shopping/' + b.dataset.shopDelete, { method: 'DELETE' });
      shopping = (await api('/api/shopping')).items || [];
      setMsg('ok', t('shopDeleted')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  const clearBtn = document.getElementById('shop-clear');
  if (clearBtn) clearBtn.addEventListener('click', async () => {
    if (!confirm(t('shopConfirmClear'))) return;
    setBusy(clearBtn, true);
    try {
      await api('/api/shopping/clear-checked', { method: 'POST', body: {} });
      shopping = (await api('/api/shopping')).items || [];
      setMsg('ok', t('shopCleared')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  });
  translatePendingShoppingFromPhone();
}


/* ---------------- Contrôles / מבחנים + devoirs importants ----------------
   Juste le jour et la matière. Rappels serveur : 7 / 3 / 2 jours et
   veille à 20:00 Asia/Jerusalem, à l'enfant + aux admins. */
const EXAM_SUBJECT_CHIPS = [
  ['Maths','מתמטיקה'], ['Hébreu','עברית'], ['Anglais','אנגלית'], ['Mikra','מקרא'],
  ['Sciences','מדעים'], ['Histoire','היסטוריה'], ['Géographie','גאוגרפיה'], ['Géométrie','גאומטריה'],
  ['Informatique','מדעי המחשב'], ['Physique','פיזיקה'], ['Théâtre','תיאטרון'], ['Compétences de vie','כישורי חיים'],
  ['Moledet','מולדת'],
];
function examDayDiff(exam) {
  const startOf = (ts) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  return Math.round((startOf(exam.dueAt) - startOf(Date.now())) / 86400000);
}
function examsUpcoming7() {
  return exams.filter((e) => { const d = examDayDiff(e); return d >= 0 && d <= 7; }).length;
}
function examCountdown(exam) {
  const d = examDayDiff(exam);
  if (d < 0) return t('overdue');
  if (d === 0) return t('today');
  if (d === 1) return t('tomorrow');
  return d === 1 ? t('examInOneDay') : t('examInDays', { n: d });
}
function examCardHtml(exam) {
  const child = userById(exam.childId);
  const d = examDayDiff(exam);
  const when = new Date(exam.dueAt).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const whenCap = when.charAt(0).toUpperCase() + when.slice(1);
  const canEdit = isAdmin() || exam.createdBy === me.id;
  return `<div class="card task exam-card ${(exam.done || d < 0) ? 'done' : ''} ${!exam.done && (d === 0 || d === 1) ? 'exam-soon' : ''}">
    <div class="task-main">
      <div class="title" dir="auto">${esc(exam.type === 'homework' ? t('examTypeHomework') : t('examTypeExam'))} · ${bidiText(exam.subject)}</div>
      <div class="task-meta">
        <span class="pill">${child ? avatar(child, true) : ''}${esc(child ? displayName(child) : '')}</span>
        <span class="pill when">${icon('cal')}${esc(whenCap)}${exam.time ? ' · ' + esc(exam.time) : ''}</span>
        <span class="pill countdown ${d <= 2 && d >= 0 ? 'overdue' : ''} ${d <= 1 && d >= 0 ? 'countdown-soon' : ''}">${esc(examCountdown(exam))}</span>
        ${exam.done && exam.doneBy ? `<span class="pill">${icon('check')}${esc(t('doneBy', { name: displayName(userById(exam.doneBy)) }))}</span>` : ''}
        ${(exam.reminderSpecs || []).length ? `<span class="pill">${icon('bell')}${esc((exam.reminderSpecs || []).map((s) => t({ d7: 'examRemD7', d6: 'examRemD6', d5: 'examRemD5', d4: 'examRemD4', d3: 'examRemD3', d2: 'examRemD2', veille: 'examRemVeille', daily1430: 'examRemDaily1430' }[s] || 'examReminders')).join(' · '))}</span>` : ''}
      </div>
    </div>
    <div class="task-actions">
      ${(isAdmin() || exam.childId === me.id) ? `<button class="action-btn done-btn" data-exam-done="${exam.id}">${exam.done ? '' : icon('check')}${esc(exam.done ? t('notDoneBtn') : t('doneBtn'))}</button>` : ''}
      ${canEdit ? `<button class="action-btn" data-exam-edit="${exam.id}">${icon('pencil')}${esc(t('edit'))}</button>
      <button class="action-btn danger" data-exam-delete="${exam.id}">${icon('trash')}${esc(t('delete'))}</button>` : ''}
    </div>
  </div>`;
}
let examPastOpen = false;
function examSections(list) {
  const sections = { today: [], tomorrow: [], later: [], pastDone: [] };
  for (const exam of list) {
    const d = examDayDiff(exam);
    if (exam.done || d < 0) sections.pastDone.push(exam);
    else if (d === 0) sections.today.push(exam);
    else if (d === 1) sections.tomorrow.push(exam);
    else sections.later.push(exam);
  }
  for (const key of ['today', 'tomorrow', 'later']) sections[key].sort((a, b) => a.dueAt - b.dueAt);
  sections.pastDone.sort((a, b) => b.dueAt - a.dueAt);
  return sections;
}
function examSectionHtml(label, list) {
  if (!list.length) return '';
  return `<h3 class="task-section-head">${esc(label)}<span class="badge">${list.length}</span></h3>`
    + list.map(examCardHtml).join('');
}

/* Notes (יונתן 2026-12-27 23:53/23:54) : pas d'onglet, zone
   repliable dans Contrôles, accordéon par matière, notes de la plus
   récente à la plus ancienne. Le serveur ne renvoie que les notes
   de l'enfant lui-même ou, pour les admins, celles de la famille. */
let schoolZoneOpen = null; // École 3 zones (2026-12-29) : une seule zone ouverte à la fois
let gradeSubjectOpen = null;
let gradeChildOpen = null; // sous-collapse par enfant, seulement ceux qui ont des notes (2026-12-29)
/* Couleurs des notes (יונתן 2026-12-28 01:09) : vert dès 80,
   orange de 60 à 79, rouge en dessous de 60. */
function gradeTone(grade) {
  const n = Number(grade);
  if (n >= 80) return 'grade-good';
  if (n >= 60) return 'grade-mid';
  return 'grade-low';
}
/* Flèches de tendance (יונתן 2026-12-28 01:06) : comparaison avec
   la note précédente dans la même matière. Les lignes sont triées de
   la plus récente à la plus ancienne, donc la note précédente est la
   ligne suivante. La plus ancienne n'a pas de flèche. */
/* Moyenne par matière (יונתן 2026-12-28 01:10) : affichée au milieu,
   entre le nom de la matière et le nombre de notes, avec le même code
   couleur que les notes (>=80 vert, 60-79 orange, <60 rouge). */
function gradeAverage(rows) {
  if (!rows.length) return 0;
  return rows.reduce((sum, g) => sum + Number(g.grade || 0), 0) / rows.length;
}
function gradeAverageText(rows) {
  return gradeAverage(rows).toLocaleString(locale(), { maximumFractionDigits: 1 });
}
function gradeTrend(grade, previousGrade) {
  if (previousGrade == null) return null;
  const n = Number(grade), prev = Number(previousGrade);
  if (n > prev) return { cls: 'grade-trend-up', symbol: '▲', label: 'gradeUp' };
  if (n < prev) return { cls: 'grade-trend-down', symbol: '▼', label: 'gradeDown' };
  return { cls: 'grade-trend-same', symbol: '=', label: 'gradeSame' };
}
function zoneHeaderHtml(zone, iconName, title, summary, open, chevronCls) {
  return `<button type="button" class="grades-toggle zone-toggle" data-school-zone="${zone}" aria-expanded="${open}">
    <span class="zone-icon zone-icon-${zone}" aria-hidden="true">${icon(iconName)}</span>
    <span class="tt-heading"><span class="tt-title">${esc(title)}</span>
    ${summary ? `<span class="tt-summary">${esc(summary)}</span>` : ''}</span>
    <span class="task-past-chevron ${chevronCls || ''} ${open ? 'open' : ''}" aria-hidden="true">⌄</span>
  </button>`;
}
function gradesHtml() {
  const visible = examFilterUserId ? grades.filter((g) => g.childId === examFilterUserId) : grades;
  if (!visible.length) return '';
  const byChild = new Map();
  for (const g of visible) {
    if (!byChild.has(g.childId)) byChild.set(g.childId, []);
    byChild.get(g.childId).push(g);
  }
  const open = schoolZoneOpen === 'notes';
  const body = [...byChild.entries()].map(([childId, list]) => {
    const child = userById(childId);
    const childOpen = gradeChildOpen === childId;
    const subjects = new Map();
    for (const g of [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.grade - a.grade)) {
      if (!subjects.has(g.subject)) subjects.set(g.subject, []);
      subjects.get(g.subject).push(g);
    }
    const childTitle = childId === me.id ? t('gradesMine') : t('gradesOf', { name: child ? displayName(child) : '' });
    const subjectHtml = [...subjects.entries()].map(([subject, rows]) => {
        const key = childId + '|' + subject;
        const subjectOpen = gradeSubjectOpen === key;
        const average = gradeAverage(rows);
        return `<div class="grades-subject">
          <button type="button" class="grades-subject-toggle" data-grade-subject="${esc(key)}" aria-expanded="${subjectOpen}">
            <span class="grades-subject-name" dir="auto">${bidiText(subject)}</span>
            <span class="grades-average ${gradeTone(average)}">${esc(t('gradesAverage', { n: gradeAverageText(rows) }))}</span>
            <span class="grades-count">${esc(t('gradesCount', { n: rows.length }))}</span>
            <span class="task-past-chevron ${subjectOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
          </button>
          ${subjectOpen ? `<div class="grades-rows">${rows.map((g, i) => {
            const when = new Date(g.date + 'T12:00:00').toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
            const trend = gradeTrend(g.grade, rows[i + 1] ? rows[i + 1].grade : null);
            const arrow = trend ? `<span class="grade-trend ${trend.cls}" role="img" aria-label="${esc(t(trend.label))}" title="${esc(t(trend.label))}">${trend.symbol}</span>` : '<span class="grade-trend grade-trend-none" aria-hidden="true"></span>';
            return `<div class="grades-row"><span>${esc(when)}</span><span class="grade-value"><strong class="${gradeTone(g.grade)}">${esc(String(g.grade))}</strong>${arrow}</span></div>`;
          }).join('')}</div>` : ''}
        </div>`;
      }).join('');
    return `<div class="tt-inner grades-child">
      <button type="button" class="grades-toggle grades-child-toggle" data-grade-child="${esc(childId)}" aria-expanded="${childOpen}">
        ${child ? avatar(child, true) : ''}
        <span class="tt-heading">
          <span class="tt-title">${esc(childTitle)}</span>
          <span class="tt-summary">${esc(t('gradesSummary', { n: list.length, m: subjects.size }))}</span>
        </span>
        <span class="task-past-chevron zone-chevron-notes ${childOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
      </button>
      ${childOpen ? `<div class="grades-subjects">${subjectHtml}</div>` : ''}
    </div>`;
  }).join('');
  return `<section class="grades-card zone-card">
    ${zoneHeaderHtml('notes', 'chart', t('zoneNotes'), '', open, 'zone-chevron-notes')}
    ${open ? `<div class="zone-body">${body}</div>` : ''}
  </section>`;
}

/* Emplois du temps (יונתן 2026-12-29, maquette validée) : collapse
   sous les notes dans École / בית ספר. Serveur : admins = les trois,
   enfant = le sien seulement. Jour actuel présélectionné, chips
   dimanche-vendredi, cours doubles fusionnés. */
let ttOpen = false;
let ttDay = {};
function ttTodayIndex() { const d = new Date().getDay(); return d <= 5 ? d : 0; }
function ttMerged(lessons) {
  const out = [];
  for (const l of lessons || []) {
    const prev = out[out.length - 1];
    if (prev && prev.subject === l.subject && prev.teacher === l.teacher && prev.room === l.room && l.n === prev.nEnd + 1) {
      prev.nEnd = l.n; prev.end = l.end || prev.end;
    } else out.push({ ...l, nEnd: l.n });
  }
  return out;
}
function ttSummary(tt) {
  const today = tt.days[String(ttTodayIndex())];
  if (new Date().getDay() === 6 || !today || !today.length) return t('ttNoSchoolToday');
  const last = today[today.length - 1];
  if (last.end) return t('ttTodayDone', { time: last.end });
  return t('ttTodayLessons', { n: today.length });
}
function timetablesHtml() {
  const visible = examFilterUserId ? timetables.filter((x) => x.childId === examFilterUserId) : timetables;
  if (!visible.length) return '';
  const dayNames = t('weekdaysLong');
  const open = schoolZoneOpen === 'planning';
  const inner = visible.map((tt) => {
    const child = userById(tt.childId);
    const ttIsOpen = ttOpen === tt.childId;
    const day = ttDay[tt.childId] != null ? ttDay[tt.childId] : ttTodayIndex();
    const lessons = tt.days[String(day)];
    const childName = child ? displayName(child) : '';
    const title = tt.childId === me.id ? t('ttMine')
      : t(/^[aeiouàâäéèêëîïôöùûü]/i.test(childName) && STR[lang].ttOfVowel ? 'ttOfVowel' : 'ttOf', { name: childName });
    return `<div class="tt-inner">
      <button type="button" class="grades-toggle tt-toggle" data-tt-toggle="${tt.childId}" aria-expanded="${ttIsOpen}">
        ${child ? avatar(child, true) : ''}
        <span class="tt-heading">
          <span class="tt-title">${esc(title)}</span>
          <span class="tt-summary">${esc(tt.classLabel)} · ${esc(ttSummary(tt))}</span>
        </span>
        <span class="task-past-chevron tt-chevron ${ttIsOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
      </button>
      ${ttIsOpen ? `<div class="tt-body">
        <div class="tt-days" role="group">${[0,1,2,3,4,5].map((d) => `<button type="button" class="tt-day ${d === day ? 'on' : ''} ${d === ttTodayIndex() && new Date().getDay() <= 5 ? 'today' : ''}" data-tt-day="${tt.childId}|${d}" aria-pressed="${d === day}">${esc(dayNames[d])}</button>`).join('')}</div>
        ${lessons === null ? `<div class="tt-missing">${esc(t('ttMissing'))}</div>`
          : !lessons.length ? `<div class="tt-missing">${esc(t('ttNoSchoolToday'))}</div>`
          : `<div class="tt-rows">${ttMerged(lessons).map((l) => `<div class="tt-row">
              <span class="tt-when">${l.start ? esc(l.start) + '–' + esc(l.end) : esc(t('ttLesson', { n: l.nEnd > l.n ? l.n + '–' + l.nEnd : l.n }))}</span>
              <span class="tt-main"><strong dir="auto">${bidiText(l.subject)}</strong>${(l.teacher || l.room) ? `<small dir="auto">${bidiText([l.teacher, l.room].filter(Boolean).join(' · '))}</small>` : ''}</span>
            </div>`).join('')}</div>`}
      </div>` : ''}
    </div>`;
  }).join('');
  return `<section class="grades-card tt-card zone-card">
    ${zoneHeaderHtml('planning', 'cal', t('zonePlanning'), '', open, 'tt-chevron')}
    ${open ? `<div class="zone-body">${inner}</div>` : ''}
  </section>`;
}

/* Contacts école (יונתן 2026-12-29) : zone violette, fiches מורות
   et צהרון avec bouton téléphone vert (appel direct tel:) et
   אישור שחרור שמיר avec bouton Gmail (mail direct mailto:).
   Serveur : admins = tout, enfant = ses contacts seulement. */
function contactsHtml() {
  const visible = examFilterUserId ? schoolContacts.filter((c) => c.childId === examFilterUserId) : schoolContacts;
  if (!visible.length) return '';
  const open = schoolZoneOpen === 'contacts';
  const rows = visible.map((c) => {
    const child = userById(c.childId);
    const mailHref = c.type === 'email'
      ? 'mailto:' + c.email + '?subject=' + encodeURIComponent(c.mailSubject || '') + '&body=' + encodeURIComponent(c.mailBody || '')
      : '';
    const action = c.type === 'email'
      ? `<a class="contact-action contact-action-gmail" href="${esc(mailHref)}" aria-label="${esc(t('contactMail'))}" title="${esc(t('contactMail'))}">${icon('gmail')}</a>`
      : `<a class="contact-action contact-action-phone" href="tel:${esc(c.phone)}" aria-label="${esc(t('contactCall', { name: c.name }))}" title="${esc(t('contactCall', { name: c.name }))}">${icon('phone')}</a>`;
    return `<div class="contact-row">
      ${child ? avatar(child, true) : ''}
      <span class="tt-heading">
        <span class="tt-title" dir="auto">${bidiText(c.name)}</span>
        <span class="tt-summary" dir="auto">${bidiText(c.role)}</span>
      </span>
      ${c.type === 'email' ? '' : `<span class="contact-number" dir="ltr">${esc(c.phoneDisplay)}</span>`}
      ${action}
    </div>`;
  }).join('');
  return `<section class="grades-card contacts-card zone-card">
    ${zoneHeaderHtml('contacts', 'phone', t('zoneContacts'), t('contactsSummary', { n: visible.length }), open, 'zone-chevron-contacts')}
    ${open ? `<div class="zone-body">${rows}</div>` : ''}
  </section>`;
}

function renderExams() {
  const el = document.getElementById('tab-content');
  if (!isAdmin()) examFilterUserId = null;
  if (examFilterUserId && !userById(examFilterUserId)) examFilterUserId = null;
  const visibleExams = examFilterUserId ? exams.filter((exam) => exam.childId === examFilterUserId) : exams;
  const sec = examSections(visibleExams);
  const upcoming = [...sec.today, ...sec.tomorrow, ...sec.later];
  const examFilterPeople = sortFamily(users.filter(isExamChildUser).filter((u) => isAdmin() || u.id === me.id));
  const examCountFor = (id) => exams.filter((exam) => !exam.done && examDayDiff(exam) >= 0 && (!id || exam.childId === id)).length;
  /* יונתן 2026-12-27 22:04 : מבחנים = la liste seulement, plus de
     formulaire d'ajout ici. Tout s'ajoute par le + du milieu
     (משימה / מבחן / עבודת בית להגשה). Modifier un מבחן ouvre aussi
     le + sur le bon formulaire. */
  el.innerHTML = `
    ${isAdmin() ? avatarFilterHtml('exams', examFilterPeople, examFilterUserId, examCountFor) : ''}
    ${isAdmin() ? avatarFilterSummaryHtml('exams', examFilterUserId, upcoming.length) : ''}
    ${gradesHtml()}
    ${timetablesHtml()}
    ${contactsHtml()}
    ${upcoming.length ? `<h3 class="task-section-head">${esc(t('ttUpcoming'))}</h3>` : ''}
    ${upcoming.length === 0 ? `<div class="empty">${emptyArt}<span class="empty-title">${t('examEmptyTitle')}</span></div>` : ''}
    ${examSectionHtml(t('today'), sec.today)}
    ${examSectionHtml(t('tomorrow'), sec.tomorrow)}
    ${examSectionHtml(t('secLater'), sec.later)}
    ${sec.pastDone.length ? `
      <button type="button" class="task-past-toggle" data-exam-past-toggle aria-expanded="${examPastOpen}">
        <span>${esc(t('secExamPastDone'))} (${sec.pastDone.length})</span>
        <span class="task-past-chevron ${examPastOpen ? 'open' : ''}" aria-hidden="true">⌄</span>
      </button>
      ${examPastOpen ? sec.pastDone.map(examCardHtml).join('') : ''}` : ''}
`;
  bindAvatarFilter(el, 'exams', renderExams);
  el.querySelectorAll('[data-school-zone]').forEach((b) => b.addEventListener('click', () => {
    schoolZoneOpen = schoolZoneOpen === b.dataset.schoolZone ? null : b.dataset.schoolZone;
    renderExams();
  }));
  el.querySelectorAll('[data-tt-toggle]').forEach((b) => b.addEventListener('click', () => {
    ttOpen = ttOpen === b.dataset.ttToggle ? false : b.dataset.ttToggle;
    renderExams();
  }));
  el.querySelectorAll('[data-tt-day]').forEach((b) => b.addEventListener('click', () => {
    const [childId, day] = b.dataset.ttDay.split('|');
    ttDay[childId] = Number(day);
    renderExams();
  }));
  el.querySelectorAll('[data-grade-child]').forEach((b) => b.addEventListener('click', () => {
    gradeChildOpen = gradeChildOpen === b.dataset.gradeChild ? null : b.dataset.gradeChild;
    renderExams();
  }));
  el.querySelectorAll('[data-grade-subject]').forEach((b) => b.addEventListener('click', () => {
    gradeSubjectOpen = gradeSubjectOpen === b.dataset.gradeSubject ? null : b.dataset.gradeSubject;
    renderExams();
  }));
  const examToggle = el.querySelector('[data-exam-past-toggle]');
  if (examToggle) examToggle.addEventListener('click', () => { examPastOpen = !examPastOpen; renderExams(); });
  el.querySelectorAll('[data-exam-done]').forEach((b) => b.addEventListener('click', async () => {
    const exam = exams.find((x) => x.id === b.dataset.examDone);
    b.disabled = true;
    try { await api('/api/exams/' + b.dataset.examDone, { method: 'PATCH', body: { done: !(exam && exam.done) } });
      exams = (await api('/api/exams')).exams || []; render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-exam-edit]').forEach((b) => b.addEventListener('click', () => {
    editingExam = exams.find((x) => x.id === b.dataset.examEdit) || null;
    editingTask = null;
    addMode = editingExam && editingExam.type === 'homework' ? 'homework' : 'exam';
    tab = 'ajouter'; setMsg(null); render(); window.scrollTo(0, 0);
  }));
  el.querySelectorAll('[data-exam-delete]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(t('examConfirmDelete'))) return;
    b.disabled = true;
    try {
      await api('/api/exams/' + b.dataset.examDelete, { method: 'DELETE' });
      if (editingExam && editingExam.id === b.dataset.examDelete) editingExam = null;
      exams = (await api('/api/exams')).exams || [];
      setMsg('ok', t('examDeleted')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  translatePendingExamsFromPhone();
}

/* Formulaire מבחן / עבודת בית להגשה, affiché dans l'écran + selon le
   toggle (יונתן 2026-12-27 22:04). Mêmes options qu'avant dans
   מבחנים : matière en chips + champ libre, עבור מי (admins seulement,
   enfants cochés d'office), jour, heure optionnelle, rappels. */
function addModeToggleHtml() {
  const lockTask = !!editingTask, lockExamKind = !!editingExam;
  const btn = (mode, label, disabled) => `<button type="button" data-add-mode="${mode}" class="add-mode-${mode} ${addMode === mode ? 'on' : ''}" aria-pressed="${addMode === mode}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
  return `<div class="add-mode-toggle" role="group" aria-label="${esc(t('tabAdd'))}">
    ${btn('task', t('addModeTask'), lockExamKind)}
    ${btn('exam', t('examTypeExam'), lockTask)}
    ${btn('homework', t('examTypeHomework'), lockTask)}
  </div>`;
}
function bindAddModeToggle(el) {
  el.querySelectorAll('[data-add-mode]').forEach((b) => b.addEventListener('click', () => {
    if (b.disabled || addMode === b.dataset.addMode) return;
    addMode = b.dataset.addMode;
    if (editingExam) editingExam = { ...editingExam, type: addMode };
    setMsg(null); render(); window.scrollTo(0, 0);
  }));
}
function renderExamForm(el) {
  const editing = editingExam;
  const examType = addMode === 'homework' ? 'homework' : 'exam';
  const childOptions = sortFamily(users.filter(isExamChildUser).filter((u) => isAdmin() || u.id === me.id));
  /* יונתן 2026-12-27 21:48 : un enfant non-admin ajoute toujours
     pour lui-même — pas de champ « Pour qui ? » chez lui, il est
     coché d'office (champ caché). Les admins gardent le choix,
     aucun pré-choisi à la création. */
  const showExamChildField = isAdmin();
  const selectedChild = isAdmin()
    ? ((editing && childOptions.some((u) => u.id === editing.childId)) ? editing.childId : null)
    : me.id;
  const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const whenStep = showExamChildField ? 3 : 2;
  el.innerHTML = `
    ${addModeToggleHtml()}
    <div class="card form-section step-exam-what" id="exam-form">
      <div class="section-head"><span class="section-num">1</span><h3>${esc(examType === 'homework' ? t('examWhatHomework') : t('examSubject'))}</h3></div>
      <div class="chips">
        ${EXAM_SUBJECT_CHIPS.map(([fr, he]) => `<button type="button" class="chip" data-exam-subject="${esc(lang === 'he' ? he : fr)}">${esc(lang === 'he' ? he : fr)}</button>`).join('')}
      </div>
      <input type="text" id="exam-subject" placeholder="${esc(t('examSubjectEx'))}" autocomplete="off"
        value="${editing ? esc(editing.subject) : ''}">
      <p class="field-error" id="exam-subject-err"></p>
    </div>
    ${showExamChildField ? `<div class="card form-section step-who">
      <div class="section-head"><span class="section-num">2</span><h3>${t('secWho')}</h3></div>
      <label for="exam-child">${t('examChild')}</label>
      <div class="chips" id="exam-child">
        ${childOptions.map((u) => `<button type="button" class="chip ${u.id === selectedChild ? 'on' : ''}" data-exam-child="${u.id}">${avatar(u, true)}${esc(displayName(u))}</button>`).join('')}
      </div>
      <p class="field-error" id="exam-child-err"></p>
    </div>` : ''}
    <div class="card form-section step-exam-when">
      <div class="section-head"><span class="section-num">${whenStep}</span><h3>${esc(examType === 'homework' ? t('examDayHomework') : t('examDay'))}</h3></div>
      <div class="row">
        <div><label for="exam-date">${t('examDay')}</label>
        <input type="date" id="exam-date" value="${editing ? esc(editing.date) : todayStr}"></div>
        <div><label for="exam-time">${t('examTime')}</label>
        <input type="time" id="exam-time" value="${editing && editing.time ? esc(editing.time) : ''}"></div>
      </div>
      <p class="field-error" id="exam-date-err"></p>
      <label>${t('examReminders')}</label>
      <div class="chips" id="exam-reminders">
        ${[['d7','examRemD7'],['d6','examRemD6'],['d5','examRemD5'],['d4','examRemD4'],['d3','examRemD3'],['d2','examRemD2'],['veille','examRemVeille']]
          .map(([spec, key]) => `<button type="button" class="chip ${(editing ? (editing.reminderSpecs || []) : []).includes(spec) ? 'on' : ''}" data-exam-reminder="${spec}">${esc(t(key))}</button>`).join('')}
      </div>
    </div>
    <div class="sticky-submit"><button type="button" class="btn exam-submit-btn exam-submit-${examType}" id="exam-submit">${icon('book')}${esc(editing ? t('examSave') : t(examType === 'homework' ? 'examAddHomeworkBtn' : 'examAddExamBtn'))}</button>
    ${editing ? `<div style="height:10px"></div><button type="button" class="btn ghost" id="exam-cancel">${esc(t('cancel'))}</button>` : ''}</div>
`;
  bindAddModeToggle(el);
  let examChild = selectedChild;
  el.querySelectorAll('[data-exam-child]').forEach((b) => b.addEventListener('click', () => {
    examChild = b.dataset.examChild;
    el.querySelectorAll('[data-exam-child]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  el.querySelectorAll('[data-exam-subject]').forEach((b) => b.addEventListener('click', () => {
    document.getElementById('exam-subject').value = b.dataset.examSubject;
    el.querySelectorAll('[data-exam-subject]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  el.querySelectorAll('[data-exam-reminder]').forEach((b) => b.addEventListener('click', () => {
    b.classList.toggle('on');
  }));
  const submitBtn = document.getElementById('exam-submit');
  submitBtn.addEventListener('click', async () => {
    const subject = document.getElementById('exam-subject').value.trim();
    const date = document.getElementById('exam-date').value;
    const time = document.getElementById('exam-time').value || null;
    let ok = true;
    if (!examChild) { fieldError('exam-child', t('examErrChild')); ok = false; } else fieldError('exam-child', '');
    if (!subject) { fieldError('exam-subject', t('examErrSubject')); ok = false; } else fieldError('exam-subject', '');
    if (!date) { fieldError('exam-date', t('examErrDay')); ok = false; } else fieldError('exam-date', '');
    if (!ok || !examChild) return;
    setBusy(submitBtn, true);
    try {
      const reminderSpecs = [...el.querySelectorAll('[data-exam-reminder].on')].map((b) => b.dataset.examReminder);
      if (editing && (editing.reminderSpecs || []).includes('daily1430')) reminderSpecs.push('daily1430');
      const body = { type: examType, childId: examChild, subject, date, time, reminderSpecs };
      if (editing) await api('/api/exams/' + editing.id, { method: 'PATCH', body });
      else await api('/api/exams', { method: 'POST', body });
      editingExam = null;
      exams = (await api('/api/exams')).exams || [];
      tab = 'controles';
      setMsg('ok', editing ? t('examUpdated') : t('examAdded')); render(); window.scrollTo(0, 0);
    } catch (err) { setMsg('err', err.message); render(); }
  });
  const cancelBtn = document.getElementById('exam-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', () => {
    editingExam = null; tab = 'controles'; setMsg(null); render(); window.scrollTo(0, 0);
  });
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

/* Localisation à la demande : admins demandent, Ella/Yair partagent
   en un appui. Pas de suivi permanent, dernière position seulement. */
function locWhen(ts) {
  return new Date(ts).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}
/* Proposition 6 validée 2026-12-26 22:52 : mini-carte rassurante,
   épingles Ella/Yair, fraîcheur + précision, bouton Où es-tu ? clair.
   Toujours à la demande : dernière position seulement, pas d'historique,
   pas de suivi permanent. Vraie carte Google Maps intégrée depuis le
   2026-12-26 22:58 (יונתן : « à la place des grilles bleues, mettre
   directement Google Map »), épingles aux vraies coordonnées, un appui
   sur une épingle ouvre Google Maps. */
function locColor(u) {
  const key = String(u?.username || '').toLowerCase();
  if (key === 'ella') return '#d81b60';
  if (key === 'yair') return '#1565d8';
  if (isFatherUser(u)) return '#032d60';
  if (isMotherUser(u)) return '#7b1fa2';
  return u?.color || '#0176d3';
}
function locFreshness(pos) {
  if (!pos?.at) return t('locNotToday');
  const mins = Math.max(0, Math.floor((Date.now() - pos.at) / 60000));
  let ago;
  if (mins < 1) ago = t('locJustNow');
  else if (mins < 60) ago = t('locMinutesAgo', { n: mins });
  else if (mins < 1440) ago = t('locHoursAgo', { n: Math.floor(mins / 60) });
  else ago = t('locDaysAgo', { n: Math.floor(mins / 1440) });
  return `${ago} · ${t('locPrecisionShort', { n: pos.accuracy })}`;
}
function locNamesLabel(children) {
  const names = children.map((u) => displayName(u));
  if (names.length === 2) return t('locNames', { a: names[0], b: names[1] });
  if (names.length > 2) {
    const head = names.slice(0, -1).join(', ');
    return lang === 'he' ? `${head} ו${names[names.length - 1]}` : `${head} et ${names[names.length - 1]}`;
  }
  return names.join(', ');
}
function locMiniMap(children) {
  const points = children.map((u) => ({ u, pos: (locations.find((l) => l.userId === u.id) || {}).position }))
    .filter((x) => x.pos && Number.isFinite(x.pos.lat) && Number.isFinite(x.pos.lng));
  /* Membre sans position partagée (bug Deborah 2026-12-29) : visible
     sur la carte en pastille « ? », jamais invisible, sans fausse
     épingle qui laisserait croire à un lieu. */
  const missing = children.filter((u) => !points.some((x) => x.u.id === u.id));
  const missingHtml = missing.length ? `<div class="loc-missing">${missing.map((u) =>
    `<span class="loc-missing-chip" title="${esc(displayName(u))} · ${esc(t('locNotToday'))}">${avatar(u, true)}<span>${esc(displayName(u))} ?</span></span>`).join('')}</div>` : '';
  if (!points.length) {
    return `<div class="loc-minimap loc-minimap-nopos" role="img" aria-label="${esc(t('locationTitle'))}">
      <span class="loc-minimap-empty">${icon('pin')}</span>${missingHtml}</div>`;
  }
  const lats = points.map((x) => x.pos.lat), lngs = points.map((x) => x.pos.lng);
  const centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const centerLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const latSpan = Math.max(...lats) - Math.min(...lats);
  const lngSpan = Math.max(...lngs) - Math.min(...lngs);
  /* Vraie carte Google Maps intégrée (demande יונתן 2026-12-26 22:58,
     à la place de la grille bleue). Intégration publique sans clé API
     ni facturation : paramètre ll = centre, sans épingle Google au
     centre ; nos épingles Ella/Yair sont posées par-dessus aux vraies
     coordonnées (projection Web Mercator, décalage en pixels depuis le
     centre, donc exact quelle que soit la largeur du téléphone).
     L'iframe ne reçoit pas les touches (sinon on déplacerait la carte
     sous les épingles) : un appui sur une épingle ouvre Google Maps. */
  const mercY = (lat) => {
    const sin = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
    return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  };
  let zoom = 15;
  if (latSpan > 0 || lngSpan > 0) {
    /* Marges pour les visages + étiquettes : toutes les épingles de la
       famille restent dans la carte, même aux coordonnées extrêmes. */
    const zoomX = lngSpan > 0 ? Math.log2((240 * 360) / (256 * lngSpan)) : 16;
    const yFrac = Math.abs(mercY(Math.max(...lats)) - mercY(Math.min(...lats)));
    const zoomY = yFrac > 0 ? Math.log2(118 / (256 * yFrac)) : 16;
    zoom = Math.max(3, Math.min(16, Math.floor(Math.min(zoomX, zoomY))));
  }
  const world = 256 * Math.pow(2, zoom);
  const cx = ((centerLng + 180) / 360) * world;
  const cy = mercY(centerLat) * world;
  const projected = points.map(({ u, pos }, index) => ({
    u, pos, index,
    dx: ((pos.lng + 180) / 360) * world - cx,
    dy: mercY(pos.lat) * world - cy,
  }));
  /* יונתן 2026-12-27 21:53 : sur le téléphone d'Ella, on voyait Ella
     et Yair mais pas Papa, pourtant partagé. Quand deux membres sont
     au même endroit (ou presque), leurs visages se recouvraient et le
     dernier dessiné cachait l'autre. On écarte donc visuellement les
     épingles trop proches, sans changer les vraies coordonnées ni les
     liens Waze/Moovit/Google Maps. */
  for (let pass = 0; pass < 90; pass++) {
    let moved = false;
    for (let i = 0; i < projected.length; i++) {
      for (let j = i + 1; j < projected.length; j++) {
        const a = projected[i], b = projected[j];
        let vx = b.dx - a.dx, vy = b.dy - a.dy;
        const nx = vx / 58, ny = vy / 76;
        const dist = Math.hypot(nx, ny);
        if (dist >= 1) continue;
        if (dist < 0.001) {
          const angle = ((a.index + 1) * 2.399963 + (b.index + 1) * 1.7);
          vx = Math.cos(angle) * 58; vy = Math.sin(angle) * 76;
        } else {
          const push = (1 - dist) / dist;
          vx *= push; vy *= push;
        }
        a.dx -= vx / 2; a.dy -= vy / 2;
        b.dx += vx / 2; b.dy += vy / 2;
        moved = true;
      }
    }
    for (const p of projected) {
      p.dx = Math.max(-132, Math.min(132, p.dx));
      p.dy = Math.max(-40, Math.min(82, p.dy)); // -40 max vers le haut : l'épingle (étiquette+visage, ~85px au-dessus de l'ancre) ne doit jamais être coupée par le bord haut de la carte (bug Deborah invisible quand les 4 sont au même endroit)
    }
    if (!moved) break;
  }
  const pins = projected.map(({ u, pos, dx: rawDx, dy: rawDy }) => {
    const dx = Math.round(rawDx);
    const dy = Math.round(rawDy);
    const name = displayName(u);
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${pos.lat},${pos.lng}`;
    return `<a class="loc-pin" href="${mapUrl}" target="_blank" rel="noopener"
      style="left:clamp(46px,calc(50% + ${dx}px),calc(100% - 46px));top:clamp(90px,calc(50% + ${dy}px),calc(100% - 20px));--pin:${locColor(u)}"
      aria-label="${esc(name)} · ${esc(t('locOpenMap'))}">
      <span class="loc-pin-label">${esc(name)}</span>
      <span class="loc-pin-dot">${avatar(u)}</span></a>`;
  }).join('');
  const embedUrl = `https://maps.google.com/maps?ll=${centerLat},${centerLng}&z=${zoom}&output=embed&hl=${lang === 'he' ? 'he' : 'fr'}`;
  return `<div class="loc-minimap" role="img" aria-label="${esc(t('locationTitle'))}">
    <iframe class="loc-gmap" src="${embedUrl}" title="Google Maps" loading="lazy"
      referrerpolicy="no-referrer-when-downgrade" tabindex="-1" aria-hidden="true"></iframe>
    ${pins}${missingHtml}
  </div>`;
}
function locRequestFromText(requester) {
  if (lang !== 'he') return t('locRequestFrom', { name: displayName(requester) });
  const you = genderOf(me) === 'f' ? 'את' : genderOf(me) === 'm' ? 'אתה' : 'אתה/את';
  return `${displayName(requester)} ${heVerb(requester, 'שואל', 'שואלת')} איפה ${you}.`;
}
function locWhereText(u) { return lang === 'he' ? (genderOf(u) === 'f' ? t('locWhereF') : genderOf(u) === 'm' ? t('locWhereM') : t('locWhere')) : t('locWhere'); }
function locAskedText(target) {
  if (lang !== 'he') return t('locAsked', { name: displayName(target) });
  const pronoun = genderOf(target) === 'f' ? 'היא תלחץ' : genderOf(target) === 'm' ? 'הוא ילחץ' : 'הוא/היא ילחץ/תלחץ';
  return `הבקשה נשלחה ל${displayName(target)}. ברגע ש${pronoun} על « שתף את המיקום שלי », תראה את המיקום כאן.`;
}
function locNoDeviceText(target) {
  if (lang !== 'he') return t('locNoDevice', { name: displayName(target) });
  const call = genderOf(me) === 'f' ? 'התקשרי' : genderOf(me) === 'm' ? 'התקשר' : 'התקשר/י';
  const ask = genderOf(me) === 'f' ? 'בקשי' : genderOf(me) === 'm' ? 'בקש' : 'בקש/י';
  const to = genderOf(target) === 'f' ? 'אליה' : genderOf(target) === 'm' ? 'אליו' : 'אליו/אליה';
  return `⚠️ ל${displayName(target)} אין מכשיר מנוי להתראות: ${call} ${to} או ${ask} לפתוח את HomeFlow, לשונית מיקום.`;
}
/* Boutons d'itinéraire selon qui regarde (יונתן 2026-12-27 19:08) :
   un parent va vers n'importe quel membre en voiture avec Waze, un
   enfant vers n'importe quel membre en bus avec Moovit, Google Maps
   toujours en second bouton, même taille. */
function locNavButtons(u, pos) {
  if (!pos) return '';
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${pos.lat},${pos.lng}`;
  let primary = '';
  if (isLocationParentUser(me) && u.id !== me.id) {
    const wazeUrl = `https://waze.com/ul?ll=${pos.lat}%2C${pos.lng}&navigate=yes&utm_source=homeflow`;
    primary = `<a class="loc-nav-btn waze" href="${wazeUrl}" target="_blank" rel="noopener">${icon('waze')}<span>${t('locWaze')}</span></a>`;
  } else if (isLocationChildUser(me) && u.id !== me.id) {
    const moovitUrl = `moovit://directions?dest_lat=${pos.lat}&dest_lon=${pos.lng}`
      + `&dest_name=${encodeURIComponent(displayName(u))}&auto_run=true&partner_id=HomeFlow`;
    primary = `<a class="loc-nav-btn moovit" href="${moovitUrl}">${icon('moovit')}<span>${t('locMoovit')}</span></a>`;
  }
  return `<div class="loc-nav-actions">${primary}
    <a class="loc-nav-btn gmap" href="${mapUrl}" target="_blank" rel="noopener">${icon('gmap')}<span>${t('locOpenMap')}</span></a></div>`;
}
function renderLocation() {
  const el = document.getElementById('tab-content');
  const visibleUsers = sortFamily(users.filter((u) => locations.some((l) => l.userId === u.id)));
  const others = visibleUsers.filter((u) => u.id !== me.id);
  const mine = locations.find((l) => l.userId === me.id) || {};
  const pendingToMe = (mine.pendingRequests && mine.pendingRequests.length)
    ? mine.pendingRequests : (mine.pendingRequest ? [mine.pendingRequest] : []);
  const requesters = pendingToMe.map((r) => userById(r.fromId)).filter(Boolean);
  const myCard = `<div class="card loc-card">
      ${requesters.map((u) => `<p class="loc-request-from">${esc(locRequestFromText(u))}</p>`).join('')}
      <button class="btn" id="loc-share">${icon('pin')} ${t('locShareBtn')}</button>
      ${mine.position ? `<p class="meta" style="margin-top:12px">${t('locMyLast', { when: locWhen(mine.position.at) })}<br>${esc(locFreshness(mine.position))}</p>` : ''}
    </div>`;
  el.innerHTML = `
    ${others.length ? `<p class="loc-subtitle">${esc(locNamesLabel(others))}</p>` : ''}
    ${locMiniMap(visibleUsers)}
    ${myCard}` + others.map((u) => {
      const loc = locations.find((l) => l.userId === u.id) || {};
      const pos = loc.position;
      const waiting = (loc.pendingRequests || []).some((r) => r.fromId === me.id)
        || (loc.pendingRequest && loc.pendingRequest.fromId === me.id);
      return `<div class="card loc-card">
        <div class="member-main"><span class="loc-avatar" style="background:${locColor(u)}">${avatar(u)}</span><div class="grow">
          <div class="name">${esc(displayName(u))}</div>
          <div class="meta">${pos ? esc(locFreshness(pos)) : t('locNotToday')}
          ${waiting ? `<br>${t('locWaiting')}` : ''}</div>
        </div></div>
        <button class="loc-where-btn" data-loc-request="${u.id}">${esc(locWhereText(u))}</button>
        ${locNavButtons(u, pos)}
      </div>`;
    }).join('');
  el.querySelectorAll('[data-loc-request]').forEach((b) => b.addEventListener('click', async () => {
    const target = userById(b.dataset.locRequest);
    setBusy(b, true, t('locAsking'));
    try {
      const r = await api('/api/locations/request', { method: 'POST', body: { userId: target.id } });
      locations = (await api('/api/locations')).locations || [];
      setMsg(r.devices ? 'ok' : 'warn', r.devices ? locAskedText(target) : locNoDeviceText(target));
    } catch (err) { setMsg('err', err.message); }
    render();
  }));
  document.getElementById('loc-share')?.addEventListener('click', (e) => shareMyLocation(e.currentTarget));
}
function shareMyLocation(btn) {
  if (!navigator.geolocation) { setMsg('err', t('locUnsupported')); render(); return; }
  setBusy(btn, true, t('locSharing'));
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try {
      await api('/api/locations/share', { method: 'POST', body: {
        lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy } });
      locations = (await api('/api/locations')).locations || [];
      setMsg('ok', t('locSharedOk'));
    } catch (err) { setMsg('err', err.message); }
    render();
  }, (err) => {
    setMsg('err', err.code === 1 ? t('locDenied') : err.code === 3 ? t('locTimeout') : t('locUnavailable'));
    render();
  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}
/* Onglet Position ouvert : rafraîchir pour voir la
   réponse arriver sans recharger. */
setInterval(async () => {
  if (!me || tab !== 'localisation' || document.hidden) return;
  try {
    const fresh = (await api('/api/locations')).locations || [];
    if (JSON.stringify(fresh) !== JSON.stringify(locations)) { locations = fresh; render(); }
  } catch (_) {}
}, 6000);

function renderAdd() {
  const el = document.getElementById('tab-content');
  if (editingExam) addMode = editingExam.type === 'homework' ? 'homework' : 'exam';
  else if (editingTask) addMode = 'task';
  if (addMode === 'exam' || addMode === 'homework') return renderExamForm(el);
  const editing = editingTask;
  /* Nouvelle tâche : aujourd'hui à la prochaine heure sensée, pas
     demain 08:00. Édition : on garde la date/heure existante. */
  const initialDue = editing ? new Date(editing.dueAt) : nextSensibleDue();
  const local = new Date(initialDue.getTime() - initialDue.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  /* יונתן 2026-12-27 21:50 : comme pour les contrôles, un membre
     non-admin ajoute toujours une tâche pour lui-même — pas de champ
     « Pour qui ? » chez lui, il est coché d'office (champ caché).
     Yonathan et Deborah, admins, gardent le choix des destinataires. */
  const showTaskAssigneeField = isAdmin();
  el.innerHTML = `
    ${addModeToggleHtml()}
    <div class="card form-section step-what">
      <div class="section-head"><span class="section-num">1</span><h3>${t('secWhat')}</h3></div>
      <label for="t-title">${t('whatToDo')}</label>
      <div class="title-row">
        <input type="text" id="t-title" placeholder="${esc(t('taskPlaceholder'))}" value="${esc(editing ? (editing.titleOriginal || editing.title) : '')}">
      </div>
      <p class="field-error" id="t-title-err"></p>
      <label for="t-address">${t('taskAddress')} <span class="optional-badge">${t('taskAddressOptional')}</span></label>
      <input type="text" id="t-address" dir="auto" placeholder="${esc(t('taskAddressPlaceholder'))}" value="${esc(editing ? taskLocationText(editing) : '')}">
      ${(editing && isAdmin()) ? `
      <label for="t-title-fr">${t('titleFr')}</label>
      <input type="text" id="t-title-fr" value="${esc(editing.titles?.fr || '')}">
      <label for="t-title-he">${t('titleHe')}</label>
      <input type="text" id="t-title-he" dir="rtl" value="${esc(editing.titles?.he || '')}">
` : ''}
    </div>
    ${showTaskAssigneeField ? `<div class="card form-section step-who">
      <div class="section-head"><span class="section-num">2</span><h3>${t('secWho')}</h3></div>
      <label>${t('forWho')}</label>
      <div class="chips" id="assignees">
        <button type="button" class="chip" id="all-family">${familyAvatar()} ${t('allFamily')}</button>
        ${users.map((u) => `<button type="button" class="chip" data-user="${u.id}">${avatar(u, true)} ${esc(displayName(u))}</button>`).join('')}
      </div>
      <p class="field-error" id="assignees-err"></p>
    </div>` : ''}
    <div class="card form-section step-when">
      <div class="section-head"><span class="section-num">${showTaskAssigneeField ? 3 : 2}</span><h3>${t('secWhen')}</h3></div>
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
        <option value="yearly" ${editing?.recurrence?.type === 'yearly' ? 'selected' : ''}>${t('recurrenceYearly')}</option>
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
    <div class="card form-section step-reminders">
      <div class="section-head"><span class="section-num">${showTaskAssigneeField ? 4 : 3}</span><h3>${t('secReminders')}</h3></div>
      <label>${t('remindersLabel')}</label>
      <div class="chips" id="reminder-chips">
        ${[['exact', 'checkExact'], ['m10', 'checkM10'], ['m15', 'checkM15'], ['m20', 'checkM20'],
           ['m30', 'checkM30'], ['heure', 'checkHeure'], ['h3', 'checkH3'], ['d2', 'checkD2'], ['veille', 'checkVeille'], ['matin', 'checkMatin']]
          .map(([kind, key]) => `<button type="button" class="chip ${(editing ? (editing.reminderSpecs || []) : ['m15']).includes(kind) ? 'on' : ''}" data-reminder="${kind}">${t(key)}</button>`).join('')}
      </div>
    </div>
    <div class="sticky-submit"><button class="btn" id="add-btn">${icon('tasks')}${esc(editing ? t('saveChanges') : t('addTask'))}</button>
    ${editing ? `<div style="height:10px"></div><button class="btn ghost" id="cancel-edit">${t('cancel')}</button>` : ''}</div>`;
  const selected = new Set(showTaskAssigneeField ? (editing ? editing.assigneeIds : []) : [me.id]);
  let allFamily = showTaskAssigneeField && !!editing && users.length > 0 && editing.assigneeIds.length === users.length;
  const syncChips = () => {
    document.getElementById('all-family')?.classList.toggle('on', allFamily);
    el.querySelectorAll('[data-user]').forEach((c) => c.classList.toggle('on', !allFamily && selected.has(c.dataset.user)));
  };
  syncChips();
  bindAddModeToggle(el);
  document.getElementById('all-family')?.addEventListener('click', () => { allFamily = !allFamily; syncChips(); });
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

  document.getElementById('cancel-edit')?.addEventListener('click', () => {
    editingTask = null; tab = 'taches'; setMsg(null); render(); window.scrollTo(0, 0);
  });
  document.getElementById('add-btn').addEventListener('click', async (e) => {
    clearFieldErrors(['t-title', 't-due']);
    document.getElementById('assignees-err')?.classList.remove('show');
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
    } else if (recurrenceType === 'yearly') {
      /* Anniversaires : même jour/mois chaque année, à l'heure choisie. */
      recurrence = { type: 'yearly', month: due.getMonth() + 1, day: due.getDate() };
    }
    const btn = e.currentTarget;
    setBusy(btn, true, t('adding'));
    try {
      const addressText = document.getElementById('t-address')?.value.trim() || '';
      const originalLocation = editing ? taskLocation(editing) : null;
      const location = !addressText ? null
        : (originalLocation && addressText === taskLocationText(editing) ? originalLocation : { address: addressText });
      const payload = {
        title, location, dueAt: due.getTime(), assigneeIds: [...selected], allFamily,
        reminderSpecs: [...selectedReminders], recurrence,
        notificationOnly: editing?.notificationOnly === true
          || /^\s*(anniversaire de\s|יום הולדת (?:ל|של\s))/i.test(title),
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
    return `<span class="badge ${u.role === 'superadmin' ? 'superadmin' : u.role === 'admin' ? '' : 'normal'}">${u.role === 'superadmin' ? t('superAdmin') : u.role === 'admin' ? t('admin') : t('normal')}</span>
      <span class="badge normal">${u.language === 'he' ? 'עברית' : 'Français'}</span>`;
  }
  return `<div class="member-controls">
    ${photoControlsHtml(u)}
    <div class="name-fields">
      <label class="name-field"><span>${esc(t('nameHeLabel'))}</span>
        <input data-name-he="${u.id}" value="${esc(u.nameHe || u.name)}" aria-label="${esc(t('nameHeLabel'))}" dir="rtl"></label>
      <label class="name-field"><span>${esc(t('nameFrLabel'))}</span>
        <input data-name-fr="${u.id}" value="${esc(u.nameFr || u.name)}" aria-label="${esc(t('nameFrLabel'))}" dir="ltr"></label>
    </div>
    <div class="member-seg-row"><span class="member-seg-label">${esc(t('languageShort'))}</span>
      <div class="seg seg-wide" aria-label="${esc(t('language'))}">
        <button data-member-lang="${u.id}:he" class="${u.language === 'he' ? 'on' : ''}">עברית</button>
        <button data-member-lang="${u.id}:fr" class="${u.language !== 'he' ? 'on' : ''}">Français</button>
      </div></div>
    <div class="member-seg-row"><span class="member-seg-label">${esc(t('gender'))}</span>
      <div class="seg seg-wide" aria-label="${esc(t('gender'))}">
        <button data-member-gender="${u.id}:m" class="${genderOf(u) === 'm' ? 'on' : ''}">${t('genderMale')}</button>
        <button data-member-gender="${u.id}:f" class="${genderOf(u) === 'f' ? 'on' : ''}">${t('genderFemale')}</button>
      </div></div>
    <div class="member-seg-row"><span class="member-seg-label">${esc(t('role'))}</span>
      ${u.role === 'superadmin'
        ? `<span class="badge superadmin">${t('superAdmin')}</span>`
        : `<div class="seg seg-wide" aria-label="${esc(t('role'))}">
        <button data-role="${u.id}:admin" class="${u.role === 'admin' ? 'on' : ''}">${t('admin')}</button>
        <button data-role="${u.id}:normal" class="${u.role === 'normal' ? 'on' : ''}">${t('normal')}</button>
      </div>
      ${u.id !== me.id ? `<button class="iconbtn member-remove" data-remove="${u.id}" title="${esc(t('remove'))}" aria-label="${esc(t('remove'))}">${icon('trash')}</button>` : ''}`}
    </div>
  </div>`;
}
function pushDiagHtml(u) {
  if (u.pushDevices === undefined) return ''; // visible admins + soi-même
  const devices = u.pushDevices > 0 ? t('diagDevices', { n: u.pushDevices }) : t('diagNoDevice');
  const last = u.lastPush ? '<br>' + esc(t('diagLast', { when: new Date(u.lastPush.at).toLocaleString(locale(), {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem',
  }) })) : '';
  return `<div class="diag"><span class="dot ${u.pushDevices > 0 ? 'ok' : 'warn'}"></span>${esc(devices)}${last}</div>`;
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
      <div class="seg-auth lang-toggle">
        <button type="button" data-my-lang="fr" class="${lang === 'fr' ? 'on' : ''}">Français</button>
        <button type="button" data-my-lang="he" class="${lang === 'he' ? 'on' : ''}">עברית</button>
      </div>
    </div>
    <div class="card">
      <h3 style="margin-top:0">${t('gender')}</h3>
      <div class="seg-auth lang-toggle">
        <button type="button" data-my-gender="m" class="${genderOf(me) === 'm' ? 'on' : ''}">${t('genderMale')}</button>
        <button type="button" data-my-gender="f" class="${genderOf(me) === 'f' ? 'on' : ''}">${t('genderFemale')}</button>
      </div>
    </div>
    <div class="card visual-card">
      <h3 style="margin-top:0">${t('visualTitle')}</h3>
      ${visualSegHtml('textSize', t('visualTextSize'), [['xsmall', t('visualXsmall')], ['small', t('visualSmall')], ['normal', t('visualNormal')], ['large', t('visualLarge')], ['xlarge', t('visualXlarge')]])}
      ${visualSegHtml('contrast', t('visualContrast'), [['normal', t('visualNormal')], ['high', t('visualContrastHigh')]])}
      ${visualSegHtml('theme', t('visualTheme'), [['auto', t('visualAuto')], ['light', t('visualLight')], ['dark', t('visualDark')]])}
    </div>`;
}
function visualSegHtml(key, label, options) {
  const current = normVisualClient(me?.visual)[key];
  return `<div class="member-seg-row visual-seg-row visual-seg-${key}"><span class="member-seg-label visual-seg-label">${esc(label)}</span>
    <div class="seg seg-wide" role="group" aria-label="${esc(label)}">
      ${options.map(([value, text]) => `<button type="button" data-visual="${key}:${value}" class="${current === value ? 'on' : ''}" aria-pressed="${current === value}">${esc(text)}</button>`).join('')}
    </div></div>`;
}
function bindSelfSettings(el) {
  el.querySelectorAll('[data-visual]').forEach((b) => b.addEventListener('click', async () => {
    const [key, value] = b.dataset.visual.split(':');
    const previous = normVisualClient(me.visual);
    const visual = { ...previous, [key]: value };
    me.visual = visual; applyVisualSettings(visual); render();
    try {
      const data = await api('/api/users/' + me.id, { method: 'PATCH', body: { visual } });
      me = data.user; applyVisualSettings(me.visual); setMsg('ok', t('visualSaved')); render();
    } catch (err) {
      me.visual = previous; applyVisualSettings(previous); setMsg('err', err.message); render();
    }
  }));
  el.querySelectorAll('[data-my-gender]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const data = await api('/api/users/' + me.id, { method: 'PATCH', body: { gender: b.dataset.myGender } });
      me = data.user; await refresh(); setMsg('ok', t('genderChanged')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-my-lang]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const data = await api('/api/users/' + me.id, { method: 'PATCH', body: { language: b.dataset.myLang } });
      me = data.user; setLang(me.language);
      await refresh(); setMsg('ok', t('languageChanged')); render();
    } catch (err) { setMsg('err', err.message); render(); }
  }));
  document.getElementById('logout')?.addEventListener('click', async () => {
    try { await api('/api/logout', { method: 'POST', body: {} }); } catch (_) {}
    token = ''; localStorage.removeItem('famille-token'); clearSnapshot(); me = null; applyVisualSettings(VISUAL_DEFAULTS); authMode = 'login'; setMsg(null); renderAuth();
  });
  updatePushStatus();
  document.getElementById('push-btn')?.addEventListener('click', enablePush);
  document.getElementById('push-test')?.addEventListener('click', testPush);
}
/* Super admin (Yonathan uniquement, maquette validée 2027-01-01) :
   trois cards collapse, une seule ouverte à la fois. Le serveur
   refuse ces données/actions à Deborah et aux enfants. */
function superAdminCardHtml(key, title, iconName, colorClass, bodyHtml) {
  const open = openSuperAdminCard === key;
  return `<div class="card super-card ${colorClass} ${open ? 'open' : 'closed'}">
    <button type="button" class="super-card-toggle" data-super-card="${key}" aria-expanded="${open}">
      <span class="super-card-icon" aria-hidden="true">${icon(iconName)}</span>
      <span class="super-card-title">${esc(title)}</span>
      <span class="member-chevron" aria-hidden="true">${open ? '⌃' : '⌄'}</span>
    </button>
    ${open ? `<div class="super-card-body">${bodyHtml}</div>` : ''}
  </div>`;
}
function superBirthdayDateLabel(b) {
  const d = new Date(Date.UTC(2027, b.month - 1, b.day));
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
}
function superAdminHtml() {
  if (!isSuperAdmin()) return '';
  const data = superAdminData;
  const loading = `<p class="small-note">${esc(t('superLoading'))}</p>`;
  const healthBody = !data ? loading : `
    ${data.members.map((u) => {
      const last = u.lastPush?.at && u.lastPush.status === 'sent'
        ? t('superLastAccepted', { when: new Date(u.lastPush.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) })
        : t('superLastNone');
      return `<div class="super-row">
        ${avatar(u, false, true, false)}
        <span class="grow"><span class="super-row-name">${esc(realDisplayName(u))}</span>
        <span class="super-row-sub ${u.pushDevices > 0 ? 'ok' : 'warn'}">● ${esc(u.pushDevices > 0 ? t('diagDevices', { n: u.pushDevices }) : t('diagNoDevice'))}</span>
        <span class="super-row-sub">${esc(last)}</span></span>
        <button type="button" class="btn secondary small super-test-btn" data-super-test="${u.id}" ${u.pushDevices > 0 ? '' : 'disabled'}>${esc(t('superTest'))}</button>
      </div>`;
    }).join('')}
    <p class="small-note super-note">${esc(t('superNotifNote'))}</p>`;
  const birthdaysBody = !data ? loading : `
    <p class="small-note super-note">${esc(t('superBirthdayNote'))}</p>
    ${data.birthdays.map((b) => `<div class="super-row birthday-row">
      <span class="super-birthday-dot" aria-hidden="true">🎂</span>
      <span class="grow"><span class="super-row-name">${esc(lang === 'he' ? b.nameHe : b.nameFr)}</span>
      <span class="super-row-sub">${esc(superBirthdayDateLabel(b))}</span></span>
      <button type="button" class="iconbtn" data-birthday-edit="${b.id}" title="${esc(t('edit'))}" aria-label="${esc(t('edit'))}">${icon('pencil')}</button>
      <button type="button" class="iconbtn member-remove" data-birthday-delete="${b.id}" title="${esc(t('delete'))}" aria-label="${esc(t('delete'))}">${icon('trash')}</button>
    </div>`).join('')}
    <form id="birthday-form" class="birthday-form">
      <h3>${esc(editingBirthday ? t('superBirthdayEdit') : t('superBirthdayAdd'))}</h3>
      <div class="birthday-name-fields">
        <label><span>${esc(t('superBirthdayNameFr'))}</span><input type="text" id="birthday-name-fr" dir="ltr" value="${esc(editingBirthday?.nameFr || '')}"></label>
        <label><span>${esc(t('superBirthdayNameHe'))}</span><input type="text" id="birthday-name-he" dir="rtl" value="${esc(editingBirthday?.nameHe || '')}"></label>
      </div>
      <div class="birthday-date-fields">
        <label><span>${esc(t('superBirthdayDay'))}</span><input type="number" id="birthday-day" min="1" max="31" inputmode="numeric" value="${esc(editingBirthday?.day || '')}"></label>
        <label><span>${esc(t('superBirthdayMonth'))}</span><select id="birthday-month">
          ${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${editingBirthday?.month === i + 1 ? 'selected' : ''}>${esc(new Date(Date.UTC(2027, i, 1)).toLocaleDateString(locale(), { month: 'long', timeZone: 'UTC' }))}</option>`).join('')}
        </select></label>
      </div>
      <div class="birthday-form-actions">
        ${editingBirthday ? `<button type="button" class="btn ghost" id="birthday-cancel">${esc(t('cancel'))}</button>` : ''}
        <button type="submit" class="btn birthday-save">${esc(editingBirthday ? t('superBirthdaySave') : t('superBirthdayAdd'))}</button>
      </div>
    </form>`;
  const backupBody = `
    <p class="small-note super-note">${esc(t('superBackupNote'))}</p>
    <button type="button" class="btn super-export-btn" id="super-export">${icon('download')}${esc(t('superBackupExport'))}</button>`;
  return `<h3 class="shop-store-title super-admin-heading">${esc(t('superAdminTitle'))}</h3>
    ${superAdminCardHtml('notifications', t('superNotifHealth'), 'bell', 'super-blue', healthBody)}
    ${superAdminCardHtml('birthdays', t('superBirthdays'), 'cake', 'super-green', birthdaysBody)}
    ${superAdminCardHtml('backup', t('superBackup'), 'download', 'super-violet', backupBody)}`;
}
async function loadSuperAdminData(force = false) {
  if (!isSuperAdmin() || superAdminLoading || (superAdminData && !force)) return;
  superAdminLoading = true;
  try {
    const [health, birthdays] = await Promise.all([
      api('/api/superadmin/notifications'),
      api('/api/superadmin/birthdays'),
    ]);
    superAdminData = { members: health.members || [], birthdays: birthdays.birthdays || [] };
  } catch (err) {
    setMsg('err', err.message);
  } finally {
    superAdminLoading = false;
    if (tab === 'profil') renderFamily();
  }
}
function bindSuperAdmin(el) {
  if (!isSuperAdmin()) return;
  el.querySelectorAll('[data-super-card]').forEach((b) => b.addEventListener('click', () => {
    openSuperAdminCard = openSuperAdminCard === b.dataset.superCard ? null : b.dataset.superCard;
    renderFamily();
    if (openSuperAdminCard && openSuperAdminCard !== 'backup') loadSuperAdminData();
  }));
  el.querySelectorAll('[data-super-test]').forEach((b) => b.addEventListener('click', async () => {
    const target = userById(b.dataset.superTest);
    b.disabled = true;
    try {
      const data = await api('/api/superadmin/notifications/test', { method: 'POST', body: { userId: b.dataset.superTest } });
      setMsg(data.sent > 0 ? 'ok' : 'err', data.sent > 0
        ? t('superTestSent', { name: realDisplayName(target) })
        : t('superTestNoDevice', { name: realDisplayName(target) }));
      await loadSuperAdminData(true);
    } catch (err) { setMsg('err', err.message); renderFamily(); }
  }));
  el.querySelectorAll('[data-birthday-edit]').forEach((b) => b.addEventListener('click', () => {
    editingBirthday = (superAdminData?.birthdays || []).find((x) => x.id === b.dataset.birthdayEdit) || null;
    openSuperAdminCard = 'birthdays';
    renderFamily();
    document.getElementById('birthday-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  el.querySelectorAll('[data-birthday-delete]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm(t('superBirthdayConfirmDelete'))) return;
    try {
      await api('/api/superadmin/birthdays/' + b.dataset.birthdayDelete, { method: 'DELETE' });
      if (editingBirthday?.id === b.dataset.birthdayDelete) editingBirthday = null;
      await refresh();
      await loadSuperAdminData(true);
      setMsg('ok', t('superBirthdayDeleted'));
      renderFamily();
    } catch (err) { setMsg('err', err.message); renderFamily(); }
  }));
  document.getElementById('birthday-cancel')?.addEventListener('click', () => {
    editingBirthday = null;
    renderFamily();
  });
  document.getElementById('birthday-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      nameFr: document.getElementById('birthday-name-fr').value.trim(),
      nameHe: document.getElementById('birthday-name-he').value.trim(),
      day: Number(document.getElementById('birthday-day').value),
      month: Number(document.getElementById('birthday-month').value),
    };
    try {
      if (editingBirthday) await api('/api/superadmin/birthdays/' + editingBirthday.id, { method: 'PATCH', body });
      else await api('/api/superadmin/birthdays', { method: 'POST', body });
      const wasEditing = !!editingBirthday;
      editingBirthday = null;
      await refresh();
      await loadSuperAdminData(true);
      setMsg('ok', wasEditing ? t('superBirthdayUpdated') : t('superBirthdayAdded'));
      renderFamily();
    } catch (err) { setMsg('err', err.message); renderFamily(); }
  });
  document.getElementById('super-export')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await fetch('/api/superadmin/export', {
        credentials: 'same-origin',
        headers: token ? { Authorization: 'Bearer ' + token } : {},
      });
      if (!res.ok) throw new Error(t('error') + ' (' + res.status + ')');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'homeflow-sauvegarde-famille.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg('ok', t('superBackupDone'));
    } catch (err) {
      setMsg('err', err.message);
    } finally {
      btn.disabled = false;
      renderFamily();
    }
  });
}
function renderProfile() {
  const el = document.getElementById('tab-content');
  el.innerHTML = `
    <div class="card member"><div class="member-main">${avatar(me, false, false, true)}
      <div class="grow"><div class="name">${esc(displayName(me))}</div>
      <div class="user" dir="ltr">@${esc(me.username || '')}</div></div></div>
      <div style="margin-top:10px">${photoControlsHtml(me)}</div></div>
    ${selfSettingsHtml()}
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">${t('logout', { name: displayName(me) })}</button>`;
  bindInstallBtn();
  bindPhotoControls(el);
  bindSelfSettings(el);
}

/* Paramètres admin : gestion complète des membres (liste, photos, rôles,
   langue, ajout, suppression, diagnostics, code famille) + réglages perso. */
function renderFamily() {
  const el = document.getElementById('tab-content');
  el.innerHTML = `
    <h3 class="shop-store-title">${esc(t('membersPhotosTitle'))}</h3>
    ${users.map((u) => { const open = openMemberId === u.id; return `<div class="card member member-accordion ${open ? 'open' : 'closed'}">
      <button type="button" class="member-summary" data-member-toggle="${u.id}" aria-expanded="${open}">
        ${avatar(u, false, true, true)}
        <span class="grow"><span class="name">${esc(realDisplayName(u))} ${u.id === me.id ? t('you') : ''}</span>
        <span class="user" dir="ltr">@${esc(u.username)}</span>
        ${u.role === 'superadmin' ? `<span class="badge superadmin member-role-badge">${t('superAdmin')}</span>` : u.role === 'admin' ? `<span class="badge member-role-badge">${t('admin')}</span>` : ''}</span>
        <span class="member-chevron" aria-hidden="true">${open ? '⌃' : '⌄'}</span>
      </button>
      ${open ? `<div class="member-details"><div data-diag="${u.id}">${pushDiagHtml(u)}</div>${memberControls(u)}</div>` : ''}
    </div>`; }).join('')}
    ${superAdminHtml()}
    ${selfSettingsHtml()}
    ${isAdmin() ? `
    <div class="card">
      <h3 style="margin-top:0">${t('addMemberTitle')}</h3>
      <label for="m-name">${t('firstName')}</label><input type="text" id="m-name" placeholder="${esc(t('firstNameExYair'))}">
      <p class="field-error" id="m-name-err"></p>
      <label for="m-username">${t('username')}</label><input type="text" id="m-username" autocapitalize="none" autocorrect="off" placeholder="${esc(t('memberUsernameEx'))}" dir="ltr">
      <p class="field-error" id="m-username-err"></p>
      <label for="m-password">${t('password')}</label>
      ${passwordFieldHtml('m-password', 'new-password', t('memberPasswordPlaceholder'))}
      <label for="m-role">${t('role')}</label>
      <select id="m-role"><option value="normal">${t('roleNormal')}</option><option value="admin">${t('roleAdmin')}</option></select>
      ${languageSelectHtml('m-language', 'fr')}
      ${genderSelectHtml('m-gender', 'm')}
      <div class="spacer"></div>
      <button class="btn" id="add-member">${t('addMember')}</button>
      ${inviteCode ? `<p class="small-note" style="margin-top:16px;text-align:center">${t('inviteFree')} <code dir="ltr">${esc(inviteCode)}</code></p>` : ''}
    </div>` : `<div class="msg info">${t('onlyAdminsMembers')}</div>`}
    ${installHelpHtml()}
    <button class="btn ghost" id="logout">${t('logout', { name: displayName(me) })}</button>`;
  bindEyes(); bindInstallBtn(); bindPhotoControls(el); bindSuperAdmin(el);
  el.querySelectorAll('[data-member-toggle]').forEach((b) => b.addEventListener('click', () => {
    openMemberId = openMemberId === b.dataset.memberToggle ? null : b.dataset.memberToggle;
    renderFamily();
  }));
  el.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', async () => {
    const [id, role] = b.dataset.role.split(':');
    const target = userById(id);
    if (target && target.role !== role && !confirm(t('confirmRoleChange', { name: realDisplayName(target) }))) return;
    try { await api('/api/users/' + id, { method: 'PATCH', body: { role } }); await refresh(); render(); }
    catch (err) { setMsg('err', err.message); render(); }
  }));
  el.querySelectorAll('[data-member-gender]').forEach((b) => b.addEventListener('click', async () => {
    const [id, gender] = b.dataset.memberGender.split(':');
    try {
      await api('/api/users/' + id, { method: 'PATCH', body: { gender } });
      await refresh(); setMsg('ok', t('genderChanged')); render();
    } catch (err) { setMsg('err', err.message); render(); }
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
        body: { name, username, password, role: document.getElementById('m-role').value, language: document.getElementById('m-language').value, gender: document.getElementById('m-gender').value },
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
  if (err.name === 'TimeoutError') return t(err.step === 'permission' ? 'hintPermissionTimeout' : 'hintTimeout');
  return t('hintGeneric');
}
/* Chaque étape d'activation est rapportée au serveur (succès ou échec +
   nom d'erreur) : visible par les admins dans le diagnostic Famille. */
function reportActivation(step, status, err) {
  if (!token) return;
  api('/api/push/activation-log', {
    method: 'POST', timeoutMs: 10000,
    body: {
      step, status,
      errorName: err?.name || null,
      errorMessage: err?.message || null,
      permission: ('Notification' in window ? Notification.permission : null) + (permissionStateCache ? '/' + permissionStateCache : ''),
      standalone: isStandalone,
    },
  }).catch(() => {});
}
function tagged(step, err) { err.step = step; return err; }
/* État d'autorisation via Permissions API (diagnostic + surveillance) :
   'granted' / 'denied' / 'prompt' / null si non supporté. */
let permissionStateCache = null;
async function queryPermissionState() {
  try {
    const st = await navigator.permissions.query({ name: 'notifications' });
    permissionStateCache = st.state;
    st.onchange = () => { permissionStateCache = st.state; updatePushStatus(); };
    return st.state;
  } catch (_) { return null; }
}
/* Attend la réponse d'autorisation en surveillant aussi l'état réel :
   sur Xiaomi/TWA, la promesse requestPermission peut ne jamais se
   terminer alors que l'état a changé (ou pas). On conclut dès que
   Notification.permission n'est plus 'default', sinon erreur claire
   après 15 s au lieu de 30 s de blocage. */
function awaitPermission(promise, ms = 15000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; clearInterval(poll); clearTimeout(timer); fn(v); } };
    const poll = setInterval(() => {
      if (Notification.permission !== 'default') finish(resolve, Notification.permission);
    }, 500);
    const timer = setTimeout(() => {
      if (Notification.permission !== 'default') return finish(resolve, Notification.permission);
      const err = new Error('Délai dépassé (' + Math.round(ms / 1000) + ' s)');
      err.name = 'TimeoutError';
      finish(reject, tagged('permission', err));
    }, ms);
    Promise.resolve(promise).then(
      (v) => finish(resolve, v || Notification.permission),
      () => finish(resolve, Notification.permission));
  });
}
/* Aucune étape d'activation ne doit tourner indéfiniment : sur Xiaomi,
   Notification.requestPermission() peut ne jamais se terminer si la
   fenêtre système ne s'affiche pas. Chaque attente a donc une limite,
   puis l'écran affiche une erreur claire et le bouton redevient actif. */
function withTimeout(promise, ms, step) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Délai dépassé (' + Math.round(ms / 1000) + ' s)');
      err.name = 'TimeoutError';
      reject(tagged(step, err));
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}
/* Après activation, rafraîchir les lignes de diagnostic sur place
   (sans re-rendre la page, pour garder les étapes visibles). */
async function refreshDiagnostics() {
  try {
    const u = await api('/api/users', { timeoutMs: 15000 });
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
  const reg = await withTimeout(navigator.serviceWorker.register('/sw.js'), 10000, 'service-worker');
  const ready = await withTimeout(navigator.serviceWorker.ready, 10000, 'service-worker');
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

/* Cherche l'abonnement push dans TOUTES les inscriptions du service
   worker de cette origine, pas seulement celle renvoyée par
   serviceWorker.ready : sur Xiaomi/Chrome, ready peut pointer sur une
   inscription sans abonnement alors qu'une autre en a un, et l'écran
   annonçait « pas activées » pendant que le test arrivait. */
async function getLocalPushSubscription() {
  const regs = [];
  /* Inscriptions existantes d'abord, SANS register()/update() : dans le
     chemin « statut », swReady() pouvait attendre 10-20 s sur Xiaomi et
     l'écran restait sur l'ancien texte « pas activées » alors que le
     serveur connaissait déjà un appareil qui reçoit les tests. */
  try { regs.push(...await withTimeout(navigator.serviceWorker.getRegistrations(), 5000, 'service-worker')); } catch (_) {}
  if (!regs.length) { try { regs.push(await swReady()); } catch (_) {} }
  const seen = new Set();
  for (const reg of regs) {
    if (!reg || seen.has(reg.scope)) continue;
    seen.add(reg.scope);
    try {
      const sub = await withTimeout(reg.pushManager.getSubscription(), 5000, 'subscribe');
      if (sub) return { reg, sub };
    } catch (_) {}
  }
  return { reg: regs[0] || null, sub: null };
}
async function syncSubscription(reg, publicKey, { quiet = false } = {}) {
  let sub = await withTimeout(reg.pushManager.getSubscription(), 5000, 'subscribe');
  if (!sub) sub = (await getLocalPushSubscription()).sub;
  if (sub && !keyMatches(sub, publicKey) && !quiet) {
    /* Remplacement seulement sur geste explicite « Activer / réparer ».
       En synchro silencieuse/statut, ne JAMAIS désabonner un abonnement
       qui reçoit : si le réabonnement échoue ensuite (Xiaomi/TWA),
       les notifications sont cassées alors qu'elles marchaient. */
    pushStep(t('oldSubReplacing'), 'warn');
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
    } catch (err) {
      if (err.name === 'InvalidStateError') {
        const old = await reg.pushManager.getSubscription();
        if (old && !quiet) await old.unsubscribe().catch(() => {});
        try {
          sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
        } catch (err2) { throw tagged('subscribe', err2); }
      } else throw tagged('subscribe', err);
    }
  }
  let data;
  try {
    data = await api('/api/push/subscribe', {
      method: 'POST', timeoutMs: 20000, body: { subscription: sub.toJSON(), vapidPublicKey: publicKey },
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
    /* Statut serveur D'ABORD (rapide) et affiché tout de suite : si le
       compte a déjà un appareil qui reçoit (test reçu il y a 5 minutes),
       l'écran doit le dire immédiatement, pas attendre le service
       worker local qui peut traîner sur Xiaomi. */
    let status = await api('/api/push/status', {
      method: 'POST', timeoutMs: 15000, body: { endpoint: null },
    }).catch(() => null);
    if (status?.devices > 0) el.textContent = t('pushOtherDevice', { n: status.devices });
    if (Notification.permission === 'denied' && !(status?.devices > 0)) { el.textContent = '🔕 ' + deniedHelp(); return; }
    if (Notification.permission === 'granted') await syncPushSubscription();
    const { sub } = await getLocalPushSubscription();
    status = await api('/api/push/status', {
      method: 'POST', timeoutMs: 15000, body: { endpoint: sub?.endpoint || null },
    }).catch(() => status);
    if (sub && status && !keyMatches(sub, status.publicKey)) el.textContent = t('pushOutdated');
    else if (sub && status?.thisDevice) el.textContent = t('pushOn', { n: status.devices });
    else if (sub && status) el.textContent = t('pushLocalOnly');
    else if (sub) el.textContent = t('pushOn', { n: 1 });
    /* Pas d'abonnement dans CE navigateur/appli, mais le serveur en
       connaît un pour le compte : le test arrive (autre navigateur du
       même téléphone, ex. Firefox vs APK Chrome). Ne plus afficher
       « pas activées » en contradiction avec la notification reçue. */
    else if (status?.devices > 0) el.textContent = t('pushOtherDevice', { n: status.devices });
    else el.textContent = t('pushOff');
  } catch (err) { el.textContent = t('checkImpossible', { msg: err.message }); }
}
async function enablePush(e) {
  const btn = e?.currentTarget;
  /* CRITIQUE : demander l'autorisation SYNCHRONEMENT dans le geste du
     clic, avant tout await. Après des appels réseau, Chrome/Xiaomi
     considère qu'il n'y a plus de geste utilisateur et la fenêtre
     d'autorisation ne s'affiche jamais : la promesse pendait 30 s.
     C'est la régression du 26/12 21h13. */
  let permissionPromise = null;
  if (pushSupported() && Notification.permission === 'default') {
    try { permissionPromise = Notification.requestPermission(); } catch (_) { permissionPromise = null; }
  }
  queryPermissionState();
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
    /* Régression 26/12 20h54 : les notifications MARCHAIENT déjà (test
       reçu) via un abonnement existant du compte, mais « Activer /
       réparer » dans l'APK exigeait une nouvelle autorisation dont la
       fenêtre ne s'affichait jamais -> blocage puis TimeoutError.
       On vérifie donc d'abord l'existant : abonnement local présent ou
       appareil déjà connu du serveur = notifications actives, on ne
       casse pas ce qui marche en redemandant une autorisation. */
    const existing = await api('/api/push/status', {
      method: 'POST', timeoutMs: 15000, body: { endpoint: null },
    }).catch(() => null);
    const { sub: localSub } = await getLocalPushSubscription();
    pushStep(t('step1'));
    let permission = Notification.permission;
    if (localSub) permission = 'granted';
    else if (permission === 'default') {
      try {
        permission = await awaitPermission(permissionPromise || Notification.requestPermission(), 15000);
      } catch (err) {
        if (existing?.devices > 0) {
          /* Pas de fenêtre dans cette appli, mais le compte reçoit déjà :
             succès, pas d'erreur effrayante, et on envoie le test. */
          pushStep(t('pushOtherDevice', { n: existing.devices }), 'ok');
          step = 'test';
          pushStep(t('step4'));
          const data = await api('/api/push/test', { method: 'POST', timeoutMs: 20000, body: {} });
          pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
          await refreshDiagnostics();
          return;
        }
        throw err;
      }
    }
    if (permission !== 'granted') {
      if (existing?.devices > 0) {
        pushStep(t('pushOtherDevice', { n: existing.devices }), 'ok');
        step = 'test';
        pushStep(t('step4'));
        const data = await api('/api/push/test', { method: 'POST', timeoutMs: 20000, body: {} });
        pushStep(describePushResult(data), data.sent ? 'ok' : 'warn');
        await refreshDiagnostics();
        return;
      }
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
    try { ({ publicKey } = await api('/api/push/public-key', { timeoutMs: 20000 })); }
    catch (err) { throw tagged('subscribe-server', err); }
    const { devices } = await syncSubscription(reg, publicKey);
    pushStep(t('step3ok', { n: devices }), 'ok');
    await refreshDiagnostics();
    step = 'test';
    pushStep(t('step4'));
    const data = await api('/api/push/test', { method: 'POST', timeoutMs: 20000, body: {} });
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
      const { publicKey } = await api('/api/push/public-key', { timeoutMs: 20000 });
      await syncSubscription(reg, publicKey, { quiet: true });
      pushSyncedFor = me.id;
      await refreshDiagnostics();
    }
    const data = await api('/api/push/test', { method: 'POST', timeoutMs: 20000, body: {} });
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
/* Mises à jour SANS rechargement (יונתן 2026-12-30 23:38) : avant,
   checkForUpdate() et controllerchange rechargeaient la page pendant
   l'ouverture, d'où la séquence ancien écran → noir → blanc → encore
   blanc, très longue. Maintenant : aucun reload automatique. Le
   service worker met la coquille à jour en arrière-plan
   (stale-while-revalidate) et la nouvelle version s'applique à la
   prochaine ouverture, en un seul splash court. */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncPushSubscription({ force: true });
});
window.addEventListener('online', () => syncPushSubscription({ force: true }));
if ('serviceWorker' in navigator) {
  /* Pas de reg.update() force au demarrage : le navigateur verifie le
     service worker a la navigation, et l'ouverture doit rester la
     plus courte possible (page blanche, puis Taches). */
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    .catch((e) => console.error('SW', e));
  navigator.serviceWorker.addEventListener('message', async (e) => {
    if (e.data?.type === 'push-subscription-changed' && e.data.subscription && token) {
      try {
        const { publicKey } = await api('/api/push/public-key', { timeoutMs: 20000 });
        await api('/api/push/subscribe', { method: 'POST', body: { subscription: e.data.subscription, vapidPublicKey: publicKey } });
        updatePushStatus();
      } catch (_) {}
    }
  });
}
navigator.storage?.persist?.().catch(() => {});
/* Dernier état connu d'abord (instantané, splash masqué), réseau ensuite. */
restoreSnapshot();
loadAll();
