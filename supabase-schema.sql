-- Минимальная схема для переноса local-first состояния в Supabase.
-- Настройте аутентификацию и RLS под конкретную модель доступа.

create table if not exists public.tournament_state (
  id text primary key,
  version integer not null default 1,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tournament_state_touch_updated_at on public.tournament_state;
create trigger tournament_state_touch_updated_at
before update on public.tournament_state
for each row execute function public.touch_updated_at();

-- Необязательная нормализованная таблица для многопользовательского голосования.
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  tournament_id text not null default 'main',
  stage_key text not null,
  task_id text not null,
  criterion_id text not null,
  voter_id uuid,
  response jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, task_id, voter_id)
);

-- Необязательный снимок рассчитанных результатов каждого этапа.
create table if not exists public.stage_results (
  tournament_id text not null default 'main',
  stage_key text not null,
  results jsonb not null,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, stage_key)
);

-- Пример начальной строки:
insert into public.tournament_state (id, version, payload)
values ('main', 1, '{}'::jsonb)
on conflict (id) do nothing;
