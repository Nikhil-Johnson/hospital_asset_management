-- 005_custom_field_boolean.sql
-- Stage 5: add BOOLEAN to the custom_field_type enum.
--
-- Hospital masters need yes/no attributes on assets (e.g. "Requires UPS",
-- "Implantable", "Isolation required"). The original enum only carried
-- TEXT / NUMBER / DATE / DROPDOWN. Adding a label is additive and safe:
-- existing custom_field_definitions rows and assets.custom_attributes JSONB
-- payloads are untouched.
--
-- ALTER TYPE ... ADD VALUE IF NOT EXISTS is idempotent. The new label cannot be
-- referenced in the same transaction it is added in, so any seed BOOLEAN
-- definitions must live in a later migration (Phase 1 needs none).

ALTER TYPE public.custom_field_type ADD VALUE IF NOT EXISTS 'BOOLEAN';
