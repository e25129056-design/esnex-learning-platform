import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Edit2, Trash2, UserCheck } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../api/axios";
import ImageInput from "../../components/ImageInput";
import { resolveMediaUrl } from "../../utils/subjectAssets";

const DEFAULT_LECTURER = {
  name: "",
  photoUrl: "",
  bio: "",
  qualification: "",
  specialization: "",
  socialLinks: { linkedin: "", twitter: "", website: "" },
  cvUrl: "",
  permissions: {
    uploadCourse: true,
    editOwnCourse: true,
    viewStudents: false,
    createQuizzes: false,
    gradeTheory: false,
    messageStudents: false,
  },
  status: "active",
};

export default function AdminLecturers() {
  const [lecturers, setLecturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState(DEFAULT_LECTURER);
  const [photoFile, setPhotoFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { searchTerm = "" } = useOutletContext() || {};

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await API.get("/lecturers");
        if (res.data?.lecturers) setLecturers(res.data.lecturers);
      } catch (err) {
        console.warn("Failed to load lecturers:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filteredLecturers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return lecturers;
    return lecturers.filter(
      (lecturer) =>
        lecturer.name?.toLowerCase().includes(query) ||
        lecturer.specialization?.toLowerCase().includes(query) ||
        lecturer.qualification?.toLowerCase().includes(query)
    );
  }, [lecturers, searchTerm]);

  const handleEdit = (lecturer) => {
    setEditingId(lecturer._id);
    setFormState({
      name: lecturer.name || "",
      photoUrl: lecturer.photoUrl || "",
      bio: lecturer.bio || "",
      qualification: lecturer.qualification || "",
      specialization: lecturer.specialization || "",
      socialLinks: lecturer.socialLinks || { linkedin: "", twitter: "", website: "" },
      cvUrl: lecturer.cvUrl || "",
      permissions: lecturer.permissions || DEFAULT_LECTURER.permissions,
      status: lecturer.status || "active",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const confirmRemove = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      const res = await API.delete(`/lecturers/${deleteTarget._id}`);
      if (res.data?.success) {
        setLecturers((current) => current.filter((item) => item._id !== deleteTarget._id));
      }
      toast.success("Lecturer removed");
      setDeleteTarget(null);
    } catch (err) {
      console.error("Unable to remove lecturer", err);
      toast.error(err.response?.data?.message || "Unable to remove lecturer");
    } finally {
      setDeleting(false);
    }
  };

  const saveLecturer = async (event) => {
    event.preventDefault();

    const payload = new FormData();
    payload.append("lecturerData", JSON.stringify(formState));
    if (photoFile) {
      payload.append("photo", photoFile);
    }

    try {
      setSaving(true);
      if (editingId) {
        const res = await API.put(`/lecturers/${editingId}`, payload);
        if (res.data?.success) {
          setLecturers((current) =>
            current.map((item) => (item._id === editingId ? res.data.lecturer : item))
          );
        }
        toast.success("Lecturer profile updated");
      } else {
        const res = await API.post(`/lecturers`, payload);
        if (res.data?.success) {
          setLecturers((current) => [res.data.lecturer, ...current]);
        }
        toast.success("Lecturer added successfully");
      }
      setEditingId(null);
      setFormState(DEFAULT_LECTURER);
      setPhotoFile(null);
    } catch (err) {
      console.error("Unable to save lecturer", err);
      toast.error(err.response?.data?.message || "Unable to save lecturer profile");
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = (key) => {
    setFormState((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        [key]: !current.permissions[key],
      },
    }));
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Add / Edit Lecturer Form */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] dark:bg-[#08B7B0]/20 dark:text-[#08B7B0] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#082B59] dark:text-white">
                {editingId ? "Edit Lecturer Profile" : "Add New Lecturer"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage instructors and teaching permissions
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setFormState(DEFAULT_LECTURER);
                setPhotoFile(null);
              }}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={saveLecturer} className="space-y-6">
          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Full Name
              </label>
              <input
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                placeholder="e.g. Dr. Lamin Touray"
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Qualification
              </label>
              <input
                value={formState.qualification}
                onChange={(e) => setFormState({ ...formState, qualification: e.target.value })}
                placeholder="e.g. MSc Mathematics"
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Specialization
              </label>
              <input
                value={formState.specialization}
                onChange={(e) => setFormState({ ...formState, specialization: e.target.value })}
                placeholder="e.g. Pure Mathematics"
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Instructor Bio
            </label>
            <textarea
              value={formState.bio}
              onChange={(e) => setFormState({ ...formState, bio: e.target.value })}
              rows={3}
              placeholder="Brief academic background and teaching experience..."
              className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
            />
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <ImageInput
              label="Profile Photo"
              value={formState.photoUrl}
              onChange={(val) => setFormState({ ...formState, photoUrl: val })}
              onFileChange={(file) => setPhotoFile(file)}
              placeholder="Photo URL"
            />
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                CV / Profile URL
              </label>
              <input
                value={formState.cvUrl}
                onChange={(e) => setFormState({ ...formState, cvUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#08B7B0]"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Instructor Permissions
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {Object.keys(formState.permissions).map((key) => (
                <label
                  key={key}
                  className="flex items-center gap-3 p-3.5 rounded-xl bg-[#F4F7FB] dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-[#08B7B0]"
                >
                  <input
                    type="checkbox"
                    checked={formState.permissions[key]}
                    onChange={() => togglePermission(key)}
                    className="w-4 h-4 rounded accent-[#082B59]"
                  />
                  <span className="text-xs font-semibold capitalize text-slate-700 dark:text-slate-200">
                    {key.replace(/([A-Z])/g, " $1")}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="w-full sm:w-56 space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Status
              </label>
              <select
                value={formState.status}
                onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-xl bg-[#082B59] hover:bg-[#0E3D7A] text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              {saving ? "Saving..." : editingId ? "Save Changes" : "Add Lecturer"}
            </button>
          </div>
        </form>
      </div>

      {/* Lecturers List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F4F7FB] dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-6 py-4">Lecturer</th>
                <th className="px-6 py-4">Specialization</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                    Loading lecturers...
                  </td>
                </tr>
              ) : filteredLecturers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                    No lecturers found.
                  </td>
                </tr>
              ) : (
                filteredLecturers.map((lecturer) => (
                  <tr
                    key={lecturer._id}
                    className="hover:bg-[#F4F7FB]/60 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#082B59]/10 text-[#082B59] overflow-hidden flex items-center justify-center shrink-0">
                          {lecturer.photoUrl ? (
                            <img
                              src={resolveMediaUrl(lecturer.photoUrl)}
                              alt={lecturer.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-bold">
                              {lecturer.name?.charAt(0)?.toUpperCase() || "L"}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {lecturer.name}
                          </p>
                          <p className="text-xs text-slate-500">{lecturer.qualification}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-700 dark:text-slate-300 font-medium">
                      {lecturer.specialization}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-semibold capitalize border ${
                          lecturer.status === "active"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                            : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                        }`}
                      >
                        {lecturer.status || "active"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(lecturer)}
                          className="p-2 rounded-lg bg-[#F4F7FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#08B7B0] hover:text-[#08B7B0]"
                          title="Edit lecturer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lecturer)}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white"
                          title="Delete lecturer"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Remove Lecturer?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Remove <span className="font-bold">{deleteTarget.name}</span> from the faculty directory?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRemove}
                disabled={deleting}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {deleting ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
