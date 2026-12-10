-- =============================================================================
-- BMAMMS — Migration 002: Phase 1 seed data
-- Hospital: Govt. Medical College Hospital (GMCH-01)
--
-- Deterministic UUIDs so this file is re-runnable (every insert is
-- ON CONFLICT DO NOTHING) and so Stage 2 can rely on stable identifiers.
--
-- UUID blocks:
--   1000… hospitals        2000… departments      3000… locations
--   4000… users            5000… catalog          6000… vendors
--   7000… assets           8000… indents          9000… POs
--   9100… payments         a000… breakdown tickets
--   b000… spares           b100… spare transactions
--   c000… pm logs          d000… calibration      e000… utilization
--
-- Notes:
--   * departments.hod_user_id is filled after users exist (circular FK).
--   * assets inserts fire generate_initial_pm_schedules(), so PM schedules are
--     created by the trigger, not seeded directly.
--   * assets / equipment_indents / breakdown_tickets inserts fire the audit
--     trigger, so audit_logs is populated automatically.
--   * MED0028000 keeps its legacy MED prefix (immutable asset code) while the
--     refrigerator itself is registered under RAD — see AGENTS.md.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Hospital
-- -----------------------------------------------------------------------------
INSERT INTO public.hospitals (hospital_id, name, code, address, city, state, is_active)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Govt. Medical College Hospital',
  'GMCH-01',
  'Medical College Campus, Ring Road',
  'Thiruvananthapuram',
  'Kerala',
  true
)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Departments (hod_user_id filled after users)
-- -----------------------------------------------------------------------------
INSERT INTO public.departments (department_id, hospital_id, dept_code, dept_name)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'CAR', 'Cardiology'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'NEU', 'Neurology'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'RAD', 'Radiology'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'BME', 'Biomedical Engineering')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Buildings / Locations
-- -----------------------------------------------------------------------------
INSERT INTO public.buildings_locations (location_id, hospital_id, building_name, floor, room_ward_name)
VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Cardiology Wing', '2nd Floor', 'CCU - Bed Station 4'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Neurology Wing', '3rd Floor', 'Neuro ICU'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Diagnostics Block', 'Ground Floor', 'CT and Ultrasound Suite'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Service Block', 'Ground Floor', 'BME Workshop')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Users — one per role (9 roles). auth_user_id intentionally NULL until
-- Stage 2 provisions real Supabase Auth accounts.
-- -----------------------------------------------------------------------------
INSERT INTO public.users
  (user_id, hospital_id, department_id, full_name, email, mobile, designation, role, is_active)
VALUES
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Arjun Menon',
   'super.admin@gmch.example.org', '+919400000001', 'System Administrator', 'SUPER_ADMIN', true),

  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Dr. Priya Nair',
   'hospital.admin@gmch.example.org', '+919400000002', 'Hospital Administrator', 'HOSPITAL_ADMIN', true),

  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Rahul Krishnan',
   'bme.engineer@gmch.example.org', '+919400000003', 'Senior Biomedical Engineer', 'BME_ENGINEER', true),

  ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Sneha Thomas',
   'bme.staff@gmch.example.org', '+919400000004', 'Biomedical Technician', 'BME_STAFF', true),

  ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001', 'Dr. Anil Varma',
   'car.hod@gmch.example.org', '+919400000005', 'Head of Cardiology', 'DEPT_HOD', true),

  ('40000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001', 'Meera Joseph',
   'car.user@gmch.example.org', '+919400000006', 'Cardiology Staff Nurse', 'DEPT_USER', true),

  ('40000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Vinod Kumar',
   'biomed.tech@gmch.example.org', '+919400000007', 'Equipment Technician', 'TECHNICIAN', true),

  ('40000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Latha Pillai',
   'purchase.officer@gmch.example.org', '+919400000008', 'Purchase Officer', 'PURCHASE_DEPT', true),

  ('40000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000004', 'Suresh Babu',
   'accounts.officer@gmch.example.org', '+919400000009', 'Accounts Officer', 'ACCOUNTS_ADMIN', true)
