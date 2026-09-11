# Tests visuels Playwright — implémenté

Ce guide (brouillon initial) a été remplacé par l'implémentation réelle. Voir :

- `CLAUDE.md` § « Tests visuels (Playwright) — rendu de notation » pour les règles d'utilisation
  (Claude Code inclus) et les décisions actées (pas d'IA payante en CI, entre autres).
- `apps/frontend/e2e/` : config, spec, fixtures et leur script de génération.
- `.github/workflows/visual-qa.yml` : CI, scopée aux fichiers qui touchent le rendu de notation.
- `Makefile` (`make test-front-e2e`).

Écarts corrigés vs. ce brouillon initial : Playwright vit dans `apps/frontend` (pas à la racine du
repo — indépendance des 3 apps) ; pas d'escalade automatique vers l'API Claude en CI (revue manuelle
via Claude Code à la place, cf. CLAUDE.md) ; le mode impression nécessite de déclencher
`beforeprint` en plus de `emulateMedia`.
