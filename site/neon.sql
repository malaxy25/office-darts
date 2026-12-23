-- Office Darts: Datenbank in Neon einrichten (einmal, im SQL Editor von Neon).
-- Neue Datenbank: alles ausfuehren. Bestehende Datenbank: alles ab der ersten
-- «create or replace function» (Tabelle und Benutzer gibt es schon).
-- Vorher 'LANGES-ZUFALLS-PASSWORT' durch ein eigenes langes Passwort ersetzen.

create table darts_backup (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

create role darts_tablet login password 'LANGES-ZUFALLS-PASSWORT';

create or replace function darts_save(d jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if octet_length(d::text) > 300000 then raise exception 'Stand zu gross (hoechstens 300 KB)'; end if;
  if jsonb_typeof(d->'players') is distinct from 'array'
     or jsonb_typeof(d->'games') is distinct from 'array' then raise exception 'Stand ungueltig'; end if;
  if exists (select 1 from darts_backup where created_at > now() - interval '2 seconds') then
    raise exception 'Zu schnell hintereinander – wird gleich nochmals versucht';
  end if;
  insert into darts_backup (data) values (d);
  delete from darts_backup b
  where b.id not in (select id from darts_backup order by id desc limit 200)
    and b.id not in (select max(id) from darts_backup
                     where created_at > now() - interval '366 days' group by created_at::date);
end $$;

-- Abgleich: Stand nur anhaengen, wenn seit dem Holen (base = neueste id) niemand anders gespeichert hat
create or replace function darts_sync(d jsonb, base bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare neu bigint;
begin
  perform pg_advisory_xact_lock(4711);
  if (select max(id) from darts_backup) is distinct from base then
    raise exception 'Konflikt: neuer Stand in der Datenbank';
  end if;
  perform darts_save(d);
  select max(id) into neu from darts_backup;
  return neu;
end $$;

-- Name einer geloeschten Person auch aus den alten Staenden entfernen (nur hier im SQL-Editor, nicht vom Tablet)
create or replace function darts_forget(pid text) returns integer
language plpgsql as $$
declare n integer;
begin
  update darts_backup b set data = jsonb_set(b.data, '{players}', (
      select jsonb_agg(case when x.p->>'id' = pid
               then jsonb_build_object('id', pid, 'name', 'Gelöscht', 'deleted', true) else x.p end order by x.o)
      from jsonb_array_elements(b.data->'players') with ordinality as x(p, o)))
  where b.data->'players' @> jsonb_build_array(jsonb_build_object('id', pid));
  get diagnostics n = row_count;
  return n;
end $$;

alter role darts_tablet set statement_timeout = '5s';
alter role darts_tablet connection limit 5;
revoke execute on function darts_save(jsonb) from public;
revoke execute on function darts_sync(jsonb, bigint) from public;
revoke execute on function darts_forget(text) from public;
revoke create on schema public from public;
revoke temporary on database neondb from public;
grant execute on function darts_save(jsonb) to darts_tablet;
grant execute on function darts_sync(jsonb, bigint) to darts_tablet;
grant select on darts_backup to darts_tablet;

-- ---------------------------------------------------------------- Toene (Dezember 2026)
-- Eigene Aufnahmen: je Aufnahme eine Zeile, unveraenderlich. Bestehende Datenbank: nur diesen Abschnitt ausfuehren.
-- Aufnahmen, die im neusten Stand nicht mehr vorkommen und aelter als ein Tag sind, raeumt darts_sound_put weg.
create table if not exists darts_sound (
  id text primary key,
  created_at timestamptz not null default now(),
  mime text not null,
  data text not null
);

create or replace function darts_sound_put(sid text, smime text, sdata text) returns void
language plpgsql security definer set search_path = public as $$
declare used jsonb;
begin
  if sid !~ '^[A-Za-z0-9-]{1,40}$' or smime !~ '^audio/[A-Za-z0-9.+-]{1,40}$' then raise exception 'Ton ungueltig'; end if;
  if length(sdata) > 200000 or sdata !~ '^[A-Za-z0-9+/=]*$' then raise exception 'Ton zu gross oder ungueltig'; end if;
  select data->'settings'->'sounds'->'clips' into used from darts_backup order by id desc limit 1;
  delete from darts_sound s where s.created_at < now() - interval '1 day'
    and not exists (select 1 from jsonb_array_elements(coalesce(used, '[]'::jsonb)) c where c->>'id' = s.id);
  if (select count(*) from darts_sound) >= 60 then raise exception 'Zu viele Toene (hoechstens 60)'; end if;
  insert into darts_sound (id, mime, data) values (sid, smime, sdata) on conflict (id) do nothing;
end $$;

revoke execute on function darts_sound_put(text, text, text) from public;
grant execute on function darts_sound_put(text, text, text) to darts_tablet;
grant select on darts_sound to darts_tablet;
