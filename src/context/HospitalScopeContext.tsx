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
  if (!isAllHospitals && !activeHospital && error) {
    return (
      <main className="grid min-h-dvh place-items-center p-4">
        <section role="alert" className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-panel">
          <h1 className="text-lg font-semibold">Unable to load your hospital</h1>
          <p className="mt-2 text-sm text-stone-600">
            Please retry or contact your hospital administrator if the problem continues.
          </p>
          <div className="mt-5 flex items-center gap-4 text-sm font-medium">
            <button className="rounded-lg bg-teal-800 px-4 py-2 text-white hover:bg-teal-900" onClick={refreshHospitals}>Retry</button>
            <button className="text-teal-800 hover:underline" onClick={auth.signOut}>Sign out</button>
          </div>
        </section>
      </main>
    );
  }

  // Retain the real user for all actor IDs. Only workspace values change.
  const workspace = { ...auth, hospitalId: activeHospital?.hospital_id ?? null,
    hospitalName: isAllHospitals ? "All Hospitals" : activeHospital?.name ?? "", hospitalCode: activeHospital?.code ?? "" };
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
