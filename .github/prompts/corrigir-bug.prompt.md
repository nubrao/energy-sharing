---
mode: "agent"
description: "Reportar e corrigir um bug ou incidente — aciona o Tech Lead para triagem e RCA."
---

O protocolo da squad já está carregado via `.github/copilot-instructions.md`.

Atue como o **Tech Lead** (`.github/prompts/techlead.prompt.md`).

Execute `.github/skills/triage/SKILL.md` para isolar e entender o problema reportado. Com o diagnóstico em mãos, crie o arquivo de task em `docs/todo/<NNN-nome-kebab>/tasks.md` usando o template `memories/templates/bug.md`, delegue a correção ao **Dev Team** e garanta que o **QA Specialist** valide antes do **Ops** fechar o ciclo.

Siga o fluxo obrigatório definido em `.github/copilot-instructions.md`. Não pule etapas.
