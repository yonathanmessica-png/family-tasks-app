# Famille — qui fait quoi ?

Prototype d’application familiale mobile (Android + iPhone, un seul code avec **Expo / React Native**) :
on dit **qui doit faire quoi, et quand**, et l’application envoie une **notification de rappel**.

Pensée pour les parents débordés : devoirs des enfants, rendez-vous, choses à apporter à l’école…

## Ce que fait le prototype

- **Membres de la famille** : Papa et Maman par défaut, on ajoute les enfants (ou qui on veut) par leur prénom, chacun avec sa couleur.
- **Ajouter une tâche** : titre, date et heure, assignée à **une personne, plusieurs personnes, ou toute la famille**.
- **Rappels multiples** : on peut cocher plusieurs rappels à la fois, par exemple la veille au soir (20h) **et** le matin même (7h), plus 1 heure avant.
- **Notifications locales** sur le téléphone aux moments choisis (autorisation demandée au premier lancement, canal Android « Rappels famille »). Un lien **« Tester une notification »** dans l’app envoie une notification 10 secondes plus tard pour vérifier que tout marche.
- **Cocher « fait »** : la tâche se barre et **tous** ses rappels sont annulés. On peut aussi la supprimer.
- **Liste claire** triée par date, filtrable par membre de la famille (« Toute la famille » ou une personne).
- **Stockage local** sur le téléphone (AsyncStorage) : les tâches restent après fermeture de l’app.

## Comment tester

Prérequis : [Node.js](https://nodejs.org) installé sur l’ordinateur, et l’application **Expo Go** sur le téléphone (gratuite, App Store / Google Play).

```bash
cd family-tasks-app
npm install
npx expo start
```

Puis scanner le QR code affiché avec le téléphone (même Wi-Fi que l’ordinateur) : l’app s’ouvre dans Expo Go.

> Note : les notifications locales fonctionnent dans Expo Go sur Android. Sur iPhone, Expo Go a des limites avec les notifications depuis le SDK 53 : pour tester les rappels sur iOS, il faudra un « development build » (voir plus bas). Le reste de l’app se teste normalement.

Vérifier le code :

```bash
npm run typecheck
```

## Structure du code

- `App.tsx` — l’écran principal (formulaire + liste).
- `src/types.ts` — types `Member`, `Task`, choix de rappel et calcul de l’heure du rappel.
- `src/storage.ts` — sauvegarde locale (membres et tâches).
- `src/notifications.ts` — autorisation, programmation et annulation des notifications locales.
- `app.json` — nom, identifiants Android/iOS (`com.yonathanmessica.familytasks`, à confirmer avant publication).

## Limites honnêtes du prototype

- **Un seul téléphone** : pas encore de partage entre les téléphones de la famille. La suite logique : un petit backend (comptes, famille partagée, synchronisation) et des notifications **push** envoyées aux autres membres.
- Pas encore de saisie vocale (« Rappelle à Ella ses devoirs pour vendredi ») — idée prévue pour la suite.
- Pas d’icône ni d’écran de démarrage personnalisés pour le moment.
- Les rappels dont l’heure est déjà passée ne sont pas programmés.

## Pour publier sur les stores (plus tard)

1. **Comptes développeur** (à créer par יונתן, à son nom) :
   - Apple Developer Program : 99 $/an — https://developer.apple.com/programs/
   - Google Play Console : 25 $ une fois — https://play.google.com/console/signup
2. **Builds** avec EAS (le service d’Expo) : `npm install -g eas-cli`, `eas build --platform android` / `--platform ios`.
3. **Fiches store** : nom définitif, icône, captures d’écran, description, politique de confidentialité.
4. **Soumission** : `eas submit`, puis revue Apple/Google (quelques jours en général).

Rien n’est publié et aucun compte payant n’est créé à ce stade : c’est un prototype à tester en famille d’abord.
