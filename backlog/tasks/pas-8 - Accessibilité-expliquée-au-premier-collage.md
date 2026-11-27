---
id: PAS-8
title: Accessibilité expliquée au premier collage
status: Done
assignee: []
created_date: '2026-11-27T17:03:54Z'
updated_date: '2026-11-27T17:53:29Z'
labels:
  - onboarding
  - macos
dependencies: []
priority: high
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Note Hopper: demander quand la personne voit l'intérêt. Si l'app n'a pas l'autorisation, une carte dans la palette explique pourquoi et ouvre le bon réglage, au lieu du seul dialogue système.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sans autorisation, ↵ montre la carte au lieu d'échouer en silence
- [x] #2 Le bouton ouvre Réglages > Confidentialité > Accessibilité
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
accessibility_status (AXIsProcessTrusted) avant chaque collage ; carte « Allow pasting » avec Ouvrir les Réglages et Copier seulement ; elle se ferme dès que l'autorisation arrive.
<!-- SECTION:NOTES:END -->
