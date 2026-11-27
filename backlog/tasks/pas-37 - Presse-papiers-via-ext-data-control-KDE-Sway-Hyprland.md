---
id: PAS-37
title: Presse-papiers via ext-data-control (KDE, Sway, Hyprland)
status: To Do
assignee: []
created_date: '2026-11-27T20:22:21Z'
labels:
  - architecture
milestone: m-0
dependencies:
  - PAS-35
references:
  - https://wayland.app/protocols/ext-data-control-v1
priority: medium
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Implémenter le trait avec le protocole Wayland ext-data-control-v1 (et wlr-data-control en repli) pour les compositeurs qui le proposent ; collage via le portail RemoteDesktop/libei ou wtype selon le compositeur ; raccourci via le portail GlobalShortcuts.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Historique et collage fonctionnent sur KDE Plasma 6 et sur Sway
- [ ] #2 Le choix de l'implémentation se fait au lancement selon le compositeur
<!-- AC:END -->
