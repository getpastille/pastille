---
id: PAS-2
title: Test e2e natif macOS (vraie app, vrai presse-papier)
status: Done
assignee: []
created_date: '2026-11-27T17:03:53Z'
updated_date: '2026-11-27T18:16:05Z'
labels:
  - e2e
  - macos
dependencies: []
priority: high
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Script qui installe l'app signée et vérifie: copier, ⌘P, ↵ colle dans TextEdit; un mot de passe marqué Concealed n'entre pas dans l'historique; un lien est nettoyé au collage.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 scripts/e2e-macos.sh passe sur la machine du porteur
- [x] #2 Aucun plantage pendant le scénario (aucun nouveau rapport .ips)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
scripts/e2e-macos.sh : 13 vérifications sur l'app installée (coller, lien nettoyé, recherche, mot de passe ignoré avec témoin positif, pastille://, HTML, fichiers, chiffrement, relance après plantage, aucun rapport de plantage). Toutes passent le 2026-11-27.

Le 2026-11-27, le script a été retiré : il pilotait le clavier, les fenêtres et le presse-papier du porteur. Sa couverture native passe dans les tests Rust de macos.rs, sur un presse-papier privé (invisible) ; le reste par Playwright headless.
<!-- SECTION:NOTES:END -->
