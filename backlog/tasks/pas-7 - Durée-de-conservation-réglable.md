---
id: PAS-7
title: Durée de conservation réglable
status: Done
assignee: []
created_date: '2026-11-27T17:03:54Z'
updated_date: '2026-11-27T17:53:29Z'
labels:
  - confiance
dependencies: []
priority: high
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Effacer après un jour, une semaine, un mois, trois mois ou jamais; les éléments gardés (★) restent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les éléments trop vieux disparaissent au lancement et chaque heure
- [x] #2 Les éléments gardés ne sont jamais effacés
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/retention.js (prune) appliqué au chargement et toutes les 5 minutes ; choix 1 j, 7 j, 30 j, 90 j ou toujours.
<!-- SECTION:NOTES:END -->
