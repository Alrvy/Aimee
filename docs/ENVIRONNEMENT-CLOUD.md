# Configuration cloud proposée

Utiliser le dépôt déjà présent dans `/workspace/Aimee`. Chaque tâche cloud est isolée. Un worktree supplémentaire se crée uniquement sur demande explicite.

## Installation

```sh
set -eu
cd /workspace/Aimee
npm_config_cache=/tmp/aimee-npm npm ci --no-audit --no-fund
node scripts/setup-local.mjs
npm run db:generate
```

## Démarrage

Depuis la même racine, vérifier les services actifs. Pour la base de démonstration locale, démarrer `npm run db:start` dans un processus persistant si PostgreSQL est arrêté. Attendre le message **PostgreSQL ready**. Exécuter `npm run db:migrate` et `npm run db:seed`. Lancer `npm run dev` dans un deuxième processus persistant si les serveurs sont arrêtés.

Vérifier le tableau de bord sur le port 3000 et un dossier PDF depuis **Documents** avec un compte administrateur de recette. L’API sur le port 3001 expose `/api/v1/auth/mode`. Les procédures générales figurent dans le README. Les secrets et les données réelles doivent être fournis par les réglages sécurisés de l’environnement.
