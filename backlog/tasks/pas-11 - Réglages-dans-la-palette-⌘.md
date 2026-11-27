---
id: PAS-11
title: Réglages dans la palette (⌘,)
status: Done
assignee: []
created_date: '2026-11-27T17:03:55Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - ui
dependencies: []
priority: medium
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Langue, raccourci d'ouverture (⌘P, ⇧⌘V, ⌥⌘V, ⌃⌘V), durée de conservation, apps exclues, nettoyages, lancement au démarrage, pause.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Chaque réglage est appliqué sans relancer l'app
- [x] #2 Les réglages survivent à un redémarrage
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Feuille Settings ; settings.json côté Rust (settings.rs), appliqué sans relance : raccourci réenregistré, règles de capture, LaunchAgent. Raccourci ⇧⌘V vérifié sur l'app installée.
<!-- SECTION:NOTES:END -->
