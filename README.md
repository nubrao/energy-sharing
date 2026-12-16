# ⚡ Rateio Solar

Calculadora de rateio justo de energia elétrica entre unidades consumidoras com geração solar distribuída.

## O que faz

Em sistemas de geração solar compartilhada (GD), várias unidades consumidoras compartilham a energia produzida por uma única usina. Cada uma paga sua própria fatura à distribuidora, mas o benefício solar muitas vezes é distribuído de forma desigual. Este sistema calcula o **acerto financeiro** entre as unidades, dividindo o benefício da geração em partes iguais.

### Modelo de rateio — Cota de geração em kWh (50/50) com saldo por unidade

A geração do ciclo é dividida em cotas iguais (ou em percentuais configurados). Cada casa gasta da sua cota a energia solar que **efetivamente usou**:

```
autoconsumo  = geração (app do inversor) − injeção (medidor da geradora)
uso[geradora]  = autoconsumo + créditos compensados na própria UC  ("EI mUC")
uso[receptora] = créditos compensados na UC                         ("EI oUC")
saldo[u]     = saldoAnterior[u] + cota[u] − uso[u]
saldo[u] < 0 → u compra |saldo| kWh de quem tem saldo positivo × valorKwh
```

- **valorKwh** = TE + TUSD compensadas (linhas `(12)`/`(13) EI … G2`), ou seja, quanto 1 kWh de crédito abate na fatura. Desde a Lei 14.300, parte do Fio B não é compensada (60% em 2026, 75% em 2027, 90% em 2028).
- O que sobra no mês vira crédito na distribuidora (60 meses) e continua sendo **da casa que não usou** (saldo em kWh).
- Fora o acerto, **cada casa paga a própria fatura**: custo de disponibilidade, Fio B não compensado, impostos, COSIP e multas.
- **Invariantes:** `Σ acertos = 0` e `Σ saldos ≈ saldo de créditos na distribuidora`.
- **Período:** a geração do app deve ser somada do **dia seguinte à leitura anterior até o dia da leitura atual** (mesmos dias faturados).

Exemplo (duas unidades, 50/50): geração de 1.000 kWh, cota de 500 kWh por unidade. A geradora usou 400 kWh (250 de autoconsumo + 150 de créditos) e a receptora 300 kWh. Ninguém passou da cota, então não há acerto: cada unidade paga a própria fatura, e os saldos ficam em +100 kWh e +200 kWh.

O modelo antigo ("Lucro do Sol", divisão igual da economia em R$) continua em `/api/calcular-solar`. Ele podia gerar custo justo negativo para a casa que consome menos e ignorava os créditos guardados.

---

## Leitura do inversor (MCP)

`tools/sofar-mcp` tem um servidor MCP que lê inversores Sofar pela rede local (logger Wi-Fi Solarman, porta 8899), sem depender da nuvem, e mantém o histórico diário de geração. Veja o [README](tools/sofar-mcp/README.md).

---

## Tecnologias

