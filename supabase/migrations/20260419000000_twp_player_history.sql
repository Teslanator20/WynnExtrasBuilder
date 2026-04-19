create table if not exists public.twp_player_history (
  id bigserial primary key,
  name text not null,
  unknown_raids integer not null,
  recorded_at timestamptz not null default now()
);

create index if not exists twp_player_history_name_time_idx
  on public.twp_player_history (name, recorded_at desc);

alter table public.twp_player_history enable row level security;

create policy "anon read twp history"
  on public.twp_player_history for select using (true);

create policy "anon insert twp history"
  on public.twp_player_history for insert with check (true);
