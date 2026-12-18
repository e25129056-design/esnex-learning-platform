import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Plus, Shield } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../api/axios";

const DEFAULT_ROLES = [
  { id: "role-super-admin", name: "Super Admin", permissions: ["everything"], isSystemRole: true },
  {
    id: "role-admin",
    name: "Admin",
    permissions: ["homepage", "courses", "users", "assessments", "payments", "notifications", "analytics"],
    isSystemRole: true,
  },
  {
    id: "role-lecturer",
    name: "Lecturer",
    permissions: ["uploadCourse", "editOwnCourse", "createQuizzes", "gradeTheory", "viewStudents"],
    isSystemRole: true,
  },
];

const AVAILABLE_PERMISSIONS = [
  { value: "homepage", label: "Homepage CMS" },
  { value: "courses", label: "Course Management" },
  { value: "assessments", label: "Assessment Builder" },
  { value: "payments", label: "Payments" },
  { value: "notifications", label: "Notifications & Inbox" },
  { value: "analytics", label: "Analytics" },
  { value: "viewStudents", label: "View Students" },
  { value: "uploadCourse", label: "Upload Course" },
  { value: "editOwnCourse", label: "Edit Own Course" },
  { value: "createQuizzes", label: "Create Quizzes" },
  { value: "gradeTheory", label: "Grade Theory / Oral" },
  { value: "approveContent", label: "Content Approval" },
  { value: "everything", label: "Full System Access" },
];

export default function AdminRoles() {
  const { searchTerm = "" } = useOutletContext() || {};
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const [activeRoleId, setActiveRoleId] = useState(DEFAULT_ROLES[0]?.id || null);
  const [newRoleName, setNewRoleName] = useState("");
  const [rolePermissions, setRolePermissions] = useState(DEFAULT_ROLES[0]?.permissions || []);
  const [isLoading, setIsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const activeRole = roles.find((role) => role.id === activeRoleId) || roles[0];

  useEffect(() => {
    const fetchRoles = async () => {
      setIsLoading(true);
      setStatusMessage(null);
      try {
        const response = await API.get("/roles");
        const fetchedRoles = (response?.data?.roles || []).map((role) => ({
          id: role._id,
          name: role.name,
          key: role.key,
          permissions: Array.isArray(role.permissions) ? role.permissions : [],
          isSystemRole: role.isSystemRole || false,
        }));

        if (fetchedRoles.length > 0) {
          setRoles(fetchedRoles);
          setActiveRoleId(fetchedRoles[0].id);
          setRolePermissions(fetchedRoles[0].permissions);
        }
      } catch (error) {
        console.error("Failed to load roles", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchRoles();
  }, []);

  useEffect(() => {
    const current = roles.find((role) => role.id === activeRoleId);
    if (current) {
      setRolePermissions(current.permissions || []);
    }
  }, [activeRoleId, roles]);

  const filteredRoles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((role) => role.name.toLowerCase().includes(q));
  }, [roles, searchTerm]);

  const togglePermission = (permission) => {
    setRolePermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    );
  };

  const handleCreateRole = async () => {
    if (!newRoleName.trim()) return;
    try {
      const response = await API.post("/roles", {
        name: newRoleName.trim(),
        permissions: rolePermissions,
      });
      const createdRole = response.data.role;
      const newRole = {
        id: createdRole._id,
        name: createdRole.name,
        permissions: createdRole.permissions || [],
        isSystemRole: createdRole.isSystemRole || false,
      };
      setRoles((current) => [newRole, ...current]);
      setActiveRoleId(newRole.id);
      setNewRoleName("");
      toast.success(`Role "${newRole.name}" created`);
    } catch (error) {
      const errText = error?.response?.data?.message || "Unable to create role";
      setStatusMessage({ type: "error", text: errText });
      toast.error(errText);
    }
  };

  const handleSaveRole = async () => {
    const current = roles.find((role) => role.id === activeRoleId);
    if (!current) return;
    setSaving(true);
    try {
      const response = await API.put(`/roles/${current.id}`, {
        name: current.name,
        permissions: rolePermissions,
      });
      const updatedRole = response.data.role;
      setRoles((currentRoles) =>
        currentRoles.map((role) =>
          role.id === updatedRole._id ? { ...role, permissions: updatedRole.permissions || [] } : role
        )
      );
      setStatusMessage({ type: "success", text: "Role permissions saved." });
      toast.success("Role permissions updated");
    } catch (error) {
      const errText = error?.response?.data?.message || "Unable to save role";
      setStatusMessage({ type: "error", text: errText });
      toast.error(errText);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="grid lg:grid-cols-[320px_1fr] gap-6 items-start">
        {/* Role Sidebar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <Shield className="w-4 h-4 text-[#08B7B0]" />
            <h2 className="text-sm font-bold text-[#082B59] dark:text-white">Platform Roles</h2>
          </div>

          <div className="space-y-2">
            {filteredRoles.map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => setActiveRoleId(role.id)}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-all border ${
                  role.id === activeRoleId
                    ? "bg-[#082B59] text-white border-[#082B59] shadow-sm"
                    : "bg-[#F4F7FB] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#08B7B0]"
                }`}
              >
                {role.name}
              </button>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <input
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder="New role name..."
              className="w-full px-3.5 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
            />
            <button
              type="button"
              onClick={handleCreateRole}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-[#08B7B0] hover:text-[#08B7B0] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create New Role
            </button>
          </div>
        </div>

        {/* Permissions Matrix */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-lg font-bold text-[#082B59] dark:text-white">
                {activeRole?.name} Permissions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select which platform tools and resources this role can access
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveRole}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Permissions"}
            </button>
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading permissions...</div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {AVAILABLE_PERMISSIONS.map((permission) => {
                const checked = rolePermissions.includes(permission.value);
                return (
                  <label
                    key={permission.value}
                    className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? "bg-[#08B7B0]/10 border-[#08B7B0]"
                        : "bg-[#F4F7FB] dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-[#08B7B0]/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(permission.value)}
                      className="w-4 h-4 rounded accent-[#082B59]"
                    />
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {permission.label}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {statusMessage && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                  : "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
