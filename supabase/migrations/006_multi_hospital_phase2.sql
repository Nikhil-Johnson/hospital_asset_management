-- Phase 2. Run the entire file as postgres after migrations 001 through 005.
-- The GMCH-02 identities are demo logins. Disable or rotate them before production.
begin;
set local search_path = public, extensions, pg_temp;

alter table public.hospitals add column if not exists contact_email varchar(120);
create unique index if not exists users_one_central_admin
  on public.users (role) where role = 'SUPER_ADMIN' and not is_deleted;
-- Email matching in the link RPC must be unambiguous. Fail closed on existing duplicates.
create unique index if not exists users_email_ci on public.users (lower(email));

do $constraints$
declare
  r record;
  scoped_key text;
begin
  for r in select * from (values
    ('assets', 'permanent_asset_code', 'assets_permanent_asset_code_key'),
    ('equipment_indents', 'indent_no', 'equipment_indents_indent_no_key'),
    ('purchase_orders', 'po_number', 'purchase_orders_po_number_key'),
    ('breakdown_tickets', 'ticket_no', 'breakdown_tickets_ticket_no_key'),
    ('gate_passes', 'gate_pass_no', 'gate_passes_gate_pass_no_key'),
    ('spares_inventory', 'spare_code', 'spares_inventory_spare_code_key')
  ) as keys(tbl, col, old_key)
  loop
    scoped_key := r.tbl || '_hospital_' || r.col || '_key';
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.old_key);
    if not exists (select from pg_constraint
                   where conrelid = ('public.' || r.tbl)::regclass and conname = scoped_key) then
      execute format('alter table public.%I add constraint %I unique (hospital_id, %I)',
                     r.tbl, scoped_key, r.col);
    end if;
  end loop;
end
$constraints$;

-- Keep 001's non-negative and <= 24 checks. Legacy shifts include zero placeholders
-- and dual metrics. Do not rewrite them or scan historical rows for this new check.
alter table public.daily_utilization_logs
  alter column cases_or_scans_count drop not null,
  alter column cases_or_scans_count drop default,
  drop constraint if exists utilization_has_measure;
alter table public.daily_utilization_logs add constraint utilization_has_measure
  check (coalesce(operating_hours, 0) > 0 or coalesce(cases_or_scans_count, 0) > 0) not valid;

create or replace function public.app_current_hospital_id() returns uuid
language sql stable security definer set search_path = public as $$
  select hospital_id from public.users
  where auth_user_id = auth.uid() and is_active and not is_deleted limit 1
$$;
comment on function public.app_current_hospital_id() is 'Active linked profile home hospital, including the home of the central administrator.';

create or replace function public.app_is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select from public.users where auth_user_id = auth.uid()
                 and role = 'SUPER_ADMIN' and is_active and not is_deleted)
$$;

create or replace function public.app_current_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.users
  where auth_user_id = auth.uid() and is_active and not is_deleted limit 1
$$;

create or replace function public.app_current_department_id() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.users
  where auth_user_id = auth.uid() and is_active and not is_deleted limit 1
$$;

-- No caller-supplied UID, email or role. Lock the provisioned profile before linking.
create or replace function public.link_current_auth_user() returns public.users
language plpgsql security definer set search_path = public as $$
declare
  uid_now uuid := auth.uid();
  mail text := lower(auth.jwt() ->> 'email');
  profile public.users%rowtype;
begin
  if uid_now is null or nullif(mail, '') is null or not exists (
    select from auth.users a where a.id = uid_now and lower(a.email) = mail
      and a.email_confirmed_at is not null
  ) then
    raise exception 'Sign in with a confirmed email address.' using errcode = '42501';
  end if;
  select * into profile from public.users u where lower(u.email) = mail for update;
  if not found or profile.is_deleted or not profile.is_active then
    raise exception 'No active hospital profile. Contact your administrator.' using errcode = '42501';
  end if;
  if profile.auth_user_id is null then
    update public.users set auth_user_id = uid_now where user_id = profile.user_id
      returning * into profile;
  elsif profile.auth_user_id <> uid_now then
    raise exception 'This profile is linked to a different login.' using errcode = '42501';
  end if;
  return profile;
end
$$;

revoke execute on function public.app_current_hospital_id(), public.app_is_super_admin(),
  public.app_current_role(), public.app_current_department_id(), public.link_current_auth_user() from public, anon;
grant execute on function public.app_current_hospital_id(), public.app_is_super_admin(),
  public.app_current_role(), public.app_current_department_id(), public.link_current_auth_user() to authenticated;

-- FK targets in 001 are UUIDs. A hospital filter on the referencing row alone
-- cannot protect the SECURITY DEFINER stock trigger or an inter-hospital transfer.
-- Compile each table's FK checks once as trigger arguments, keeping existing FK
-- names and PostgREST relationships. The existing foreign keys remain in place.
create or replace function public.check_hospital_links() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  i integer := 0;
  v uuid;
  ok boolean;
  row_data jsonb := to_jsonb(new);
