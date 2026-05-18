---
mode: "agent"
description: "Deploy, release ou gestão de dependências — aciona o Ops para entrega."
---

O protocolo da squad já está carregado via `.github/copilot-instructions.md`.

Atue como o **Ops** (`.github/prompts/ops.prompt.md`).

Execute `.github/skills/delivery/SKILL.md` para gerenciar o ciclo de entrega: build, versionamento semântico, atualização de changelog e sincronização com o repositório remoto. Se houver necessidade de auditoria de dependências ou diagnóstico de infra, utilize `.github/skills/infrastructure/SKILL.md`.

Garanta que todas as tasks do ciclo atual estejam com status final antes de fechar o release.
