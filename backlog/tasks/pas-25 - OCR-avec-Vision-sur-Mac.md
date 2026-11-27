---
id: PAS-25
title: OCR avec Vision sur Mac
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
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le texte des images de l'historique (dont celles de ⌃⇧⌘4) est lu par Vision, intégré à macOS : rien à installer, retours à la ligne conservés. tesseract reste la solution hors Mac.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sur Mac, une image copiée reçoit son texte sans tesseract installé
- [x] #2 Les retours à la ligne du texte lu sont conservés
- [x] #3 Hors Mac, tesseract est toujours utilisé
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
vision.rs (objc2-vision, VNRecognizeTextRequest précis, fr-FR + en-US) ; store::ocr essaie Vision puis tesseract. Tests : capture docs/screenshot-search.png lue ligne par ligne sans tesseract ; sans moteur, texte vide.
<!-- SECTION:NOTES:END -->
