import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext, useAuth } from "./AuthContext";
import { supabase } from "@/lib/supabase";
import type { HospitalRow } from "@/types/bmamms";

type Scope = {
  hospitals: HospitalRow[];
  activeHospitalId: string;
  activeHospital: HospitalRow | null;
  canSwitchHospitals: boolean;
  isAllHospitals: boolean;
  setActiveHospital: (id: string) => void;
  refreshHospitals: () => Promise<boolean>;
};
const HospitalScope = createContext<Scope | null>(null);

export function useHospitalScope() {
  const value = useContext(HospitalScope);
  if (!value) throw new Error("Hospital scope is unavailable.");
  return value;
}

export function HospitalScopeProvider({ children }: { children: ReactNode }) {
  const { appUser } = useAuth();
  return <SessionScope key={appUser?.user_id + "/" + appUser?.role + "/" + appUser?.hospital_id}>{children}</SessionScope>;
}

function SessionScope({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const home = auth.appUser!.hospital_id;
  const canSwitchHospitals = auth.role === "SUPER_ADMIN";
  const [activeHospitalId, select] = useState(canSwitchHospitals ? "ALL" : home);
  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [error, setError] = useState("");
  const version = useRef(0);
  const refreshHospitals = useCallback(async () => {
    const current = ++version.current;
    const rows: HospitalRow[] = [];
    for (let start = 0; ; start += 500) {
      let query = supabase.from("hospitals").select("*").eq("is_deleted", false).order("code");
      if (!canSwitchHospitals) query = query.eq("hospital_id", home);
      const result = await query.range(start, start + 499);
      if (current !== version.current) return false;
      if (result.error) {
        setError(result.error.message);
        return false;
      }
      rows.push(...result.data);
      if (result.data.length < 500) break;
    }
    setHospitals(rows);
    setError(!canSwitchHospitals && !rows.length ? "Assigned hospital unavailable." : "");
    if (canSwitchHospitals) select(id => rows.some(h => h.hospital_id === id) ? id : "ALL");
    return true;
  }, [canSwitchHospitals, home]);
  useEffect(() => { void refreshHospitals(); }, [refreshHospitals]);
  const activeHospital = hospitals.find(h => h.hospital_id === activeHospitalId) ?? null;
  const isAllHospitals = canSwitchHospitals && activeHospitalId === "ALL";
  function setActiveHospital(id: string) {
    if (!canSwitchHospitals || (id !== "ALL" && !hospitals.some(h => h.hospital_id === id))) return;
    select(id);
    navigate("/dashboard");
  }
  if (!isAllHospitals && !activeHospital) return <div className="p-8 text-sm">{error || "Opening hospital..."}
    {error && <button className="ml-3 underline" onClick={refreshHospitals}>Retry</button>}
    <button className="ml-3 underline" onClick={auth.signOut}>Sign out</button></div>;

  // Retain the real user for all actor IDs. Only workspace values change.
  const workspace = { ...auth, hospitalId: activeHospital?.hospital_id ?? null,
    hospitalName: activeHospital?.name ?? "All Hospitals", hospitalCode: activeHospital?.code ?? "" };
  return (
    <HospitalScope.Provider value={{ hospitals, activeHospital, activeHospitalId, isAllHospitals,
      canSwitchHospitals, setActiveHospital, refreshHospitals }}>
      <AuthContext.Provider key={activeHospitalId} value={workspace}>
        {error && <div role="alert" className="p-2 text-sm text-red-800">{error} <button onClick={refreshHospitals}>Retry</button></div>}
        {children}
      </AuthContext.Provider>
    </HospitalScope.Provider>
  );
}
