import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider, RequireAuth } from "./context/AuthContext";
import { RequestDraftProvider } from "./context/RequestDraftContext";
import { DemoElectricianPage } from "./pages/DemoElectricianPage";
import { ElectricianProfilePage } from "./pages/ElectricianProfilePage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { HelpPage } from "./pages/HelpPage";
import { HomePage } from "./pages/HomePage";
import { JobDetailPage } from "./pages/JobDetailPage";
import { JobHistoryPage } from "./pages/JobHistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";
import { RequestConfirmPage } from "./pages/RequestConfirmPage";
import { RequestElectricianPage } from "./pages/RequestElectricianPage";
import { RequestLocationPage } from "./pages/RequestLocationPage";
import { RequestProblemPage } from "./pages/RequestProblemPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RequestDraftProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/request/problem" element={<RequestProblemPage />} />
              <Route path="/request/location" element={<RequestLocationPage />} />
              <Route
                path="/request/electrician"
                element={<RequestElectricianPage />}
              />
              <Route path="/request/confirm" element={<RequestConfirmPage />} />
              <Route
                path="/electricians/:id"
                element={<ElectricianProfilePage />}
              />
              <Route
                path="/jobs"
                element={
                  <RequireAuth>
                    <JobHistoryPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/jobs/:id"
                element={
                  <RequireAuth>
                    <JobDetailPage />
                  </RequireAuth>
                }
              />
              <Route path="/demo" element={<DemoElectricianPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route
                path="/profile"
                element={
                  <RequireAuth>
                    <ProfilePage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Layout>
        </RequestDraftProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
