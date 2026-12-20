import { useEffect, useState } from "react";

const POSITIONS = [
  "top-4 left-4",
  "top-4 right-4",
  "bottom-14 right-4",
  "bottom-14 left-4",
  "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
];

export default function OfflineWatermark({ label = "ESNEX Protected Offline Playback" }) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % POSITIONS.length);
    }, 12000);
    return () => clearInterval(timer);
  }, []);

  const dateStamp = new Date().toISOString().slice(0, 10);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-10"
    >
      <div
        className={`absolute transition-all duration-1000 px-2.5 py-1 rounded bg-slate-950/35 text-white/60 text-[10px] sm:text-xs font-mono tracking-wide whitespace-nowrap ${POSITIONS[idx]}`}
      >
        {label} · {dateStamp}
      </div>
    </div>
  );
}
