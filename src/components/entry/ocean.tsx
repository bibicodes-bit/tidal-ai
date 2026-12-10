"use client";
import { useCallback, useState } from "react";
import { cn } from "@/components/ui/cn";
import { OceanCanvas } from "./ocean-gl";

/**
 * Sign-in ocean: a CSS gradient that matches the shader's sky, horizon and sea
 * (shown instantly, and the fallback without WebGL), under the GPU-rendered
 * animated ocean that fades in once its first frame is drawn.
 */
const PATH =
  "M0 100 C240 40 480 40 720 100 S1200 160 1440 100 S1920 40 2160 100 S2640 160 2880 100 V200 H0 Z";

/** Gentle CSS waves, only used when WebGL isn't available. */
function FallbackWaves() {
  return (
    <>
      {[
        { fill: "var(--t-wave-1)", h: "40%", d: 28, r: false },
        { fill: "var(--t-wave-2)", h: "30%", d: 19, r: true },
        { fill: "var(--t-wave-3)", h: "20%", d: 12, r: false },
      ].map((l, i) => (
        <div
          key={i}
          className="absolute inset-x-0 bottom-0"
          style={{ height: l.h }}
        >
          <svg
            viewBox="0 0 2880 200"
            preserveAspectRatio="none"
            className="tidal-drift h-full"
            style={{
              width: "200%",
              animationDuration: `${l.d}s`,
              animationDirection: l.r ? "reverse" : "normal",
            }}
          >
            <path d={PATH} fill={l.fill} />
          </svg>
        </div>
      ))}
    </>
  );
}

export function OceanBackdrop({ className }: { className?: string }) {
  const [webgl, setWebgl] = useState(true);
  const unavailable = useCallback(() => setWebgl(false), []);
  return (
    <div
      aria-hidden
      className={cn(
        "tidal-ocean pointer-events-none fixed inset-0 overflow-hidden",
        className,
      )}
    >
      {webgl ? <OceanCanvas onUnavailable={unavailable} /> : <FallbackWaves />}
    </div>
  );
}
