import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppShell } from './components/AppShell';
import { Login } from './pages/Login';
import { EmailListPage } from './pages/EmailListPage';
import { EmailDetailPage } from './pages/EmailDetailPage';
import { ComposePage } from './pages/ComposePage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>{(user) => <AppShell user={user} />}</ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="scheduled" replace />} />
        <Route path="scheduled" element={<EmailListPage view="scheduled" />} />
        <Route path="sent" element={<EmailListPage view="sent" />} />
        <Route path="email/:id" element={<EmailDetailPage />} />
        <Route path="compose" element={<ComposePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/app/scheduled" replace />} />
    </Routes>
  );
}
