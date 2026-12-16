# Banco do portal (Supabase)

Migrações em `migrations/`, aplicadas em ordem:

| Arquivo | O que faz |
|---|---|
| `…_portal_tabelas.sql` | Tabelas: grupos, membros, unidades, ciclos, faturas (sem PDF), resultados, transferências, ajustes de saldo |
| `…_portal_regras.sql` | Regras: dono automático, grupo sempre com dono, fechamento de ciclo em ordem, ciclo fechado imutável, `saldo_inicial_kwh(ciclo)` |
| `…_portal_acesso.sql` | Acesso por grupo (RLS): leitor vê, editor mexe em ciclos e faturas, dono mexe em grupo, unidades, ajustes e membros |

O saldo anterior de cada unidade não é digitado: `saldo_inicial_kwh(ciclo)` soma o
saldo final do último ciclo fechado com os ajustes lançados desde então. Um ajuste com
data D entra no primeiro ciclo cuja leitura anterior seja D ou depois.

## Testes

Num Postgres 17 descartável (Docker), sem precisar de projeto Supabase:

```bash
docker run -d --name portal-teste -e POSTGRES_PASSWORD=teste postgres:17-alpine
# espere uns segundos, depois:
for f in tests/stub_supabase.sql migrations/*.sql tests/portal_test.sql; do
  docker exec -i portal-teste psql -U postgres -q -v ON_ERROR_STOP=1 -f - < "$f" || break
done
docker rm -f portal-teste
```

`tests/stub_supabase.sql` imita o mínimo do Supabase (papéis `anon`/`authenticated`,
`auth.users`, `auth.uid()`). Não aplique esse arquivo num projeto Supabase de verdade.
O teste roda dentro de uma transação desfeita no final e termina com
`TODOS OS TESTES DO PORTAL PASSARAM`.
