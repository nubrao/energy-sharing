-- Portal de rateio: convites por e-mail.
--
-- O dono convida um e-mail com um papel. Quando alguém entra no portal com esse
-- e-mail (já confirmado pelo link de acesso), aceitar_convites() o coloca no
-- grupo e apaga o convite. Não enviamos e-mail: o dono avisa a pessoa.

create table public.convites (
	id uuid primary key default gen_random_uuid(),
	grupo_id uuid not null references public.grupos (id) on delete cascade,
	email text not null
		check (email = lower(btrim(email)) and length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
	papel public.papel_membro not null default 'leitor',
	convidado_por uuid default auth.uid() references auth.users (id) on delete set null,
	created_at timestamptz not null default now(),
	unique (grupo_id, email)
);
create index convites_email_idx on public.convites (email);

comment on table public.convites is 'E-mails convidados para um grupo; viram membros ao entrar no portal.';

-- ─── acesso: só o dono do grupo vê e mexe nos convites ───────────────────────
revoke all on public.convites from anon;
grant select, insert, update, delete on public.convites to authenticated;
alter table public.convites enable row level security;

create policy "dono vê os convites" on public.convites
	for select to authenticated using (private.e_membro(grupo_id, 'dono'));
create policy "dono convida" on public.convites
	for insert to authenticated with check (private.e_membro(grupo_id, 'dono'));
create policy "dono muda o papel do convite" on public.convites
	for update to authenticated
	using (private.e_membro(grupo_id, 'dono')) with check (private.e_membro(grupo_id, 'dono'));
create policy "dono cancela convites" on public.convites
	for delete to authenticated using (private.e_membro(grupo_id, 'dono'));

-- ─── aceitar: quem entrou com o e-mail convidado vira membro ─────────────────
-- security definer: a pessoa ainda não é membro, então não passaria pelas regras.
-- Só age sobre o e-mail da própria conta, e só se ele já foi confirmado.
create function public.aceitar_convites() returns integer
language plpgsql security definer set search_path = '' as $$
declare
	v_user uuid := auth.uid();
	v_email text;
	v_n integer;
begin
	if v_user is null then
		return 0;
	end if;
	select lower(u.email) into v_email
	from auth.users u
	where u.id = v_user and u.email_confirmed_at is not null;
	if v_email is null then
		return 0;
	end if;

	with aceitos as (
		delete from public.convites c where c.email = v_email returning c.grupo_id, c.papel
	), novos as (
		insert into public.grupo_membros (grupo_id, user_id, papel)
		select a.grupo_id, v_user, a.papel from aceitos a
		on conflict (grupo_id, user_id) do nothing
		returning 1
	)
	select count(*) into v_n from novos;
	return v_n;
end $$;

-- ─── quem participa do grupo, com e-mail (só para membros do grupo) ──────────
create function public.membros_do_grupo(p_grupo uuid)
returns table (user_id uuid, email text, papel public.papel_membro)
language sql stable security definer set search_path = '' as $$
	select m.user_id, u.email::text, m.papel
	from public.grupo_membros m
	join auth.users u on u.id = m.user_id
	where m.grupo_id = p_grupo and private.e_membro(p_grupo)
	order by case m.papel when 'dono' then 1 when 'editor' then 2 else 3 end, u.email
$$;

revoke all on function public.aceitar_convites() from public, anon;
revoke all on function public.membros_do_grupo(uuid) from public, anon;
grant execute on function public.aceitar_convites() to authenticated;
grant execute on function public.membros_do_grupo(uuid) to authenticated;