ON CONFLICT DO NOTHING;

-- Cardiology HOD is the only DEPT_HOD account; other departments remain unset.
UPDATE public.departments
   SET hod_user_id = '40000000-0000-4000-8000-000000000005'
 WHERE department_id = '20000000-0000-4000-8000-000000000001'
   AND hod_user_id IS NULL;

-- -----------------------------------------------------------------------------
-- Master equipment catalog (8 items: 6 core + Pacemaker + Refrigerator)
-- -----------------------------------------------------------------------------
INSERT INTO public.master_equipment_catalog
  (catalog_id, hospital_id, equipment_name, generic_name, model_no, manufacturer,
   asset_category, default_risk_level, expected_lifespan_years)
VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'GE Voluson S8 Ultrasound', 'Ultrasound Scanner', 'Voluson S8', 'GE Healthcare',
   'EQUIPMENT', 'MEDIUM', 10),

  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'GE Optima CT660 CT Scanner', 'Computed Tomography Scanner', 'Optima CT660', 'GE Healthcare',
   'EQUIPMENT', 'HIGH', 12),

  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'Philips Trilogy Evo Ventilator', 'ICU Ventilator', 'Trilogy Evo', 'Philips Respironics',
   'EQUIPMENT', 'HIGH', 10),

  ('50000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001',
   'Mindray BeneHeart R12 ECG Machine', '12-Lead ECG Machine', 'BeneHeart R12', 'Mindray',
   'EQUIPMENT', 'MEDIUM', 8),

  ('50000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001',
   'Zoll R Series Defibrillator', 'Defibrillator', 'R Series Plus', 'Zoll Medical',
   'EQUIPMENT', 'HIGH', 10),

  ('50000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001',
   'ICU Fowler Bed (5-function)', 'Fowler Hospital Bed', 'PF-500', 'Paramount Surgimed',
   'FURNITURE', 'LOW', 15),

  ('50000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001',
   'Pacemaker - Dual Chamber', 'Implantable Cardiac Pacemaker', 'Azure XT DR MRI', 'Medtronic',
   'EQUIPMENT', 'HIGH', 12),

  ('50000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001',
   'Blood Bank / Pharmacy Refrigerator', 'Medical Refrigerator', 'HPR-105', 'Haier Biomedical',
   'EQUIPMENT', 'MEDIUM', 12)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Vendors / agencies (3)
-- -----------------------------------------------------------------------------
INSERT INTO public.vendors_agencies
  (vendor_id, hospital_id, vendor_name, vendor_type, contact_person, email, phone, address)
VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'GE HealthCare India Pvt Ltd', 'MANUFACTURER', 'Rajesh Iyer',
   'service.gehc@example.org', '+919410000001', 'Cyber City, Gurugram, Haryana'),

  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'MedSupply Agencies', 'SUPPLIER', 'Faisal Rahman',
   'sales.medsupply@example.org', '+919410000002', 'MG Road, Kochi, Kerala'),

  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'BioMed Calibration Labs', 'CALIBRATION_LAB', 'Dr. Kavita Rao',
   'calibration@biomedlabs.example.org', '+919410000003', 'Peenya Industrial Area, Bengaluru, Karnataka')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Equipment indents (2)
-- -----------------------------------------------------------------------------
INSERT INTO public.equipment_indents
  (indent_id, hospital_id, indent_no, department_id, catalog_id, requested_by, quantity,
   funding_category, approx_cost, justification, status,
   hod_approved_by, hod_approved_at, principal_approved_by, principal_approved_at)
VALUES
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'IND-2026-0001', '20000000-0000-4000-8000-000000000001',
   '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005', 1,
   'PLAN_FUND', 4500000.00,
   'Additional ultrasound required for growing cath-lab workload and bedside echo.',
   'APPROVED_FOR_PURCHASE',
   '40000000-0000-4000-8000-000000000005', '2026-11-02 10:15:00+05:30',
   '40000000-0000-4000-8000-000000000002', '2026-11-05 16:40:00+05:30'),

  ('80000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'IND-2026-0002', '20000000-0000-4000-8000-000000000003',
   '50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 1,
   'CSR', 12500000.00,
   'Existing CT is 11 years old with rising downtime; replacement under CSR grant.',
   'PENDING_HOD', NULL, NULL, NULL, NULL)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Purchase order + part payment for IND-2026-0001
