import { useEffect, useRef, useState } from "react";

// Source and license details for both clips are in public/media/credits.txt.
export function PortalVideo({
  clip,
  paused,
  reduced,
}: {
  clip: "ward" | "lobby";
  paused: boolean;
  reduced: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const poster = `/media/${clip}.jpg`;

  useEffect(() => {
    const video = ref.current;
    if (!video || paused || !window.IntersectionObserver) return;
    let visible = false;
    const sync = () => {
      if (visible && !document.hidden) {
        if (!video.src) video.src = `/media/${clip}.mp4`;
        void video.play().catch((error) => {
          if (error.name !== "AbortError") setFailed(true);
        });
      } else video.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    document.addEventListener("visibilitychange", sync);
    observer.observe(video);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      observer.disconnect();
      video.pause();
    };
  }, [clip, paused, reduced, failed]);

  return (
    <div aria-hidden="true" className="portal-film">
      {failed || reduced ? (
        <img src={poster} alt="" />
      ) : (
        <video
          ref={ref}
          loop
          muted
          playsInline
          preload="metadata"
          poster={poster}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
