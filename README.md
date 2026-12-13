# Veille IA frugale – appli

Application web installable (PWA) qui affiche les **alertes urgentes** et les **briefs validés** de la veille IA frugale, et envoie des notifications sur le téléphone.

- Ce dépôt est **public** : il ne contient que des contenus publics (titres, liens, briefs validés).
- `data.json` est mis à jour automatiquement par n8n (dépôt privé `Veille-IA-frugale`).
- Les notifications passent par OneSignal ; l'identifiant d'appli dans `index.html` n'est pas un secret. La clé de l'API REST de OneSignal reste dans n8n.
