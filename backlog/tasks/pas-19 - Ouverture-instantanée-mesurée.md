---
id: PAS-19
title: Ouverture instantanée, mesurée
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:31Z'
labels:
  - perf
dependencies: []
priority: low
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Seuil de Doherty: mesurer le temps d'ouverture à chaque fois, l'afficher dans les réglages, avertir au-delà de 400 ms.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les réglages montrent la médiane des dernières ouvertures
- [x] #2 Une ouverture au-delà de 400 ms est journalisée
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
'opened' porte l'heure d'ouverture ; médiane des 20 dernières dans les réglages (75 ms mesurés) ; au-delà de 400 ms, report_open journalise.
<!-- SECTION:NOTES:END -->
