---
id: PAS-21
title: Historique chiffré sur le disque
status: Done
assignee: []
created_date: '2026-11-27T17:03:57Z'
updated_date: '2026-11-27T17:53:31Z'
labels:
  - confiance
dependencies: []
priority: low
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Chiffrer state.json avec une clé rangée dans le trousseau macOS; migrer l'ancien fichier en clair.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 state.json n'est plus lisible en clair
- [x] #2 Un ancien fichier en clair est relu puis réécrit chiffré
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
store.rs : ChaCha20-Poly1305, clé de 32 octets dans le trousseau (keyring) ; un ancien fichier en clair est relu puis réécrit chiffré ; une clé fausse met le fichier de côté (state.json.unreadable).
<!-- SECTION:NOTES:END -->