-   [Next.js 14](https://nextjs.org/) (App Router, TypeScript strict)
-   [Tailwind CSS](https://tailwindcss.com/)
-   [pdf-parse v2](https://www.npmjs.com/package/pdf-parse) — extração de texto de PDFs
-   [Zod](https://zod.dev/) — validação de esquemas
-   [Vitest](https://vitest.dev/) — testes unitários

---

## Instalação

```bash
npm install
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000`.

---

## Uso

1.  **Fatura da Unidade Geradora** — carregue o PDF da fatura da unidade que possui o sistema solar. O app extrai automaticamente:

    -   Energia injetada na rede e geração total do inversor
    -   Consumo (bruto, antes dos créditos solares)
    -   Valor de energia (TE + TUSD), COSIP e tarifa média
    -   Número da unidade consumidora (UC) → preenche o campo nome

2.  **Unidades Receptoras** — adicione cada unidade, ou carregue seu PDF para preencher os dados automaticamente.

3.  Clique em **Calcular Rateio** para ver:

    -   Cards por unidade com custo bruto, fatura líquida e custo justo
    -   Quem transfere dinheiro para quem e quanto
    -   Resumo: autoconsumo, economia total, benefício por unidade e total pago

---

## Extração de PDF

O parser suporta faturas Celesc e o formato geral de distribuidoras brasileiras (CEMIG, Enel, CPFL, Light, Neoenergia etc.) com fallback tolerante por regex. Para faturas Celesc com rateio de GD, prioriza a **tabela de rateio** no rodapé da fatura (dados mais precisos).

Campos extraídos:

| Campo | Descrição |
|---|---|
| `consumoKwh` | Consumo bruto da unidade no período (antes dos créditos) |
| `valorEnergia` | Custo de energia (TE + TUSD), sem COSIP nem multas |
| `energiaGerada` | Produção total dos painéis (geração do inversor) |
| `energiaInjetada` | Energia injetada na rede — prioriza linha "Injeção no Período Atual" |
| `precoKwh` | Tarifa média (R$/kWh), inferida da fatura da geradora |
| `cosip` | Contribuição de Iluminação Pública (cobrança municipal, excluída do rateio). Códigos `(C0)` e `(GY)` |
| `creditosCompensadosKwh` | kWh compensados com créditos de GD — linhas `(12) EI mUC/oUC … TE G2` |
| `tarifaCreditoKwh` | Valor do kWh de crédito sem impostos: TE + TU das linhas `(12)`/`(13)` |
| `leituraAnterior` / `leituraAtual` / `diasFaturados` | Ciclo de leitura, usado para orientar o período do app do inversor |
| `tipoUnidade` | `"geradora"` ou `"receptora"` (detectado automaticamente) |
| `unidadeConsumidora` | Número da UC extraído da fatura → preenchido no campo nome |
| `documentoValido` | `true` se o PDF contém dados de energia (kWh/consumo) |
| `confidence` | Fração 0–1 dos campos encontrados |

---

## Validações

### Bloqueantes (impedem o cálculo)

-   Menos de 2 unidades
-   Energia gerada ≤ 0
-   Consumo total = 0
-   Consumo negativo em qualquer unidade
-   Custo total ≤ 0 quando há consumo da rede
-   PDF sem dados de energia (`documentoValido = false`)

### Alertas não-bloqueantes

-   `precoKwh` fora do intervalo R$ 0,20–2,00/kWh
-   Fatura da geradora sem indicação de produção de energia
-   Fatura de receptora com indicação de geração própria
-   Autoconsumo estimado com fallback de 15% da injeção

---

## Testes

```bash
npm test
```

157 testes unitários (+ 19 em `tools/sofar-mcp`) cobrindo:

-   Rateio por cota em kWh (`calcularRateioCota`): cotas, saldos, acertos, percentuais, conservação de energia
-   Layout Celesc 2026 (códigos `0P`–`0T`, `(GY)` COSIP, injeção com separador de milhar, créditos `EI mUC/oUC`)

-   Motor de rateio (`calculateEnergySharing`) — fórmulas, invariantes, arredondamento, validações, fallback
-   Parser de faturas (`parseEnergyBill`) — formatos CEMIG/CELESC/genérico, tabela de rateio, tipoUnidade, UC
-   Helpers matemáticos (`rateioHelpers`) — arredondamento, status, direção de transferência

---

## Estrutura do projeto

```
src/
├── app/
│   ├── api/
│   │   ├── calcular/route.ts      # API: cálculo do rateio
│   │   └── parse-bill/route.ts    # API: extração de PDF
│   ├── icon.svg                   # Favicon (gerado automaticamente pelo Next.js)
│   └── page.tsx                   # Página principal
├── components/
│   ├── UnitForm.tsx               # Formulário de unidades + upload de PDF
│   ├── ResultTable.tsx            # Cards de resultado por unidade
│   ├── PdfUpload.tsx              # Componente de upload de PDF
│   └── FormulaExplainer.tsx       # Explicação da fórmula e campos
├── domain/
│   ├── energySchemas.ts           # Schemas Zod + tipos (EnergyData, EnergySharingResult)
│   ├── parseEnergyBill.ts         # Parser de faturas em texto livre
│   ├── rateio.ts                  # Lógica de rateio legada (mantida para compatibilidade)
│   └── __tests__/                 # Testes Vitest
└── lib/
    ├── energy-engine.ts           # Motor principal de cálculo (orquestrador)
    ├── rateioHelpers.ts            # Helpers matemáticos (arredondamento, status)
    ├── format.ts                  # Utilitários de formatação (moeda, número)
    └── validation.ts              # Validação de entrada da API
```