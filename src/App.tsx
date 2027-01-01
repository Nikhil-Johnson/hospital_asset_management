import { HospitalScopeProvider } from "@/context/HospitalScopeContext";
import { Route, Routes } from "react-router-dom";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { Landing } from "@/pages/Landing";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute, RequireModule } from "@/components/auth/ProtectedRoute";
import { Dashboard } from "@/pages/Dashboard";
import { Login } from "@/pages/Login";
import { NotFound } from "@/pages/NotFound";
import { MastersPage } from "@/pages/masters/MastersPage";
import { ProcurementPage } from "@/pages/procurement/ProcurementPage";
import { AssetsPage } from "@/pages/assets/AssetsPage";
import { PmPage } from "@/pages/pm/PmPage";
import { TicketsPage } from "@/pages/tickets/TicketsPage";
import { CalibrationPage } from "@/pages/calibration/CalibrationPage";
import { SparesPage } from "@/pages/spares/SparesPage";
import { TransfersPage } from "@/pages/transfers/TransfersPage";
import { UtilizationPage } from "@/pages/utilization/UtilizationPage";
import { ReportsPage } from "@/pages/reports/ReportsPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";

export default function App() {
  return (
    <Routes>
      <Route element={<PortalLayout />}>
        <Route index element={<Landing />} />
        <Route path="/login" element={<Login />} />
      </Route>

      <Route
        element={
          <ProtectedRoute>
            <HospitalScopeProvider><AppShell /></HospitalScopeProvider>
          </ProtectedRoute>
        }
      >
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
        <Route
          path="/reports"
          element={
            <RequireModule navKey="reports">
              <ReportsPage />
            </RequireModule>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireModule navKey="settings">
              <SettingsPage />
            </RequireModule>
          }
        />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
