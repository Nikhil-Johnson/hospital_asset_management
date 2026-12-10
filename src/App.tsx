import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute, RequireModule } from "@/components/auth/ProtectedRoute";
import { NAV_ITEMS } from "@/config/navigation";
import { Dashboard } from "@/pages/Dashboard";
import { Login } from "@/pages/Login";
import { NotFound } from "@/pages/NotFound";
import { StubPage } from "@/pages/StubPage";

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

        {NAV_ITEMS.filter((item) => item.key !== "dashboard").map((item) => (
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