-- -----------------------------------------------------------------------------
INSERT INTO public.purchase_orders
  (po_id, hospital_id, indent_id, vendor_id, po_number, po_date, total_amount,
   po_document_url, uploaded_by)
VALUES
  ('90000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001',
   'PO-2026-0001', '2026-11-15', 4350000.00,
   '10000000-0000-4000-8000-000000000001/purchase_orders/PO-2026-0001.pdf',
   '40000000-0000-4000-8000-000000000008')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Assets (6) — PM schedules are generated by trigger on insert.
-- -----------------------------------------------------------------------------
INSERT INTO public.assets
  (asset_id, hospital_id, permanent_asset_code, qr_code_payload, catalog_id,
   indent_id, po_id, vendor_id, current_department_id, current_location_id,
   asset_category, serial_number, purchase_cost, installation_date, risk_level,
   calibration_required, calibration_cycle_months, warranty_start_date, warranty_end_date,
   amc_cmc_type, amc_cmc_end_date, operational_status, is_verified, verified_by)
VALUES
  -- 1. Pacemaker (legacy code CAR0028800)
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'CAR0028800', 'BMAMMS|GMCH-01|CAR0028800',
   '50000000-0000-4000-8000-000000000007', NULL, NULL,
   '60000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   'EQUIPMENT', 'PM-AZURE-4471', 850000.00, '2026-11-05', 'HIGH',
   true, 12, '2026-11-05', '2029-11-04', 'NONE', NULL, 'ACTIVE', true,
   '40000000-0000-4000-8000-000000000003'),

  -- 2. Refrigerator (legacy code MED0028000, sited in Diagnostics)
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'MED0028000', 'BMAMMS|GMCH-01|MED0028000',
   '50000000-0000-4000-8000-000000000008', NULL, NULL,
   '60000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003',
   'EQUIPMENT', 'HPR-88213', 325000.00, '2026-10-18', 'MEDIUM',
   true, 12, '2026-10-18', '2028-10-17', 'WARRANTY', '2028-10-17', 'ACTIVE', true,
   '40000000-0000-4000-8000-000000000003'),

  -- 3. Ultrasound procured against IND-2026-0001 / PO-2026-0001
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'CAR0028801', 'BMAMMS|GMCH-01|CAR0028801',
   '50000000-0000-4000-8000-000000000001',
   '80000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001',
   '60000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003',
   'EQUIPMENT', 'VS8-99120', 4350000.00, '2026-11-12', 'MEDIUM',
   true, 6, '2026-11-12', '2029-11-11', 'WARRANTY', '2029-11-11', 'ACTIVE', true,
   '40000000-0000-4000-8000-000000000003'),

  -- 4. CT scanner
  ('70000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001',
   'RAD0028802', 'BMAMMS|GMCH-01|RAD0028802',
   '50000000-0000-4000-8000-000000000002', NULL, NULL,
   '60000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003',
   'EQUIPMENT', 'CT660-33017', 12500000.00, '2026-09-30', 'HIGH',
   true, 12, '2026-09-30', '2027-09-29', 'AMC', '2027-09-29', 'ACTIVE', true,
   '40000000-0000-4000-8000-000000000003'),

  -- 5. Ventilator
  ('70000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001',
   'NEU0028803', 'BMAMMS|GMCH-01|NEU0028803',
   '50000000-0000-4000-8000-000000000003', NULL, NULL,
   '60000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
   'EQUIPMENT', 'TE-77410', 675000.00, '2026-12-01', 'HIGH',
   false, NULL, '2026-12-01', '2028-11-30', 'WARRANTY', '2028-11-30', 'ACTIVE', true,
   '40000000-0000-4000-8000-000000000003'),

  -- 6. Fowler bed (furniture)
  ('70000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001',
   'NEU0028804', 'BMAMMS|GMCH-01|NEU0028804',
   '50000000-0000-4000-8000-000000000006', NULL, NULL,
   '60000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002',
   'FURNITURE', 'PF-55201', 48000.00, '2026-06-15', 'LOW',
   false, NULL, '2026-06-15', '2029-06-14', 'NONE', NULL, 'ACTIVE', false, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO public.asset_payments
  (payment_id, hospital_id, po_id, asset_id, milestone_label, amount_paid,
   payment_date, payment_mode, reference_no, payment_status, recorded_by)
VALUES
  ('91000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000003',
   'Advance (30%)', 1305000.00, '2026-11-20', 'NEFT', 'NEFT-889123',
   'PARTIALLY_PAID', '40000000-0000-4000-8000-000000000009')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Breakdown tickets (2)
-- -----------------------------------------------------------------------------
INSERT INTO public.breakdown_tickets
  (ticket_id, hospital_id, ticket_no, asset_id, department_id, reported_by,
   assigned_to, priority, fault_description, status, vendor_communication_notes,
   downtime_hours, reported_at)
VALUES
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'BT-2026-0001', '70000000-0000-4000-8000-000000000004',
   '20000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000006',
   '40000000-0000-4000-8000-000000000007', 'CRITICAL',
   'Gantry rotation error E-204; scanner halts mid-acquisition.',
   'IN_PROGRESS', NULL, NULL, now() - interval '2 days'),

  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'BT-2026-0002', '70000000-0000-4000-8000-000000000005',
   '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000004',
   NULL, 'HIGH',
   'Ventilator alarming with repeated occlusion errors; internal service unsuccessful.',
   'EXTERNAL_SERVICE',
   'Philips service request SR-77120 raised; unit scheduled for depot inspection.',
   36.50, now() - interval '5 days')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Spares inventory (3) + ledger transactions (2)
