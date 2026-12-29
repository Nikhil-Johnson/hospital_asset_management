-- PostgreSQL regression checks for the two demo hospitals after 006 and 007.
-- Run as postgres, in one session. All changes are rolled back.
begin;
set local search_path = public, pg_temp;
set local plpgsql.check_asserts = on;

-- Simulate the role and signed claims Supabase sets for each request.
create function pg_temp.login_as(mail text) returns void
language plpgsql security definer set search_path = public as $$
declare claims text;
begin
  select json_build_object('sub',id,'email',email,'role','authenticated')::text
    into strict claims from auth.users where email = mail;
  perform set_config('request.jwt.claims', claims, true);
end
$$;
create function pg_temp.expect_denied(statement text) returns void
language plpgsql security invoker as $$
begin
  execute statement;
  raise exception 'Expected denial for %', statement;
exception when insufficient_privilege or foreign_key_violation or check_violation then
  return;
end
$$;

do $$
begin
  assert (select count(*)=23 from pg_policies where schemaname='public' and policyname='hospital_scope_select');
  assert (select count(*)=3 from pg_policies where schemaname='storage' and tablename='objects'
          and policyname in ('bmamms_documents_select','bmamms_documents_insert','bmamms_documents_update'));
  assert (select count(*) = 1 from public.users where role = 'SUPER_ADMIN' and not is_deleted);
  assert (select count(*) = 8 from public.users u join auth.users a on a.id = u.auth_user_id
          where u.email like '%@gmch2.example.org' and u.role <> 'SUPER_ADMIN'
            and u.hospital_id = '20000000-0000-4000-8000-000000000002' and a.email_confirmed_at is not null);
  assert not has_function_privilege('anon','public.link_current_auth_user()','execute');
  assert not exists (select from pg_policies where schemaname='public' and cmd='DELETE'
                     and policyname like 'hospital_scope%');
end
$$;
select set_config('test.other_spare', (select spare_id::text from public.spares_inventory
  where hospital_id='10000000-0000-4000-8000-000000000001' limit 1), true);
-- Exercise the first-login path without provisioning a real identity.
update public.users set auth_user_id = null where email = 'biomed.tech@gmch2.example.org';
set local role authenticated;
select pg_temp.login_as('biomed.tech@gmch2.example.org');
do $$
begin
  assert public.app_current_hospital_id() is null;
  assert not exists (select from public.assets);
  assert (public.link_current_auth_user()).auth_user_id = auth.uid();
  assert public.app_current_hospital_id() = '20000000-0000-4000-8000-000000000002';
end
$$;
do $$
declare
  mail text;
  tenant uuid;
  t text;
  leaked boolean;
  n int;
begin
  assert row_security_active('public.assets'), 'Test session must enforce RLS';
  foreach mail in array array['hospital.admin','bme.engineer','bme.staff','car.hod','car.user',
                              'biomed.tech','purchase.officer','accounts.officer'] loop
    for n in 1..2 loop
      perform pg_temp.login_as(mail || case n when 1 then '@gmch.example.org' else '@gmch2.example.org' end);
      tenant := case n when 1 then '10000000-0000-4000-8000-000000000001'::uuid
                       else '20000000-0000-4000-8000-000000000002'::uuid end;
      assert public.app_current_hospital_id() = tenant and not public.app_is_super_admin();
      assert (public.link_current_auth_user()).auth_user_id = auth.uid();
      assert (select count(*) = 1 from public.hospitals);
      for t in select tablename from pg_policies where schemaname = 'public'
               and policyname = 'hospital_scope_select' loop
        execute format('select exists (select from public.%I where hospital_id <> $1)', t) into leaked using tenant;
        assert not leaked, 'Unexpected hospital in ' || t;
      end loop;
      if mail in ('car.hod','car.user') then
        assert not exists (select from public.assets where current_department_id <> public.app_current_department_id());
      end if;
      if mail not in ('hospital.admin','bme.engineer') then
        assert not exists (select from public.audit_logs);
      else
        assert exists (select from public.audit_logs);
      end if;
    end loop;
  end loop;
end
$$;

select pg_temp.login_as('hospital.admin@gmch2.example.org');
select pg_temp.expect_denied($q$update public.users set role='SUPER_ADMIN' where email='car.user@gmch2.example.org'$q$);
select pg_temp.expect_denied($q$update public.users set hospital_id='10000000-0000-4000-8000-000000000001'$q$);
select pg_temp.expect_denied($q$update public.users set auth_user_id=null$q$);
select pg_temp.expect_denied($q$insert into public.departments (hospital_id,dept_code,dept_name)
  values (public.app_current_hospital_id(),'TST','Test department')$q$);
select pg_temp.expect_denied($q$insert into public.hospitals (name,code) values ('Test','TEST-03')$q$);

