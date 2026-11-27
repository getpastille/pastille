---
id: PAS-15
title: Secrets masqués, puis oubliés
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - touche
  - confiance
dependencies: []
priority: medium
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ce qui ressemble à une clé (sk-, ghp_, xox, AKIA, JWT…) est masqué et s'efface après une heure; la ligne d'état dit combien ont été protégés.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une clé s'affiche en •••• et se colle normalement
- [x] #2 Elle disparaît de l'historique après une heure
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/secrets.js (préfixes publiés : sk-, ghp_, xox, AKIA, AIza, glpat-, JWT, clés privées) ; masqué dans la liste, effacé après une heure.
<!-- SECTION:NOTES:END -->
