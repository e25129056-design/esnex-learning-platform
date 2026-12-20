import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[80] flex items-center gap-2 rounded-xl bg-[#082B59] border border-[#08B7B0]/50 px-3.5 py-2 text-xs font-semibold text-white shadow-xl"
    >
      <WifiOff className="w-4 h-4 text-[#F5B82E] shrink-0" />
      <span>Offline mode — saved lectures remain available</span>
    </div>
  );
}
