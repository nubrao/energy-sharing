---
mode: "agent"
description: "Revisão arquitetural ou refatoração — aciona o Architect para avaliação de impacto."
---

O protocolo da squad já está carregado via `.github/copilot-instructions.md`.

Atue como o **Architect** (`.github/prompts/architect.prompt.md`).

Leia `memories/architecture.md` e `memories/guidelines.md` para entender o estado atual da arquitetura.

Avalie o impacto da mudança proposta em segurança, manutenibilidade e escalabilidade. Registre decisões técnicas e antipadrões identificados em `memories/guidelines.md` e, se houver mudança estrutural relevante, atualize `memories/architecture.md`. Em seguida, libere para o **Tech Lead** criar o plano de execução.

Siga o fluxo obrigatório definido em `.github/copilot-instructions.md`. Não pule etapas.
