# API Aimée

L’API REST utilise le préfixe `/api/v1`. Le navigateur appelle ce chemin sur le serveur web, qui relaie la requête à NestJS. La documentation interactive de développement est servie par NestJS sur le port 3001 au chemin `/api/docs`.

Les mutations JSON exigent `Content-Type: application/json`, le cookie de session et l’en-tête `x-aimee-request: 1`. La connexion crée le cookie. Les dépôts de fichiers utilisent le même en-tête et un corps multipart. Les documents sont lus avec la session du demandeur. Les sessions expirent au bout de huit heures. La déconnexion, la désactivation d’un compte et le changement de mot de passe révoquent les sessions concernées.

| Ressource                                               | Opérations                                                                                                                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth/login`, `auth/me`, `auth/logout`, `auth/password` | Connexion par email et mot de passe, profil courant, fermeture et changement facultatif du mot de passe                                                                   |
| `workspace`                                             | Vue de l’espace autorisé, filtrable par `year`, `period` et `child`. Un parent est toujours limité à ses enfants                                           |
| `students`                                              | GET avec `q`, `class`, `year`, `sort=asc/desc`, `page` et `size` de 1 à 100. Réponse avec `items`, `total`, `page` et `size`                               |
| `enrollments`                                           | POST avec `firstName`, `lastName`, `birthDate`, `classId` et éventuellement `parentId`, `contact`, `discount`. Pour une réinscription, fournir `studentId` |
| `enrollments/import`                                    | POST de `classId`, `csv`, `commit`. Prévisualisation puis insertion atomique de 100 lignes maximum, au format prénom;nom;AAAA-MM-JJ                        |
| `enrollments/:id/transfer`, `students/:id/archive`      | Transfert pour l’année en cours ou archivage. Les inscriptions, notes et écritures restent consultables                                                    |
| `classes`, `assignments`, `timetable`, `homework`       | Référentiels, affectations, cours hebdomadaires et devoirs. Les heures de début et fin sont des minutes depuis minuit                                      |
| `attendance`, `attendance/batch`                        | Appel individuel avec justification ou validation atomique d’une classe entière                                                                            |
| `assessments`, `grades`, `assessments/:id/status`       | Barème et poids positifs, saisie, soumission, validation, publication, réouverture. Les publications produisent des instantanés versionnés                 |
| `invoices`, `payments`, `payments/:id/reverse`          | Lecture des créances, encaissement et contrepassation. Une clé UUID `requestKey` identifie un paiement et doit être réutilisée lors d’une relance          |
| `finance/schedules`, `expenses`, `finance/salaries`     | Frais par année et niveau, dépenses, paie par salarié et mois                                                                                              |
| `reports`, `documents/:kind/:id`                        | Bulletins disponibles et PDF individuels. Types disponibles : `report`, `receipt`, `certificate`, `card`                                                   |
| `documents/export/:kind`, `print/:kind`                 | Exports élèves et finances, CSV ou XLSX. Rapports PDF de classe, présence, emploi du temps et finances                                                     |
| `files`, `files/:id`                                    | Dépôt et téléchargement protégés de PDF, PNG ou JPEG. Taille maximale de 2 Mio                                                                             |
| `announcements`, `announcements/:id/read`, `messages`   | Annonces ciblées, état de lecture et échanges autorisés parent–personnel                                                                                   |
| `users`, `users/:id/toggle`, `settings/*`, `audit`      | Comptes, droits, paramètres et journal des opérations                                                                                                      |

La direction et l’administration peuvent modifier une classe avec `POST classes/:id/edit` et supprimer une classe vide avec `POST classes/:id/delete`. Les inscriptions, les affectations et les annonces empêchent sa suppression. Une capacité nulle retire la limite de places.

L’administration peut modifier le nom et l’adresse e-mail avec `POST users/:id/edit`. La suppression avec `POST users/:id/delete` retire le compte des listes et révoque ses sessions. Les enregistrements historiques gardent leur lien avec cet utilisateur. Les options `POST settings/restore-school` et `POST settings/restore-logo` rétablissent respectivement les coordonnées Aimée et le logo livré.

### Exemple de paiement

```json
{
  "invoiceId": "ID_DE_LA_CREANCE",
  "amount": 10000,
  "method": "Wave",
  "requestKey": "d68b99b4-85c1-4198-b33f-a329ac73bb27"
}
```

Pour une créance de 25 000 XOF, le solde après cet encaissement est de 15 000 XOF. Le reçu PDF utilise l’identifiant du paiement. Une annulation génère une écriture de signe opposé reliée au paiement original. Les soldes sont calculés à partir des écritures.

Une requête invalide reçoit un statut 400, une session absente ou révoquée un statut 401, un rôle interdit un statut 403. Une ressource non visible peut donner un statut 404. Les réponses d’erreur exposent un champ `message`.
