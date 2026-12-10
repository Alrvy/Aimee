# Recette Aimée

## Parcours réalisés

| Domaine | Fonctions livrées |
|---|---|
| Scolarité | Inscription avec parent, contrôle de capacité et de doublon, recherche paginée, import avec aperçu, réinscription, transfert, archivage et conservation de l’historique |
| Pédagogie | Affectations, créneaux avec contrôle de conflit, devoirs, supports privés, appel individuel ou par classe, justification, barèmes et coefficients |
| Publication | Brouillon, soumission, validation, publication et correction. Les résultats, l’identité scolaire et le décompte des présences sont figés dans les nouveaux bulletins |
| Bulletins | A4 français ou anglais, logo, détail des notes ou compétences, moyennes pondérées, commentaires, pagination, signatures et modèles fictifs imprimables |
| Finances | Tarifs et échéances par année et niveau, remises, factures par inscription, paiements partiels idempotents, contrepassations, reçus, dépenses et salaires |
| Portails | Administration, enseignant, élève, parent avec sélecteur d’enfant. Les données sont filtrées par l’API. Les annonces et les échanges sont limités à leurs destinataires |
| Administration | Comptes, changement de mot de passe initial, suspension des sessions, suspension de permissions par rôle, paramètres d’année, périodes, fichiers et audit |
| Exploitation | Migrations versionnées, jeu fictif, Dockerfiles, Compose, CI, sauvegarde chiffrée et restauration sur base distincte |

## Contrôles exécutés dans le cloud

- Installation verrouillée avec npm ci. Génération Prisma, migrations et seed exécutés sur PostgreSQL.
- ESLint, TypeScript strict et compilation des deux applications avec Turborepo. Les deux images Docker ont également été construites depuis leurs Dockerfiles.
- Treize résultats de test Node, comprenant le scénario parent et ses sous-tests. Tous ont réussi. Le scénario vérifie notamment les refus d’accès entre familles, l’affectation d’un enseignant, les brouillons, les opérations financières et les sessions révoquées. Les contrôles couvrent aussi la confidentialité des contrats, les cours non publiés, les supports après transfert, les exports PDF suspendus et les données d’une seconde école fictive.
- Dans Chromium, inscription par le secrétariat, saisie et soumission par un enseignant, publication par la direction, sélection de l’enfant et téléchargement du bulletin par le parent.
- Dans Chromium, encaissement et téléchargement du reçu, parcours élève à 390 pixels, changement de langue et de thème. Le test vérifie la présence d’une image dans le bulletin et le chargement du logo sur mobile.
- Vérification visuelle des deux PDF fictifs. Chacun tient sur une page A4. Une note sur 10 et des notes sur 20 sont normalisées dans l’exemple du primaire. Une absence reste distincte du zéro.
- Sauvegarde AES-256-GCM, restauration dans une autre base et comparaison des effectifs, du nombre de bulletins et du total des paiements.

## Périmètre à valider avec l’école

La répartition d’un encaissement entre plusieurs factures reste à développer. Les frais et remises sont regroupés dans une créance par inscription. Les paiements mobiles sont enregistrés par le comptable. Le rapprochement fournisseur et les envois externes SMS/email nécessitent des services officiels.

La recherche et la pagination serveur sont disponibles pour les élèves. Plusieurs autres écrans chargent les données autorisées de l’année en une fois. Un essai de charge avec les volumes attendus permettra de dimensionner ces vues. La traduction couvre la navigation et les parcours principaux. Les contenus saisis, certains référentiels et les exports tabulaires gardent leur langue d’origine.

Le calcul des moyennes, les compétences et le rendu du bulletin sont à valider par l’établissement. Le classement et les décisions de passage ne sont pas automatisés. Les modèles de documents sont définis en code, avec logo configurable. Les contrôles réalisés couvrent le développement et la recette fonctionnelle. Le déploiement HTTPS, l’examen des habilitations, la politique de conservation et la reprise du service complet restent à valider avant l’accueil de données réelles.
