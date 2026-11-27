---
id: PAS-17
title: Rafales regroupées
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:31Z'
labels:
  - touche
  - ui
dependencies: []
priority: low
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Au moins trois copies successives de la même app à moins de deux minutes d'écart forment un groupe repliable, qu'on peut envoyer d'un coup dans la pile.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le groupe se déplie avec → et se replie avec ←
- [x] #2 ⇧↵ sur un groupe met tous ses éléments dans la pile
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/bursts.js : au moins 3 copies d'une même app à moins de 2 minutes ; → déplie, ← replie, ⇧↵ empile le groupe.
<!-- SECTION:NOTES:END -->
