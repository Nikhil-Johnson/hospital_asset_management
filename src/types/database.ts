export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      asset_payments: {
        Row: {
          amount_paid: number
          asset_id: string | null
          created_at: string
          hospital_id: string
          is_deleted: boolean
          milestone_label: string | null
          payment_date: string
          payment_id: string
          payment_mode: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          po_id: string
          recorded_by: string
          reference_no: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid: number
          asset_id?: string | null
          created_at?: string
          hospital_id: string
          is_deleted?: boolean
          milestone_label?: string | null
          payment_date: string
          payment_id?: string
          payment_mode?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          po_id: string
          recorded_by: string
          reference_no?: string | null
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          asset_id?: string | null
          created_at?: string
          hospital_id?: string
          is_deleted?: boolean
          milestone_label?: string | null
          payment_date?: string
          payment_id?: string
          payment_mode?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          po_id?: string
          recorded_by?: string
          reference_no?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_payments_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "asset_payments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "asset_payments_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "asset_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      asset_transfers: {
        Row: {
          asset_id: string
          created_at: string
          effective_from: string
          effective_to: string | null
          from_department_id: string
          from_hod_ack_at: string | null
          from_hod_ack_by: string | null
          from_location_id: string | null
          hospital_id: string
          initiated_by: string
          is_deleted: boolean
          to_department_id: string
          to_hod_ack_at: string | null
          to_hod_ack_by: string | null
          to_location_id: string | null
          transfer_id: string
          transfer_reason: string | null
          transfer_status: Database["public"]["Enums"]["asset_transfer_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          from_department_id: string
          from_hod_ack_at?: string | null
          from_hod_ack_by?: string | null
          from_location_id?: string | null
          hospital_id: string
          initiated_by: string
          is_deleted?: boolean
          to_department_id: string
          to_hod_ack_at?: string | null
          to_hod_ack_by?: string | null
          to_location_id?: string | null
          transfer_id?: string
          transfer_reason?: string | null
          transfer_status?: Database["public"]["Enums"]["asset_transfer_status"]
          updated_at?: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          from_department_id?: string
          from_hod_ack_at?: string | null
          from_hod_ack_by?: string | null
          from_location_id?: string | null
          hospital_id?: string
          initiated_by?: string
          is_deleted?: boolean
          to_department_id?: string
          to_hod_ack_at?: string | null
          to_hod_ack_by?: string | null
          to_location_id?: string | null
          transfer_id?: string
          transfer_reason?: string | null
          transfer_status?: Database["public"]["Enums"]["asset_transfer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_transfers_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "asset_transfers_from_department_id_fkey"
            columns: ["from_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "asset_transfers_from_hod_ack_by_fkey"
            columns: ["from_hod_ack_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "asset_transfers_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "buildings_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "asset_transfers_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "asset_transfers_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "asset_transfers_to_department_id_fkey"
            columns: ["to_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "asset_transfers_to_hod_ack_by_fkey"
            columns: ["to_hod_ack_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "asset_transfers_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "buildings_locations"
            referencedColumns: ["location_id"]
          },
        ]
      }
      assets: {
        Row: {
          amc_cmc_end_date: string | null
          amc_cmc_type: Database["public"]["Enums"]["amc_cmc_type"]
          asset_category: Database["public"]["Enums"]["asset_category"]
          asset_id: string
          calibration_cycle_months: number | null
          calibration_required: boolean
          catalog_id: string
          created_at: string
          current_department_id: string
          current_location_id: string | null
          custom_attributes: NonNullable<Json>
          hospital_id: string
          indent_id: string | null
          installation_date: string | null
          insurance_expiry_date: string | null
          insurance_policy_no: string | null
          is_deleted: boolean
          is_verified: boolean
          operational_status: Database["public"]["Enums"]["operational_status"]
          permanent_asset_code: string
          pm_frequency_per_month: number | null
          po_id: string | null
          purchase_cost: number | null
          qr_code_payload: string | null
          risk_level: Database["public"]["Enums"]["risk_level"]
          serial_number: string | null
          updated_at: string
          vendor_id: string | null
          verified_by: string | null
          warranty_end_date: string | null
          warranty_start_date: string | null
        }
        ComputedFields: never
        Insert: {
          amc_cmc_end_date?: string | null
          amc_cmc_type?: Database["public"]["Enums"]["amc_cmc_type"]
          asset_category: Database["public"]["Enums"]["asset_category"]
          asset_id?: string
          calibration_cycle_months?: number | null
          calibration_required?: boolean
          catalog_id: string
          created_at?: string
          current_department_id: string
          current_location_id?: string | null
          custom_attributes?: NonNullable<Json>
          hospital_id: string
          indent_id?: string | null
          installation_date?: string | null
          insurance_expiry_date?: string | null
          insurance_policy_no?: string | null
          is_deleted?: boolean
          is_verified?: boolean
          operational_status?: Database["public"]["Enums"]["operational_status"]
          permanent_asset_code: string
          pm_frequency_per_month?: number | null
          po_id?: string | null
          purchase_cost?: number | null
          qr_code_payload?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"]
          serial_number?: string | null
          updated_at?: string
          vendor_id?: string | null
          verified_by?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
        }
        Update: {
          amc_cmc_end_date?: string | null
          amc_cmc_type?: Database["public"]["Enums"]["amc_cmc_type"]
          asset_category?: Database["public"]["Enums"]["asset_category"]
          asset_id?: string
          calibration_cycle_months?: number | null
          calibration_required?: boolean
          catalog_id?: string
          created_at?: string
          current_department_id?: string
          current_location_id?: string | null
          custom_attributes?: NonNullable<Json>
          hospital_id?: string
          indent_id?: string | null
          installation_date?: string | null
          insurance_expiry_date?: string | null
          insurance_policy_no?: string | null
          is_deleted?: boolean
          is_verified?: boolean
          operational_status?: Database["public"]["Enums"]["operational_status"]
          permanent_asset_code?: string
          pm_frequency_per_month?: number | null
          po_id?: string | null
          purchase_cost?: number | null
          qr_code_payload?: string | null
          risk_level?: Database["public"]["Enums"]["risk_level"]
          serial_number?: string | null
          updated_at?: string
          vendor_id?: string | null
          verified_by?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "master_equipment_catalog"
            referencedColumns: ["catalog_id"]
          },
          {
            foreignKeyName: "assets_current_department_id_fkey"
            columns: ["current_department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "assets_current_location_id_fkey"
            columns: ["current_location_id"]
            isOneToOne: false
            referencedRelation: "buildings_locations"
            referencedColumns: ["location_id"]
          },
          {
            foreignKeyName: "assets_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "assets_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "equipment_indents"
            referencedColumns: ["indent_id"]
          },
          {
            foreignKeyName: "assets_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["po_id"]
          },
          {
            foreignKeyName: "assets_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_agencies"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "assets_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action_type: Database["public"]["Enums"]["audit_action"]
          actor_user_id: string | null
          audit_id: string
          created_at: string
          entity_id: string
          entity_table: string
          hospital_id: string
          new_values: Json | null
          old_values: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_type: Database["public"]["Enums"]["audit_action"]
          actor_user_id?: string | null
          audit_id?: string
          created_at?: string
          entity_id: string
          entity_table: string
          hospital_id: string
          new_values?: Json | null
          old_values?: Json | null
          updated_at?: string
        }
        Update: {
          action_type?: Database["public"]["Enums"]["audit_action"]
          actor_user_id?: string | null
          audit_id?: string
          created_at?: string
          entity_id?: string
          entity_table?: string
          hospital_id?: string
          new_values?: Json | null
          old_values?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "audit_logs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      breakdown_tickets: {
        Row: {
          asset_id: string
          assigned_to: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          department_id: string
          downtime_hours: number | null
          fault_description: string
          hospital_id: string
          is_deleted: boolean
          priority: Database["public"]["Enums"]["ticket_priority"]
          reported_at: string
          reported_by: string
          resolution_notes: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          ticket_id: string
          ticket_no: string
          updated_at: string
          vendor_communication_notes: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          assigned_to?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          department_id: string
          downtime_hours?: number | null
          fault_description: string
          hospital_id: string
          is_deleted?: boolean
          priority?: Database["public"]["Enums"]["ticket_priority"]
          reported_at?: string
          reported_by: string
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          ticket_id?: string
          ticket_no: string
          updated_at?: string
          vendor_communication_notes?: string | null
        }
        Update: {
          asset_id?: string
          assigned_to?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          department_id?: string
          downtime_hours?: number | null
          fault_description?: string
          hospital_id?: string
          is_deleted?: boolean
          priority?: Database["public"]["Enums"]["ticket_priority"]
          reported_at?: string
          reported_by?: string
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          ticket_id?: string
          ticket_no?: string
          updated_at?: string
          vendor_communication_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "breakdown_tickets_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "breakdown_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "breakdown_tickets_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "breakdown_tickets_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "breakdown_tickets_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "breakdown_tickets_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      buildings_locations: {
        Row: {
          building_name: string
          created_at: string
          floor: string | null
          hospital_id: string
          is_deleted: boolean
          location_id: string
          room_ward_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          building_name: string
          created_at?: string
          floor?: string | null
          hospital_id: string
          is_deleted?: boolean
          location_id?: string
          room_ward_name?: string | null
          updated_at?: string
        }
        Update: {
          building_name?: string
          created_at?: string
          floor?: string | null
          hospital_id?: string
          is_deleted?: boolean
          location_id?: string
          room_ward_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "buildings_locations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      calibration_records: {
        Row: {
          agency_id: string | null
          asset_id: string
          calibrated_date: string
          calibration_id: string
          certificate_no: string | null
          certificate_url: string | null
          created_at: string
          hospital_id: string
          is_deleted: boolean
          logged_by: string
          next_due_date: string | null
          status: Database["public"]["Enums"]["calibration_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          asset_id: string
          calibrated_date: string
          calibration_id?: string
          certificate_no?: string | null
          certificate_url?: string | null
          created_at?: string
          hospital_id: string
          is_deleted?: boolean
          logged_by: string
          next_due_date?: string | null
          status?: Database["public"]["Enums"]["calibration_status"]
          updated_at?: string
        }
        Update: {
          agency_id?: string | null
          asset_id?: string
          calibrated_date?: string
          calibration_id?: string
          certificate_no?: string | null
          certificate_url?: string | null
          created_at?: string
          hospital_id?: string
          is_deleted?: boolean
          logged_by?: string
          next_due_date?: string | null
          status?: Database["public"]["Enums"]["calibration_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calibration_records_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "vendors_agencies"
            referencedColumns: ["vendor_id"]
          },
          {
            foreignKeyName: "calibration_records_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "calibration_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "calibration_records_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      custom_field_definitions: {
        Row: {
          created_at: string
          field_id: string
          field_key: string
          field_label: string
          field_type: Database["public"]["Enums"]["custom_field_type"]
          hospital_id: string
          is_deleted: boolean
          is_required: boolean
          options_json: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_id?: string
          field_key: string
          field_label: string
          field_type: Database["public"]["Enums"]["custom_field_type"]
          hospital_id: string
          is_deleted?: boolean
          is_required?: boolean
          options_json?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          field_id?: string
          field_key?: string
          field_label?: string
          field_type?: Database["public"]["Enums"]["custom_field_type"]
          hospital_id?: string
          is_deleted?: boolean
          is_required?: boolean
          options_json?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_definitions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      daily_utilization_logs: {
        Row: {
          asset_id: string
          cases_or_scans_count: number | null
          created_at: string
          department_id: string
          hospital_id: string
          is_deleted: boolean
          log_date: string
          logged_by: string
          operating_hours: number | null
          remarks: string | null
          shift_name: Database["public"]["Enums"]["shift_name"]
          updated_at: string
          utilization_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          cases_or_scans_count?: number | null
          created_at?: string
          department_id: string
          hospital_id: string
          is_deleted?: boolean
          log_date?: string
          logged_by: string
          operating_hours?: number | null
          remarks?: string | null
          shift_name: Database["public"]["Enums"]["shift_name"]
          updated_at?: string
          utilization_id?: string
        }
        Update: {
          asset_id?: string
          cases_or_scans_count?: number | null
          created_at?: string
          department_id?: string
          hospital_id?: string
          is_deleted?: boolean
          log_date?: string
          logged_by?: string
          operating_hours?: number | null
          remarks?: string | null
          shift_name?: Database["public"]["Enums"]["shift_name"]
          updated_at?: string
          utilization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_utilization_logs_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "daily_utilization_logs_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "daily_utilization_logs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "daily_utilization_logs_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      decommissioning_records: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          asset_id: string
          condemnation_doc_url: string | null
          created_at: string
          decommission_id: string
          disposal_date: string | null
          disposal_method: string | null
          hospital_id: string
          initiated_by: string
          is_deleted: boolean
          reason: string
          scrap_value: number | null
          status: Database["public"]["Enums"]["decommission_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          asset_id: string
          condemnation_doc_url?: string | null
          created_at?: string
          decommission_id?: string
          disposal_date?: string | null
          disposal_method?: string | null
          hospital_id: string
          initiated_by: string
          is_deleted?: boolean
          reason: string
          scrap_value?: number | null
          status?: Database["public"]["Enums"]["decommission_status"]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          asset_id?: string
          condemnation_doc_url?: string | null
          created_at?: string
          decommission_id?: string
          disposal_date?: string | null
          disposal_method?: string | null
          hospital_id?: string
          initiated_by?: string
          is_deleted?: boolean
          reason?: string
          scrap_value?: number | null
          status?: Database["public"]["Enums"]["decommission_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "decommissioning_records_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "decommissioning_records_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "decommissioning_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "decommissioning_records_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          department_id: string
          dept_code: string
          dept_name: string
          hod_user_id: string | null
          hospital_id: string
          is_deleted: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department_id?: string
          dept_code: string
          dept_name: string
          hod_user_id?: string | null
          hospital_id: string
          is_deleted?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          dept_code?: string
          dept_name?: string
          hod_user_id?: string | null
          hospital_id?: string
          is_deleted?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_hod_user_fkey"
            columns: ["hod_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "departments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      equipment_indents: {
        Row: {
          approx_cost: number | null
          catalog_id: string
          created_at: string
          department_id: string
          funding_category: Database["public"]["Enums"]["funding_category"]
          hod_approved_at: string | null
          hod_approved_by: string | null
          hospital_id: string
          indent_id: string
          indent_no: string
          is_deleted: boolean
          justification: string | null
          principal_approved_at: string | null
          principal_approved_by: string | null
          quantity: number
          rejection_remarks: string | null
          requested_by: string
          status: Database["public"]["Enums"]["indent_status"]
          supporting_doc_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approx_cost?: number | null
          catalog_id: string
          created_at?: string
          department_id: string
          funding_category: Database["public"]["Enums"]["funding_category"]
          hod_approved_at?: string | null
          hod_approved_by?: string | null
          hospital_id: string
          indent_id?: string
          indent_no: string
          is_deleted?: boolean
          justification?: string | null
          principal_approved_at?: string | null
          principal_approved_by?: string | null
          quantity?: number
          rejection_remarks?: string | null
          requested_by: string
          status?: Database["public"]["Enums"]["indent_status"]
          supporting_doc_url?: string | null
          updated_at?: string
        }
        Update: {
          approx_cost?: number | null
          catalog_id?: string
          created_at?: string
          department_id?: string
          funding_category?: Database["public"]["Enums"]["funding_category"]
          hod_approved_at?: string | null
          hod_approved_by?: string | null
          hospital_id?: string
          indent_id?: string
          indent_no?: string
          is_deleted?: boolean
          justification?: string | null
          principal_approved_at?: string | null
          principal_approved_by?: string | null
          quantity?: number
          rejection_remarks?: string | null
          requested_by?: string
          status?: Database["public"]["Enums"]["indent_status"]
          supporting_doc_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_indents_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "master_equipment_catalog"
            referencedColumns: ["catalog_id"]
          },
          {
            foreignKeyName: "equipment_indents_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "equipment_indents_hod_approved_by_fkey"
            columns: ["hod_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "equipment_indents_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "equipment_indents_principal_approved_by_fkey"
            columns: ["principal_approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "equipment_indents_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      gate_passes: {
        Row: {
          asset_id: string
          created_at: string
          expected_return_date: string | null
          gate_pass_id: string
          gate_pass_no: string
          hospital_id: string
          inward_date: string | null
          is_deleted: boolean
          issued_by: string
          outward_date: string
          purpose: Database["public"]["Enums"]["gate_pass_purpose"]
          status: Database["public"]["Enums"]["gate_pass_status"]
          ticket_id: string | null
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          created_at?: string
          expected_return_date?: string | null
          gate_pass_id?: string
          gate_pass_no: string
          hospital_id: string
          inward_date?: string | null
          is_deleted?: boolean
          issued_by: string
          outward_date?: string
          purpose: Database["public"]["Enums"]["gate_pass_purpose"]
          status?: Database["public"]["Enums"]["gate_pass_status"]
          ticket_id?: string | null
          updated_at?: string
          vendor_id: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          expected_return_date?: string | null
          gate_pass_id?: string
          gate_pass_no?: string
          hospital_id?: string
          inward_date?: string | null
          is_deleted?: boolean
          issued_by?: string
          outward_date?: string
          purpose?: Database["public"]["Enums"]["gate_pass_purpose"]
          status?: Database["public"]["Enums"]["gate_pass_status"]
          ticket_id?: string | null
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gate_passes_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "gate_passes_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "gate_passes_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "gate_passes_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "breakdown_tickets"
            referencedColumns: ["ticket_id"]
          },
          {
            foreignKeyName: "gate_passes_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_agencies"
            referencedColumns: ["vendor_id"]
          },
        ]
      }
      hospitals: {
        Row: {
          address: string | null
          city: string | null
          code: string
          contact_email: string | null
          created_at: string
          hospital_id: string
          is_active: boolean
          is_deleted: boolean
          name: string
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          code: string
          contact_email?: string | null
          created_at?: string
          hospital_id?: string
          is_active?: boolean
          is_deleted?: boolean
          name: string
          state?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          code?: string
          contact_email?: string | null
          created_at?: string
          hospital_id?: string
          is_active?: boolean
          is_deleted?: boolean
          name?: string
          state?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      master_equipment_catalog: {
        Row: {
          asset_category: Database["public"]["Enums"]["asset_category"]
          catalog_id: string
          created_at: string
          default_risk_level: Database["public"]["Enums"]["risk_level"]
          equipment_name: string
          expected_lifespan_years: number | null
          generic_name: string | null
          hospital_id: string
          is_deleted: boolean
          manufacturer: string | null
          model_no: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_category?: Database["public"]["Enums"]["asset_category"]
          catalog_id?: string
          created_at?: string
          default_risk_level?: Database["public"]["Enums"]["risk_level"]
          equipment_name: string
          expected_lifespan_years?: number | null
          generic_name?: string | null
          hospital_id: string
          is_deleted?: boolean
          manufacturer?: string | null
          model_no?: string | null
          updated_at?: string
        }
        Update: {
          asset_category?: Database["public"]["Enums"]["asset_category"]
          catalog_id?: string
          created_at?: string
          default_risk_level?: Database["public"]["Enums"]["risk_level"]
          equipment_name?: string
          expected_lifespan_years?: number | null
          generic_name?: string | null
          hospital_id?: string
          is_deleted?: boolean
          manufacturer?: string | null
          model_no?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_equipment_catalog_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      notifications_alerts: {
        Row: {
          created_at: string
          entity_id: string | null
          entity_table: string | null
          hospital_id: string
          is_read: boolean
          message: string
          notification_id: string
          recipient_role: string | null
          recipient_user_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id?: string | null
          entity_table?: string | null
          hospital_id: string
          is_read?: boolean
          message: string
          notification_id?: string
          recipient_role?: string | null
          recipient_user_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          entity_table?: string | null
          hospital_id?: string
          is_read?: boolean
          message?: string
          notification_id?: string
          recipient_role?: string | null
          recipient_user_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_alerts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "notifications_alerts_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pm_logs: {
        Row: {
          asset_id: string
          checklist_summary: Json | null
          created_at: string
          fault_detected: boolean
          generated_ticket_id: string | null
          hospital_id: string
          is_deleted: boolean
          performed_at: string
          performed_by: string
          pm_log_id: string
          remarks: string | null
          schedule_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          checklist_summary?: Json | null
          created_at?: string
          fault_detected?: boolean
          generated_ticket_id?: string | null
          hospital_id: string
          is_deleted?: boolean
          performed_at?: string
          performed_by: string
          pm_log_id?: string
          remarks?: string | null
          schedule_id: string
          updated_at?: string
        }
        Update: {
          asset_id?: string
          checklist_summary?: Json | null
          created_at?: string
          fault_detected?: boolean
          generated_ticket_id?: string | null
          hospital_id?: string
          is_deleted?: boolean
          performed_at?: string
          performed_by?: string
          pm_log_id?: string
          remarks?: string | null
          schedule_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_logs_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "pm_logs_generated_ticket_fkey"
            columns: ["generated_ticket_id"]
            isOneToOne: false
            referencedRelation: "breakdown_tickets"
            referencedColumns: ["ticket_id"]
          },
          {
            foreignKeyName: "pm_logs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "pm_logs_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pm_logs_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "pm_schedules"
            referencedColumns: ["schedule_id"]
          },
        ]
      }
      pm_schedules: {
        Row: {
          asset_id: string
          assigned_to: string | null
          created_at: string
          hospital_id: string
          is_deleted: boolean
          schedule_id: string
          scheduled_date: string
          status: Database["public"]["Enums"]["pm_schedule_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          assigned_to?: string | null
          created_at?: string
          hospital_id: string
          is_deleted?: boolean
          schedule_id?: string
          scheduled_date: string
          status?: Database["public"]["Enums"]["pm_schedule_status"]
          updated_at?: string
        }
        Update: {
          asset_id?: string
          assigned_to?: string | null
          created_at?: string
          hospital_id?: string
          is_deleted?: boolean
          schedule_id?: string
          scheduled_date?: string
          status?: Database["public"]["Enums"]["pm_schedule_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pm_schedules_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["asset_id"]
          },
          {
            foreignKeyName: "pm_schedules_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pm_schedules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          hospital_id: string
          indent_id: string
          is_deleted: boolean
          po_date: string
          po_document_url: string | null
          po_id: string
          po_number: string
          total_amount: number
          updated_at: string
          uploaded_by: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          indent_id: string
          is_deleted?: boolean
          po_date: string
          po_document_url?: string | null
          po_id?: string
          po_number: string
          total_amount: number
          updated_at?: string
          uploaded_by: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          indent_id?: string
          is_deleted?: boolean
          po_date?: string
          po_document_url?: string | null
          po_id?: string
          po_number?: string
          total_amount?: number
          updated_at?: string
          uploaded_by?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "purchase_orders_indent_id_fkey"
            columns: ["indent_id"]
            isOneToOne: false
            referencedRelation: "equipment_indents"
            referencedColumns: ["indent_id"]
          },
          {
            foreignKeyName: "purchase_orders_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "purchase_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_agencies"
            referencedColumns: ["vendor_id"]
          },
        ]
      }
      spare_transactions: {
        Row: {
          created_at: string
          hospital_id: string
          quantity: number
          remarks: string | null
          spare_id: string
          spare_txn_id: string
          ticket_id: string | null
          transacted_at: string
          transacted_by: string
          txn_type: Database["public"]["Enums"]["spare_txn_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          quantity: number
          remarks?: string | null
          spare_id: string
          spare_txn_id?: string
          ticket_id?: string | null
          transacted_at?: string
          transacted_by: string
          txn_type: Database["public"]["Enums"]["spare_txn_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          quantity?: number
          remarks?: string | null
          spare_id?: string
          spare_txn_id?: string
          ticket_id?: string | null
          transacted_at?: string
          transacted_by?: string
          txn_type?: Database["public"]["Enums"]["spare_txn_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spare_transactions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
          {
            foreignKeyName: "spare_transactions_spare_id_fkey"
            columns: ["spare_id"]
            isOneToOne: false
            referencedRelation: "spares_inventory"
            referencedColumns: ["spare_id"]
          },
          {
            foreignKeyName: "spare_transactions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "breakdown_tickets"
            referencedColumns: ["ticket_id"]
          },
          {
            foreignKeyName: "spare_transactions_transacted_by_fkey"
            columns: ["transacted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      spares_inventory: {
        Row: {
          compatible_catalog_id: string | null
          created_at: string
          current_stock: number
          hospital_id: string
          is_deleted: boolean
          reorder_level: number
          spare_code: string
          spare_id: string
          spare_name: string
          unit_cost: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          compatible_catalog_id?: string | null
          created_at?: string
          current_stock?: number
          hospital_id: string
          is_deleted?: boolean
          reorder_level?: number
          spare_code: string
          spare_id?: string
          spare_name: string
          unit_cost?: number | null
          updated_at?: string
        }
        Update: {
          compatible_catalog_id?: string | null
          created_at?: string
          current_stock?: number
          hospital_id?: string
          is_deleted?: boolean
          reorder_level?: number
          spare_code?: string
          spare_id?: string
          spare_name?: string
          unit_cost?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "spares_inventory_compatible_catalog_id_fkey"
            columns: ["compatible_catalog_id"]
            isOneToOne: false
            referencedRelation: "master_equipment_catalog"
            referencedColumns: ["catalog_id"]
          },
          {
            foreignKeyName: "spares_inventory_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string | null
          created_at: string
          department_id: string | null
          designation: string | null
          email: string
          full_name: string
          hospital_id: string
          is_active: boolean
          is_deleted: boolean
          last_login_at: string | null
          mobile: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          department_id?: string | null
          designation?: string | null
          email: string
          full_name: string
          hospital_id: string
          is_active?: boolean
          is_deleted?: boolean
          last_login_at?: string | null
          mobile?: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          department_id?: string | null
          designation?: string | null
          email?: string
          full_name?: string
          hospital_id?: string
          is_active?: boolean
          is_deleted?: boolean
          last_login_at?: string | null
          mobile?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["department_id"]
          },
          {
            foreignKeyName: "users_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
      vendors_agencies: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          hospital_id: string
          is_deleted: boolean
          phone: string | null
          updated_at: string
          vendor_id: string
          vendor_name: string
          vendor_type: Database["public"]["Enums"]["vendor_type"]
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          hospital_id: string
          is_deleted?: boolean
          phone?: string | null
          updated_at?: string
          vendor_id?: string
          vendor_name: string
          vendor_type: Database["public"]["Enums"]["vendor_type"]
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          hospital_id?: string
          is_deleted?: boolean
          phone?: string | null
          updated_at?: string
          vendor_id?: string
          vendor_name?: string
          vendor_type?: Database["public"]["Enums"]["vendor_type"]
        }
        Relationships: [
          {
            foreignKeyName: "vendors_agencies_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["hospital_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      app_current_department_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      app_current_hospital_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      app_current_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      app_is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      archive_hospital_record: {
        Args: {
          target_hospital: string
          target_id: string
          target_table: string
        }
        Returns: undefined
      }
      link_current_auth_user: {
        Args: Record<PropertyKey, never>
        Returns: {
          auth_user_id: string | null
          created_at: string
          department_id: string | null
          designation: string | null
          email: string
          full_name: string
          hospital_id: string
          is_active: boolean
          is_deleted: boolean
          last_login_at: string | null
          mobile: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "users"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      onboard_hospital: {
        Args: {
          active: boolean
          city_name: string
          contact: string
          hospital_code: string
          hospital_name: string
          starter_bme: boolean
          state_name: string
          street_address: string
        }
        Returns: string
      }
    }
    Enums: {
      amc_cmc_type: "NONE" | "WARRANTY" | "AMC" | "CMC"
      asset_category: "EQUIPMENT" | "FURNITURE"
      asset_transfer_status:
        | "PENDING_HANDOVER"
        | "PENDING_RECEIPT"
        | "COMPLETED"
        | "CANCELLED"
      audit_action:
        | "CREATE"
        | "UPDATE"
        | "STATUS_CHANGE"
        | "APPROVE"
        | "REJECT"
        | "TRANSFER"
        | "SOFT_DELETE"
      calibration_status: "VALID" | "DUE_SOON" | "OVERDUE"
      custom_field_type: "TEXT" | "NUMBER" | "DATE" | "DROPDOWN" | "BOOLEAN"
      decommission_status: "PENDING_APPROVAL" | "CONDEMNED" | "DISPOSED"
      funding_category: "PLAN_FUND" | "CSR" | "DONATION" | "HOSPITAL_FUND"
      gate_pass_purpose: "EXTERNAL_REPAIR" | "CALIBRATION" | "DEMO_RETURN"
      gate_pass_status: "OUTWARD" | "RETURNED"
      indent_status:
        | "PENDING_HOD"
        | "PENDING_PRINCIPAL"
        | "APPROVED_FOR_PURCHASE"
        | "REJECTED"
        | "PO_UPLOADED"
        | "FULFILLED"
      operational_status:
        | "ACTIVE"
        | "UNDER_MAINTENANCE"
        | "EXTERNAL_SERVICE"
        | "CONDEMNED"
        | "DISPOSED"
      payment_status: "PENDING" | "PARTIALLY_PAID" | "FULLY_PAID"
      pm_schedule_status:
        | "SCHEDULED"
        | "OVERDUE"
        | "COMPLETED"
        | "ESCALATED_TO_BREAKDOWN"
      risk_level: "HIGH" | "MEDIUM" | "LOW"
      shift_name: "MORNING" | "EVENING" | "NIGHT" | "FULL_DAY"
      spare_txn_type: "STOCK_IN" | "ISSUED_TO_TICKET" | "ADJUSTMENT"
      ticket_priority: "CRITICAL" | "HIGH" | "NORMAL"
      ticket_status:
        | "OPEN"
        | "ASSIGNED"
        | "IN_PROGRESS"
        | "EXTERNAL_SERVICE"
        | "RESOLVED"
        | "CLOSED"
      user_role:
        | "SUPER_ADMIN"
        | "HOSPITAL_ADMIN"
        | "BME_ENGINEER"
        | "BME_STAFF"
        | "DEPT_HOD"
        | "DEPT_USER"
        | "TECHNICIAN"
        | "PURCHASE_DEPT"
        | "ACCOUNTS_ADMIN"
      vendor_type:
        | "MANUFACTURER"
        | "SUPPLIER"
        | "AMC_SERVICE_AGENCY"
        | "CALIBRATION_LAB"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      amc_cmc_type: ["NONE", "WARRANTY", "AMC", "CMC"],
      asset_category: ["EQUIPMENT", "FURNITURE"],
      asset_transfer_status: [
        "PENDING_HANDOVER",
        "PENDING_RECEIPT",
        "COMPLETED",
        "CANCELLED",
      ],
      audit_action: [
        "CREATE",
        "UPDATE",
        "STATUS_CHANGE",
        "APPROVE",
        "REJECT",
        "TRANSFER",
        "SOFT_DELETE",
      ],
      calibration_status: ["VALID", "DUE_SOON", "OVERDUE"],
      custom_field_type: ["TEXT", "NUMBER", "DATE", "DROPDOWN", "BOOLEAN"],
      decommission_status: ["PENDING_APPROVAL", "CONDEMNED", "DISPOSED"],
      funding_category: ["PLAN_FUND", "CSR", "DONATION", "HOSPITAL_FUND"],
      gate_pass_purpose: ["EXTERNAL_REPAIR", "CALIBRATION", "DEMO_RETURN"],
      gate_pass_status: ["OUTWARD", "RETURNED"],
      indent_status: [
        "PENDING_HOD",
        "PENDING_PRINCIPAL",
        "APPROVED_FOR_PURCHASE",
        "REJECTED",
        "PO_UPLOADED",
        "FULFILLED",
      ],
      operational_status: [
        "ACTIVE",
        "UNDER_MAINTENANCE",
        "EXTERNAL_SERVICE",
        "CONDEMNED",
        "DISPOSED",
      ],
      payment_status: ["PENDING", "PARTIALLY_PAID", "FULLY_PAID"],
      pm_schedule_status: [
        "SCHEDULED",
        "OVERDUE",
        "COMPLETED",
        "ESCALATED_TO_BREAKDOWN",
      ],
      risk_level: ["HIGH", "MEDIUM", "LOW"],
      shift_name: ["MORNING", "EVENING", "NIGHT", "FULL_DAY"],
      spare_txn_type: ["STOCK_IN", "ISSUED_TO_TICKET", "ADJUSTMENT"],
      ticket_priority: ["CRITICAL", "HIGH", "NORMAL"],
      ticket_status: [
        "OPEN",
        "ASSIGNED",
        "IN_PROGRESS",
        "EXTERNAL_SERVICE",
        "RESOLVED",
        "CLOSED",
      ],
      user_role: [
        "SUPER_ADMIN",
        "HOSPITAL_ADMIN",
        "BME_ENGINEER",
        "BME_STAFF",
        "DEPT_HOD",
        "DEPT_USER",
        "TECHNICIAN",
        "PURCHASE_DEPT",
        "ACCOUNTS_ADMIN",
      ],
      vendor_type: [
        "MANUFACTURER",
        "SUPPLIER",
        "AMC_SERVICE_AGENCY",
        "CALIBRATION_LAB",
      ],
    },
  },
} as const
