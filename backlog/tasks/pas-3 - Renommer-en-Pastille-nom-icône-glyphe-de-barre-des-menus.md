---
id: PAS-3
title: 'Renommer en Pastille: nom, icône, glyphe de barre des menus'
status: Done
assignee: []
created_date: '2026-11-27T17:03:54Z'
updated_date: '2026-11-27T17:53:29Z'
labels:
  - identite
dependencies: []
priority: high
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Nom produit Pastille, icône d'app (papiers empilés + pastille), glyphe monochrome template pour la barre des menus. Garder l'identifiant de bundle pour ne perdre ni l'historique ni l'autorisation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L'app s'installe en /Applications/Pastille.app et se lance au démarrage
- [x] #2 L'icône de la barre des menus est un glyphe template qui suit le thème
- [x] #3 Historique et autorisation Accessibilité conservés
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
productName et mainBinaryName Pastille, icône d'app et glyphes template tray (icons/source/*.svg, rendus par rsvg-convert). Identifiant de bundle conservé : io.github.perloudo.clipdeck, donc historique et autorisation gardés.
<!-- SECTION:NOTES:END -->
