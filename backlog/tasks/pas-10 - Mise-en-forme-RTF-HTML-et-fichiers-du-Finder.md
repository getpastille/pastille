---
id: PAS-10
title: Mise en forme (RTF, HTML) et fichiers du Finder
status: Done
assignee: []
created_date: '2026-11-27T17:03:55Z'
updated_date: '2026-11-27T18:16:06Z'
labels:
  - contenu
  - macos
dependencies: []
priority: medium
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Garder le HTML/RTF à côté du texte, et les fichiers copiés dans le Finder. ↵ recolle tel quel; ⌥↵ colle en texte brut.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Un texte riche recollé garde sa mise en forme
- [x] #2 Des fichiers copiés dans le Finder se recollent dans le Finder
- [x] #3 ⌥↵ colle le texte brut
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
macos.rs lit public.html, public.rtf et public.file-url, et les réécrit (writeObjects pour les fichiers). Vérifié en natif par scripts/e2e-macos.sh.

Vérification native désormais dans les tests de macos.rs (presse-papier privé).
<!-- SECTION:NOTES:END -->
