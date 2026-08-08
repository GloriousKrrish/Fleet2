import { useEffect, useRef } from "react";

/**
 * RAFVideo — performance video engine.
 * Uses requestAnimationFrame to read currentTime/duration each frame and
 * crossfade opacity exactly 0.55s before the stream terminates, looping seamlessly.
 */
interface RAFVideoProps {
  src: string;
  poster?: string;
  className?: string;
  fadeWindow?: number; // seconds before end to begin fade (default 0.55)
}

export function RAFVideo({ src, poster, className, fadeWindow = 0.55 }: RAFVideoProps) {
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const activeRef = useRef<"a" | "b">("a");
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const a = videoARef.current;
    const b = videoBRef.current;
    if (!a || !b) return;

    a.style.opacity = "1";
    b.style.opacity = "0";
    a.play().catch(() => {});

    const tick = () => {
      const active = activeRef.current === "a" ? a : b;
      const standby = activeRef.current === "a" ? b : a;
      const dur = active.duration;
      const cur = active.currentTime;

      if (Number.isFinite(dur) && dur > 0) {
        const remaining = dur - cur;
        if (remaining <= fadeWindow && standby.paused) {
          standby.currentTime = 0;
          standby.play().catch(() => {});
        }
        if (remaining <= fadeWindow) {
          const t = Math.max(0, Math.min(1, 1 - remaining / fadeWindow));
          active.style.opacity = String(1 - t);
          standby.style.opacity = String(t);
          if (remaining <= 0.02) {
            activeRef.current = activeRef.current === "a" ? "b" : "a";
            active.pause();
            active.currentTime = 0;
            active.style.opacity = "0";
            standby.style.opacity = "1";
          }
        } else {
          active.style.opacity = "1";
          standby.style.opacity = "0";
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [fadeWindow, src]);

  const base =
    "absolute inset-0 h-full w-full object-cover will-change-[opacity] [transition:none]";

  return (
    <div className={"relative overflow-hidden " + (className ?? "")}>
      <video
        ref={videoARef}
        src={src}
        poster={poster}
        muted
        playsInline
        preload="auto"
        className={base}
      />
      <video ref={videoBRef} src={src} muted playsInline preload="auto" className={base} />
    </div>
  );
}
