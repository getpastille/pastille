---
id: PAS-26
title: Raccourci de capture réglable, sans collision
status: Done
assignee: []
created_date: '2026-11-27T18:59:11Z'
updated_date: '2026-11-27T19:36:37Z'
labels:
  - capture
dependencies: []
references:
  - https://claude.ai/artifact/F7GLXsUDCVHkCWNmFgoZim
priority: high
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
⌘P reste le raccourci du collage (palette). La capture de texte a son propre raccourci, ⇧⌘2 par défaut, choisi dans une liste qui exclut ⌘C et les captures du système (⇧⌘3, ⇧⌘4, ⇧⌘5, ⌃⇧⌘4). Si le raccourci est déjà pris, les réglages le disent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le réglage captureShortcut vaut Cmd+Shift+2 par défaut et n'accepte que la liste proposée
- [x] #2 Une valeur interdite ou inconnue revient au défaut
- [x] #3 Un raccourci qu'on n'a pas pu enregistrer est signalé dans les réglages
- [x] #4 ⌘P reste le raccourci par défaut de la palette
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
settings.rs CAPTURE_SHORTCUTS = Cmd+Shift+2 (défaut), Cmd+Shift+1, Cmd+Alt+2, Cmd+Ctrl+2 ; jamais ⌘C, ⇧⌘3/4/5, ⌃⇧⌘4 (tests Rust et TS). Échec d'enregistrement → capture_taken → message dans les Réglages (e2e). La détection dépend de ce que macOS signale quand une autre app tient le raccourci : non observée en direct.
<!-- SECTION:NOTES:END -->
