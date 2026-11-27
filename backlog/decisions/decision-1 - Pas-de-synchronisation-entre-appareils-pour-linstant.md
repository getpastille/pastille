---
id: decision-1
title: Pas de synchronisation entre appareils pour l'instant
date: '2026-11-27T17:53:28Z'
status: proposed
---
## Context

<!-- SECTION:CONTEXT:BEGIN -->
Paste, PasteNow et Raycast synchronisent l'historique (iCloud ou leur cloud). Pastille promet que le presse-papier reste sur la machine : mots de passe ignorés, apps exclues, secrets oubliés, historique chiffré avec une clé du trousseau.
<!-- SECTION:CONTEXT:END -->

## Decision

<!-- SECTION:DECISION:BEGIN -->
Pastille ne synchronise rien. La sauvegarde reste locale et chiffrée. La question se rouvrira seulement pour une synchronisation sur option, chiffrée de bout en bout, dont la clé ne quitte pas les appareils du porteur.
<!-- SECTION:DECISION:END -->

## Consequences

<!-- SECTION:CONSEQUENCES:BEGIN -->
Aucun serveur, aucun compte, aucun coût d'hébergement. Un historique ne passe pas d'un Mac à l'autre ; les tableaux s'exportent (extension GNOME) en attendant.
<!-- SECTION:CONSEQUENCES:END -->

## Alternatives

<!-- SECTION:ALTERNATIVES:BEGIN -->
Synchronisation iCloud (CloudKit) : nécessite un compte Apple Developer et donne la donnée à iCloud. Serveur propre : coût, sécurité et confiance à porter.
<!-- SECTION:ALTERNATIVES:END -->

