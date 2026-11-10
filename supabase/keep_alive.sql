-- AcessiWeb - Tabela usada pelo fluxo do n8n para manter o projeto ativo.
-- O plano gratuito do Supabase pausa projetos sem atividade no banco;
-- uma leitura diária nesta tabela conta como atividade.
-- Execute uma vez no SQL Editor do Supabase.

create table if not exists public.keep_alive (
  id smallint primary key default 1,
  note text not null default 'Usada pelo n8n para manter o projeto ativo'
);

insert into public.keep_alive (id) values (1) on conflict (id) do nothing;

-- Permite somente leitura pela anon key (a mesma que a extensão já usa)
alter table public.keep_alive enable row level security;

drop policy if exists "keep_alive leitura publica" on public.keep_alive;
create policy "keep_alive leitura publica"
  on public.keep_alive for select
  to anon
  using (true);
