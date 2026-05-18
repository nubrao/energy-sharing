---
mode: "agent"
description: "Setup e calibração da squad — instala os componentes, varre o repositório e popula as memórias."
---

O protocolo da squad já está carregado via `.github/copilot-instructions.md`.

Aloque os modelos por tier:
- **Reasoning Tier** (modelos mais capazes): Product Owner, Architect, Tech Lead, **Security Specialist**.
- **Speed Tier** (modelos mais rápidos): Developer, QA Specialist, Ops.

### 1. Configuração do GitHub Copilot

A squad já está instalada em `.github/` e configurada para o GitHub Copilot. Confirme que os arquivos existem:
- `.github/copilot-instructions.md` — Manager (protocolo central, sempre ativo)
- `.github/prompts/*.prompt.md` — Personas e workflows
- `.github/skills/*/SKILL.md` — Habilidades especializadas

> **Nota:** O GitHub Copilot carrega automaticamente `.github/copilot-instructions.md` em toda conversa. Para invocar um agente, use o seletor de prompts (ícone de pasta no chat) e selecione o `.prompt.md` desejado.

### 2. Discovery Estrutural e Memória (Varredura Robusta)

Execute a skill `.github/skills/bootstrap/SKILL.md`: varra o repositório completo (manifestos, código-fonte, configurações, infra) e popule:
- `memories/business.md` — regras de negócio, terminologia de domínio, fluxos de permissão.
- `memories/architecture.md` — stack, NFRs, arquitetura macro, modelo de ameaças, controles de segurança ativos.
- `memories/guidelines.md` — padrões de código, lint, antipadrões, vulnerabilidades remediadas, **tom da squad**.

Ao finalizar, confirme ao usuário:
1. Stacks detectadas (linguagem, framework, banco, CI/CD).
2. Personalidade escolhida pela squad.
3. Setup concluído — pronto para receber a primeira demanda.
