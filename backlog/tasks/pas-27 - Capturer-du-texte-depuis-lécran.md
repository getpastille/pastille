---
id: PAS-27
title: Capturer du texte depuis l'écran
status: In Progress
assignee: []
created_date: '2026-11-27T18:59:11Z'
updated_date: '2026-11-27T19:36:37Z'
labels:
  - capture
dependencies: []
references:
  - https://claude.ai/artifact/F7GLXsUDCVHkCWNmFgoZim
priority: high
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le raccourci de capture ouvre la sélection de zone du système. Pastille lit le texte, l'enregistre directement dans l'historique (sans passer par le watcher qui ignore ses propres écritures) avec l'image, et met le texte dans le presse-papiers. Sans texte, c'est l'image qui est copiée.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une capture donne une seule ligne dans l'historique, en tête, avec le texte et l'image
- [x] #2 Le texte lu est dans le presse-papiers et le watcher ne l'enregistre pas une seconde fois
- [x] #3 Sans texte trouvé, l'image est copiée et enregistrée comme image
- [ ] #4 Échap pendant la sélection n'ajoute rien
- [x] #5 Les secrets lus sont masqués et oubliés comme une copie; trois captures en deux minutes forment une rafale
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
capture.rs : screencapture -i -x -o vers le dossier temporaire (hors images/, que le ménage vide), OCR, une seule copie émise directement à l'interface (le watcher ignore les écritures de Pastille), texte écrit marqué comme le sien. Tests Rust (clip_for, keep_image, emplacement) + e2e (capture en tête, au-dessus de la copie précédente). Rafales et secrets : mêmes règles que les copies (test core). À vérifier en main propre après installation : la sélection réelle, et Échap qui n'ajoute rien (le code ne fait rien si aucun fichier n'est écrit).
<!-- SECTION:NOTES:END -->
