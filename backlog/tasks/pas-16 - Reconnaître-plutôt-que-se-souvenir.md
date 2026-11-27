---
id: PAS-16
title: Reconnaître plutôt que se souvenir
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - touche
  - ui
dependencies: []
priority: medium
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une couleur montre sa pastille, un lien son domaine, un chemin le nom du fichier, un e-mail son adresse.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 #4f46e5 affiche une pastille de cette couleur
- [x] #2 Un lien affiche son domaine en second
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/recognize.js : pastille de couleur, domaine, e-mail, noms de fichiers.
<!-- SECTION:NOTES:END -->
