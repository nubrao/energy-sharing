# ⚡ Rateio Solar

Calculadora de rateio justo de energia elétrica entre unidades consumidoras com geração solar distribuída.

## O que faz

Em sistemas de geração solar compartilhada (GD), várias unidades consumidoras compartilham a energia produzida por uma única usina. Cada unidade paga sua própria fatura à distribuidora, mas o custo real de cada uma deveria ser proporcional ao quanto consumiu acima ou abaixo da sua **cota de geração**. Este sistema calcula o **acerto financeiro** entre as unidades.

### Modelo de rateio — Cota de Geração

```
energiaRede  = consumoTotal − energiaGeradacustoKwh     = custoTotal ÷ energiaRede       (0 quando energiaRede ≤ 0)cota         = energiaGerada ÷ nUnidadesexcedente    = consumoUnidade − cotacustoJusto   = excedente × custoKwhcompensação  = custoJusto − valorPago
```

**Invariante:** `Σ compensação = 0` (quando `Σ valorPago = custoTotal`)

-   Unidade com excedente **positivo** (consumiu mais que sua cota) → deve pagar às demais
-   Unidade com excedente **negativo** (consumiu menos que sua cota) → deve receber das demais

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
npm installnpm run dev
```

A aplicação ficará disponível em `http://localhost:3000`.

---

## Uso

1.  **Fatura da Unidade Geradora** — carregue o PDF da fatura da unidade que possui o sistema solar. O app extrai automaticamente:
    
    -   Energia injetada na rede (ou energia gerada total)
    -   Consumo da unidade geradora
    -   Valor de energia (TE+TUSD)
2.  **Unidades Consumidoras** — adicione cada unidade, ou carregue seu PDF para preencher consumo e valor automaticamente.
    
3.  Clique em **Calcular Rateio** para ver:
    
    -   Tabela de resultados com `custoJusto` e `compensação` por unidade
    -   Projeção por fatura (valor pago → ajuste → efetivo)
    -   Alertas sobre valores fora do intervalo esperado

---

## Extração de PDF

O parser suporta os formatos mais comuns de distribuidoras brasileiras (CEMIG, Enel, CPFL, Light, Neoenergia, CELESC, etc.) com fallback tolerante por regex.

Campos extraídos:

Campo

Descrição

`consumoKwh`

Consumo total da unidade no período

`valorEnergia`

Custo de energia (TE+TUSD), sem encargos

`energiaGerada`

Produção total dos painéis

`energiaInjetada`

Energia injetada na rede (CELESC: leitura do medidor)

`tipoUnidade`

`"geradora"` ou `"receptora"` (detectado automaticamente)

`documentoValido`

`true` se o PDF contém dados de energia (kWh/consumo)

`confidence`

Fração 0–1 dos campos encontrados

---

## Validações

### Bloqueantes (impedem o cálculo)

-   Menos de 2 unidades
-   Energia gerada ≤ 0
-   Consumo total = 0
-   Consumo negativo em qualquer unidade
-   Custo total ≤ 0 quando há consumo da rede (`energiaRede > 0`)
-   PDF sem dados de energia (`documentoValido = false`)

### Alertas não-bloqueantes

-   `custoKwh` fora do intervalo R$ 0,20–2,00/kWh
-   Fatura da geradora sem indicação de produção de energia
-   Fatura de receptora com indicação de geração própria

---

## Testes

```bash
npm test
```

47 testes unitários cobrindo:

-   Domínio de rateio (`calcularRateio`) — fórmulas, invariantes, arredondamento, validações
-   Parser de faturas (`parseEnergyBill`) — formatos CEMIG/CELESC/genérico, tipoUnidade, documentoValido

---

## Estrutura do projeto

```
src/├── app/│   ├── api/parse-bill/route.ts   # API: extração de PDF│   └── page.tsx                  # Página principal├── components/│   ├── UnitForm.tsx              # Formulário de unidades + upload de PDF│   ├── ResultTable.tsx           # Tabela de resultados + projeções│   └── FormulaExplainer.tsx      # Explicação da fórmula├── domain/│   ├── rateio.ts                 # Lógica de rateio (domínio puro)│   ├── parseEnergyBill.ts        # Parser de faturas em texto│   └── __tests__/               # Testes Vitest└── lib/    └── validation.ts             # Schemas Zod para a API
```