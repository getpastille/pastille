---
id: PAS-24
title: 'Automatisation: URL pastille://'
status: Done
assignee: []
created_date: '2026-11-27T17:03:57Z'
updated_date: '2026-11-27T17:53:31Z'
labels:
  - automatisation
dependencies: []
priority: low
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
pastille://open et pastille://search?q=… ouvrent la palette, pour Raccourcis, Alfred ou un script.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 open pastille://search?q=facture ouvre la palette sur cette recherche
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
tauri-plugin-deep-link, schéma pastille ; pastille://open et pastille://search?q=… ; vérifié en natif.
<!-- SECTION:NOTES:END -->
