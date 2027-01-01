import { BrandLogo } from "@/components/ui/BrandLogo";
import { usePortalMotion, useRotation } from "./usePortalMotion";

const slides = [
  {
    image: "/images/slide-pm.jpg",
    title: "Preventive maintenance & calibration",
    detail: "Plan equipment checks by risk level and keep calibration certificates with each asset.",
  },
  {
    image: "/images/slide-registry.jpg",
    title: "Asset registry & QR labels",
    detail: "Check a device’s location, warranty and permanent asset code before printing its label.",
  },
  {
    image: "/images/slide-spares.jpg",
    title: "Service calls & spare parts",
    detail: "Follow a repair from the first report to resolution and track parts issued to the ticket.",
  },
];

export function LoginShowcase() {
  const { reduced, paused, setPaused } = usePortalMotion();
  const [current, select] = useRotation(slides.length, 6500, reduced || paused);
  const slide = slides[current];

  function move(step: number) {
    select((current + step + slides.length) % slides.length);
    setPaused(true);
  }
  return (
    <aside
      className="login-showcase"
      tabIndex={0}
      aria-label="BMAMMS features. Use left and right arrow keys to change slides."
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const step = e.clientX < box.left + box.width / 2 ? -1 : 1;
        e.currentTarget.style.setProperty("--direction", String(step));
        move(step);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const step = e.key === "ArrowLeft" ? -1 : 1;
          e.currentTarget.style.setProperty("--direction", String(step));
          move(step);
        }
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        {slides.map(({ image }, i) => (
          <img
            key={image}
            className="absolute inset-0 size-full object-cover"
            data-active={i === current}
            src={image}
            alt=""
          />
        ))}
      </div>
      <BrandLogo tone="light" />
      <div className="login-intro">
        <p className="text-[clamp(1.75rem,2.8vw,2.5rem)] leading-tight font-semibold tracking-tight">
          Biomedical Asset &amp; Maintenance Management System
        </p>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/85">
          Coordinate equipment, maintenance and service calls across your hospital network.
        </p>
      </div>
      <div className="w-full">
        <div className="login-caption rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-lg">
          <div className="portal-enter" key={slide.title}>
            <p className="text-sm font-semibold">{slide.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-white/85">{slide.detail}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1">
          {slides.map(({ title }, i) => (
            <button
              key={title}
              type="button"
              aria-label={`Show ${title}`}
              aria-pressed={current === i}
              onClick={(e) => {
                e.stopPropagation();
                select(i);
                setPaused(true);
              }}
              className="group grid size-7 place-items-center rounded-full hover:bg-white/15"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white/60 group-aria-pressed:w-5 group-aria-pressed:bg-white motion-safe:transition-[width]" />
            </button>
          ))}
          {!reduced && (
            <button
              type="button"
              className="ml-auto rounded-full px-3 py-1.5 text-xs hover:bg-white/15"
              onClick={(e) => {
                e.stopPropagation();
                setPaused(!paused);
              }}
            >
              {paused ? "Play slides" : "Pause slides"}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
