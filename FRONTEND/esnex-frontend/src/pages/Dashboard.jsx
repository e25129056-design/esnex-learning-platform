import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import StudentDashboard from "./StudentDashboard";

export default function Dashboard() {
  const { user } = useAuth();
  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = user && (adminRoles.includes(user.role) || adminRoles.includes(user.roleString));

  if (isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  return <StudentDashboard />;
}
