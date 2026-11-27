---
id: PAS-25
title: Survivre à l'alerte presse-papiers de macOS 26
status: To Do
assignee: []
created_date: '2026-11-27T20:14:10Z'
labels:
  - vie-privée
  - macos
dependencies: []
references:
  - >-
    https://developer.apple.com/documentation/appkit/nspasteboard/accessbehavior-swift.enum/default.md
  - https://mjtsai.com/blog/2025/05/12/pasteboard-privacy-preview-in-macos-15-4
priority: high
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
macOS 26 ajoute NSPasteboard.accessBehavior : lire le presse-papiers général sans action de l'utilisateur affichera une alerte. Pas encore imposé par défaut, mais Pastille lit en continu et serait touchée la première.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Avec l'alerte activée par defaults, Pastille détecte l'état (accessBehavior) et l'explique au porteur
- [ ] #2 Les API detect… servent à connaître le type de contenu sans le lire quand c'est possible
- [ ] #3 Un écran d'explication guide vers le réglage, comme pour l'Accessibilité
<!-- AC:END -->
