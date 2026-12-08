alter table public.event_activities add column allow_partner boolean not null default false;

create or replace function public.validate_activity_participant()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare a public.event_activities;
begin
 select * into a from public.event_activities where id=new.activity_id;
 if not found or new.intent not in ('going','not_going') then raise exception 'Actividad inválida'; end if;
 if tg_op='UPDATE' and (new.activity_id<>old.activity_id or new.user_id<>old.user_id or new.tenant_id<>old.tenant_id) then raise exception 'inmutable'; end if;
 if a.tenant_id is not null and a.tenant_id<>new.tenant_id then raise exception 'Actividad de otro gimnasio'; end if;
 if not public.is_tenant_member(new.user_id,new.tenant_id) or public.is_member_suspended(new.user_id,new.tenant_id) then raise exception 'No puedes apuntarte desde este gimnasio'; end if;
 if not exists(select 1 from public.event_participants p where p.event_id=a.event_id and p.user_id=new.user_id and p.tenant_id=new.tenant_id and p.intent='going') then
  raise exception 'Marca «Voy» en el evento para responder a sus actividades'; end if;
 if length(coalesce(new.note,''))>200 then raise exception 'Nota demasiado larga'; end if;
 if new.intent<>'going' or not a.allow_partner then new.looking_for_partner:=false; end if;
 return new; end; $function$;

create or replace function public.validate_participant()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare ev public.community_events;
begin
 select * into ev from public.community_events where id=new.event_id;
 if not found or new.intent not in ('going','interested','not_going') then raise exception 'Evento inválido'; end if;
 if not (ev.scope='community' and ev.status='published') and ev.tenant_id is distinct from new.tenant_id then raise exception 'Evento de otro box'; end if;
 if tg_op='UPDATE' and (new.tenant_id<>old.tenant_id or new.event_id<>old.event_id) then raise exception 'inmutable'; end if;
 if ev.format='individual' or new.intent='not_going' then new.looking_for_partner:=false; end if;
 return new; end; $function$;