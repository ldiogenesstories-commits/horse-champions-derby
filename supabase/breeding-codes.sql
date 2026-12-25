-- Horse Champions Derby: 6 foals per horse, 2 kept for the owner, and one-use card codes.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. (Safe to run more than once.)
--
-- Each horse can have 6 foals in total. Friends using its code can have at most 4 of them,
-- so 2 are always kept for the owner. Every time a friend breeds with a code, that code stops
-- working and the horse gets a new one, which only the owner's phone can see.
--   code        the card's permanent id (its first code)
--   share_code  the code that works right now
--   owner_hash  proves which stable owns the card (the key itself never leaves the owner's save)

alter table public.hcd_cards add column if not exists foals int not null default 0;
alter table public.hcd_cards add column if not exists home_foals int not null default 0;
alter table public.hcd_cards add column if not exists owner_hash text;
alter table public.hcd_cards add column if not exists share_code text;
update public.hcd_cards set share_code = code where share_code is null;
create unique index if not exists hcd_cards_share on public.hcd_cards (share_code);

create or replace function public.hcd_new_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; c text;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := 'HCD-';
    -- Bytes 6 and 8 of a uuid aren't fully random, so skip them.
    for i in 0..3 loop c := c || substr(a, get_byte(b, i) % 32 + 1, 1); end loop;
    c := c || '-';
    for i in 10..13 loop c := c || substr(a, get_byte(b, i) % 32 + 1, 1); end loop;
    exit when not exists (select 1 from hcd_cards where code = c or share_code = c);
  end loop;
  return c;
end;
$$;

-- A card, once published, never changes (first upload wins).
create or replace function public.card_put(p_code text, p_data jsonb) returns void
language sql security definer set search_path = public as $$
  insert into hcd_cards (code, share_code, data) values (upper(p_code), upper(p_code), p_data) on conflict do nothing;
$$;

-- Look a card up by the code that works right now, with how many foals friends can still have.
create or replace function public.card_get(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data || jsonb_build_object('code', code, 'sharedLeft', greatest(0, least(4 - foals, 6 - foals - home_foals)))
  from hcd_cards where share_code = upper(p_code);
$$;

-- The owner's phone checks in: claims its cards, reports foals bred offline, and gets each current code.
create or replace function public.cards_sync(p_owner text, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h text; out jsonb := '[]'; r record; it jsonb;
begin
  if length(coalesce(p_owner, '')) < 20 or jsonb_array_length(p_cards) > 200 then return out; end if;
  h := encode(sha256(convert_to(p_owner, 'UTF8')), 'hex');
  for it in select * from jsonb_array_elements(p_cards) loop
    update hcd_cards set owner_hash = h, home_foals = greatest(home_foals, least(6, coalesce((it->>'home')::int, 0)))
      where code = upper(it->>'code') and (owner_hash is null or owner_hash = h)
      returning code, share_code, home_foals, foals into r;
    if found then out := out || jsonb_build_object('code', r.code, 'share', r.share_code, 'home', r.home_foals, 'shared', r.foals); end if;
  end loop;
  return out;
end;
$$;

-- The owner swaps a code early (say it got passed around).
create or replace function public.card_new_code(p_owner text, p_code text) returns text
language sql security definer set search_path = public as $$
  update hcd_cards set share_code = hcd_new_code()
  where code = upper(p_code) and owner_hash = encode(sha256(convert_to(p_owner, 'UTF8')), 'hex')
  returning share_code;
$$;

-- Breed: uses one foal from every horse involved, or from none of them if any can't.
-- p_guests: friends' codes. p_own: the owner's cards (by permanent id).
-- Returns {ok:true} or {ok:false, code, why}: 'full', 'used' (code no longer works), 'owner' (not this stable's card).
create or replace function public.breed_claim(p_owner text, p_guests text[], p_own text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h text := encode(sha256(convert_to(coalesce(p_owner, ''), 'UTF8')), 'hex'); c text; m text;
begin
  begin
    foreach c in array p_guests loop
      update hcd_cards set foals = foals + 1, share_code = hcd_new_code()
        where share_code = upper(c) and foals < 4 and foals + home_foals < 6;
      if not found then
        raise exception using errcode = 'HC001', message = c || '|' ||
          case when exists (select 1 from hcd_cards where share_code = upper(c)) then 'full' else 'used' end;
      end if;
    end loop;
    foreach c in array p_own loop
      update hcd_cards set home_foals = home_foals + 1
        where code = upper(c) and owner_hash = h and foals + home_foals < 6;
      if not found then
        raise exception using errcode = 'HC001', message = c || '|' ||
          case when exists (select 1 from hcd_cards where code = upper(c) and owner_hash = h) then 'full' else 'owner' end;
      end if;
    end loop;
    return jsonb_build_object('ok', true);
  exception when sqlstate 'HC001' then
    get stacked diagnostics m = message_text;
    return jsonb_build_object('ok', false, 'code', split_part(m, '|', 1), 'why', split_part(m, '|', 2));
  end;
end;
$$;

-- Phones still running the older game call this one: same rules, whatever limit they send.
create or replace function public.card_breed(p_code text, p_max int) returns int
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := breed_claim('', array[p_code], array[]::text[]);
  if (r->>'ok')::boolean then return 1; end if;
  return case when r->>'why' = 'full' then -1 else -2 end;
end;
$$;

revoke all on function public.hcd_new_code() from public, anon, authenticated;
revoke all on function public.cards_sync(text, jsonb), public.card_new_code(text, text), public.breed_claim(text, text[], text[]) from public;
grant execute on function public.cards_sync(text, jsonb), public.card_new_code(text, text), public.breed_claim(text, text[], text[]) to anon, authenticated;
