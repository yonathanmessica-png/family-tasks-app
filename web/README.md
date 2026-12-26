# HomeFlow — appli web installable (PWA), sans payer Apple 🏠

Version web de l’appli familiale de tâches : qui doit faire quoi, tâches
récurrentes (tous les jours, jours de semaine choisis, jour du mois),
rappels anticipés flexibles (à l’heure même, 10/15/20/30 min avant, 1h
avant, veille 20h, matin 7h — plusieurs possibles, aucune notification à
la création), notifications push, rôles **admin**
(Papa et Maman : créer/supprimer, gérer les membres) et **normal**
(les enfants : voir leurs tâches, cocher « fait », pas de suppression).

Elle s’installe depuis le navigateur, avec une vraie icône sur l’écran
d’accueil, en plein écran — **sans les 99 $/an d’Apple**, y compris sur
iPhone (notifications Web Push depuis iOS 16.4, à condition d’avoir
ajouté l’appli à l’écran d’accueil).

## Lancer en local

```bash
cd web
npm install
npm start        # http://localhost:8080
npm test         # tests bout en bout
```

Le premier compte créé devient **admin**. Ensuite, l’admin crée les
comptes des autres membres dans l’onglet **Famille** (ou ils s’inscrivent
avec le code famille affiché aux admins).

Données : si `DATABASE_URL` est défini, tout l'état (comptes, tâches,
sessions, abonnements push, clés VAPID, code famille, traductions) est
stocké dans Postgres (table `family_tasks_state`, une ligne JSONB,
écritures sérialisées et atomiques) et survit aux redéploiements.
Sans `DATABASE_URL`, fichier JSON local `web/data/db.json` (ou
`$DATA_DIR`) : pratique en local/tests, mais **éphémère sur Render**.
Si `DATABASE_URL` est défini mais injoignable, le serveur refuse de
démarrer plutôt que de repartir sur le disque éphémère et de perdre
les comptes en silence. Clés VAPID générées automatiquement et
persistées dans la même base ; on peut aussi les fournir par
`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`.

## Installer sur les téléphones

**iPhone (Yair)** — important, les notifications iOS exigent cette étape :
1. Ouvrir le lien de l’appli dans **Safari**.
2. **Partager** ⬆️ → **« Sur l’écran d’accueil »** → **Ajouter**.
3. Ouvrir l’appli depuis la nouvelle icône, se connecter.
4. Onglet **Famille** → **Activer les notifications** → Autoriser.

**Android (Ella)** :
1. Ouvrir le lien dans **Chrome**.
2. Menu **⋮** → **« Installer l’application »** (ou le bouton d’installation dans l’appli).
3. Ouvrir l’appli depuis son icône, se connecter.
4. Onglet **Famille** → **Activer les notifications**.

**Voix** : bouton 🎙️ dans l’onglet Ajouter. Dictée directe sur Chrome
Android (Web Speech API) ; sur iPhone, utiliser le micro du clavier.

## Hébergement permanent (gratuit / quasi gratuit)

Choix retenu : **Render** (plan gratuit), parce qu’il lance un serveur
Node permanent depuis GitHub sans carte bancaire, ce qu’exigent les
rappels programmés et le Web Push. Un fichier `render.yaml` est fourni
à la racine du dépôt.

Étapes pour יונתן (une seule fois, ~5 minutes) :
1. Aller sur https://render.com et créer un compte gratuit
   (connexion avec GitHub, c’est le plus simple).
2. **New +** → **Blueprint** → choisir le dépôt `family-tasks-app`.
3. Render lit `render.yaml`, crée le service `family-tasks-web` et déploie.
4. L’URL publique s’affiche (du type `https://family-tasks-web.onrender.com`) :
   c’est le lien à ouvrir sur les téléphones de la famille.

⚠️ Le disque Render gratuit est **éphémère** : sans base externe,
comptes, tâches et clés VAPID repartent de zéro à chaque
redéploiement, et l'écran « Crée ton compte admin » réapparaît. La
solution gratuite retenue : **Neon Postgres** (plan Free permanent,
sans carte bancaire, 1 Go de stockage, 100 CU-heures/mois — très
largement assez pour une famille ; la base s'endort après 5 minutes
sans requête et se réveille à la suivante, les données restent).

### À faire une seule fois par יונתן (~5 minutes, gratuit, sans carte)

1. Aller sur https://neon.com → **Sign up** (avec GitHub ou Google),
   plan **Free**, aucune carte demandée.
2. **Create project** : nom `famille`, région Europe (Frankfurt) si
   proposée, puis **Create**.
3. Sur le tableau de bord du projet, bouton **Connect** : cocher
   **Pooled connection** si l'option existe, puis copier la chaîne de
   connexion complète (elle commence par `postgresql://` et contient
   `sslmode=require`). C'est un secret : ne pas la partager, ne pas
   la mettre dans GitHub.
4. Aller sur https://dashboard.render.com → service
   **family-tasks-web** → **Environment** → **Add Environment
   Variable** : clé `DATABASE_URL`, valeur = la chaîne copiée →
   **Save, rebuild, and deploy**.
5. Attendre la fin du déploiement, ouvrir
   https://family-tasks-web.onrender.com : l'écran « Crée ton compte
   admin » apparaît **une dernière fois** (la base Neon est vide).
   Créer le compte admin, puis les comptes de la famille dans
   l'onglet Famille, chacun avec sa langue.
6. Ensuite, c'est fini : les redéploiements et redémarrages Render ne
   perdent plus rien. Sur le téléphone d'Ella ou de Yair, l'appli
   affiche directement l'écran **« Se connecter »** (identifiant +
   mot de passe), plus jamais la création de compte admin.

Vérification possible : ouvrir
https://family-tasks-web.onrender.com/api/health — la réponse doit
contenir `"storage":"postgres"` et `"persistent":true`. Si le service
ne démarre pas après l'ajout de `DATABASE_URL`, vérifier dans Render
→ **Logs** : le message dit si la base est injoignable (chaîne mal
copiée), et le serveur préfère ne pas démarrer plutôt que d'effacer
les comptes en repartant sur le disque éphémère.

Limite restante du gratuit Render : le service web s'endort après
~15 minutes sans visite, donc premier chargement lent et rappel
possiblement en retard si le serveur dormait à l'heure dite. Les
données, elles, ne sont plus perdues.

Alternative quasi gratuite plus fiable pour le serveur web : **Fly.io**
avec le `Dockerfile` de ce dossier et un volume monté sur `/data`
(`DATA_DIR=/data`), ou le même `DATABASE_URL` Neon.

## Langues français / hébreu et traduction des tâches

Chaque compte a une langue (`fr` par défaut, ou `he`), choisie par l'admin
à l'ajout d'un membre, à l'inscription avec le code famille, modifiable
ensuite par l'admin pour chaque membre et par chacun pour lui-même
(onglet Famille). L'interface hébreu est en RTL complet, dates/heures
formatées selon la langue, notifications push dans la langue du
destinataire.

Quand une tâche est créée, son titre est traduit automatiquement dans
l'autre langue et les deux versions sont stockées : chacun voit la tâche
dans sa langue (liste + notifications), avec le texte original en petit
sous la traduction. Traduction côté serveur, gratuite sans clé : endpoint
Google Translate non officiel, repli MyMemory (quota quotidien par IP),
cache persistant, timeout 2,5 s, et repli sur le texte original en cas
d'échec — la création d'une tâche n'est jamais bloquée. Point de
branchement pour un autre fournisseur : `translateViaApi()` dans
`server.js`.
