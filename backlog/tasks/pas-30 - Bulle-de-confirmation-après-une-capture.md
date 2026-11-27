---
id: PAS-30
title: Bulle de confirmation après une capture
status: In Progress
assignee: []
created_date: '2026-11-27T18:59:12Z'
updated_date: '2026-11-27T19:36:37Z'
labels:
  - capture
dependencies: []
references:
  - https://claude.ai/artifact/F7GLXsUDCVHkCWNmFgoZim
priority: medium
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une petite bulle près du curseur, deux secondes, dit ce qui a été copié : « Texte copié · 4 lignes » ou « Aucun texte trouvé · image copiée ». Elle ne prend pas le focus et la palette ne s'ouvre pas.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Après une capture, une bulle s'affiche près du curseur puis disparaît
- [ ] #2 La bulle ne prend pas le focus de l'app en cours
- [x] #3 Le texte de la bulle dit texte ou image et le nombre de lignes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
toast.rs : fenêtre « toast » créée cachée au démarrage, non focusable, ignore la souris, placée près du pointeur, cachée après 2 s ; toast.html + bubble.ts (textes en/fr testés). À vérifier en main propre : qu'elle apparaît et ne vole pas le focus.
<!-- SECTION:NOTES:END -->
