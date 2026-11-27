import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import Login from './pages/Auth/Login';
import Dashboard from './pages/Dashboard';
import Jobs from './pages/Jobs';
import Machines from './pages/Machines';
import Stock from './pages/Stock';
import Admin from './pages/Admin/Admin';
import Calculator from './pages/Admin/Calculator';
import PrintCalculator from './pages/Admin/PrintCalculator';
import Costing from './pages/Admin/Costing';

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'Operator') return <Navigate to="/jobs" replace />;
  return <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute pageKey="overview">
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/jobs"
        element={
          <ProtectedRoute pageKey="jobs">
            <Jobs />
          </ProtectedRoute>
        }
      />
      <Route
        path="/machines"
        element={
          <ProtectedRoute pageKey="machines">
            <Machines />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute pageKey="admin">
            <Admin />
          </ProtectedRoute>
        }
      />
      <Route
        path="/calculator"
        element={
          <ProtectedRoute pageKey="calculator">
            <Calculator />
          </ProtectedRoute>
        }
      />
      <Route
        path="/print-calculator"
        element={
          <ProtectedRoute pageKey="print-calculator">
            <PrintCalculator />
          </ProtectedRoute>
        }
      />
      <Route
        path="/costing"
        element={
          <ProtectedRoute pageKey="costing">
            <Costing />
          </ProtectedRoute>
        }
      />
      <Route
        path="/stock"
        element={
          <ProtectedRoute pageKey="stock">
            <Stock />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
