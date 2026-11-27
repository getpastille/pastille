---
id: PAS-14
title: Texte de PDF recollé
status: Done
assignee: []
created_date: '2026-11-27T17:03:56Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - touche
dependencies: []
priority: medium
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Un paragraphe copié d'un PDF arrive coupé en lignes et en mots coupés; le recoller en un bloc au collage. Pas pour le code.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Lignes coupées et césures sont recollées
- [x] #2 Les paragraphes et le code restent intacts
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/src/tidy.js rejoinLines, appliqué aux copies venant d'un lecteur PDF (PDF_READERS).
<!-- SECTION:NOTES:END -->
