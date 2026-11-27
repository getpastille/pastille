---
id: PAS-6
title: Exclure des apps
status: Done
assignee: []
created_date: '2026-11-27T17:03:54Z'
updated_date: '2026-11-27T17:53:29Z'
labels:
  - confiance
dependencies: []
priority: high
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Enregistrer l'app d'origine de chaque copie; une liste d'apps exclues, appliquée côté Rust avant toute écriture. Action ⌘K: exclure l'app de cet élément.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une copie depuis une app exclue n'est pas enregistrée
- [x] #2 On exclut une app depuis un élément, et on la retire dans les réglages
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
L'app d'origine (NSWorkspace.frontmostApplication) accompagne chaque copie ; les apps exclues sont filtrées côté Rust (CaptureRules) ; action ⌘K « Exclure X », retrait dans les réglages.
<!-- SECTION:NOTES:END -->
