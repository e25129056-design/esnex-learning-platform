import { Navigate, useLocation, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, role }) {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="payment-processing-spinner"></div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (role) {
    const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
    const isAdmin = adminRoles.includes(user?.role) || adminRoles.includes(user?.roleString);
    
    // Admins and lecturers can access student routes. Other users must match the required role.
    const isLecturer = user?.role === "lecturer" || user?.role === "zbdoivimy";
    const userRole = user?.roleString || user?.role;
    const hasAccess = isAdmin || userRole === role || (role === "student" && isLecturer);

    if (!hasAccess) {
      // Non-admin users are strictly blocked and redirected from the admin console
      if (role === "admin") {
        return <Navigate to="/dashboard" replace />;
      }
      return <Navigate to="/" replace />;
    }
  }

  return children;
}
