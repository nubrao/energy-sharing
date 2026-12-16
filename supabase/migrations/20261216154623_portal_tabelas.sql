-- Portal de rateio: tabelas e regras de integridade.
--
-- Um GRUPO de rateio reúne uma unidade geradora e as receptoras. Contas entram
-- no grupo por GRUPO_MEMBROS (dono / editor / leitor). Cada CICLO de
-- faturamento tem uma FATURA por unidade; o cálculo grava RESULTADOS e
-- TRANSFERENCIAS. O saldo em kWh de cada unidade passa de um ciclo fechado
-- para o seguinte (ver saldo_inicial_kwh). PDFs de fatura NÃO são guardados.
--
-- Todas as tabelas filhas carregam grupo_id e usam chaves estrangeiras
-- compostas (grupo_id, id): assim uma fatura nunca aponta para um ciclo de
-- um grupo e uma unidade de outro, e as regras de acesso olham uma só coluna.

create extension if not exists btree_gist with schema extensions;

create type public.papel_membro as enum ('dono', 'editor', 'leitor');
create type public.tipo_unidade as enum ('GERADORA', 'RECEPTORA');
create type public.status_ciclo as enum ('rascunho', 'fechado');
create type public.origem_geracao as enum ('manual', 'arquivo', 'api');
-- Lei 14.300/2022: GD I = protocolo até 07/01/2023 (Fio B isento até 2045);
-- GD II = depois disso, Fio B cobrado em escala; GD III = casos acima de 500 kW.
create type public.modalidade_gd as enum ('GD_I', 'GD_II', 'GD_III');
create type public.tipo_ligacao as enum ('MONOFASICO', 'BIFASICO', 'TRIFASICO');
create type public.status_resultado as enum ('A_RECEBER', 'A_PAGAR', 'NADA');

