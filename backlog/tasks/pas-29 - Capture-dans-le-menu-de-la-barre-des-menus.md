---
id: PAS-29
title: Capture dans le menu de la barre des menus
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
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le menu montre « Capturer du texte » et « Capturer une image ». La seconde lance la capture du système vers le presse-papiers (⌃⇧⌘4), que Pastille reçoit comme une copie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le menu propose les deux captures, traduites en anglais et en français
- [ ] #2 Capturer une image ajoute l'image à l'historique avec son texte lu
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
tray.rs : « Capturer du texte » (raccourci choisi) et « Capturer une image » (⌃⇧⌘4, lance screencapture -i -c, que le watcher enregistre puis Vision lit). Libellés traduits. À vérifier en main propre : la capture d'image depuis le menu.
<!-- SECTION:NOTES:END -->
