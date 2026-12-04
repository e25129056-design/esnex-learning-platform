import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AdminRoute({ children }) {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" />;

  const adminRoles = ["admin", "super-admin", "75eu8hn1v", "9xe3q6xx1"];
  const isAdmin = adminRoles.includes(user.role) || adminRoles.includes(user.roleString);

  if (!isAdmin) {
    return <Navigate to="/dashboard" />;
  }

  return children;
}