--   txn 1: STOCK_IN 20 on ECG leads  -> 5 + 20 = 25 (no alert)
--   txn 2: ISSUE 3 vent filters      -> 12 - 3 = 9 <= 10 (low-stock alert)
-- -----------------------------------------------------------------------------
INSERT INTO public.spares_inventory
  (spare_id, hospital_id, spare_code, spare_name, compatible_catalog_id,
   current_stock, reorder_level, unit_cost)
VALUES
  ('b0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'SP-ECG-LEAD-3', 'ECG Lead Set (3-lead, clip)',
   '50000000-0000-4000-8000-000000000004', 5, 10, 1200.00),

  ('b0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'SP-VENT-FILTER', 'Ventilator Bacterial Filter',
   '50000000-0000-4000-8000-000000000003', 12, 10, 450.00),

  ('b0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   'SP-BED-CASTOR', 'Fowler Bed Castor Wheel (5-inch)',
   '50000000-0000-4000-8000-000000000006', 12, 6, 800.00)
ON CONFLICT DO NOTHING;

INSERT INTO public.spare_transactions
  (spare_txn_id, hospital_id, spare_id, ticket_id, txn_type, quantity,
   transacted_by, transacted_at, remarks)
VALUES
  ('b1000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000001', NULL, 'STOCK_IN', 20,
   '40000000-0000-4000-8000-000000000004', now() - interval '1 day',
   'Opening stock receipt against local purchase.'),

  ('b1000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002',
   'ISSUED_TO_TICKET', 3,
   '40000000-0000-4000-8000-000000000003', now() - interval '4 hours',
   'Filters replaced during ventilator external-service preparation.')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- PM logs (2) — attached to trigger-generated schedules
-- -----------------------------------------------------------------------------
INSERT INTO public.pm_logs
  (pm_log_id, hospital_id, schedule_id, asset_id, performed_by, performed_at,
   checklist_summary, remarks, fault_detected)
