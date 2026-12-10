import { cn } from "@/components/ui/cn";

/**
 * Animated ocean backdrop for the sign-in experience. Colours come from theme
 * tokens (--t-ocean-*, --t-wave-*), so it follows light and dark mode.
 *
 * Each wave is an SVG twice the viewport width whose shape repeats every
 * 1440 units; drifting it by -50% moves exactly one period, so the loop is
 * seamless. Layers drift at different speeds (and one in reverse) and gently
 * swell up and down. Motion stops under prefers-reduced-motion.
 */
const PATH =
  "M0 100 C240 40 480 40 720 100 S1200 160 1440 100 S1920 40 2160 100 S2640 160 2880 100 V200 H0 Z";
const CREST =
  "M0 100 C240 40 480 40 720 100 S1200 160 1440 100 S1920 40 2160 100 S2640 160 2880 100";

const LAYERS = [
  {
    fill: "var(--t-wave-1)",
    height: "44%",
    drift: 28,
    delay: "-6s",
    swell: "0s",
    reverse: false,
    crest: false,
  },
  {
    fill: "var(--t-wave-2)",
    height: "34%",
    drift: 19,
    delay: "-13s",
    swell: "-2.3s",
    reverse: true,
    crest: false,
  },
  {
    fill: "var(--t-wave-3)",
    height: "24%",
    drift: 12,
    delay: "-4s",
    swell: "-4.6s",
    reverse: false,
    crest: true,
  },
];

/** Fixed positions (no randomness, so server and client render identically). */
const MOTES = [
  { left: "7%", bottom: "20%", size: 3, dur: 13, delay: "-1s" },
  { left: "16%", bottom: "12%", size: 2, dur: 17, delay: "-9s" },
  { left: "27%", bottom: "24%", size: 4, dur: 15, delay: "-5s" },
  { left: "39%", bottom: "16%", size: 2, dur: 19, delay: "-12s" },
  { left: "51%", bottom: "22%", size: 3, dur: 14, delay: "-3s" },
  { left: "62%", bottom: "14%", size: 2, dur: 18, delay: "-7s" },
  { left: "73%", bottom: "26%", size: 4, dur: 16, delay: "-11s" },
  { left: "84%", bottom: "18%", size: 2, dur: 12, delay: "-2s" },
  { left: "93%", bottom: "23%", size: 3, dur: 20, delay: "-15s" },
];

export function OceanBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "tidal-ocean pointer-events-none fixed inset-0 overflow-hidden",
        className,
      )}
    >
      {MOTES.map((m, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-[var(--t-wave-crest)]"
          style={{
            left: m.left,
            bottom: m.bottom,
            width: m.size,
            height: m.size,
            animation: `tidal-float ${m.dur}s ease-in ${m.delay} infinite`,
          }}
        />
      ))}
      {LAYERS.map((l, i) => (
        <div
          key={i}
          className="tidal-swell absolute inset-x-0 bottom-0"
          style={{ height: l.height, animationDelay: l.swell }}
        >
          <svg
            viewBox="0 0 2880 200"
            preserveAspectRatio="none"
            className="tidal-drift h-full"
            style={{
              width: "200%",
              animationDuration: `${l.drift}s`,
              animationDelay: l.delay,
              animationDirection: l.reverse ? "reverse" : "normal",
            }}
          >
            <path d={PATH} fill={l.fill} />
            {l.crest ? (
              <path
                d={CREST}
                fill="none"
                stroke="var(--t-wave-crest)"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
                opacity={0.55}
              />
            ) : null}
          </svg>
        </div>
      ))}
    </div>
  );
}
