import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LoginLink, portalWidth } from "@/components/layout/PortalLayout";
import { PortalVideo } from "./PortalVideo";
import { usePortalMotion, useRotation } from "./usePortalMotion";

import { Capabilities, Notifications } from "./PortalPreviews";

const phrases = [
  "built for hospital networks",
  "across every department",
  "from indent to disposal",
  "with asset importing capabilities",
  "ready for quality audits",
];

const stages = [
  [
    "Request & approval",
    "A department user submits an indent with the quantity, estimated cost and justification. The department head reviews it first. The hospital administrator then handles principal approval.",
  ],
  [
    "Purchase order & payments",
    "The Purchase Department uploads the purchase order against the approved indent. Accounts records each payment milestone against that order.",
  ],
  [
    "Asset registration",
    "Biomedical engineering staff or engineers register the equipment, assign a department and location, and print the QR label. Engineers can verify the registration.",
  ],
  [
    "Maintenance & spares",
    "Active assets receive a preventive maintenance schedule. The team logs checks, records calibration and raises tickets for faults. Issuing a spare to a ticket updates stock.",
  ],
  [
    "Reports & transfers",
    "Authorized staff can review utilization and downtime reports. For moves within a hospital, the sending and receiving department heads acknowledge handover and receipt. The asset code stays the same.",
  ],
  [
    "Decommissioning & disposal",
    "A biomedical engineer submits the reason for decommissioning. After an administrator approves condemnation, the team can record the disposal date, method and scrap value.",
  ],
];

function Workflow() {
  const [active, setActive] = useState<number | null>(0);
  const ward = active === 2 || active === 3 || active === 4;
  const { reduced, paused, setPaused } = usePortalMotion();
  return (
    <section id="workflow" className="portal-workflow relative">
      <div className={`${portalWidth} grid gap-8 py-16 md:grid-cols-[2fr_3fr] lg:gap-20 lg:py-24`}>
        <div>
          <h2 className="portal-heading">Workflow</h2>
          <p className="mt-4 max-w-sm text-lg leading-relaxed text-stone-600">
            Follow a piece of equipment from the first indent through maintenance, transfer and disposal.
          </p>
          <div className="workflow-frame">
            <PortalVideo clip="lobby" paused={paused || ward} reduced={reduced} />
            <div
              className="absolute inset-0 -z-10 motion-safe:transition-opacity motion-safe:duration-500"
              style={{ opacity: ward ? 1 : 0 }}
            >
              <PortalVideo clip="ward" paused={paused || !ward} reduced={reduced} />
            </div>
            {!reduced && (
              <button type="button" className="portal-motion" onClick={() => setPaused(!paused)}>
                {paused ? "Play video" : "Pause video"}
              </button>
            )}
          </div>
        </div>
        <div className="divide-y divide-stone-300 border-y border-stone-300">
          {stages.map(([title, detail], index) => {
            const open = active === index;
            return (
              <div key={title}>
                <h3>
                  <button
                    className="flex w-full items-center justify-between gap-4 py-4 text-left font-semibold tracking-tight hover:text-clinical-800 aria-expanded:text-clinical-800 lg:text-xl"
                    type="button"
                    aria-expanded={open}
                    aria-controls={`step-${index}`}
                    onClick={() => setActive(open ? null : index)}
                  >
                    {title}
                    <span aria-hidden className="text-2xl leading-none font-normal">
                      +
                    </span>
                  </button>
                </h3>
                <div id={`step-${index}`} className="fold" aria-hidden={!open}>
                  <div>
                    <p className="pb-5 leading-relaxed text-stone-600">{detail}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Hero() {
  const { reduced, paused, setPaused } = usePortalMotion();
  const [current] = useRotation(phrases.length, 4400, reduced || paused);
  return (
    <section className="portal-hero relative isolate flex items-center">
      <PortalVideo clip="ward" paused={paused} reduced={reduced} />
      <div className={portalWidth}>
        <h1 className="font-semibold tracking-[-.055em]">
          <span className="hero-title">Biomedical Asset Maintenance &amp; Management System</span>
          <span className="sr-only"> built for hospital networks</span>
          <span className="portal-phrases" aria-hidden="true">
            {phrases.map((phrase, i) => (
              <span key={phrase} data-visible={i === (reduced ? 0 : current)}>
                {phrase}
              </span>
            ))}
          </span>
        </h1>
        <p className="mt-6 max-w-xl leading-relaxed text-stone-700 md:w-3/5 lg:text-lg">
          Manage medical equipment from indent and procurement through commissioning, calibration, and final
          disposal. Onboard legacy stock with bulk importing, schedule preventive maintenance, monitor
          upcoming checks, and coordinate repairs across every department.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <LoginLink large />
          <Link
            to="#capabilities"
            className="rounded-full border border-clinical-900/25 bg-white/45 px-5 py-3.5 text-sm font-semibold text-clinical-900 backdrop-blur-md hover:bg-white/90"
          >
            Explore capabilities
          </Link>
        </div>
      </div>
      {!reduced && (
        <button type="button" className="portal-motion" onClick={() => setPaused(!paused)}>
          {paused ? "Resume motion" : "Pause motion"}
        </button>
      )}
    </section>
  );
}

export function Landing() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("portal-enter");
          observer.unobserve(entry.target);
        }
      }),
    );
    document.querySelectorAll("main > section[id]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <Hero />
      <Capabilities />
      <Workflow />
      <Notifications />
    </>
  );
}
