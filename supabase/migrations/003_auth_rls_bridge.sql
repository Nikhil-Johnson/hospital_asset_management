-- =============================================================================
-- 003_auth_rls_bridge.sql — Phase 1 auth bridge (Stage 2)
-- =============================================================================
-- Every RLS policy in 001 is scoped `TO authenticated`, so anon reads return
-- zero rows. Stage 2 needs real Supabase Auth sessions for the 9 seeded
-- public.users accounts in order to:
--   * drive the one-click "Quick Role Login" panel on /login, and
--   * let the frontend link public.users.auth_user_id = auth.uid().
--
-- This migration is idempotent and only touches rows that are still unlinked.
-- It is a Phase-1 convenience: auth.users rows are inserted directly because
-- the browser only holds the publishable key (no service-role key / admin API).
--
-- Demo credentials (shared, intentionally public in Phase 1):
--   password: Bmamms#2026
--   accounts: see AGENTS.md §7 / src/lib/demoAccounts.ts
--
-- Before a real deployment: rotate these passwords, or delete/disable the
-- seeded identities and provision staff through the Auth Admin API.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  v_instance constant uuid := '00000000-0000-0000-0000-000000000000';
  v_password constant text := 'Bmamms#2026';
  v_user record;
  v_auth_id uuid;
begin
  for v_user in
    select user_id, email, full_name
      from public.users
     where auth_user_id is null
       and not is_deleted
     order by email
  loop
    select id into v_auth_id
      from auth.users
     where lower(email) = lower(v_user.email)
     limit 1;

    if v_auth_id is null then
      v_auth_id := gen_random_uuid();

      -- confirmed_at is a generated column in this project — do not insert it.
      insert into auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        recovery_token,
        email_change_token_new,
        email_change
      ) values (
        v_instance,
        v_auth_id,
        'authenticated',
        'authenticated',
        v_user.email,
        extensions.crypt(v_password, extensions.gen_salt('bf')),
        now(),
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
        jsonb_build_object('full_name', v_user.full_name, 'seeded', true, 'phase', 1),
        now(),
        now(),
        '',
        '',
        '',
        ''
      );

      insert into auth.identities (
        id,
        provider_id,
        user_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
      ) values (
        gen_random_uuid(),
        v_auth_id::text,
        v_auth_id,
        jsonb_build_object(
          'sub', v_auth_id::text,
          'email', v_user.email,
          'email_verified', true
        ),
        'email',
        now(),
        now(),
        now()
      )
      on conflict (provider_id, provider) do nothing;
    end if;

    update public.users
       set auth_user_id = v_auth_id
     where user_id = v_user.user_id
       and auth_user_id is null;
  end loop;
end;
$$;

comment on function public.app_current_hospital_id() is
  'Phase 1: resolves GMCH-01 by code so any authenticated session is hospital-scoped. Stage 3 swap point is documented in AGENTS.md §5/§9.';
