---
id: PAS-31
title: Enregistrement d'écran demandé au premier usage
status: Done
assignee: []
created_date: '2026-11-27T18:59:12Z'
updated_date: '2026-11-27T19:36:38Z'
labels:
  - capture
dependencies: []
references:
  - https://claude.ai/artifact/F7GLXsUDCVHkCWNmFgoZim
priority: medium
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
La permission n'est demandée qu'à la première capture, avec une explication, comme l'Accessibilité au premier collage.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sans permission, la capture explique pourquoi et ouvre Confidentialité et sécurité, Enregistrement de l'écran
- [x] #2 Avec la permission, rien n'est demandé
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
CGPreflightScreenCaptureAccess avant chaque capture ; sinon la palette montre une carte et le bouton appelle CGRequestScreenCaptureAccess puis ouvre Privacy_ScreenCapture (e2e côté interface).
<!-- SECTION:NOTES:END -->
