---
id: decision-2
title: Une seule app, une couche système par plateforme
date: '2026-11-27T20:22:20Z'
status: proposed
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
Pastille existe en deux front-ends : l'app Tauri (macOS, X11) et une extension GNOME Shell complète (interface, stockage). Chaque fonction doit être écrite deux fois ; l'extension n'utilise que classify, model, search et template, pas tidy, secrets, retention ni bursts. Mutter (GNOME) n'offre ni ext-data-control ni wlr-data-control ; les portails Clipboard/RemoteDesktop demandent un consentement et ne signalent pas les changements de façon fiable.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
L'app Tauri devient la seule application, sur toutes les plateformes. Une couche système en Rust, choisie à la compilation et au lancement, fournit : surveiller le presse-papiers, écrire, coller, raccourci global, ouvrir la palette. Implémentations : macOS (existant), X11 (existant), ext-data-control (KDE, Sway, Hyprland), GNOME via D-Bus vers une extension passerelle sans interface.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Une fonction s'écrit une fois. KDE, Sway et Hyprland sont couverts sans extension. Sur GNOME, il faut installer l'app et l'extension passerelle (paquet commun). L'extension actuelle perd son interface ; son historique doit être repris.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
Garder deux front-ends : double maintenance, écart de fonctions. App seule via les portails GNOME : consentement à chaque session, pas de signal fiable de changement. Attendre data-control dans Mutter : aucune date annoncée.
<!-- SECTION:ALTERNATIVES:END -->

