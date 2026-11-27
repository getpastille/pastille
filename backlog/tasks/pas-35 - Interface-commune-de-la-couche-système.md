---
id: PAS-35
title: Interface commune de la couche système
status: To Do
assignee: []
created_date: '2026-11-27T20:22:21Z'
labels:
  - architecture
milestone: m-0
dependencies: []
priority: high
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Définir en Rust un trait de couche système (surveiller, écrire, coller, raccourci, ouvrir la palette) et y ranger le code macOS et X11 actuel, sans changer leur comportement.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le code macOS et X11 passe par le trait, choisi selon la plateforme
- [ ] #2 Les tests e2e macOS (pas-2) passent sans modification
- [ ] #3 Une implémentation factice sert aux tests
<!-- AC:END -->
