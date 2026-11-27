---
id: PAS-13
title: Liens nettoyés au collage
status: Done
assignee: []
created_date: '2026-11-27T17:03:55Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - touche
dependencies: []
priority: medium
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Loi de Tesler: retirer utm_*, fbclid, gclid, mc_eid… au collage; ⌥↵ colle l'original.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Un lien avec utm_source se colle sans
- [x] #2 ⌥↵ colle le lien d'origine
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/tidy.js cleanUrl ; vérifié en natif dans TextEdit.
<!-- SECTION:NOTES:END -->