SELECT
  'c0000000-0000-4000-8000-000000000001',
  s.hospital_id, s.schedule_id, s.asset_id,
  '40000000-0000-4000-8000-000000000003',
  now() - interval '9 days',
  '{"source":"BMAMMS digital checklist","items":[{"task":"Visual inspection","pass":true},{"task":"Electrical safety test","pass":true},{"task":"Image quality phantom check","pass":true}]}'::jsonb,
  'Quarterly PM completed; tube output within tolerance.',
  false
FROM public.pm_schedules s
WHERE s.asset_id = '70000000-0000-4000-8000-000000000004'
  AND NOT s.is_deleted
ORDER BY s.scheduled_date
LIMIT 1
ON CONFLICT DO NOTHING;

INSERT INTO public.pm_logs
  (pm_log_id, hospital_id, schedule_id, asset_id, performed_by, performed_at,
   checklist_summary, remarks, fault_detected)
SELECT
  'c0000000-0000-4000-8000-000000000002',
  s.hospital_id, s.schedule_id, s.asset_id,
  '40000000-0000-4000-8000-000000000003',
  now() - interval '20 days',
  '{"source":"BMAMMS digital checklist","items":[{"task":"Battery capacity check","pass":true},{"task":"Lead impedance check","pass":true}]}'::jsonb,
  'Routine pacemaker follow-up; parameters stable.',
  false
FROM public.pm_schedules s
WHERE s.asset_id = '70000000-0000-4000-8000-000000000001'
  AND NOT s.is_deleted
ORDER BY s.scheduled_date
LIMIT 1
ON CONFLICT DO NOTHING;

-- Reflect the completed PMs in the schedule board.
UPDATE public.pm_schedules
   SET status = 'COMPLETED'
 WHERE schedule_id = (
   SELECT schedule_id FROM public.pm_schedules
    WHERE asset_id = '70000000-0000-4000-8000-000000000004' AND NOT is_deleted
    ORDER BY scheduled_date LIMIT 1
 );
UPDATE public.pm_schedules
   SET status = 'COMPLETED'
 WHERE schedule_id = (
   SELECT schedule_id FROM public.pm_schedules
    WHERE asset_id = '70000000-0000-4000-8000-000000000001' AND NOT is_deleted
    ORDER BY scheduled_date LIMIT 1
 );

-- -----------------------------------------------------------------------------
-- Calibration records (2)
-- -----------------------------------------------------------------------------
INSERT INTO public.calibration_records
  (calibration_id, hospital_id, asset_id, agency_id, calibrated_date, next_due_date,
   certificate_no, certificate_url, status, logged_by)
VALUES
  ('d0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000003',
   '2026-09-15', '2027-09-15', 'CAL-GMCH-2026-0915',
   '10000000-0000-4000-8000-000000000001/calibration_records/CAL-GMCH-2026-0915.pdf',
   'VALID', '40000000-0000-4000-8000-000000000003'),

  ('d0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003',
   '2026-01-05', '2027-01-05', 'CAL-GMCH-2026-0105',
   '10000000-0000-4000-8000-000000000001/calibration_records/CAL-GMCH-2026-0105.pdf',
   'DUE_SOON', '40000000-0000-4000-8000-000000000003')
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Daily utilization logs (3) — no patient data
-- -----------------------------------------------------------------------------
INSERT INTO public.daily_utilization_logs
  (utilization_id, hospital_id, asset_id, department_id, log_date, shift_name,
   operating_hours, cases_or_scans_count, logged_by, remarks)
VALUES
  ('e0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003',
   '2026-12-08', 'MORNING', 6.50, 22, '40000000-0000-4000-8000-000000000006',
   'Full morning list; two slots lost to gantry error E-204.'),

  ('e0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001',
   '2026-12-09', 'FULL_DAY', 8.00, 31, '40000000-0000-4000-8000-000000000006',
   'Shared echo list with cath-lab; no downtime.'),

  ('e0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
   '70000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002',
   '2026-12-09', 'NIGHT', 10.00, 1, '40000000-0000-4000-8000-000000000004',
   'Single ventilated patient; intermittent occlusion alarms.')
ON CONFLICT DO NOTHING;
