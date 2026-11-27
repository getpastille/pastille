---
id: PAS-1
title: Tests e2e de l'interface (Playwright, IPC simulé)
status: Done
assignee: []
created_date: '2026-11-27T17:03:53Z'
updated_date: '2026-11-27T17:53:38Z'
labels:
  - e2e
  - tests
dependencies: []
priority: high
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Piloter la vraie interface dans Chromium, avec le Rust simulé par mockIPC, pour prouver chaque parcours de bout en bout.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 npm run e2e lance Vite et Playwright sans intervention
- [x] #2 Chaque ticket d'interface a au moins un scénario e2e
- [x] #3 Les e2e tournent dans la CI
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
app/e2e/*.spec.ts (32 scénarios) avec app/e2e/fake-backend.ts à la place du Rust. Lancement : npm run e2e. Job e2e ajouté dans .github/workflows/ci.yml (ubuntu, Chromium de Playwright).

Le job CI e2e tournera au prochain push ; en local, 32/32 passent.
<!-- SECTION:NOTES:END -->
