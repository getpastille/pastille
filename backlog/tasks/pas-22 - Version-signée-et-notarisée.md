---
id: PAS-22
title: Version signée et notarisée
status: To Do
assignee: []
created_date: '2026-11-27T17:03:57Z'
updated_date: '2026-11-27T17:53:32Z'
labels:
  - distribution
dependencies: []
priority: low
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bloqué: il faut un compte Apple Developer (Developer ID) au nom du porteur. Le certificat local ne vaut que pour cette machine.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Décision du porteur sur le compte Apple Developer
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Bloqué : la notarisation demande un compte Apple Developer (99 USD/an) au nom du porteur. En attendant, un certificat local (Clipdeck Local Signing) signe les builds de cette machine pour que l'autorisation Accessibilité tienne.
<!-- SECTION:NOTES:END -->
