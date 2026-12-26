import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { AdminLayout } from './components/admin/AdminLayout'
import { AdminRoute } from './components/auth/AdminRoute'
import { AuthLoading } from './components/auth/AuthLoading'
import { RequireAuth } from './components/auth/RequireAuth'
import { AuthProvider } from './lib/auth/AuthProvider'

const AdminApplicationDetailPage = lazy(() =>
  import('./pages/admin/AdminApplicationDetailPage').then((m) => ({
    default: m.AdminApplicationDetailPage,
  })),
)
const AdminApplicationsPage = lazy(() =>
  import('./pages/admin/AdminApplicationsPage').then((m) => ({
    default: m.AdminApplicationsPage,
  })),
)
const AdminBookingsPage = lazy(() =>
  import('./pages/admin/AdminBookingsPage').then((m) => ({
    default: m.AdminBookingsPage,
  })),
)
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
)
const AdminPitchesPage = lazy(() =>
  import('./pages/admin/AdminPitchesPage').then((m) => ({
    default: m.AdminPitchesPage,
  })),
)
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({
    default: m.AdminUsersPage,
  })),
)
const AdminVenuesPage = lazy(() =>
  import('./pages/admin/AdminVenuesPage').then((m) => ({
    default: m.AdminVenuesPage,
  })),
)
const BookingDetailPage = lazy(() =>
  import('./pages/BookingDetailPage').then((m) => ({ default: m.BookingDetailPage })),
)
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const PitchDetailPage = lazy(() =>
  import('./pages/PitchDetailPage').then((m) => ({ default: m.PitchDetailPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const SignUpPage = lazy(() =>
  import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage })),
)
const VenueDetailPage = lazy(() =>
  import('./pages/VenueDetailPage').then((m) => ({ default: m.VenueDetailPage })),
)
const VenuesPage = lazy(() =>
  import('./pages/VenuesPage').then((m) => ({ default: m.VenuesPage })),
)

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<AuthLoading />}>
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
              path="/venues"
              element={
                <RequireAuth>
                  <VenuesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/venues/:id"
              element={
                <RequireAuth>
                  <VenueDetailPage />
                </RequireAuth>
              }
            />
            <Route path="/pitches/:id" element={<PitchDetailPage />} />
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
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
