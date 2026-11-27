---
id: PAS-36
title: Extension GNOME passerelle par D-Bus
status: To Do
assignee: []
created_date: '2026-11-27T20:22:21Z'
labels:
  - architecture
milestone: m-0
dependencies:
  - PAS-35
priority: high
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Réduire l'extension GNOME à une passerelle sans interface : elle signale chaque copie, colle via le clavier virtuel, porte le raccourci et met la palette au premier plan. Côté app, une implémentation du trait parle à l'extension par D-Bus.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une copie dans GNOME arrive dans l'app en moins de 200 ms
- [ ] #2 ↵ dans la palette colle dans la fenêtre précédente sous Wayland
- [ ] #3 Le raccourci ouvre la palette au premier plan
- [ ] #4 L'app indique clairement quand l'extension manque ou est désactivée
<!-- AC:END -->
