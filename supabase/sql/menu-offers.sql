create view public.nutrisave_menu_offers with (security_invoker=true) as
with latest as (
 select distinct on (v->>'source_id') v,fetched_at
 from public.nutrisave_catalog_snapshots cross join lateral jsonb_array_elements(products) v
 where v->>'source_id' ~ '^[0-9]+$'
 order by v->>'source_id',fetched_at desc,id desc
)
select (v->>'source_id')::bigint source_id,v->>'name' name,v->>'store' store,
 lower(trim(v->>'category')) category,(v->>'pack_g')::numeric pack_g,
 (v->>'price_cents')::integer price_cents,v->>'valid_from' valid_from,v->>'valid_until' valid_to,fetched_at
from latest
where jsonb_typeof(v->'pack_g')='number' and jsonb_typeof(v->'price_cents')='number'
and (v->>'pack_g')::numeric between 1 and 10000 and (v->>'price_cents')::numeric between 1 and 10000
and v->>'store' in ('Lidl','Kaufland','Billa','Fantastico')
and v->>'valid_from' ~ '^\d{4}-\d{2}-\d{2}$' and v->>'valid_until' ~ '^\d{4}-\d{2}-\d{2}$'
and v->>'valid_from'<=v->>'valid_until'
and v->>'valid_until'>=(now() at time zone 'Europe/Sofia')::date::text
and lower(trim(v->>'category')) in ('кисело мляко','кайма','картофи','моркови','булгур','суха паста','жълт лук','тиква','домати на кубчета','хляб','бял хляб','пшенично брашно','макаронени изделия','фузили','крема сирене','лимони','морска сол','трапезна сол','захар','ориз','леща','боб','нахут','овесени ядки','пилешко филе','пилешко месо','риба','яйца','сирене','кашкавал','масло','домати','краставици','ябълки','банани','броколи','бяло зеле','чушки','олио','зехтин');
revoke all on public.nutrisave_menu_offers from public,anon,authenticated;
grant select on public.nutrisave_menu_offers to service_role;