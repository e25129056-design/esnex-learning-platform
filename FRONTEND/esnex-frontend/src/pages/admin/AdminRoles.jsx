import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";

const DEFAULT_ROLES = [
  { id: "role-super-admin", name: "Super Admin", permissions: ["everything"], isSystemRole: true },
  { id: "role-admin", name: "Admin", permissions: ["homepage", "courses", "users", "assessments", "payments", "notifications", "analytics"], isSystemRole: true },
  { id: "role-lecturer", name: "Lecturer", permissions: ["uploadCourse", "editOwnCourse", "createQuizzes", "gradeTheory", "viewStudents"], isSystemRole: true },
];

const AVAILABLE_PERMISSIONS = [
  { value: "homepage", label: "Homepage CMS" },
  { value: "courses", label: "Course Management" },
  { value: "assessments", label: "Assessment Builder" },
  { value: "payments", label: "Payments" },
  { value: "notifications", label: "Notifications" },
  { value: "analytics", label: "Analytics" },
  { value: "viewStudents", label: "View Students" },
  { value: "uploadCourse", label: "Upload Course" },
  { value: "editOwnCourse", label: "Edit Own Course" },
  { value: "createQuizzes", label: "Create Quizzes" },
  { value: "gradeTheory", label: "Grade Theory/Oral" },
  { value: "approveContent", label: "Content Approval" },
  { value: "everything", label: "Full system access" },
];

export default function AdminRoles() {
  const { searchTerm = "" } = useOutletContext() || {};
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const [activeRoleId, setActiveRoleId] = useState(DEFAULT_ROLES[0]?.id || null);
  const [newRoleName, setNewRoleName] = useState("");
  const [rolePermissions, setRolePermissions] = useState(DEFAULT_ROLES[0]?.permissions || []);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const activeRole = roles.find((role) => role.id === activeRoleId) || roles[0];

  useEffect(() => {
    const fetchRoles = async () => {
      setIsLoading(true);
      setErrorMessage("");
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
    } catch (error) {
      setErrorMessage(error?.response?.data?.message || "Unable to create role");
    }
  };

  const handleSaveRole = async () => {
    const current = roles.find((role) => role.id === activeRoleId);
    if (!current) return;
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
      setErrorMessage({ type: "success", text: "Role node updated successfully." });
    } catch (error) {
      setErrorMessage({ type: "error", text: error?.response?.data?.message || "Unable to save role" });
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Page Header */}
      <div className="card p-8 bg-foundation/40 border-primary/20">
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
               <h2 className="text-2xl font-black italic uppercase text-text-primary tracking-tightest">Privilege Matrix</h2>
               <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mt-2">Managing System Authority & Access Protocols</p>
            </div>
            <div className="flex items-center gap-3">
               <div className="px-4 py-2 bg-surface border border-border rounded-lg">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted mr-3">Security Level:</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary italic">Level 4 Admin</span>
               </div>
            </div>
         </div>
      </div>

      <div className="grid lg:grid-cols-[350px_1fr] gap-8 items-start">
         {/* Role Selection Sidebar */}
         <div className="card p-6 space-y-6">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted italic border-b border-border pb-4 ml-2">Active Roles</h3>
            <div className="space-y-3">
               {filteredRoles.map((role) => (
                 <button key={role.id} onClick={() => setActiveRoleId(role.id)} className={`w-full text-left px-6 py-4 rounded-xl transition-all font-black text-[10px] uppercase tracking-widest border ${role.id === activeRoleId ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20 translate-x-2' : 'bg-surface border-border text-text-muted hover:border-primary/40 hover:text-text-primary'}`}>
                    {role.name}
                 </button>
               ))}
            </div>
            <div className="pt-6 border-t border-border space-y-4">
               <input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="New Identity Name" className="w-full px-5 py-4 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] uppercase tracking-widest" />
               <button onClick={handleCreateRole} className="w-full py-4 border-2 border-dashed border-border rounded-xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-primary/40 hover:text-primary transition-all">+ Inject New Role Node</button>
            </div>
         </div>

         {/* Permission Grid */}
         <div className="card p-10 space-y-10 min-h-[600px]">
            <div className="flex items-center justify-between">
               <div>
                  <h3 className="text-sm font-black italic uppercase text-text-primary tracking-widest">{activeRole?.name} Protocol</h3>
                  <p className="text-[9px] font-black text-text-muted uppercase tracking-widest mt-1 italic">Assigning Operational Capabilities</p>
               </div>
               <button onClick={handleSaveRole} className="btn-primary py-4 px-10 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20">Commit Changes</button>
            </div>

            {isLoading ? (
               <div className="h-64 flex items-center justify-center text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse">Syncing Permissions...</div>
            ) : (
               <div className="grid md:grid-cols-2 gap-4">
                  {AVAILABLE_PERMISSIONS.map((permission) => (
                    <label key={permission.value} className="flex items-center gap-4 p-5 rounded-2xl bg-foundation border border-border cursor-pointer hover:border-primary/50 transition-all group">
                       <input type="checkbox" checked={rolePermissions.includes(permission.value)} onChange={() => togglePermission(permission.value)} className="w-5 h-5 rounded-lg border-border text-primary bg-surface" />
                       <span className="text-[10px] font-black uppercase tracking-widest text-text-primary group-hover:text-primary transition-colors">{permission.label}</span>
                    </label>
                  ))}
               </div>
            )}

            {errorMessage && (
               <div className={`p-6 rounded-2xl border ${errorMessage.type === 'success' ? 'bg-success/5 border-success/20 text-success' : 'bg-error/5 border-error/20 text-error'}`}>
                  <p className="text-[9px] font-black uppercase tracking-widest flex items-center gap-3">
                     <span>{errorMessage.type === 'success' ? '✅' : '⚠️'}</span>
                     {errorMessage.text}
                  </p>
               </div>
            )}
         </div>
      </div>
    </div>
  );
}
