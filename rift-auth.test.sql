-- Hosted verification: all test changes, including the draft/publication, roll back.
begin;
select set_config('rift.test.admin',(select user_id::text from ranking_private.admins limit 1),true);
select set_config('rift.test.normal',gen_random_uuid()::text,true);
select set_config('rift.test.revision',(select max(id)::text from ranking_private.rift_revisions),true);
select set_config('rift.test.publication',(select revision::text from ranking_private.rift_publication where singleton),true);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(current_setting('rift.test.normal')::uuid,'rift-test-'||current_setting('rift.test.normal')||'@example.invalid',now(),'{"is_admin":true,"role":"admin"}');
set local role anon;
do $$begin
 if public.rift_public_state()->'rankings' is null then raise exception 'Public ranking missing'; end if;
 begin perform public.rift_admin_state();raise exception 'Anonymous read allowed';exception when insufficient_privilege then null;end;
 begin perform public.rift_admin_commit(1,'{}','test','{}');raise exception 'Anonymous write allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('rift.test.normal'),true);
set local role authenticated;
do $$begin
 if public.ranking_is_admin() then raise exception 'Editable metadata escalated access';end if;
 begin perform public.rift_admin_state();raise exception 'Nonadmin read allowed';exception when insufficient_privilege then null;end;
 begin perform public.rift_admin_audit();raise exception 'Nonadmin audit allowed';exception when insufficient_privilege then null;end;
 begin perform public.rift_admin_commit(1,'{}','test','{}');raise exception 'Nonadmin publish allowed';exception when insufficient_privilege then null;end;
 begin perform * from ranking_private.rift_revisions;raise exception 'Direct private table access allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('rift.test.admin'),true);
set local role authenticated;
do $$declare d jsonb;r jsonb;p jsonb;begin
 d:=public.rift_admin_state();p:=public.rift_public_state();
 r:=public.rift_admin_commit((d->>'revision')::bigint,d->'state','Test draft rolled back',null);
 if (r->>'publishedRevision')<>current_setting('rift.test.publication') then raise exception 'Draft changed publication';end if;
 begin perform public.rift_admin_commit((d->>'revision')::bigint,d->'state','Stale test',null);raise exception 'Stale revision accepted';exception when serialization_failure then null;end;
 r:=public.rift_admin_commit((r->>'revision')::bigint,d->'state','Test publish rolled back',p-'revision');
 if r->>'revision'<>r->>'publishedRevision' then raise exception 'Publish not atomic';end if;
 if public.rift_public_state()->>'revision'<>r->>'revision' then raise exception 'Public reader not updated';end if;
 if public.rift_admin_state((d->>'revision')::bigint)->'state' is distinct from d->'state' then raise exception 'Original revision mutated';end if;
end $$;
rollback;
select 'all access, draft, publication and revision checks passed; test data rolled back' as verification;
