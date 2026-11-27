---
id: PAS-28
title: Une capture garde l'image et le texte
status: Done
assignee: []
created_date: '2026-11-27T18:59:12Z'
updated_date: '2026-11-27T19:36:37Z'
labels:
  - capture
dependencies: []
references:
  - https://claude.ai/artifact/F7GLXsUDCVHkCWNmFgoZim
priority: medium
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Rien n'est perdu : ↵ colle le texte recollé en paragraphes, ⌥↵ le texte tel que lu, ⌘K « Coller l'image » colle l'image. Sur une image de l'historique, ⌘K « Coller le texte » colle son texte lu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 ↵ sur une capture colle le texte avec les lignes recollées
- [x] #2 ⌥↵ colle les lignes telles que lues
- [x] #3 ⌘K propose Coller l'image sur une capture et Coller le texte sur une image lue
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
core/tidy.js : une capture se recolle comme un PDF ; options asImage / asText ; ⌘K « Coller l'image » et « Coller le texte lu ». Tests core + e2e.
<!-- SECTION:NOTES:END -->
