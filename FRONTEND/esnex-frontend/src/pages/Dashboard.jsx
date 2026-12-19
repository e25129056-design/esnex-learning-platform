import { Suspense, lazy } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const StudentDashboard = lazy(() => import("./StudentDashboard"));

export default function Dashboard() {
  const { user } = useAuth();
  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = user && (adminRoles.includes(user.role) || adminRoles.includes(user.roleString));

  if (isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center min-h-screen">
          <div className="w-10 h-10 border-4 border-[#08B7B0] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <StudentDashboard />
    </Suspense>
  );
}
