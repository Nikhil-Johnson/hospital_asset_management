import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { portalWidth } from "@/components/layout/PortalLayout";
import { usePortalMotion } from "./usePortalMotion";
import "./previews.css";

function Stats({ values }: { values: Record<string, string | number> }) {
  return (
    <dl className="preview-stats">
      {Object.entries(values).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Choices({ items, value, change }: { items: string[]; value: string; change: (v: string) => void }) {
  return (
    <div className="choices">
      {items.map((item) => (
        <button key={item} aria-pressed={item === value} onClick={() => change(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}

function Dot({ label }: { label: string }) {
  return (
    <span
      className="sample-status"
      data-warn={["High", "Critical", "Overdue", "Unverified", "External service"].includes(label)}
    >
      {label}
    </span>
  );
}

const assets = [
  ["BME0028800", "Pacemaker - Dual Chamber", "Biomedical Engineering", "Low", "Active", "CCU", "PM-139"],
  ["ICU0041203", "Infusion Pump", "Intensive Care", "High", "Under maintenance", "ICU", "IP-835"],
  ["CAR0028804", "Patient Monitor", "Cardiology", "Medium", "Active", "CCU", "PT-420"],
  ["RAD0019201", "Ultrasound Scanner", "Radiology", "High", "Active", "Diagnostics", "US-602"],
];

function Registry() {
  const [query, search] = useState("");
  const [filters, filter] = useState(["", "", ""]);
  const [verified, verify] = useState([true, false, false, true]);
  const [detail, view] = useState<number | null>(null);
  const [bulk, showBulk] = useState(false);
  const rows = assets.filter(
    (row) =>
      row.join(" ").toLowerCase().includes(query.trim().toLowerCase()) &&
      filters.every((v, i) => !v || row[i + 2] === v),
  );
  if (bulk)
    return (
      <>
        <button onClick={() => showBulk(false)}>Back to register</button>
        <h4>Bulk import</h4>
        <p>
          Download the Excel template in Asset Registry. Fill in Catalog, Department Code, Serial Number, Risk
          Level, Installation Date, Purchase Cost, Vendor and Location. Upload an Excel or CSV file to
          validate rows before importing.
        </p>
        <h4>Sample validation</h4>
        <p>Infusion Pump · ICU · IP-835 · High</p>
        <Dot label="Valid" />
        <p>Infusion Pump · ICU · IP-835 · High</p>
        <p>Duplicate serial number IP-835. Correct the file before importing.</p>
      </>
    );
  if (detail !== null) {
    const [code, name, dept, , status, room, serial] = assets[detail];
    return (
      <>
        <button onClick={() => view(null)}>Back to register</button>
        <h4>{name}</h4>
        <div className="flex justify-between gap-4">
          <div>
            <code>{code}</code>
            <p>
              {dept} · {room}
            </p>
            <p>
              Serial <code>{serial}</code>
            </p>
            <p>Warranty through 30 Jun 2028</p>
            <Dot label={status} /> · <Dot label={verified[detail] ? "Verified" : "Unverified"} />
          </div>
          <QRCodeSVG size={94} value={"Sample asset " + code} title="Sample QR label" />
        </div>
        <button
          aria-pressed={verified[detail]}
          onClick={() => verify(verified.map((v, i) => (i === detail ? !v : v)))}
        >
          {verified[detail] ? "Undo verification" : "Verify asset"}
        </button>
      </>
    );
  }
  return (
    <>
      <Stats
        values={{
          Registered: assets.length,
          Active: assets.filter((a) => a[4] === "Active").length,
          Unverified: verified.filter((v) => !v).length,
          "High risk": assets.filter((a) => a[3] === "High").length,
        }}
      />
      <div className="choices">
        <input
          className="min-w-0 flex-1"
          aria-label="Search assets"
          placeholder="Search by code, equipment or serial"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button onClick={() => showBulk(true)}>Bulk import</button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {["Department", "Risk", "Status"].map((name, i) => (
          <select
            key={name}
            aria-label={name}
            value={filters[i]}
            onChange={(e) => filter(filters.map((v, j) => (i === j ? e.target.value : v)))}
          >
            <option value="">{name}</option>
            {[...new Set(assets.map((a) => a[i + 2]))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            {["Asset", "Department", "Risk", "Status", "Verified", "Actions"].map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const i = assets.indexOf(row);
            return (
              <tr key={row[0]}>
                <td>
                  <code>{row[0]}</code>
                  <br />
                  {row[1]}
                </td>
                <td>{row[2]}</td>
                <td>
                  <Dot label={row[3]} />
                </td>
                <td>
                  <Dot label={row[4]} />
                </td>
                <td>
                  <Dot label={verified[i] ? "Verified" : "Unverified"} />
                </td>
                <td>
                  <button onClick={() => view(i)}>View</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && <p>No matching assets.</p>}
    </>
  );
}

const buckets = ["Overdue", "Due in 7 days", "Upcoming", "Completed"];
function Maintenance() {
  const [tab, switchTab] = useState("PM Schedule");
  const [status, choose] = useState("All");
  const [done, complete] = useState<string[]>([]);
  const rows = assets.map((a, i) => ({
    name: a[1],
    status: done.includes(tab + i) ? buckets[3] : buckets[(i + (tab === "Calibration" ? 1 : 0)) % 4],
    id: tab + i,
  }));
  return (
    <>
      <Stats
        values={Object.fromEntries(buckets.map((b) => [b, rows.filter((r) => r.status === b).length]))}
      />
      <Choices
        items={["PM Schedule", "Calibration"]}
        value={tab}
        change={(v) => {
          switchTab(v);
          choose("All");
        }}
      />
      <Choices items={["All", ...buckets]} value={status} change={choose} />
      {rows
        .filter((r) => status === "All" || r.status === status)
        .map((r) => (
          <div className="sample-row" key={r.id}>
            <strong>{r.name}</strong>
            <Dot label={r.status} />
            {r.status !== "Completed" && (
              <button onClick={() => complete([...done, r.id])}>Complete check</button>
            )}
          </div>
        ))}
      {status !== "All" && !rows.some((r) => r.status === status) && <p>No checks in this group.</p>}
    </>
  );
}

const priorities = ["Critical", "High", "Normal"];
function Calls() {
  const [priority, choose] = useState("All");
  const [detail, view] = useState<number | null>(null);
  const [states, update] = useState(["Open", "External service", "Resolved", "Open"]);
  const count = (label: string) => states.filter((s) => s === label).length;
  function change(value: string) {
    update(states.map((s, i) => (i === detail ? value : s)));
  }
  const status = detail === null ? "" : states[detail];
  return (
    <>
      <Stats
        values={{
          Open: count("Open"),
          Critical: states.filter((s, i) => i % 3 === 0 && s !== "Resolved").length,
          "External service": count("External service"),
          Resolved: count("Resolved"),
        }}
      />
      {detail === null ? (
        <>
          <Choices items={["All", ...priorities]} value={priority} change={choose} />
          {assets.map(
            (a, i) =>
              (priority === "All" || priority === priorities[i % 3]) && (
                <button key={a[0]} className="sample-row w-full text-left" onClick={() => view(i)}>
                  <strong>{a[1]}</strong>
                  <Dot label={priorities[i % 3]} />
                  <Dot label={states[i]} />
                </button>
              ),
          )}
        </>
      ) : (
        <>
          <button onClick={() => view(null)}>Back to calls</button>
          <h4>{assets[detail][1]}</h4>
          <p>
            Ticket · <Dot label={status} />
          </p>
          <p>
            Asset ·{" "}
            <Dot
              label={
                status === "External service"
                  ? status
                  : status === "Resolved"
                    ? "Active"
                    : "Under maintenance"
              }
            />
          </p>
          {status !== "Resolved" && (
            <div className="choices">
              <button disabled={status !== "Open"} onClick={() => change("Assigned")}>
                Assign
              </button>
              <button
                aria-pressed={status === "External service"}
                onClick={() => change(status === "External service" ? "Assigned" : "External service")}
              >
                Outward gate pass
              </button>
              <button onClick={() => change("Resolved")}>Mark resolved</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

const money = (n: number) => "₹" + n.toLocaleString("en-IN");
function Procurement() {
  const [tab, choose] = useState("Indents");
  const [level, approve] = useState(0);
  const [paid, pay] = useState([false, false, false]);
  const amounts = [50000, 150000, 50000];
  const sum = amounts.reduce((total, n, i) => total + (paid[i] ? n : 0), 0);
  return (
    <>
      <Choices items={["Indents", "Purchase Orders", "Payments"]} value={tab} change={choose} />
      {tab === "Indents" ? (
        <>
          <h4>Infusion Pump · Intensive Care</h4>
          <p>
            <Dot label={["Pending HOD", "Pending Principal", "Approved for purchase"][level]} />
          </p>
          {level < 2 && (
            <button onClick={() => approve(level + 1)}>
              {level ? "Approve as Principal" : "Approve as HOD"}
            </button>
          )}
          <div className="sample-row">
            Patient Monitor <Dot label="Purchase Order uploaded" />
          </div>
        </>
      ) : (
        <>
          <div className="sample-row">
            <strong>PO-204 · Patient Monitor</strong>
            {money(250000)}
          </div>
          {tab === "Purchase Orders" ? (
            <button onClick={() => choose("Payments")}>View payments</button>
          ) : (
            <>
              <Stats values={{ Paid: money(sum), Remaining: money(250000 - sum) }} />
              {["Advance", "Delivery", "Final settlement"].map((v, i) => (
                <div className="sample-row" key={v}>
                  <strong>{v}</strong>
                  {money(amounts[i])}
                  <button aria-pressed={paid[i]} onClick={() => pay(paid.map((x, j) => (i === j ? !x : x)))}>
                    {paid[i] ? "Paid" : "Mark paid"}
                  </button>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}

const hospitals = [
  { code: "GMCH-01", metrics: [3200000, 42, 6] },
  { code: "GMCH-02", metrics: [2600000, 38, 8] },
];
const measures = ["Asset value", "Active assets", "Open calls"];
function Oversight() {
  const [scope, change] = useState("All Hospitals");
  const [metric, choose] = useState(measures[0]);
  const rows = hospitals.filter((h) => scope === "All Hospitals" || scope === h.code);
  const index = measures.indexOf(metric);
  const format = (v: number, i: number) => (i ? v : money(v));
  return (
    <>
      <select aria-label="Hospital scope" value={scope} onChange={(e) => change(e.target.value)}>
        <option>All Hospitals</option>
        {hospitals.map((h) => (
          <option key={h.code}>{h.code}</option>
        ))}
      </select>
      <Stats
        values={{
          Hospitals: rows.length,
          ...Object.fromEntries(
            measures.map((m, i) => [
              m,
              format(
                rows.reduce((n, h) => n + h.metrics[i], 0),
                i,
              ),
            ]),
          ),
        }}
      />
      <Choices items={measures} value={metric} change={choose} />
      {rows.map((h) => (
        <div key={h.code} className="sample-row">
          <strong>{h.code}</strong>
          <span className="flex-1 rounded bg-stone-100">
            <span
              className="block h-2 rounded bg-clinical-800 motion-safe:transition-[width] motion-safe:duration-500"
              style={{ width: (h.metrics[index] / [4000000, 60, 10][index]) * 100 + "%" }}
            />
          </span>
          {format(h.metrics[index], index)}
        </div>
      ))}
    </>
  );
}

const panels = [
  {
    label: "Asset registry",
    title: "Central Asset Registry",
    question: "Where is this monitor?",
    copy: "Search by code or serial, check the room and warranty, or see how legacy stock is validated before import.",
    Preview: Registry,
  },
  {
    label: "Maintenance",
    title: "Maintenance checks",
    question: "Which checks are due?",
    copy: "Compare preventive maintenance and calibration schedules. Complete a check to see how the outstanding work changes.",
    Preview: Maintenance,
  },
  {
    label: "Service calls",
    title: "Breakdown service calls",
    question: "Has the equipment returned?",
    copy: "Assign a ticket and follow the equipment through external service and resolution.",
    Preview: Calls,
  },
  {
    label: "Procurement",
    title: "Indents & procurement",
    question: "What happened to the request?",
    copy: "Follow an indent through both approvals. Review a purchase order and record payments against its milestones.",
    Preview: Procurement,
  },
  {
    label: "Hospital oversight",
    title: "Executive overview",
    question: "How do hospitals compare?",
    copy: "The Super Admin can compare hospitals or focus on one workspace. Local teams see only the records their roles allow.",
    Preview: Oversight,
  },
];

function Panel({ item, active }: { item: (typeof panels)[number]; active: boolean }) {
  const [dirty, mark] = useState(false);
  const [key, reset] = useState(0);
  const Preview = item.Preview;
  return (
    <div className="preview-panel" inert={!active}>
      <div>
        <h3 className="text-3xl font-semibold tracking-tight text-balance text-clinical-900 lg:text-4xl">
          {item.question}
        </h3>
        <p className="mt-4 leading-relaxed text-stone-600">{item.copy}</p>
      </div>
      <div className="mini">
        <div className="sample-row">
          <strong>Sample preview</strong>
          {dirty && (
            <button
              onClick={() => {
                reset(key + 1);
                mark(false);
              }}
            >
              Reset preview
            </button>
          )}
        </div>
        <div
          className="mini-body scrollbar-slim"
          tabIndex={0}
          role="region"
          aria-label={item.title}
          key={key}
          onChangeCapture={() => mark(true)}
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest("button")) mark(true);
          }}
        >
          <h4>{item.title}</h4>
          <Preview />
        </div>
      </div>
    </div>
  );
}

export function Capabilities() {
  const [selected, select] = useState(0);
  const [backward, reverse] = useState(false);
  const [hover, over] = useState(false);
  const [focus, inside] = useState(false);
  const [visible, show] = useState(false);
  const [cycle, restart] = useState(0);
  const { reduced, paused, setPaused } = usePortalMotion();
  const picker = useRef<HTMLDivElement>(null);
  const ribbon = useRef<HTMLSpanElement>(null);
  const stopped = paused || hover || focus || !visible || reduced;
  useLayoutEffect(() => {
    const node = picker.current!;
    const button = node.querySelector<HTMLElement>("[aria-pressed=true]")!;
    const measure = () => {
      const line = ribbon.current!;
      line.style.width = button.offsetWidth + "px";
      line.style.transform = "translateX(" + button.offsetLeft + "px)";
      if (
        button.offsetLeft < node.scrollLeft ||
        button.offsetLeft + button.offsetWidth > node.scrollLeft + node.clientWidth
      ) {
        node.scrollTo({ left: button.offsetLeft - 12, behavior: reduced ? "instant" : "smooth" });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(button);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [selected, reduced]);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting));
    observer.observe(picker.current!.parentElement!);
    return () => observer.disconnect();
  }, []);
  return (
    <section
      id="capabilities"
      className={portalWidth + " portal-capabilities"}
      onMouseEnter={() => over(true)}
      onMouseLeave={(event) => {
        over(false);
        if (!event.currentTarget.querySelector(":focus-visible")) inside(false);
      }}
      onFocusCapture={() => inside(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) inside(false);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="portal-heading">Core capabilities</h2>
        {!reduced && (
          <button
            className="text-sm font-medium text-clinical-800 hover:underline"
            onClick={() => setPaused(!paused)}
          >
            {paused ? "Resume rotation" : "Pause rotation"}
          </button>
        )}
      </div>
      <div className="cap-strip" ref={picker} role="group" aria-label="Explore capabilities">
        {panels.map(({ label }, i) => (
          <button
            key={label}
            aria-pressed={selected === i}
            onClick={() => {
              reverse(i < selected);
              select(i);
              restart(cycle + 1);
            }}
          >
            {label}
          </button>
        ))}
        <span ref={ribbon} className="cap-ribbon">
          {!reduced && (
            <span
              key={selected + "-" + cycle}
              style={{ animationPlayState: stopped ? "paused" : "running" }}
              onAnimationEnd={() => {
                reverse(false);
                select((selected + 1) % panels.length);
              }}
            />
          )}
        </span>
      </div>
      <div className="preview-stack" data-backward={backward}>
        {panels.map((item, i) => (
          <Panel key={item.label} item={item} active={selected === i} />
        ))}
      </div>
    </section>
  );
}

const alerts = [
  ["Low stock", "Ventilator filters have reached the reorder level.", "10:20"],
  ["PM escalation", "A fault found during a preventive check was escalated to a service call.", "09:45"],
  ["Calibration", "The ultrasound scanner is due for calibration this week.", "09:10"],
  ["Service calls", "A Biomedical Engineer assigned a new repair ticket.", "08:35"],
];
export function Notifications() {
  const [category, choose] = useState("All");
  const [read, mark] = useState<string[]>([]);
  const rows = alerts.filter(([type]) => !read.includes(type) && (category === "All" || category === type));
  return (
    <section id="notifications" className={portalWidth + " portal-capabilities"}>
      <h2 className="portal-heading">Notifications</h2>
      <div className="mini mt-8 p-5">
        <div className="sample-row">
          <strong>Sample alerts · Local preview only</strong>
          <button disabled={read.length === alerts.length} onClick={() => mark(alerts.map((a) => a[0]))}>
            Mark all read
          </button>
          <button
            onClick={() => {
              choose("All");
              mark([]);
            }}
          >
            Reset
          </button>
        </div>
        <div className="my-3">
          <Choices items={["All", ...alerts.map((a) => a[0])]} value={category} change={choose} />
        </div>
        <div aria-live="polite">
          {rows.map(([type, message, time]) => (
            <div className="sample-row" key={type}>
              <div className="flex-1">
                <strong className="sample-status">{type}</strong>
                <p>{message}</p>
              </div>
              <time>{time}</time>
              <button onClick={() => mark([...read, type])}>Mark read</button>
            </div>
          ))}
          {!rows.length && (
            <p className="py-8 text-center">Alerts like Low stock, PM Escalation will appear here.</p>
          )}
        </div>
      </div>
    </section>
  );
}
