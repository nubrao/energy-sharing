# Business Rules & Domain Decisions (Functional Requirements)

Este arquivo centraliza e persiste exclusivamente as regras de negócio intrínsecas e os **Requisitos Funcionais** da aplicação. Ele mapeia "o que o sistema faz", para quem e suas lógicas de negócio.
> *Fronteira:* NÃO COLOQUE tecnologias base de infra ou macro-arquitetura (isso vai no `memorys/architecture.md`) nem regras de convenção/clean-code de linguagem (isso vai no `memorys/guidelines.md`).
> **Fragmentação:** Regras de negócio detalhadas de módulos específicos (ex: "Cálculo de Imposto Interestadual", "Fluxo de Checkout B2B") que não sejam core devem ser fragmentadas em arquivos específicos dentro de `memorys/implementations/` (ex: `memorys/implementations/checkout-rules.md`) para evitar que este arquivo se torne extenso e difícil de navegar.

Ele nasce em branco (ou com este boilerplate essencial) em novos templates e **deve ser constantemente abastecido e mantido atualizado pelo Product Owner (e pela squad)** conforme novas funcionalidades baseadas em regras do negócio evoluem.

## 1. Glossário de Domínio e Terminologia

- **Geradora / Receptora**: UC com o sistema solar / UC que recebe o excedente (autoconsumo remoto, mesmo titular).
- **Autoconsumo**: geração − injeção; energia usada na geradora sem passar pelo medidor.
- **Créditos compensados**: kWh abatidos na fatura (Celesc: linhas `(12) EI mUC` = própria UC, `EI oUC` = outra UC).
- **Cota**: parte da geração do ciclo que cabe a cada unidade (padrão: partes iguais).
- **Saldo (kWh)**: banco de energia de cada unidade; Σ saldos ≈ "Saldo de créditos atualizados" da distribuidora.
- **valorKwh**: quanto 1 kWh de crédito abate (TE + TUSD compensada). Menor que a tarifa cheia por causa do Fio B (Lei 14.300).

## 2. Regras de Negócio Core (O que a aplicação restringe logica ou operacionalmente)

- O rateio é feito em **kWh**, não em R$: cada unidade tem direito à sua cota da geração do ciclo.
- Uso solar da geradora = autoconsumo + créditos compensados na própria UC; da receptora = créditos compensados.
- Sobra de cota vira saldo da unidade (créditos valem 60 meses). Saldo negativo compra kWh de quem tem saldo positivo, pelo valorKwh.
- Fora o acerto, cada unidade paga a própria fatura (custo de disponibilidade, Fio B, impostos, COSIP, multas).
- Período da geração do inversor: do dia seguinte à leitura anterior até o dia da leitura atual (sem sobrepor ciclos).
- Geração < injeção é erro bloqueante (período do app diferente do da fatura).
- Regras Celesc verificadas em nov/2026: monofásico tem custo de disponibilidade de 30 kWh, e o Fio B não compensado conta para esse mínimo. ICMS SC é de 12% até 150 kWh e 17% acima. TE compensada é isenta de ICMS, PIS e COFINS.

## 3. Direitos de Acesso e Entidades Funcionais (Regras de Permissão de Usuário)

- ...

---
**Instrução para a Squad:** Sempre consulte e atualize este arquivo nas fases de Refinamento (Product Owner). As regras de domínio estritamente orientadas ao problema do usuário devem ser atualizadas nesta memória global de negócios para não se perder ao longo do desenvolvimento.
