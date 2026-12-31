-- Friend duels. Run this whole file once in Supabase: SQL Editor -> New query -> Run.
-- Anonymous sign-ins must be enabled (Authentication -> Providers).

create table if not exists public.duels (
  code text primary key,
  host_id uuid not null,
  host_name text not null,
  host_team jsonb not null,
  guest_id uuid,
  guest_name text,
  guest_team jsonb,
  seed integer not null,
  created_at timestamptz not null default now()
);
-- moves of the turn based duel: one letter per round
-- a = attack, d = defend, s = ability, b = break, f = focus, 0-5 = switch to that card
alter table public.duels add column if not exists host_moves text not null default '';
alter table public.duels add column if not exists guest_moves text not null default '';
alter table public.duels add column if not exists quit smallint;
-- No direct access: players only go through the functions below.
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;

create or replace function public.duel_check_team(p_team jsonb) returns void
language plpgsql immutable set search_path = public as $$
begin
  if p_team is null or jsonb_typeof(p_team) <> 'array' or jsonb_array_length(p_team) not between 1 and 6
     or length(p_team::text) > 1000 then
    raise exception 'Invalid team';
  end if;
end $$;

create or replace function public.duel_create(p_name text, p_team jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  perform public.duel_check_team(p_team);
  delete from public.duels where created_at < now() - interval '1 hour' or (host_id = auth.uid() and guest_id is null);
  loop
    new_code := '';
    for i in 1..5 loop
      new_code := new_code || substr(letters, 1 + floor(random() * length(letters))::int, 1);
    end loop;
    exit when not exists (select 1 from public.duels where code = new_code);
  end loop;
  insert into public.duels(code, host_id, host_name, host_team, seed)
  values (new_code, auth.uid(), left(coalesce(p_name, 'Trainer'), 16), p_team, floor(random() * 2000000000)::int);
  return new_code;
end $$;

-- What a player may see: a move is shown only after both players have chosen.
create or replace function public.duel_view(d public.duels) returns jsonb
language sql stable set search_path = public as $$
  select (to_jsonb(d) - 'host_id' - 'guest_id') || jsonb_build_object(
    'host_moves', left(d.host_moves, least(length(d.host_moves), length(d.guest_moves))),
    'guest_moves', left(d.guest_moves, least(length(d.host_moves), length(d.guest_moves))),
    'host_ready', length(d.host_moves),
    'guest_ready', length(d.guest_moves),
    'idle', floor(extract(epoch from now() - d.created_at)))
$$;

-- created_at is the time of the last action, so a running duel does not expire.
create or replace function public.duel_join(p_code text, p_name text, p_team jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.duels%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  perform public.duel_check_team(p_team);
  select * into d from public.duels
    where code = upper(p_code) and created_at > now() - interval '1 hour' for update;
  if not found then raise exception 'Room not found'; end if;
  if d.host_id = auth.uid() then raise exception 'This is your own room'; end if;
  if d.guest_id is not null then raise exception 'Room is full'; end if;
  update public.duels set guest_id = auth.uid(), guest_name = left(coalesce(p_name, 'Trainer'), 16), guest_team = p_team, created_at = now()
    where code = d.code returning * into d;
  return public.duel_view(d);
end $$;

create or replace function public.duel_get(p_code text) returns jsonb
language sql security definer set search_path = public as $$
  select public.duel_view(d) from public.duels d
  where d.code = upper(p_code) and auth.uid() in (d.host_id, d.guest_id)
    and (d.guest_id is not null or d.created_at > now() - interval '1 hour')
$$;

create or replace function public.duel_move(p_code text, p_round integer, p_move text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.duels%rowtype;
begin
  if p_move is null or p_move not in ('a', 'd', 's', 'b', 'f', '0', '1', '2', '3', '4', '5') then raise exception 'Invalid move'; end if;
  select * into d from public.duels
    where code = upper(p_code) and guest_id is not null and auth.uid() in (host_id, guest_id) for update;
  if not found then raise exception 'Room not found'; end if;
  if d.quit is null and p_round between 0 and 499 then
    -- one move per round, and nobody can choose further ahead than the current round
    if d.host_id = auth.uid() and length(d.host_moves) = p_round and p_round <= length(d.guest_moves) then
      update public.duels set host_moves = host_moves || p_move, created_at = now() where code = d.code returning * into d;
    elsif d.guest_id = auth.uid() and length(d.guest_moves) = p_round and p_round <= length(d.host_moves) then
      update public.duels set guest_moves = guest_moves || p_move, created_at = now() where code = d.code returning * into d;
    end if;
  end if;
  return public.duel_view(d);
end $$;

create or replace function public.duel_quit(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.duels%rowtype;
begin
  update public.duels set quit = coalesce(quit, case when host_id = auth.uid() then 0 else 1 end)
    where code = upper(p_code) and guest_id is not null and auth.uid() in (host_id, guest_id) returning * into d;
  if not found then raise exception 'Room not found'; end if;
  return public.duel_view(d);
end $$;

-- The friend has not chosen for 90 seconds: the waiting player may take the win.
create or replace function public.duel_claim(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.duels%rowtype;
begin
  select * into d from public.duels
    where code = upper(p_code) and guest_id is not null and auth.uid() in (host_id, guest_id) for update;
  if not found then raise exception 'Room not found'; end if;
  if d.quit is null and d.created_at < now() - interval '90 seconds' then
    if d.host_id = auth.uid() and length(d.host_moves) > length(d.guest_moves) then
      update public.duels set quit = 1 where code = d.code returning * into d;
    elsif d.guest_id = auth.uid() and length(d.guest_moves) > length(d.host_moves) then
      update public.duels set quit = 0 where code = d.code returning * into d;
    end if;
  end if;
  return public.duel_view(d);
end $$;

create or replace function public.duel_cancel(p_code text) returns void
language sql security definer set search_path = public as $$
  delete from public.duels where code = upper(p_code) and host_id = auth.uid() and guest_id is null
$$;

revoke all on function public.duel_check_team(jsonb), public.duel_view(public.duels), public.duel_create(text, jsonb),
  public.duel_join(text, text, jsonb), public.duel_get(text), public.duel_cancel(text), public.duel_move(text, integer, text),
  public.duel_quit(text), public.duel_claim(text) from public, anon, authenticated;
grant execute on function public.duel_create(text, jsonb), public.duel_join(text, text, jsonb), public.duel_get(text),
  public.duel_cancel(text), public.duel_move(text, integer, text), public.duel_quit(text), public.duel_claim(text) to authenticated;
