import { useEffect } from "react";
import toast from "react-hot-toast";
import { syncAndRenewOfflineLicenses } from "../utils/offlineLectureStore";
import { useAuth } from "../context/AuthContext";

export default function OfflineSyncManager() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    const runSync = async () => {
      try {
        const res = await syncAndRenewOfflineLicenses();
        if (res.removed?.length > 0) {
          toast.error(
            `Removed ${res.removed.length} offline lecture(s) because course access expired or was revoked.`
          );
        }
      } catch {
        // Silent fail when backend is temporarily unreachable
      }
    };

    runSync();
    window.addEventListener("online", runSync);
    return () => window.removeEventListener("online", runSync);
  }, [user]);

  return null;
}