-- ─── grupos ──────────────────────────────────────────────────────────────────
create table public.grupos (
	id uuid primary key default gen_random_uuid(),
	nome text not null check (length(btrim(nome)) between 1 and 120),
	distribuidora text check (distribuidora is null or length(btrim(distribuidora)) between 1 and 80),
	criado_por uuid default auth.uid() references auth.users (id) on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
comment on table public.grupos is 'Grupo de rateio: uma geradora e suas receptoras.';

-- ─── grupo_membros ───────────────────────────────────────────────────────────
create table public.grupo_membros (
	grupo_id uuid not null references public.grupos (id) on delete cascade,
	user_id uuid not null references auth.users (id) on delete cascade,
	papel public.papel_membro not null,
	created_at timestamptz not null default now(),
	primary key (grupo_id, user_id)
);
create index grupo_membros_user_id_idx on public.grupo_membros (user_id);
create index grupos_criado_por_idx on public.grupos (criado_por);
comment on table public.grupo_membros is 'Quem participa de cada grupo. dono: tudo; editor: faturas e cálculo; leitor: só vê.';

-- ─── unidades ────────────────────────────────────────────────────────────────
create table public.unidades (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null references public.grupos (id) on delete cascade,
	apelido text not null check (length(btrim(apelido)) between 1 and 60),
	numero_uc text check (numero_uc is null or numero_uc ~ '^[0-9][0-9./ -]{2,28}[0-9]$'),
	tipo public.tipo_unidade not null,
	-- define o custo de disponibilidade (30/50/100 kWh) que a fatura cobra mesmo com crédito
	tipo_ligacao public.tipo_ligacao,
	-- enquadramento da geradora na Lei 14.300 (para receptoras, o da geradora que as atende)
	modalidade_gd public.modalidade_gd,
	data_protocolo_gd date,
	-- vazio = partes iguais entre as unidades ativas
	percentual_cota numeric(5, 2) check (percentual_cota is null or (percentual_cota > 0 and percentual_cota <= 100)),
	ativa boolean not null default true,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	unique (grupo_id, id),
	unique (grupo_id, numero_uc)
);
create unique index unidades_uma_geradora_ativa on public.unidades (grupo_id)
	where tipo = 'GERADORA' and ativa;
comment on table public.unidades is 'Unidades consumidoras (UCs) do grupo.';

-- ─── ciclos ──────────────────────────────────────────────────────────────────
-- Período (leitura_anterior, leitura_atual]: do dia seguinte à leitura anterior
-- até o dia da leitura atual, como na fatura. Ciclos do mesmo grupo não se
-- sobrepõem; ciclos consecutivos compartilham a data de leitura.
-- O ciclo do grupo segue as leituras da fatura da GERADORA. Cada receptora tem
-- o próprio medidor e pode ter outras datas de leitura: a fatura dela entra no
-- ciclo cujo período contém a leitura_atual dela (as datas dela ficam na fatura,
-- e o limite de 62 dias / sem sobreposição vale só para o ciclo).
-- Todas as datas são "date" (dia local), sem hora nem fuso.
create table public.ciclos (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null references public.grupos (id) on delete cascade,
	leitura_anterior date not null,
	leitura_atual date not null,
	dias integer generated always as (leitura_atual - leitura_anterior) stored,
	geracao_kwh numeric(12, 3) check (geracao_kwh is null or geracao_kwh > 0),
	geracao_origem public.origem_geracao not null default 'manual',
	-- quanto 1 kWh de crédito abate na fatura (TE + TUSD compensadas), R$/kWh
	valor_kwh_credito numeric(10, 6) check (valor_kwh_credito is null or valor_kwh_credito > 0),
	-- "saldo de créditos atualizado" informado pela distribuidora, para conferência
	saldo_distribuidora_kwh numeric(12, 3) check (saldo_distribuidora_kwh is null or saldo_distribuidora_kwh >= 0),
	status public.status_ciclo not null default 'rascunho',
	calculado_em timestamptz,
	fechado_em timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	check (leitura_atual > leitura_anterior),
	check (leitura_atual - leitura_anterior <= 62),
	unique (grupo_id, id),
	constraint ciclos_sem_sobreposicao exclude using gist (
		grupo_id with =,
		daterange(leitura_anterior, leitura_atual, '(]') with &&
	)
);
create index ciclos_grupo_leitura_idx on public.ciclos (grupo_id, leitura_atual);
comment on table public.ciclos is 'Ciclo de faturamento do grupo (período das leituras da distribuidora).';

-- ─── faturas ─────────────────────────────────────────────────────────────────
-- Campos que o leitor de faturas extrai (parseEnergyBill). O PDF não é guardado.
-- Os campos opcionais vazios significam "a fatura não trouxe" ou "não informado".
create table public.faturas (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null,
	ciclo_id uuid not null,
	unidade_id uuid not null,
	consumo_kwh numeric(12, 3) check (consumo_kwh is null or consumo_kwh >= 0),
	injecao_kwh numeric(12, 3) check (injecao_kwh is null or injecao_kwh >= 0),
	creditos_compensados_kwh numeric(12, 3) not null default 0 check (creditos_compensados_kwh >= 0),
	tarifa_credito_kwh numeric(10, 6) check (tarifa_credito_kwh is null or tarifa_credito_kwh > 0),
	-- kWh efetivamente cobrados depois da compensação (em geral o custo de disponibilidade)
	energia_faturada_kwh numeric(12, 3) check (energia_faturada_kwh is null or energia_faturada_kwh >= 0),
	-- tarifa cheia por kWh (TE + TUSD + tributos), para calcular a economia
	tarifa_cheia_kwh numeric(10, 6) check (tarifa_cheia_kwh is null or tarifa_cheia_kwh > 0),
	-- percentual do Fio B não compensado aplicado no ciclo (GD II: escala da Lei 14.300)
	percentual_fio_b numeric(5, 2) check (percentual_fio_b is null or percentual_fio_b between 0 and 100),
	-- créditos desta UC na distribuidora: saldo no início e no fim do ciclo
	credito_anterior_kwh numeric(12, 3) check (credito_anterior_kwh is null or credito_anterior_kwh >= 0),
	credito_saldo_kwh numeric(12, 3) check (credito_saldo_kwh is null or credito_saldo_kwh >= 0),
	valor_fatura numeric(12, 2) not null default 0 check (valor_fatura >= 0),
	cosip numeric(12, 2) not null default 0 check (cosip >= 0),
	multas_juros numeric(12, 2) not null default 0 check (multas_juros >= 0),
	leitura_anterior date,
	leitura_atual date,
	dias_faturados integer check (dias_faturados is null or dias_faturados between 1 and 62),
	confianca numeric(4, 3) check (confianca is null or confianca between 0 and 1),
	editado_manualmente boolean not null default false,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	unique (ciclo_id, unidade_id),
	foreign key (grupo_id, ciclo_id) references public.ciclos (grupo_id, id) on delete cascade,
	foreign key (grupo_id, unidade_id) references public.unidades (grupo_id, id) on delete cascade
);
create index faturas_ciclo_idx on public.faturas (grupo_id, ciclo_id);
create index faturas_unidade_idx on public.faturas (grupo_id, unidade_id);
comment on table public.faturas is 'Dados extraídos da fatura de cada unidade no ciclo. Sem PDF.';

-- ─── resultados ──────────────────────────────────────────────────────────────
-- Saída do rateio por cota (cotaKwh) para cada unidade no ciclo.
create table public.resultados (
	grupo_id uuid not null,
	ciclo_id uuid not null,
	unidade_id uuid not null,
	percentual_cota numeric(6, 3) not null,
	cota_kwh numeric(12, 3) not null,
	autoconsumo_kwh numeric(12, 3) not null,
	creditos_compensados_kwh numeric(12, 3) not null,
	uso_solar_kwh numeric(12, 3) not null,
	saldo_anterior_kwh numeric(12, 3) not null,
	saldo_mes_kwh numeric(12, 3) not null,
	kwh_comprados numeric(12, 3) not null,
	kwh_vendidos numeric(12, 3) not null,
	saldo_final_kwh numeric(12, 3) not null,
	valor_fatura numeric(12, 2) not null,
	cosip numeric(12, 2) not null,
	multas_juros numeric(12, 2) not null,
	transferencia_liquida numeric(12, 2) not null,
	custo_final numeric(12, 2) not null,
	status public.status_resultado not null,
	primary key (ciclo_id, unidade_id),
	foreign key (grupo_id, ciclo_id) references public.ciclos (grupo_id, id) on delete cascade,
	foreign key (grupo_id, unidade_id) references public.unidades (grupo_id, id) on delete cascade
);
create index resultados_ciclo_idx on public.resultados (grupo_id, ciclo_id);
create index resultados_unidade_idx on public.resultados (grupo_id, unidade_id);
comment on table public.resultados is 'Rateio de cada unidade no ciclo; saldo_final_kwh vira o saldo anterior do próximo ciclo fechado.';

-- ─── transferencias ──────────────────────────────────────────────────────────
create table public.transferencias (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null,
	ciclo_id uuid not null,
	de_unidade_id uuid not null,
	para_unidade_id uuid not null,
	kwh numeric(12, 3) not null check (kwh > 0),
	valor numeric(12, 2) not null check (valor >= 0),
	check (de_unidade_id <> para_unidade_id),
	foreign key (grupo_id, ciclo_id) references public.ciclos (grupo_id, id) on delete cascade,
	foreign key (grupo_id, de_unidade_id) references public.unidades (grupo_id, id) on delete cascade,
	foreign key (grupo_id, para_unidade_id) references public.unidades (grupo_id, id) on delete cascade
);
create index transferencias_ciclo_idx on public.transferencias (grupo_id, ciclo_id);
create index transferencias_de_idx on public.transferencias (grupo_id, de_unidade_id);
create index transferencias_para_idx on public.transferencias (grupo_id, para_unidade_id);
comment on table public.transferencias is 'Quem paga quanto a quem no ciclo (kWh comprados × valor do kWh de crédito).';

-- ─── ajustes_saldo ───────────────────────────────────────────────────────────
-- Saldo inicial (antes do primeiro ciclo no portal) e correções manuais.
-- Um ajuste com data D entra no primeiro ciclo cuja leitura_anterior >= D.
-- Não se lança nem altera ajuste com data dentro de um ciclo já fechado.
create table public.ajustes_saldo (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null,
	unidade_id uuid not null,
	data date not null,
	kwh numeric(12, 3) not null check (kwh <> 0),
	motivo text not null check (length(btrim(motivo)) between 1 and 200),
	criado_por uuid default auth.uid() references auth.users (id) on delete set null,
	created_at timestamptz not null default now(),
	foreign key (grupo_id, unidade_id) references public.unidades (grupo_id, id) on delete cascade
);
create index ajustes_saldo_unidade_idx on public.ajustes_saldo (grupo_id, unidade_id, data);
create index ajustes_saldo_criado_por_idx on public.ajustes_saldo (criado_por);
comment on table public.ajustes_saldo is 'Saldo inicial e correções do saldo em kWh de uma unidade.';
