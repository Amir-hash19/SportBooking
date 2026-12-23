import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { AdminLayout } from './components/admin/AdminLayout'
import { AdminRoute } from './components/auth/AdminRoute'
import { RequireAuth } from './components/auth/RequireAuth'
import { AuthProvider } from './lib/auth/AuthProvider'
import { AdminApplicationDetailPage } from './pages/admin/AdminApplicationDetailPage'
import { AdminApplicationsPage } from './pages/admin/AdminApplicationsPage'
import { AdminBookingsPage } from './pages/admin/AdminBookingsPage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { AdminPitchesPage } from './pages/admin/AdminPitchesPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AdminVenuesPage } from './pages/admin/AdminVenuesPage'
import { BookingDetailPage } from './pages/BookingDetailPage'
import { DashboardPage } from './pages/DashboardPage'
import { LandingPage } from './pages/LandingPage'
import { ProfilePage } from './pages/ProfilePage'
import { LoginPage } from './pages/LoginPage'
import { SignUpPage } from './pages/SignUpPage'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth>
                <ProfilePage />
              </RequireAuth>
            }
          />
          <Route
            path="/bookings/:id"
            element={
              <RequireAuth>
                <BookingDetailPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<AdminDashboardPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="venues" element={<AdminVenuesPage />} />
            <Route path="pitches" element={<AdminPitchesPage />} />
            <Route path="bookings" element={<AdminBookingsPage />} />
            <Route path="applications" element={<AdminApplicationsPage />} />
            <Route
              path="applications/:id"
              element={<AdminApplicationDetailPage />}
            />
            <Route
              path="*"
              element={<Navigate to="/admin" replace />}
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
