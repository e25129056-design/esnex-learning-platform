import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import API from "../../api/axios";
import { useWindowSize, inputStyle, buttonStyle, tableHeader, tableCell } from "./adminUtils";

const ROLE_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "lecturer", label: "Lecturer" },
  { value: "admin", label: "Admin" },
];

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "", role: "student" });
  const [roleFilter, setRoleFilter] = useState("");
  const [message, setMessage] = useState(null);
  const { searchTerm = "" } = useOutletContext() || {};

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await API.get("/auth/users");
      setUsers(res.data.users || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const [deletingUserId, setDeletingUserId] = useState(null);

  const deleteUser = async (userId) => {
    if (!window.confirm("Are you sure you want to delete this user account?")) return;
    setDeletingUserId(userId);
    setMessage(null);

    try {
      const res = await API.delete(`/auth/users/${userId}`);
      setMessage({ type: "success", text: res.data.message || "User deleted successfully." });
      await fetchUsers();
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.message || "Failed to delete user." });
    } finally {
      setDeletingUserId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let filtered = users;

    if (query) {
      filtered = filtered.filter((user) =>
        user.name?.toLowerCase().includes(query) ||
        user.email?.toLowerCase().includes(query) ||
        user._id?.toString().includes(query) ||
        (user.roleString || user.role || "student").toString().toLowerCase().includes(query)
      );
    }

    if (roleFilter) {
      filtered = filtered.filter((user) =>
        (user.roleString || user.role || "student").toString().toLowerCase() === roleFilter.toLowerCase()
      );
    }

    return filtered;
  }, [searchTerm, users, roleFilter]);

  const createUser = async (e) => {
    e.preventDefault();
    try {
      await API.post("/auth/register", userForm);
      setUserForm({ name: "", email: "", password: "", role: "student" });
      setMessage({ type: "success", text: "User account created successfully." });
      await fetchUsers();
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.message || "Unable to create user." });
    }
  };

  return (
    <div className="space-y-12">
      <div className="grid lg:grid-cols-3 gap-12">
        {/* Create User Form */}
        <div className="lg:col-span-1">
          <div className="card p-10 space-y-8 sticky top-32">
            <div>
              <h2 className="text-2xl font-black tracking-tightest italic uppercase text-text-primary">Initialize User</h2>
              <p className="text-xs text-text-muted italic mt-1 uppercase tracking-widest">Create new platform credentials</p>
            </div>

            <form onSubmit={createUser} className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Full Name</label>
                  <input 
                    placeholder="Sainey Badjie" 
                    value={userForm.name} 
                    onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} 
                    required 
                    className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-xs uppercase tracking-widest"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Email Address</label>
                  <input 
                    placeholder="operator@esnex.com" 
                    type="email" 
                    value={userForm.email} 
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} 
                    required 
                    className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Access Key</label>
                  <input 
                    placeholder="••••••••" 
                    type="password" 
                    value={userForm.password} 
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} 
                    required 
                    className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">System Role</label>
                  <select 
                    value={userForm.role} 
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} 
                    className="w-full px-6 py-4 bg-foundation border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all font-black text-xs uppercase tracking-widest cursor-pointer"
                  >
                    {ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button type="submit" className="w-full btn-primary py-5 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20">
                Register Identity
              </button>
            </form>

            {message && (
              <div className={`p-6 rounded-xl border animate-in fade-in slide-in-from-top-4 ${message.type === "success" ? "bg-success/5 border-success/20 text-success" : "bg-error/5 border-error/20 text-error"}`}>
                <p className="text-[10px] font-black uppercase tracking-widest italic">{message.text}</p>
              </div>
            )}
          </div>
        </div>

        {/* User List */}
        <div className="lg:col-span-2 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-foundation border border-border rounded-xl">
                <span className="text-xl">👥</span>
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tightest italic uppercase text-text-primary">Identity Database</h2>
                <p className="text-xs text-text-muted italic mt-1 uppercase tracking-widest">{filteredUsers.length} active records found</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <select 
                value={roleFilter} 
                onChange={(e) => setRoleFilter(e.target.value)} 
                className="px-6 py-3 bg-foundation border border-border rounded-xl focus:border-primary outline-none transition-all font-black text-[10px] uppercase tracking-widest cursor-pointer"
              >
                <option value="">All Identities</option>
                {ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-foundation/50 border-b border-border">
                    <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-text-muted italic">Subject</th>
                    <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-text-muted italic">Access Level</th>
                    <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-text-muted italic">Status</th>
                    <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-text-muted italic">Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="px-8 py-12 text-center">
                        <div className="flex flex-col items-center gap-3 text-text-muted animate-pulse">
                          <span className="text-2xl">⏳</span>
                          <span className="text-[10px] font-black uppercase tracking-widest">Querying database...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-8 py-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted italic">
                        No subject records matching criteria
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <tr key={user._id} className="hover:bg-foundation/30 transition-colors group">
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xs">
                              {user.name.charAt(0)}
                            </div>
                            <div>
                              <p className="text-sm font-black text-text-primary italic uppercase tracking-tightest group-hover:text-primary transition-colors">{user.name}</p>
                              <p className="text-[10px] text-text-muted font-bold tracking-widest uppercase">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <span className="text-[9px] font-black uppercase tracking-widest px-3 py-1 bg-surface border border-border rounded-lg text-text-muted">
                            {user.roleString || (typeof user.role === 'string' ? user.role : 'Student')}
                          </span>
                        </td>
                        <td className="px-8 py-6">
                          <div className="space-y-1">
                            <p className="text-[9px] font-black text-text-muted uppercase tracking-widest italic">{user.enrolledCourses || 0} Modules</p>
                            <p className="text-[9px] font-black text-text-muted uppercase tracking-widest italic">{user.completedAssessments || 0} Cycles</p>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-2">
                             <button
                               onClick={() => window.location.hash = `/admin/enroll?userId=${user._id}`}
                               className="flex items-center gap-2 px-4 py-2 rounded-lg text-primary bg-primary/5 border border-primary/10 hover:bg-primary hover:text-white transition-all text-[9px] font-black uppercase tracking-widest"
                               title="Manual Enrollment"
                             >
                               <span>🎓</span>
                               <span className="hidden sm:inline">Enroll</span>
                             </button>
                             <button
                               onClick={() => deleteUser(user._id)}
                               disabled={deletingUserId === user._id}
                               className="flex items-center gap-2 px-4 py-2 rounded-lg text-error bg-error/5 border border-error/10 hover:bg-error hover:text-white transition-all text-[9px] font-black uppercase tracking-widest disabled:opacity-50"
                             >
                               <span>🗑️</span>
                               <span>{deletingUserId === user._id ? "Purging..." : "Purge"}</span>
                             </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
