import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, pageKey }) {
  const { user, loading, canAccess } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-gray-500">
        Loading workspace...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (pageKey && !canAccess(pageKey)) {
    const fallback = user.role === 'Operator' ? '/jobs' : '/';
    return <Navigate to={fallback} replace />;
  }

  return children;
}
