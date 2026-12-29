import { friendlyError } from "@/lib/errors";
import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase, workspaceId } from "@/lib/supabase";
import type {
  BuildingLocationRow,
  CustomFieldDefinitionRow,
  CustomFieldType,
  DepartmentRow,
  HospitalRow,
  Json,
  UserRole,
  UserRow,
} from "@/types/bmamms";

/** Minimal asset projection used for custom-field usage and department counts. */
export type SettingsAsset = {
  asset_id: string;
  current_department_id: string;
  custom_attributes: Json;
};

export type HospitalInput = {
  contact_email: string | null;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
};

export type DepartmentInput = {
  dept_code: string;
  dept_name: string;
  hod_user_id: string | null;
};

export type LocationInput = {
  building_name: string;
  floor: string | null;
  room_ward_name: string | null;
};

export type CustomFieldInput = {
  field_key: string;
  field_label: string;
  field_type: CustomFieldType;
  is_required: boolean;
  options: string[] | null;
};

export type UserUpdateInput = {
  full_name: string;
  designation: string | null;
  mobile: string | null;
  role: UserRole;
  department_id: string | null;
  is_active: boolean;
};

/**
 * Settings data for structure masters, dynamic custom fields and user role
 * assignment. The hospital code and permanent asset codes are deliberately
 * immutable: only display metadata can be edited here.
 */
