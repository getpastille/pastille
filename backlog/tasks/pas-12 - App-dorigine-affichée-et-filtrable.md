---
id: PAS-12
title: App d'origine affichée et filtrable
status: Done
assignee: []
created_date: '2026-11-27T17:03:55Z'
updated_date: '2026-11-27T17:53:30Z'
labels:
  - contenu
dependencies: []
priority: medium
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Afficher l'app d'où vient la copie sur la ligne; filtrer avec app:Nom dans la recherche.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 La ligne montre l'app d'origine
- [x] #2 La recherche app:safari ne garde que les copies de Safari
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
La ligne montre l'app ; app:nom filtre (src/entries.ts parseQuery).
<!-- SECTION:NOTES:END -->
