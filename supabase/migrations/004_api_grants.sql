-- =============================================================================
-- 004_api_grants.sql — restore PostgREST table privileges (Stage 2 blocker)
-- =============================================================================
-- Finding: 001 revoked DELETE from anon/authenticated but never granted
-- SELECT/INSERT/UPDATE. RLS policies are only consulted *after* PostgreSQL
-- table privileges, so every REST read failed with:
--   42501 permission denied for table assets
-- This migration grants exactly the DML the Phase-1 screens need.
--
-- DELETE stays revoked; the BEFORE DELETE triggers remain as a second net.
-- TRUNCATE is revoked too — it bypasses both RLS and row triggers.
-- anon keeps zero table privileges: /login only hits the /auth/v1 endpoints.
-- =============================================================================

begin;

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke select, insert, update on all tables in schema public from anon;

grant select, insert, update on all tables in schema public to authenticated;

-- Apply the same rules to tables added by Stage 3–5 migrations.
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public grant select, insert, update on tables to authenticated;

commit;
