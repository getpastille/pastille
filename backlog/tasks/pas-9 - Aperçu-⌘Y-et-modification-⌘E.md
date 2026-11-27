---
id: PAS-9
title: Aperçu (⌘Y) et modification (⌘E)
status: Done
assignee: []
created_date: '2026-11-27T17:03:55Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - ui
dependencies: []
priority: medium
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Voir l'élément en entier (texte long, image en grand, fichiers); modifier un texte puis le coller.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ⌘Y ouvre et ferme l'aperçu
- [x] #2 ⌘E ouvre l'éditeur; ⌘↵ enregistre et colle; Échap annule
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Feuilles Preview (⌘Y) et Edit (⌘E, ⌘↵ enregistre et colle) ; core/model.js editItem.
<!-- SECTION:NOTES:END -->
