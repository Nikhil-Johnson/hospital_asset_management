begin;
-- These functions are only invoked by triggers.
revoke execute on function public.apply_spare_transaction(), public.generate_initial_pm_schedules(),
  public.log_audit_event() from public, anon, authenticated;

-- Use the requesting administrator's RLS policies for both writes.
create or replace function public.onboard_hospital(
  hospital_name text, hospital_code text, street_address text, contact text,
  city_name text, state_name text, active boolean, starter_bme boolean
) returns uuid language plpgsql security invoker set search_path = public as $$
declare new_id uuid;
begin
  if not public.app_is_super_admin() then
    raise exception 'Central administrator required.' using errcode='42501';
  end if;
  if nullif(trim(hospital_name),'') is null or nullif(trim(street_address),'') is null
     or coalesce(upper(trim(hospital_code)),'') !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
     or coalesce(trim(contact),'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid hospital details.' using errcode='23514';
  end if;
  insert into public.hospitals(name,code,address,contact_email,city,state,is_active)
    values(trim(hospital_name),upper(trim(hospital_code)),trim(street_address),lower(trim(contact)),
           nullif(trim(city_name),''),nullif(trim(state_name),''),active)
    returning hospital_id into new_id;
  if starter_bme then
    insert into public.departments(hospital_id,dept_code,dept_name)
    values(new_id,'BME','Biomedical Engineering');
  end if;
  return new_id;
end
$$;
revoke execute on function public.onboard_hospital(text,text,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function public.onboard_hospital(text,text,text,text,text,text,boolean,boolean) to authenticated;
commit;
