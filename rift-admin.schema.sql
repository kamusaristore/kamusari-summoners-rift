begin;
create table ranking_private.rift_revisions (
 id bigint generated always as identity primary key,
 parent bigint not null unique,
 payload jsonb not null,
 action text not null,
 actor uuid,
 created_at timestamptz not null default now()
);
create table ranking_private.rift_publication (
 singleton boolean primary key default true check(singleton),
 revision bigint not null references ranking_private.rift_revisions(id),
 payload jsonb not null
);
alter table ranking_private.rift_revisions enable row level security;
alter table ranking_private.rift_publication enable row level security;
revoke all on ranking_private.rift_revisions,ranking_private.rift_publication from public,anon,authenticated;

create function ranking_private.rift_state(p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r ranking_private.rift_revisions; published bigint;
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 select * into r from ranking_private.rift_revisions where p_id is null or id=p_id order by id desc limit 1;
 if not found then raise exception 'Versão não encontrada.'; end if;
 select revision into published from ranking_private.rift_publication where singleton;
 return jsonb_build_object('revision',r.id,'publishedRevision',published,'state',r.payload);
end $$;
create function ranking_private.rift_audit() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(x order by x.id desc),'[]'::jsonb) from (select id,parent,action,created_at from ranking_private.rift_revisions order by id desc limit 100) x);
end $$;
create function ranking_private.rift_commit(p_expected bigint,p_state jsonb,p_action text,p_public jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare latest bigint; next_id bigint;
begin
 if auth.uid() is null or not ranking_private.ranking_is_admin() then raise exception 'Acesso exclusivo de administradores.' using errcode='42501'; end if;
 if jsonb_typeof(p_state->'events') is distinct from 'array' or jsonb_typeof(p_state->'players') is distinct from 'array' or jsonb_typeof(p_state->'seasons') is distinct from 'array' or octet_length(p_state::text)>6000000 or p_action is null or length(p_action)>500 then raise exception 'Dados inválidos.'; end if;
 if p_public is not null and (jsonb_typeof(p_public->'rankings') is distinct from 'object' or jsonb_typeof(p_public->'seasons') is distinct from 'array' or p_public ? 'sourceArchive' or p_public ? 'events') then raise exception 'Publicação inválida.'; end if;
 perform pg_advisory_xact_lock(817182027);
 select id into latest from ranking_private.rift_revisions order by id desc limit 1;
 if latest is distinct from p_expected then raise exception 'Outra alteração foi salva. Atualize e revise novamente.' using errcode='40001'; end if;
 insert into ranking_private.rift_revisions(parent,payload,action,actor) values(latest,p_state,p_action,auth.uid()) returning id into next_id;
 if p_public is not null then
  insert into ranking_private.rift_publication(singleton,revision,payload) values(true,next_id,p_public)
  on conflict(singleton) do update set revision=excluded.revision,payload=excluded.payload;
 end if;
 return jsonb_build_object('revision',next_id,'publishedRevision',(select revision from ranking_private.rift_publication where singleton),'state',p_state);
end $$;
-- Deliberately public: only the already-published ranking projection, never drafts.
create function ranking_private.rift_public() returns jsonb
language sql stable security definer set search_path='' as $$
 select payload||jsonb_build_object('revision',revision) from ranking_private.rift_publication where singleton;
$$;
create function public.rift_admin_state(p_id bigint default null) returns jsonb language sql stable set search_path='' as $$select ranking_private.rift_state(p_id);$$;
create function public.rift_admin_audit() returns jsonb language sql stable set search_path='' as $$select ranking_private.rift_audit();$$;
create function public.rift_admin_commit(p_expected bigint,p_state jsonb,p_action text,p_public jsonb default null) returns jsonb language sql set search_path='' as $$select ranking_private.rift_commit(p_expected,p_state,p_action,p_public);$$;
create function public.rift_public_state() returns jsonb language sql stable set search_path='' as $$select ranking_private.rift_public();$$;
revoke all on function ranking_private.rift_state(bigint),ranking_private.rift_audit(),ranking_private.rift_commit(bigint,jsonb,text,jsonb),ranking_private.rift_public(),public.rift_admin_state(bigint),public.rift_admin_audit(),public.rift_admin_commit(bigint,jsonb,text,jsonb),public.rift_public_state() from public,anon,authenticated;
grant execute on function ranking_private.rift_state(bigint),ranking_private.rift_audit(),ranking_private.rift_commit(bigint,jsonb,text,jsonb),public.rift_admin_state(bigint),public.rift_admin_audit(),public.rift_admin_commit(bigint,jsonb,text,jsonb) to authenticated;
grant execute on function ranking_private.rift_public(),public.rift_public_state() to anon,authenticated;
commit;