export function useSettingsData(hospitalId: string | null) {
  const [hospital, setHospital] = useState<HospitalRow | null>(null);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [locations, setLocations] = useState<BuildingLocationRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDefinitionRow[]>([]);
  const [assets, setAssets] = useState<SettingsAsset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!hospitalId) {
      setHospital(null);
      setDepartments([]);
      setLocations([]);
      setUsers([]);
      setCustomFields([]);
      setAssets([]);
      return;
    }

    const requestId = ++requestRef.current;
    setError(null);

    try {
      const [hospitalResult, departmentResult, locationResult, userResult, fieldResult, assetResult] =
        await Promise.all([
          supabase.from("hospitals").select("*").eq("hospital_id", hospitalId).maybeSingle(),
          supabase
            .from("departments")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("dept_name", { ascending: true }),
          supabase
            .from("buildings_locations")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("building_name", { ascending: true }),
          supabase
            .from("users")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("full_name", { ascending: true }),
          supabase
            .from("custom_field_definitions")
            .select("*")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false)
            .order("field_label", { ascending: true }),
          supabase
            .from("assets")
            .select("asset_id, current_department_id, custom_attributes")
            .eq("hospital_id", hospitalId)
            .eq("is_deleted", false),
        ]);

      for (const result of [
        hospitalResult,
        departmentResult,
        locationResult,
        userResult,
        fieldResult,
        assetResult,
      ]) {
        if (result.error) throw new Error(result.error.message);
      }

      if (requestId !== requestRef.current) return;

      setHospital(hospitalResult.data ?? null);
      setDepartments(departmentResult.data ?? []);
      setLocations(locationResult.data ?? []);
      setUsers(userResult.data ?? []);
      setCustomFields(fieldResult.data ?? []);
      setAssets(assetResult.data ?? []);
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof Error ? friendlyError(cause) : "Could not load settings.");
      return false;
    }
  }, [hospitalId]);

  const loading = useInitialLoad(load);

  const updateHospital = useCallback(
    async (input: HospitalInput) => {
      if (!hospital) throw new Error("No hospital context is available.");
      const { error: updateError } = await supabase
        .from("hospitals")
        .update({
          name: input.name.trim(),
          contact_email: input.contact_email?.trim() || null,
          address: input.address?.trim() || null,
          city: input.city?.trim() || null,
          state: input.state?.trim() || null,
        })
        .eq("hospital_id", hospital.hospital_id);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, hospital, load],
  );

  const createDepartment = useCallback(
    async (input: DepartmentInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const code = input.dept_code.trim().toUpperCase();
      const name = input.dept_name.trim();
      if (!code) throw new Error("Enter a department code, e.g. CAR.");
      if (!name) throw new Error("Enter a department name.");
      const { error: insertError } = await supabase.from("departments").insert({
        hospital_id: hospitalId,
        dept_code: code,
        dept_name: name,
        hod_user_id: input.hod_user_id,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateDepartment = useCallback(
    async (departmentId: string, input: DepartmentInput) => {
      const { error: updateError } = await supabase
        .from("departments")
        .update({
          dept_code: input.dept_code.trim().toUpperCase(),
          dept_name: input.dept_name.trim(),
          hod_user_id: input.hod_user_id,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("department_id", departmentId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const softDeleteDepartment = useCallback(
    async (departmentId: string) => {
      const attached = assets.some((asset) => asset.current_department_id === departmentId);
      if (attached) {
        throw new Error(
          "This department still owns assets. Transfer them to another department before soft-deleting it.",
        );
      }
      const { error: deleteError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "departments", target_id: departmentId,
      });
      if (deleteError) throw new Error(deleteError.message);
      await load();
    },
    [hospitalId, assets, load],
  );

  const createLocation = useCallback(
    async (input: LocationInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      if (!input.building_name.trim()) throw new Error("Enter a building name.");
      const { error: insertError } = await supabase.from("buildings_locations").insert({
        hospital_id: hospitalId,
        building_name: input.building_name.trim(),
        floor: input.floor?.trim() || null,
        room_ward_name: input.room_ward_name?.trim() || null,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateLocation = useCallback(
    async (locationId: string, input: LocationInput) => {
      const { error: updateError } = await supabase
        .from("buildings_locations")
        .update({
          building_name: input.building_name.trim(),
          floor: input.floor?.trim() || null,
          room_ward_name: input.room_ward_name?.trim() || null,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("location_id", locationId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const softDeleteLocation = useCallback(
    async (locationId: string) => {
      const { error: deleteError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "buildings_locations", target_id: locationId,
      });
      if (deleteError) throw new Error(deleteError.message);
      await load();
    },
    [hospitalId, load],
  );

  const createCustomField = useCallback(
    async (input: CustomFieldInput) => {
      if (!hospitalId) throw new Error("No hospital context is available.");
      const key = input.field_key.trim();
      const label = input.field_label.trim();
      if (!/^[a-z][a-z0-9_]*$/.test(key)) {
        throw new Error("Field key must be lowercase letters, digits and underscores, starting with a letter.");
      }
      if (!label) throw new Error("Enter a display label.");
      if (input.field_type === "DROPDOWN" && (!input.options || input.options.length === 0)) {
        throw new Error("A dropdown field needs at least one option.");
      }
      const { error: insertError } = await supabase.from("custom_field_definitions").insert({
        hospital_id: hospitalId,
        field_key: key,
        field_label: label,
        field_type: input.field_type,
        is_required: input.is_required,
        options_json: input.field_type === "DROPDOWN" ? input.options : null,
      });
      if (insertError) throw new Error(insertError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateCustomField = useCallback(
    async (fieldId: string, input: Omit<CustomFieldInput, "field_key">) => {
      const label = input.field_label.trim();
      if (!label) throw new Error("Enter a display label.");
      if (input.field_type === "DROPDOWN" && (!input.options || input.options.length === 0)) {
        throw new Error("A dropdown field needs at least one option.");
      }
      const { error: updateError } = await supabase
        .from("custom_field_definitions")
        .update({
          field_label: label,
          field_type: input.field_type,
          is_required: input.is_required,
          options_json: input.field_type === "DROPDOWN" ? input.options : null,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("field_id", fieldId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  const softDeleteCustomField = useCallback(
    async (fieldId: string) => {
      const { error: deleteError } = await supabase.rpc("archive_hospital_record", {
        target_hospital: workspaceId(hospitalId), target_table: "custom_field_definitions", target_id: fieldId,
      });
      if (deleteError) throw new Error(deleteError.message);
      await load();
    },
    [hospitalId, load],
  );

  const updateUser = useCallback(
    async (userId: string, input: UserUpdateInput) => {
      if (!input.full_name.trim()) throw new Error("Enter the user's full name.");
      const { error: updateError } = await supabase
        .from("users")
        .update({
          full_name: input.full_name.trim(),
          designation: input.designation?.trim() || null,
          mobile: input.mobile?.trim() || null,
          role: input.role,
          department_id: input.department_id,
          is_active: input.is_active,
        })
        .eq("hospital_id", workspaceId(hospitalId))
        .eq("user_id", userId);
      if (updateError) throw new Error(updateError.message);
      await load();
    },
    [hospitalId, load],
  );

  return {
    hospital,
    departments,
    locations,
    users,
    customFields,
    assets,
    loading,
    error,
    refresh: load,
    updateHospital,
    createDepartment,
    updateDepartment,
    softDeleteDepartment,
    createLocation,
    updateLocation,
    softDeleteLocation,
    createCustomField,
    updateCustomField,
    softDeleteCustomField,
    updateUser,
  };
}