begin
  if tg_op = 'UPDATE' and new.hospital_id is distinct from old.hospital_id then
    raise exception 'Hospital ownership is immutable.' using errcode = '23514';
  end if;
  while i < tg_nargs loop
    v := (row_data ->> tg_argv[i])::uuid;
    if v is not null and (tg_op = 'INSERT' or (to_jsonb(old) ->> tg_argv[i])::uuid is distinct from v) then
      execute format('select exists (select from public.%I where %I = $1 and hospital_id = $2)',
                     tg_argv[i+1], tg_argv[i+2]) into ok using v, new.hospital_id;
      -- A central admin may act on behalf of another hospital, but cannot
      -- be assigned as its department head, technician or recipient.
      if not ok and tg_argv[i+1] = 'users'
         and tg_argv[i] not in ('assigned_to','hod_user_id','recipient_user_id')
         and public.app_is_super_admin() then
        ok := exists (select from public.users where user_id = v and auth_user_id = auth.uid());
      end if;
      if not ok then
        raise exception 'Invalid hospital reference for %.%', tg_table_name, tg_argv[i] using errcode = '23503';
      end if;
    end if;
    i := i + 3;
  end loop;
  return new;
end
$$;
revoke execute on function public.check_hospital_links() from public, anon, authenticated;

-- Enumerate only BMAMMS tables. Do not grant access to unrelated public tables.
create temporary table phase2_tables (tbl text primary key) on commit drop;
insert into phase2_tables values
  ('hospitals'), ('buildings_locations'), ('departments'), ('users'), ('master_equipment_catalog'),
  ('vendors_agencies'), ('custom_field_definitions'), ('assets'), ('equipment_indents'),
  ('purchase_orders'), ('asset_payments'), ('pm_schedules'), ('pm_logs'), ('breakdown_tickets'),
  ('gate_passes'), ('calibration_records'), ('spares_inventory'), ('spare_transactions'),
  ('asset_transfers'), ('daily_utilization_logs'), ('decommissioning_records'),
  ('audit_logs'), ('notifications_alerts');

do $links$
declare
  t text;
  args text;