select pg_temp.login_as('biomed.tech@gmch2.example.org');
do $$
declare
  h uuid := public.app_current_hospital_id();
  staff uuid := (select user_id from public.users where auth_user_id=auth.uid());
  part uuid := (select spare_id from public.spares_inventory where spare_code='SP-HOL-LEAD');
  before_stock integer := (select current_stock from public.spares_inventory where spare_id=part);
begin
  assert (select count(distinct current_department_id) >= 3 from public.assets);
  insert into public.spare_transactions (hospital_id,spare_id,txn_type,quantity,transacted_by)
    values (h,part,'STOCK_IN',2,staff);
  assert (select current_stock = before_stock+2 from public.spares_inventory where spare_id=part);
end
$$;
select pg_temp.expect_denied($q$update public.spares_inventory set current_stock=500$q$);
select pg_temp.expect_denied($q$insert into public.audit_logs (hospital_id,entity_table,entity_id,action_type)
  values (public.app_current_hospital_id(),'assets',gen_random_uuid(),'CREATE')$q$);
select pg_temp.expect_denied($q$insert into public.spare_transactions (hospital_id,spare_id,txn_type,quantity,transacted_by)
  values (public.app_current_hospital_id(),(current_setting('test.other_spare'))::uuid,'STOCK_IN',2,
         (select user_id from public.users where auth_user_id=auth.uid()))$q$);

select pg_temp.login_as('bme.engineer@gmch2.example.org');
do $$
declare
  h uuid := public.app_current_hospital_id();
  a uuid;
begin
  insert into public.assets (hospital_id,permanent_asset_code,catalog_id,current_department_id,asset_category)
  select h,'GMCH02-QA'||gen_random_uuid(),catalog_id,current_department_id,asset_category
  from public.assets where hospital_id=h limit 1 returning asset_id into a;
  insert into public.daily_utilization_logs
    (hospital_id,asset_id,department_id,log_date,shift_name,operating_hours,cases_or_scans_count,logged_by)
  select h,a,current_department_id,current_date,'MORNING',1.5,null,(public.link_current_auth_user()).user_id
    from public.assets where asset_id=a;
  insert into public.daily_utilization_logs
    (hospital_id,asset_id,department_id,log_date,shift_name,operating_hours,cases_or_scans_count,logged_by)
  select h,a,current_department_id,current_date,'EVENING',null,5,(public.link_current_auth_user()).user_id
    from public.assets where asset_id=a;
  assert (select count(*)=2 from public.daily_utilization_logs where asset_id=a
          and (operating_hours is null) <> (cases_or_scans_count is null));
  assert a is not null and exists (select from public.pm_schedules where asset_id=a);
  perform public.archive_hospital_record(h,'assets',a);
  assert not exists (select from public.assets where asset_id=a);
  assert exists (select from public.audit_logs where entity_id=a and action_type='SOFT_DELETE' and hospital_id=h);
end
$$;
select pg_temp.expect_denied($q$insert into public.asset_transfers
  (hospital_id,asset_id,from_department_id,to_department_id,initiated_by)
  select hospital_id,asset_id,current_department_id,'20000000-0000-4000-8000-000000000001',
        (select user_id from public.users where auth_user_id=auth.uid()) from public.assets limit 1$q$);

select pg_temp.login_as('super.admin@gmch.example.org');
do $$
declare
  h uuid := '20000000-0000-4000-8000-000000000002';
  a uuid := (select asset_id from public.assets where hospital_id=h and is_verified limit 1);
begin
  assert public.app_is_super_admin() and (select count(*) >= 2 from public.hospitals);
  perform public.archive_hospital_record(h,'assets',a);
  assert exists (select from public.audit_logs where hospital_id=h and entity_id=a and action_type='SOFT_DELETE'
                 and actor_user_id=(select user_id from public.users where auth_user_id=auth.uid()));
end
$$;
select pg_temp.expect_denied($q$insert into public.assets (hospital_id,permanent_asset_code,catalog_id,current_department_id,asset_category)
  select hospital_id,'QA'||gen_random_uuid(),catalog_id,current_department_id,asset_category from public.assets limit 1$q$);
do $$
declare h uuid;
begin
  h := public.onboard_hospital('Regression Test Hospital','QA-' || left(gen_random_uuid()::text,8),
    'Test address','test@example.org','Test city','Kerala',true,true);
  assert (select count(*)=1 from public.departments where hospital_id=h and dept_code='BME');
  assert (select count(*)=1 from public.hospitals where hospital_id=h);
end $$;
select pg_temp.login_as('hospital.admin@gmch2.example.org');
select pg_temp.expect_denied($q$select public.onboard_hospital(
  'Test hospital','QA-02','Test road','qa@example.org','','',true,true)$q$);
rollback;
select 'PASS: hospital isolation, role guards, PM, ledger, audit and onboarding' as result;
