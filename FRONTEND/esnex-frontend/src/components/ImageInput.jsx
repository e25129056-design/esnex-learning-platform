import { useState, useEffect } from "react";
import { Upload, Link as LinkIcon, X } from "lucide-react";
import { resolveMediaUrl } from "../utils/subjectAssets";

export default function ImageInput({ label, value, onChange, onFileChange, placeholder = "Image URL" }) {
  const [mode, setMode] = useState(value && String(value).startsWith("http") ? "url" : "upload");
  const [preview, setPreview] = useState(value ? resolveMediaUrl(value, "") : "");
  const [hasLocalFile, setHasLocalFile] = useState(false);

  useEffect(() => {
    if (!hasLocalFile) {
      setPreview(value ? resolveMediaUrl(value, "") : "");
    }
    if (value && /^https?:\/\//i.test(String(value))) {
      setMode("url");
    }
  }, [value, hasLocalFile]);

  const handleUrlChange = (e) => {
    const url = e.target.value;
    setHasLocalFile(false);
    setPreview(url ? resolveMediaUrl(url, "") : "");
    onChange(url);
    if (onFileChange) onFileChange(null);
  };

  const handleLocalFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setHasLocalFile(true);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
      };
      reader.readAsDataURL(file);
      if (onFileChange) onFileChange(file);
    }
  };

  const clear = () => {
    setHasLocalFile(false);
    setPreview("");
    onChange("");
    if (onFileChange) onFileChange(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-text-muted uppercase tracking-wider">{label}</label>
        <div className="flex bg-surface/50 p-1 rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${
              mode === "upload" ? "bg-primary text-white shadow-lg" : "text-text-secondary hover:bg-white/5"
            }`}
          >
            <Upload size={12} className="inline mr-1" /> Upload
          </button>
          <button
            type="button"
            onClick={() => setMode("url")}
            className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${
              mode === "url" ? "bg-primary text-white shadow-lg" : "text-text-secondary hover:bg-white/5"
            }`}
          >
            <LinkIcon size={12} className="inline mr-1" /> URL
          </button>
        </div>
      </div>

      <div className="relative group">
        {mode === "url" ? (
          <div className="relative">
            <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted opacity-50" size={16} />
            <input
              type="url"
              value={typeof value === 'string' ? value : ''}
              onChange={handleUrlChange}
              placeholder={placeholder}
              className="w-full pl-12 pr-4 py-3 bg-foundation/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm font-medium"
            />
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <label className="flex-1 cursor-pointer">
              <div className="w-full px-4 py-3 bg-foundation/30 border border-dashed border-border rounded-xl hover:border-primary/50 transition-colors flex items-center justify-center gap-3">
                <Upload size={16} className="text-text-muted" />
                <span className="text-sm text-text-secondary font-medium">Choose file...</span>
              </div>
              <input type="file" accept="image/*" onChange={handleLocalFileChange} className="hidden" />
            </label>
          </div>
        )}

        {preview && (
          <div className="mt-4 relative inline-block group/preview">
            <img
              src={preview}
              alt="Preview"
              className="h-24 w-40 object-cover rounded-xl border border-border shadow-md"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://via.placeholder.com/160x100?text=Invalid+URL";
              }}
            />
            <button
              type="button"
              onClick={clear}
              className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover/preview:opacity-100 transition-opacity shadow-lg"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
