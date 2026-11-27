---
id: PAS-4
title: 'Interface repensée: sobre, une action principale, menu d''actions ⌘K'
status: Done
assignee: []
created_date: '2026-11-27T17:03:54Z'
updated_date: '2026-11-27T17:53:29Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Repartir de zéro selon les notes Cognitio: loi de Hick (une action visible, le reste dans ⌘K), Von Restorff (une seule couleur, la pastille marque l'élément qui sera collé), reconnaissance plutôt que rappel, regroupement par jour, thèmes clair et sombre du système. Pas de logo ni de pied encombré.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Recherche seule en haut, filtre de type en un seul contrôle
- [x] #2 ↵ colle; ⌘K liste toutes les actions avec leur raccourci
- [x] #3 Clair et sombre suivent macOS
- [x] #4 Plus de mention 100 % local
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Recherche + un sélecteur de type, onglets en mots, une ligne d'état, ⌘K liste les actions (src/actions.ts). Thèmes clair et sombre via prefers-color-scheme. Notes Cognitio : loi de Hick, effet Von Restorff, Newsletter sign-up (reconnaissance plutôt que rappel).
<!-- SECTION:NOTES:END -->