begin
  for t in select tbl from phase2_tables where tbl <> 'audit_logs' loop
    select string_agg(format('%L,%L,%L', src.attname, parent.relname, dst.attname), ', ' order by src.attname)
    into args
    from pg_constraint fk
    join pg_class parent on parent.oid = fk.confrelid
    join pg_attribute src on src.attrelid = fk.conrelid and src.attnum = fk.conkey[1]
    join pg_attribute dst on dst.attrelid = fk.confrelid and dst.attnum = fk.confkey[1]
    where fk.conrelid = ('public.' || t)::regclass and fk.contype = 'f'
      and parent.relnamespace = 'public'::regnamespace
      and parent.relname in (select tbl from phase2_tables where tbl <> 'hospitals');
    execute format('drop trigger if exists trg_check_hospital_links on public.%I', t);
    execute format('create trigger trg_check_hospital_links before insert or update on public.%I
                    for each row execute function public.check_hospital_links(%s)', t, coalesce(args,''));
  end loop;
end
$links$;

-- Invoker mode is intentional: stock changes from the owner-run ledger trigger
-- are allowed. Authenticated clients cannot set stock or grant themselves authority.
create or replace function public.guard_hospital_changes() returns trigger
language plpgsql set search_path = public as $$
declare
  actor public.user_role;
begin
  if tg_op = 'UPDATE' then
    if tg_table_name = 'hospitals' then
      if new.code is distinct from old.code then raise exception 'Hospital code is immutable.'; end if;
    elsif tg_table_name = 'assets' then
      if new.permanent_asset_code is distinct from old.permanent_asset_code then
        raise exception 'Permanent asset code is immutable.';
      end if;
    end if;
  end if;
  if current_user <> 'authenticated' then return new; end if;
  actor := public.app_current_role();
  if actor is null then raise exception 'An active profile is required.' using errcode = '42501'; end if;
  if tg_table_name = 'spares_inventory' then
    if (tg_op = 'INSERT' and new.current_stock <> 0)
       or (tg_op = 'UPDATE' and new.current_stock is distinct from old.current_stock) then
      raise exception 'Use a spare transaction to change stock.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'users' then
    if tg_op = 'UPDATE' and old.role = 'SUPER_ADMIN'
       and (new.role <> old.role or not new.is_active or new.is_deleted) then
      raise exception 'The central administrator must remain active.' using errcode = '42501';
    end if;
    if new.role = 'TECHNICIAN' and not exists (
      select from public.departments d where d.hospital_id = new.hospital_id
        and d.department_id = new.department_id and d.dept_code = 'BME' and not d.is_deleted
    ) then raise exception 'Assign technicians to Biomedical Engineering.'; end if;
    if new.role in ('DEPT_HOD','DEPT_USER') and new.department_id is null then
      raise exception 'Department roles require a department.';
    end if;
  elsif tg_table_name = 'assets' then
    if tg_op = 'INSERT' then
      if new.is_deleted or new.is_verified or new.verified_by is not null then
        raise exception 'Register assets before verification.' using errcode = '42501';
      end if;
    else
      if (new.is_verified, new.verified_by) is distinct from (old.is_verified, old.verified_by)
         and actor <> 'BME_ENGINEER' then
        raise exception 'Only a biomedical engineer may verify assets.' using errcode = '42501';
      end if;
      if new.is_deleted and not old.is_deleted and not (
          (actor = 'SUPER_ADMIN' and old.is_verified) or (actor = 'BME_ENGINEER' and not old.is_verified)
      ) then raise exception 'Asset removal is restricted.' using errcode = '42501'; end if;
      if actor in ('DEPT_HOD','DEPT_USER') then
        if (to_jsonb(new) - array['operational_status','updated_at','current_department_id','current_location_id'])
           is distinct from
           (to_jsonb(old) - array['operational_status','updated_at','current_department_id','current_location_id'])
        then raise exception 'Invalid department asset edit.' using errcode = '42501'; end if;
        if (new.current_department_id,new.current_location_id) is distinct from
           (old.current_department_id,old.current_location_id) and not (
             actor = 'DEPT_HOD' and new.current_department_id = public.app_current_department_id()
             and exists (select from public.asset_transfers tr
                         where tr.asset_id = old.asset_id and tr.from_department_id = old.current_department_id
                           and tr.to_department_id = new.current_department_id
                           and tr.to_location_id is not distinct from new.current_location_id
                           and tr.transfer_status = 'COMPLETED' and not tr.is_deleted)
        ) then raise exception 'Confirm the incoming transfer first.' using errcode = '42501'; end if;
      end if;
    end if;
  elsif tg_table_name = 'asset_transfers' and actor = 'DEPT_HOD' then
    if (to_jsonb(new) - array['updated_at','transfer_status','from_hod_ack_by','from_hod_ack_at','to_hod_ack_by','to_hod_ack_at'])
       is distinct from
       (to_jsonb(old) - array['updated_at','transfer_status','from_hod_ack_by','from_hod_ack_at','to_hod_ack_by','to_hod_ack_at'])
       or not (
         (old.transfer_status = 'PENDING_HANDOVER' and new.transfer_status = 'PENDING_RECEIPT'
          and old.from_department_id = public.app_current_department_id())
         or (old.transfer_status = 'PENDING_RECEIPT' and new.transfer_status = 'COMPLETED'
          and old.to_department_id = public.app_current_department_id())
       ) then raise exception 'Invalid handover or receipt.' using errcode = '42501'; end if;
  elsif tg_table_name = 'breakdown_tickets' then
    if new.status = 'CLOSED' and actor <> 'BME_ENGINEER' then
      raise exception 'Only a biomedical engineer may close service calls.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'equipment_indents' then
    if tg_op = 'INSERT' then
      if not ((actor = 'DEPT_USER' and new.status = 'PENDING_HOD')
           or (actor = 'DEPT_HOD' and new.status = 'PENDING_PRINCIPAL')) then
        raise exception 'Invalid initial indent status.' using errcode = '42501';
      end if;
    elsif not (
      (actor = 'DEPT_HOD' and old.status = 'PENDING_HOD' and new.status in ('PENDING_PRINCIPAL','REJECTED'))
      or (actor = 'HOSPITAL_ADMIN' and old.status = 'PENDING_PRINCIPAL' and new.status in ('APPROVED_FOR_PURCHASE','REJECTED'))
      or (actor in ('PURCHASE_DEPT','SUPER_ADMIN') and old.status = 'APPROVED_FOR_PURCHASE' and new.status = 'PO_UPLOADED')
      or (actor in ('BME_ENGINEER','BME_STAFF') and old.status in ('APPROVED_FOR_PURCHASE','PO_UPLOADED') and new.status = 'FULFILLED')
    ) then raise exception 'Invalid indent approval step.' using errcode = '42501'; end if;
  end if;
  return new;
end
$$;
revoke execute on function public.guard_hospital_changes() from public, anon, authenticated;

do $guards$
declare t text;
begin
  foreach t in array array['users','hospitals','assets','spares_inventory','equipment_indents',
                            'asset_transfers','breakdown_tickets'] loop
    execute format('drop trigger if exists trg_guard_hospital_changes on public.%I', t);
    execute format('create trigger trg_guard_hospital_changes before insert or update on public.%I
                    for each row execute function public.guard_hospital_changes()', t);
  end loop;
end
$guards$;

-- Column grants keep authentication linkage exclusively in the RPC. An admin
-- may provision a profile, never choose the identity that will claim it.
revoke insert, update on public.users from authenticated;
grant insert (hospital_id,department_id,full_name,email,mobile,designation,role,is_active),
      update (department_id,full_name,mobile,designation,role,is_active) on public.users to authenticated;
revoke insert, update on public.audit_logs from authenticated;
revoke update on public.spare_transactions from authenticated;
revoke update on public.spares_inventory from authenticated;
grant update (spare_code,spare_name,compatible_catalog_id,reorder_level,unit_cost,is_deleted)
  on public.spares_inventory to authenticated;

-- All predicates are ANDed with tenant scope. Department roles see their own
-- operational records, with the receiving HOD able to complete custody changes.
do $policies$
declare
  t text;
  scope text;
  visible text;
  ins text;
  upd text;
  dept text;
  central constant text := 'public.app_is_super_admin()';
  managers constant text := 'public.app_current_role() in (''SUPER_ADMIN'',''HOSPITAL_ADMIN'',''BME_ENGINEER'')';
  biomed constant text := 'public.app_current_role() in (''BME_ENGINEER'',''BME_STAFF'')';
  stock constant text := 'public.app_current_role() in (''SUPER_ADMIN'',''BME_ENGINEER'',''BME_STAFF'',''TECHNICIAN'')';
begin
  for t in select tbl from phase2_tables loop
    execute format('alter table public.%I enable row level security',t);
    execute format('drop policy if exists hospital_scope_select on public.%I',t);
    execute format('drop policy if exists hospital_scope_insert on public.%I',t);
    execute format('drop policy if exists hospital_scope_update on public.%I',t);
    scope := '(public.app_is_super_admin() or hospital_id = public.app_current_hospital_id())';
    dept := case
      when t = 'assets' then
        '(current_department_id = public.app_current_department_id() or
          (public.app_current_role() = ''DEPT_HOD'' and exists
            (select from public.asset_transfers tr where tr.asset_id = assets.asset_id
             and tr.from_department_id = assets.current_department_id
             and tr.to_department_id = public.app_current_department_id()
             and tr.transfer_status in (''PENDING_RECEIPT'',''COMPLETED''))))'
      when t in ('equipment_indents','breakdown_tickets','daily_utilization_logs') then
        'department_id = public.app_current_department_id()'
      when t = 'asset_transfers' then
        'public.app_current_department_id() in (from_department_id,to_department_id)'
      when t in ('gate_passes','pm_schedules','pm_logs','calibration_records','decommissioning_records') then
        format('exists (select from public.assets a where a.asset_id = %I.asset_id)', t)
      when t = 'purchase_orders' then
        'exists (select from public.equipment_indents i where i.indent_id = purchase_orders.indent_id)'
      when t in ('asset_payments','spares_inventory','spare_transactions') then 'false'
      else 'true'
    end;
    if dept <> 'true' then
      scope := scope || ' and (public.app_current_role() not in (''DEPT_HOD'',''DEPT_USER'') or (' || dept || '))';
    end if;
    visible := scope;
    if t not in ('notifications_alerts','audit_logs','spare_transactions') then
      visible := visible || ' and not is_deleted';
    end if;
    ins := 'true';
    upd := 'true';
    case
      when t in ('hospitals','departments','buildings_locations','custom_field_definitions') then
        ins := central; upd := central;
      when t = 'users' then
        visible := '(' || visible || ' or (auth_user_id = auth.uid() and not is_deleted))';
        ins := '(public.app_is_super_admin() or (public.app_current_role() = ''HOSPITAL_ADMIN'' and role <> ''SUPER_ADMIN''))';
        upd := ins;
      when t = 'audit_logs' then
        visible := visible || ' and ' || managers; ins := null; upd := null;
      when t in ('master_equipment_catalog','vendors_agencies') then ins := managers; upd := managers;
      when t = 'assets' then
        ins := biomed;
        upd := 'public.app_current_role() not in (''PURCHASE_DEPT'',''ACCOUNTS_ADMIN'',''TECHNICIAN'')';
      when t = 'equipment_indents' then ins := 'public.app_current_role() in (''DEPT_HOD'',''DEPT_USER'')';
      when t = 'purchase_orders' then ins := 'public.app_current_role() in (''PURCHASE_DEPT'',''SUPER_ADMIN'')'; upd := ins;
      when t = 'asset_payments' then ins := 'public.app_current_role() in (''ACCOUNTS_ADMIN'',''SUPER_ADMIN'')'; upd := ins;
      when t = 'pm_schedules' then ins := 'false'; upd := '(' || managers || ' or ' || biomed || ')';
      when t in ('pm_logs','calibration_records') then ins := biomed; upd := biomed;
      when t = 'breakdown_tickets' then
        upd := '(' || managers || ' or ' || biomed || ')';
        ins := '(' || upd || ' or public.app_current_role() in (''DEPT_HOD'',''DEPT_USER''))';
      when t = 'gate_passes' then ins := '(' || managers || ' or ' || biomed || ')'; upd := ins;
      when t = 'spares_inventory' then ins := stock; upd := stock;
      when t = 'spare_transactions' then ins := stock; upd := null;
      when t = 'asset_transfers' then
        ins := biomed;
        upd := 'public.app_current_role() in (''DEPT_HOD'',''SUPER_ADMIN'',''BME_ENGINEER'')';
      when t = 'decommissioning_records' then
        ins := 'public.app_current_role() = ''BME_ENGINEER''';
        upd := 'public.app_current_role() in (''SUPER_ADMIN'',''HOSPITAL_ADMIN'')';
      when t = 'daily_utilization_logs' then
        ins := 'public.app_current_role() in (''TECHNICIAN'',''BME_ENGINEER'',''BME_STAFF'')'; upd := ins;
      when t = 'notifications_alerts' then
        visible := visible || ' and (public.app_is_super_admin() or recipient_role = public.app_current_role()::text
          or recipient_user_id in (select user_id from public.users where auth_user_id = auth.uid()))';
      else raise exception 'Missing access rules for %', t;
    end case;
    execute format('create policy hospital_scope_select on public.%I for select to authenticated using (%s)',t,visible);
    if ins is not null then
      execute format('create policy hospital_scope_insert on public.%I for insert to authenticated
                      with check ((%s) and (%s))',t,scope,ins);
    end if;
    if upd is not null then
      execute format('create policy hospital_scope_update on public.%I for update to authenticated
                      using ((%s) and (%s)) with check ((%s) and (%s))',t,visible,upd,scope,upd);
    end if;
  end loop;
end
$policies$;

-- Preserve unrelated buckets. The central administrator also needs a real
-- hospital folder, never a bucket-root or unscoped object.
do $storage$
declare
  scope constant text := $where$
    bucket_id = 'bmamms-documents' and (
      (storage.foldername(name))[1] = public.app_current_hospital_id()::text
      or (public.app_is_super_admin() and (storage.foldername(name))[1] in
          (select hospital_id::text from public.hospitals))
    )
  $where$;
begin
  drop policy if exists bmamms_documents_select on storage.objects;
  drop policy if exists bmamms_documents_insert on storage.objects;
  drop policy if exists bmamms_documents_update on storage.objects;
  drop policy if exists bmamms_documents_delete on storage.objects;
  execute format('create policy bmamms_documents_select on storage.objects for select to authenticated using (%s)',scope);
  execute format('create policy bmamms_documents_insert on storage.objects for insert to authenticated with check (%s)',scope);
  execute format('create policy bmamms_documents_update on storage.objects for update to authenticated using (%s) with check (%s)',scope,scope);
end
$storage$;

-- A filtered UPDATE also invokes SELECT's WITH CHECK on the new row. Keeping
-- archived rows invisible therefore needs a narrow owner-run soft-delete path.
create or replace function public.archive_hospital_record(
  target_hospital uuid, target_table text, target_id uuid
) returns void language plpgsql security definer set search_path = public as $$
declare
  actor public.user_role := public.app_current_role();
  pk text;
  changed integer;
begin
  if actor is null or target_hospital is null or
     (actor <> 'SUPER_ADMIN' and target_hospital is distinct from public.app_current_hospital_id()) then
    raise exception 'Hospital access denied.' using errcode = '42501';
  end if;
  if target_table = 'assets' then
    update public.assets set is_deleted = true
    where hospital_id = target_hospital and asset_id = target_id and not is_deleted
      and ((actor = 'SUPER_ADMIN' and is_verified) or (actor = 'BME_ENGINEER' and not is_verified));
  else
    pk := case
      when actor = 'SUPER_ADMIN' and target_table = 'departments' then 'department_id'
      when actor = 'SUPER_ADMIN' and target_table = 'buildings_locations' then 'location_id'
      when actor = 'SUPER_ADMIN' and target_table = 'custom_field_definitions' then 'field_id'
      when actor in ('SUPER_ADMIN','HOSPITAL_ADMIN','BME_ENGINEER') and target_table = 'master_equipment_catalog' then 'catalog_id'
      when actor in ('SUPER_ADMIN','HOSPITAL_ADMIN','BME_ENGINEER') and target_table = 'vendors_agencies' then 'vendor_id'
    end;
    if pk is null then raise exception 'Removal is restricted.' using errcode = '42501'; end if;
    execute format('update public.%I set is_deleted = true where hospital_id = $1 and %I = $2 and not is_deleted',
                   target_table, pk) using target_hospital, target_id;
  end if;
  get diagnostics changed = row_count;
  if changed <> 1 then raise exception 'Record unavailable or removal restricted.' using errcode = '42501'; end if;
end
$$;
revoke execute on function public.archive_hospital_record(uuid,text,uuid) from public, anon;
grant execute on function public.archive_hospital_record(uuid,text,uuid) to authenticated;

-- Seed once, atomically. A replay never resets passwords, edits existing stock,
-- regenerates PM schedules, reactivates accounts, or restores archived records.
do $kozhikode$
declare
  h constant uuid := '20000000-0000-4000-8000-000000000002';
  today constant date := (now() at time zone 'Asia/Kolkata')::date;
  -- Stable fixture IDs: departments 1-4, rooms 11-14, people 21-28, vendors 31-33,
  -- models 41-49, equipment 51-59, procurement 61-64, calls 71-73, spares 81-83.
  ids uuid[] := array(select ('62000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
                      from generate_series(1,83) n order by n);
  person record;
  login uuid;
  mail text;
begin
  insert into public.hospitals (hospital_id, code, name, address, city, state, contact_email, is_active)
  values (h, 'GMCH-02', 'Govt. Medical College Hospital, Kozhikode',
          'Medical College Road, Medical College P.O., 673008', 'Kozhikode', 'Kerala',
          'office@gmch2.example.org', true)
  on conflict do nothing;
  if not found then
    if not exists (select from public.hospitals where hospital_id = h and code = 'GMCH-02')
       or not exists (select from public.users where hospital_id = h and user_id = ids[21]) then
      raise exception 'GMCH-02 or its ID is already in use. Review the existing hospital before seeding.';
    end if;
    return;
  end if;

  insert into public.departments (department_id,hospital_id,dept_code,dept_name) values
    (ids[1],h,'CAR','Cardiology'), (ids[2],h,'NEU','Neurology'),
    (ids[3],h,'RAD','Radiology'), (ids[4],h,'BME','Biomedical Engineering');
  insert into public.buildings_locations (location_id,hospital_id,building_name,floor,room_ward_name) values
    (ids[11],h,'Cardiac Centre','First floor','Coronary Care Unit'),
    (ids[12],h,'Neurosciences Block','Second floor','Neurophysiology Lab'),
    (ids[13],h,'Imaging Centre','Ground floor','Diagnostic Imaging'),
    (ids[14],h,'Engineering Block','Ground floor','Equipment Workshop');

  for person in select * from (values
    (21,4,'hospital.admin','Dr. Devika Nambiar','HOSPITAL_ADMIN','Principal'),
    (22,4,'bme.engineer','Faisal Basheer','BME_ENGINEER','Biomedical Engineer'),
    (23,4,'bme.staff','Anjana Das','BME_STAFF','Biomedical Assistant'),
    (24,1,'car.hod','Dr. Leena Joseph','DEPT_HOD','Head of Cardiology'),
    (25,1,'car.user','Rishi Varghese','DEPT_USER','Cardiac Technologist'),
    (26,4,'biomed.tech','Sajith P K','TECHNICIAN','Equipment Technician'),
    (27,4,'purchase.officer','Asha Mathew','PURCHASE_DEPT','Purchase Officer'),
    (28,4,'accounts.officer','Vivek Raj','ACCOUNTS_ADMIN','Accounts Officer')
  ) as staff(n,dept,local_part,full_name,role_name,designation) loop
    mail := person.local_part || '@gmch2.example.org';
    -- Never claim an existing Auth account on the basis of demo email alone.
    if exists (select from auth.users where lower(email) = mail) then
      raise exception 'Existing login conflicts with demo account %',mail;
    end if;
    login := gen_random_uuid();
    insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
      raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
      confirmation_token,recovery_token,email_change_token_new,email_change)
    values ('00000000-0000-0000-0000-000000000000',login,'authenticated','authenticated',mail,
      extensions.crypt('Bmamms#2026',extensions.gen_salt('bf')),now(),
      jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
      jsonb_build_object('full_name',person.full_name,'seeded',true,'phase',2),
      now(),now(),'','','','');
    insert into auth.identities (id,provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
    values (gen_random_uuid(),login::text,login,
      jsonb_build_object('sub',login::text,'email',mail,'email_verified',true),'email',now(),now(),now());
    insert into public.users (user_id,hospital_id,department_id,auth_user_id,email,full_name,role,designation)
    values (ids[person.n],h,ids[person.dept],login,mail,person.full_name,person.role_name::public.user_role,person.designation);
  end loop;
  update public.departments set hod_user_id = ids[24] where hospital_id = h and department_id = ids[1];

  insert into public.vendors_agencies (vendor_id,hospital_id,vendor_name,vendor_type,contact_person,email,phone,address) values
    (ids[31],h,'Malabar Medical Systems','SUPPLIER','Sunil Kumar','supply@gmch2.example.org','04952710111','Mavoor Road, Kozhikode'),
    (ids[32],h,'Calicut Biomedical Services','AMC_SERVICE_AGENCY','Nisha Roy','service@gmch2.example.org','04952710222','West Hill, Kozhikode'),
    (ids[33],h,'North Kerala Metrology Lab','CALIBRATION_LAB','Neha K','lab@gmch2.example.org','04952710333','Kunnamangalam, Kozhikode');

  insert into public.master_equipment_catalog
    (catalog_id,hospital_id,equipment_name,generic_name,model_no,manufacturer,default_risk_level,expected_lifespan_years)
  values
    (ids[41],h,'Cardiac Ultrasound System','Echocardiograph','EPIQ CVx','Philips','HIGH',10),
    (ids[42],h,'Ambulatory ECG Recorder','Holter monitor','SEER 1000','GE HealthCare','MEDIUM',7),
    (ids[43],h,'Cardiac Infusion Pump','Infusion pump','Infusomat Space','B Braun','HIGH',8),
    (ids[44],h,'Digital EEG Workstation','Electroencephalograph','EEG-1200','Nihon Kohden','MEDIUM',9),
    (ids[45],h,'Evoked Potential System','Neurodiagnostic system','Viking EDX','Natus','MEDIUM',8),
    (ids[46],h,'Digital Radiography Unit','Digital X-ray','DRX-Evolution','Carestream','HIGH',12),
    (ids[47],h,'Diagnostic Display','Radiology monitor','MDCC-6530','Barco','LOW',7),
    (ids[48],h,'Electrical Safety Analyser','Safety tester','ESA620','Fluke Biomedical','MEDIUM',8),
    (ids[49],h,'Vital Signs Simulator','Patient simulator','ProSim 8','Fluke Biomedical','LOW',8);

  insert into public.equipment_indents
    (indent_id,hospital_id,indent_no,department_id,catalog_id,requested_by,quantity,funding_category,
     approx_cost,justification,status,hod_approved_by,hod_approved_at,principal_approved_by,principal_approved_at)
  values
    (ids[61],h,'IND-KKD-0001',ids[1],ids[43],ids[25],3,'HOSPITAL_FUND',216000,
     'Additional pumps for the coronary care unit.','PENDING_HOD',null,null,null,null),
    (ids[62],h,'IND-KKD-0002',ids[1],ids[42],ids[25],2,'CSR',310000,
     'Expand ambulatory monitoring capacity.','PENDING_PRINCIPAL',ids[24],now()-interval '2 days',null,null),
    (ids[63],h,'IND-KKD-0003',ids[1],ids[41],ids[25],2,'PLAN_FUND',9600000,
     'Replace ageing echocardiography systems.','PO_UPLOADED',ids[24],now()-interval '80 days',ids[21],now()-interval '76 days');
  insert into public.purchase_orders
    (po_id,hospital_id,indent_id,vendor_id,po_number,po_date,total_amount,uploaded_by)
  values (ids[64],h,ids[63],ids[31],'PO-KKD-0001',today-70,9400000,ids[27]);
  insert into public.asset_payments
    (hospital_id,po_id,milestone_label,amount_paid,payment_date,payment_mode,reference_no,payment_status,recorded_by)
  values (h,ids[64],'Advance',2350000,today-62,'NEFT','KKD-ADV-01','PARTIALLY_PAID',ids[28]);

  -- No manual schedule inserts. Only the seven active devices generate schedules.
  insert into public.assets
    (asset_id,hospital_id,permanent_asset_code,qr_code_payload,catalog_id,vendor_id,indent_id,po_id,
     current_department_id,current_location_id,asset_category,serial_number,purchase_cost,installation_date,
     risk_level,calibration_required,calibration_cycle_months,warranty_start_date,warranty_end_date,
     amc_cmc_type,amc_cmc_end_date,insurance_policy_no,insurance_expiry_date,operational_status,is_verified,verified_by)
  select ids[50+d.n],h,d.code,'BMAMMS|GMCH-02|' || d.code,c.catalog_id,ids[31],
         case when d.n = 1 then ids[63] end, case when d.n = 1 then ids[64] end,
         ids[d.dept],ids[10+d.dept],c.asset_category,'KKD-SN-2026-0' || d.n,d.cost,today-d.age_days,
         c.default_risk_level,d.cycle is not null,d.cycle,today-d.age_days,today-d.age_days+365,
         (case when d.age_days > 365 then 'AMC' else 'WARRANTY' end)::public.amc_cmc_type,
         today+d.cover_days,'KKD-INS-0' || d.n,today+d.cover_days+25,d.state::public.operational_status,
         d.n <> 9,case when d.n <> 9 then ids[22] end
  from (values
    (1,1,'GMCH02-CAR0000001',4700000,  38,12,327,'ACTIVE'),
    (2,1,'GMCH02-CAR0000002', 145000, 431,12, 13,'UNDER_MAINTENANCE'),
    (3,1,'GMCH02-CAR0000003',  68500,  29, 6,336,'ACTIVE'),
    (4,2,'GMCH02-NEU0000001',1235000,  25,12,340,'ACTIVE'),
    (5,2,'GMCH02-NEU0000002',1820000,  32,null,333,'ACTIVE'),
    (6,3,'GMCH02-RAD0000001',8120000, 758,12, 24,'EXTERNAL_SERVICE'),
    (7,3,'GMCH02-RAD0000002', 435000,  44,null,321,'ACTIVE'),
    (8,4,'GMCH02-BME0000001', 312000,  40,12,325,'ACTIVE'),
    (9,4,'GMCH02-BME0000002', 255000,  15,null,350,'ACTIVE')
  ) d(n,dept,code,cost,age_days,cycle,cover_days,state)
  join public.master_equipment_catalog c on c.catalog_id = ids[40+d.n] and c.hospital_id = h;

  update public.pm_schedules set status = 'OVERDUE', assigned_to = ids[23]
    where hospital_id = h and scheduled_date < today and status = 'SCHEDULED';
  with completed as (
    update public.pm_schedules set status = 'COMPLETED', assigned_to = ids[23]
    where hospital_id = h and asset_id = ids[51] and status = 'OVERDUE'
    returning schedule_id,asset_id,scheduled_date
  )
  insert into public.pm_logs (hospital_id,schedule_id,asset_id,performed_by,performed_at,remarks)
    select h,schedule_id,asset_id,ids[23],(scheduled_date + time '10:00') at time zone 'Asia/Kolkata',
           'Probe and display checks completed.' from completed;

  insert into public.breakdown_tickets
    (ticket_id,hospital_id,ticket_no,asset_id,department_id,reported_by,assigned_to,priority,fault_description,status,reported_at)
  values
    (ids[71],h,'BT-KKD-0001',ids[52],ids[1],ids[25],ids[26],'HIGH','Recorder intermittently loses signal.','IN_PROGRESS',now()-interval '2 days'),
    (ids[72],h,'BT-KKD-0002',ids[56],ids[3],ids[23],ids[22],'CRITICAL','Detector controller has failed.','EXTERNAL_SERVICE',now()-interval '5 days'),
    (ids[73],h,'BT-KKD-0003',ids[57],ids[3],ids[23],null,'NORMAL','Inspect the display mounting bracket.','OPEN',now()-interval '4 hours');
  insert into public.gate_passes (hospital_id,gate_pass_no,asset_id,ticket_id,vendor_id,purpose,outward_date,expected_return_date,issued_by)
  values (h,'GP-KKD-0001',ids[56],ids[72],ids[32],'EXTERNAL_REPAIR',now()-interval '4 days',now()+interval '7 days',ids[22]);

  insert into public.calibration_records
    (hospital_id,asset_id,agency_id,calibrated_date,next_due_date,certificate_no,status,logged_by)
  values
    (h,ids[51],ids[33],today-29,today+336,'CAL-KKD-001','VALID',ids[23]),
    (h,ids[52],ids[33],today-353,today+12,'CAL-KKD-002','DUE_SOON',ids[23]),
    (h,ids[56],ids[33],today-391,today-26,'CAL-KKD-003','OVERDUE',ids[22]),
    (h,ids[58],ids[33],today-32,today+333,'CAL-KKD-004','VALID',ids[22]);

  insert into public.spares_inventory
    (spare_id,hospital_id,spare_code,spare_name,compatible_catalog_id,reorder_level,unit_cost)
  values
    (ids[81],h,'SP-HOL-LEAD','Holter lead set',ids[42],4,2800),
    (ids[82],h,'SP-DRX-PSU','Detector power supply',ids[46],2,43500),
    (ids[83],h,'SP-PUMP-CLAMP','Pump pole clamp',ids[43],5,1700);
  insert into public.spare_transactions (hospital_id,spare_id,txn_type,quantity,transacted_by) values
    (h,ids[81],'STOCK_IN',6,ids[26]),(h,ids[82],'STOCK_IN',4,ids[26]),(h,ids[83],'STOCK_IN',14,ids[26]);
  insert into public.spare_transactions (hospital_id,spare_id,ticket_id,txn_type,quantity,transacted_by)
  values (h,ids[81],ids[71],'ISSUED_TO_TICKET',3,ids[26]);

  -- No recent logs for the evoked potential system or simulator. Sparse use
  -- for the diagnostic display. Absence of logs is not measured downtime.
  insert into public.daily_utilization_logs
    (hospital_id,asset_id,department_id,log_date,shift_name,operating_hours,cases_or_scans_count,logged_by)
  select h,ids[51],ids[1],today-n,'MORNING',null,11+n%8,ids[26] from generate_series(0,13) n;
  insert into public.daily_utilization_logs
    (hospital_id,asset_id,department_id,log_date,shift_name,operating_hours,cases_or_scans_count,logged_by)
  select h,ids[53],ids[1],today-n,'EVENING',4.5+n%3,null,ids[26] from generate_series(1,12) n;
  insert into public.daily_utilization_logs
    (hospital_id,asset_id,department_id,log_date,shift_name,operating_hours,cases_or_scans_count,logged_by)
  values (h,ids[54],ids[2],today-2,'MORNING',null,6,ids[26]),
         (h,ids[57],ids[3],today-12,'EVENING',0.5,null,ids[26]),
         (h,ids[58],ids[4],today-1,'MORNING',3.5,null,ids[26]);
end
$kozhikode$;

commit;
