import { useEffect, useRef, useState } from "react";

// Local media notes are in public/media/credits.txt.
export function PortalVideo({
  clip,
  reduced,
}: {
  clip: "ward" | "lobby";
  reduced: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const poster = `/media/${clip}.jpg`;

  useEffect(() => {
    const video = ref.current;
    if (!video || !window.IntersectionObserver) return;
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
  }, [clip, reduced, failed]);

  return (
    <div aria-hidden="true" className="portal-film" style={{ backgroundImage: `url(${poster})` }}>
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
          onPlaying={(event) => event.currentTarget.classList.add("is-playing")}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
