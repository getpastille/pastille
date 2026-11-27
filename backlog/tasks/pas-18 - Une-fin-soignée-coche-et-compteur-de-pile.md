---
id: PAS-18
title: 'Une fin soignée: coche et compteur de pile'
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:31Z'
labels:
  - touche
  - macos
dependencies: []
priority: low
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Règle pic-fin et effet Zeigarnik: une coche dans la barre des menus après un collage; pendant la pile, n restants affichés à côté de l'icône.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une coche apparaît une demi-seconde après chaque collage
- [x] #2 La barre des menus affiche le nombre d'éléments restant dans la pile
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
tray.rs : glyphe coche pendant 700 ms après un collage, titre = nombre d'éléments dans la pile. Vu dans la barre des menus le 2026-11-27.
<!-- SECTION:NOTES:END -->
