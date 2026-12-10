# État de la livraison Aimée

La version de départ provient de l’archive `dmtk-school-management-main.zip` fournie par le porteur du projet. Le ZIP n’indique pas de version de publication vérifiable. La copie Aimée utilise des noms de services, une base locale, un cookie de session et des chemins de sauvegarde dédiés.

Les quatre cycles sont disponibles. Les deux périmètres de direction permettent actuellement une consultation des dossiers et rapports de leurs cycles. L’administration conserve les opérations transversales. Le périmètre maternelle ne comprend pas la crèche tant que son rattachement n’est pas décidé.

Les échéances des nouvelles inscriptions dérivent des seuls tarifs validés de l’année et du niveau. Les valeurs financières du classeur client ne sont pas utilisées comme tarifs. Un paiement excédentaire requiert de choisir explicitement l’avance. La contrepassation conserve l’écriture originale et inverse les affectations. La caisse conserve des versements séparés des dépenses.

Le logo est un recadrage de l’annexe fournie. L’arrière-plan reste graphique en attendant la photographie de l’école. Les coordonnées administratives définitives et les modèles PDF sont à vérifier avec l’établissement avant exploitation. La carte individuelle est disponible sur activation dans les paramètres, après confirmation du sens de « carte scolaire » par l’établissement.

Les opérations historiques passent par une prévisualisation locale, une sélection privée de cellules et une confirmation dans Finances. Le lot historique est transactionnel, idempotent pour la même source et annulable. Les dates de paiement inconnues restent vides. Les montants historiques sont présentés séparément des créances et des mouvements courants. Les destinations des versements et le rapprochement entre historique et caisse courante restent à valider avec la comptabilité. Les tarifs cantine et livres sont associés explicitement à un élève. Le tableau suit les échéances, les paiements affectés et la remise, et propose un export. La présence, les repas, le repos et les observations sont suivis dans la petite enfance. Le pointage individuel par service de cantine et la validation métier des bulletins restent à finaliser.

Préparer une instance de recette isolée, puis valider la configuration des rôles, les tarifs et l’année scolaire, les modèles PDF, les sauvegardes et l’hébergement. Relancer les tests après toute modification de la base ou de la configuration.

## Reprise Excel en recette

Lancer la prévisualisation sur le classeur privé. Utiliser les coordonnées du rapport pour construire un fichier de décisions privé. Vérifier chaque dossier par son identifiant d’inscription, notamment pour les homonymes. Un paiement historique peut rester sans date si la date n’est pas connue. Une dépense et un versement exigent une date. La destination d’un versement doit être confirmée.

Exemple synthétique de fichier de décisions. Remplacer les identifiants et l’empreinte SHA-256 par ceux du classeur et de l’année validés. Utiliser un nom stable pour la source de la campagne de reprise.

```json
{
  "source": "reprise-maternelle",
  "yearId": "annee-de-recette",
  "workbookHash": "empreinte-sha256-du-classeur",
  "selections": [
    {"sheet": "Petite Section", "cell": "E3", "enrollmentId": "inscription-de-recette"}
  ]
}
```

```sh
python -m tools.prepare_finances /chemin/prive/classeur.xlsx /chemin/prive/decisions.json /chemin/prive/lot.json
```

Coller le JSON du lot dans **Finances → Reprise de l’historique Excel**, prévisualiser et comparer les totaux au rapport, puis approuver. Le lot n’applique aucun tarif et ne génère ni créance ni reçu historique. Son annulation conserve la trace en base. Ne jamais copier le classeur, le fichier de décisions ou le lot dans le dépôt.

## Vérifications de recette

Compilation du web et de l’API, contrôle TypeScript, lint, deux tests Python du classeur, 15 tests serveur PostgreSQL et parcours navigateur Chromium. La recette couvre le cloisonnement entre cycles, les PDF, la carte désactivée puis activée, les paiements concurrents, les avances et contrepassations, la cantine et les livres, la reprise d’historique avec annulation et la restauration d’une sauvegarde chiffrée. Elle emploie exclusivement des données synthétiques.

Les deux images Docker ont été construites dans le cloud avec le certificat du proxy monté comme secret de build. Le démarrage Compose a été testé sur une base PostgreSQL isolée, vide de dossiers élèves, avec le mode démonstration désactivé, initialisation d’un compte temporaire et cookie de session sécurisé. Les conteneurs et la base temporaires de ce test ont été supprimés.
