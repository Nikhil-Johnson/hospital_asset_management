import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute, RequireModule } from "@/components/auth/ProtectedRoute";
import { NAV_ITEMS } from "@/config/navigation";
import { Dashboard } from "@/pages/Dashboard";
import { Login } from "@/pages/Login";
import { NotFound } from "@/pages/NotFound";
import { StubPage } from "@/pages/StubPage";
import { MastersPage } from "@/pages/masters/MastersPage";
import { ProcurementPage } from "@/pages/procurement/ProcurementPage";
import { AssetsPage } from "@/pages/assets/AssetsPage";
import { PmPage } from "@/pages/pm/PmPage";
import { TicketsPage } from "@/pages/tickets/TicketsPage";
import { CalibrationPage } from "@/pages/calibration/CalibrationPage";
import { SparesPage } from "@/pages/spares/SparesPage";
import { TransfersPage } from "@/pages/transfers/TransfersPage";
import { UtilizationPage } from "@/pages/utilization/UtilizationPage";

const STAGE_3_KEYS = new Set(["masters", "procurement", "assets"]);
const STAGE_4_KEYS = new Set(["pm", "tickets", "calibration", "spares", "transfers", "utilization"]);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />

        <Route
          path="/masters"
          element={
            <RequireModule navKey="masters">
              <MastersPage />
            </RequireModule>
          }
        />
        <Route
          path="/procurement"
          element={
            <RequireModule navKey="procurement">
              <ProcurementPage />
            </RequireModule>
          }
        />
        <Route
          path="/assets"
          element={
            <RequireModule navKey="assets">
              <AssetsPage />
            </RequireModule>
          }
        />
        <Route
          path="/pm"
          element={
            <RequireModule navKey="pm">
              <PmPage />
            </RequireModule>
          }
        />
        <Route
          path="/tickets"
          element={
            <RequireModule navKey="tickets">
              <TicketsPage />
            </RequireModule>
          }
        />
        <Route
          path="/calibration"
          element={
            <RequireModule navKey="calibration">
              <CalibrationPage />
            </RequireModule>
          }
        />
        <Route
          path="/spares"
          element={
            <RequireModule navKey="spares">
              <SparesPage />
            </RequireModule>
          }
        />
        <Route
          path="/transfers"
          element={
            <RequireModule navKey="transfers">
              <TransfersPage />
            </RequireModule>
          }
        />
        <Route
          path="/utilization"
          element={
            <RequireModule navKey="utilization">
              <UtilizationPage />
            </RequireModule>
          }
        />

        {NAV_ITEMS.filter(
          (item) =>
            item.key !== "dashboard" && !STAGE_3_KEYS.has(item.key) && !STAGE_4_KEYS.has(item.key),
        ).map((item) => (
          <Route
            key={item.key}
            path={item.path}
            element={
              <RequireModule navKey={item.key}>
                <StubPage navKey={item.key} />
              </RequireModule>
            }
          />
        ))}
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
