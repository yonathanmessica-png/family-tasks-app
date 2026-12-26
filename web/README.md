# Famille — appli web installable (PWA), sans payer Apple 🏠

Version web de l’appli familiale de tâches : qui doit faire quoi, rappels
(veille 20h, matin 7h, 1h avant), notifications push, rôles **admin**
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

Données : fichier JSON dans `web/data/db.json` (ou `$DATA_DIR`).
Clés VAPID générées automatiquement et persistées ; on peut aussi les
fournir par `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT`.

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

⚠️ Limites honnêtes du plan gratuit Render :
- Le service **s’endort** après ~15 minutes sans visite : le premier
  chargement peut prendre ~1 minute, et un rappel peut partir en retard
  si le serveur dormait à l’heure dite. Une visite dans l’appli le réveille.
- Le disque est **éphémère** : à chaque redéploiement, comptes et tâches
  repartent de zéro. Pour une vraie persistance, passer au plan payant
  avec disque, ou héberger avec le `Dockerfile` fourni sur un petit
  serveur avec volume (par exemple Fly.io, quasi gratuit, mais demande
  une carte bancaire).

Alternative quasi gratuite plus fiable : **Fly.io** avec le `Dockerfile`
de ce dossier et un volume monté sur `/data` (`DATA_DIR=/data`).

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
