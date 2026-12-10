# Groupe Scolaire Aimée

Application de gestion scolaire issue de l’archive DMTK fournie, avec son propre dépôt, sa propre base et ses propres secrets. Le socle utilise Next.js, NestJS, Prisma et PostgreSQL.

## Développement local

Avec Node.js 24 et npm 11, lancer depuis la racine du dépôt.

```sh
npm ci
node scripts/setup-local.mjs
npm run db:generate
npm run db:start
```

Laisser PostgreSQL ouvert et exécuter dans un autre terminal.

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Ouvrir le web sur le port 3000. Le mode démonstration local propose des comptes fictifs. La base locale Aimée écoute sur le port 5542. Les identifiants locaux sont générés lors du premier lancement.

## Vérifications

```sh
npm run lint
npm run typecheck
npm test
CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e
```

Définir `CHROMIUM_PATH` si Chromium est fourni par le système. Avec le navigateur Playwright installé via `npx playwright install chromium`, cette variable est facultative. Les tests créent des bases temporaires dans le serveur PostgreSQL de développement et vérifient également la restauration chiffrée.

## Prévisualisation privée du classeur

```sh
# Python 3.11 ou ultérieur
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-import.txt
.venv/bin/python -m unittest discover -s tests -v
.venv/bin/python tools/preview_finances.py /chemin/prive/classeur.xlsx
```

La prévisualisation est en lecture seule. Elle renvoie des coordonnées Excel, les écarts de rapprochement et des totaux sans émettre les noms. Garder le classeur et le rapport dans un espace privé autorisé.

## Déploiement

Voir [Exploitation et sauvegardes](docs/EXPLOITATION.md) et [État de la livraison Aimée](docs/AIMEE.md).
