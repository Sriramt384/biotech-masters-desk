import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Bell, Bookmark, CalendarDays, ChevronDown,
  ClipboardList, Compass, FlaskConical, Search, UserRound,
} from "lucide-react";
import data from "./data/opportunities.json";
import {
  applicationCsv, BANDS, COUNTRIES, dailyPick, dayInZone, daysBetween, daysUntilDeadline,
  deadlineOrder, englishResult, englishText, FIELDS, formatDate, isOpen, TRACKER_LABELS,
  windowStatus, windowText, WINDOW_LABELS, writeBriefing,
  type Opportunity, type Scores, type TrackerStatus,
} from "./lib/desk";
import { useTracker } from "./lib/tracker";

const CATALOGUE = data as Opportunity[];
const LAST_CHECKED = CATALOGUE.map((entry) => entry.verifiedOn).sort().at(-1)!;
const TABS = [
  { key: "today", label: "Today", icon: Compass },
  { key: "catalogue", label: "Catalogue", icon: Search },
  { key: "apply", label: "Apply list", icon: Bookmark },
  { key: "updates", label: "Updates", icon: Bell },
] as const;
type Tab = typeof TABS[number]["key"];
type Tracker = ReturnType<typeof useTracker>;

const DEFAULT_FILTERS = { query: "", country: "", field: "", window: "", type: "", order: "fit", hideIgnored: true };

function tabFromHash(): Tab {
  const hash = window.location.hash.slice(1);
  return TABS.find((tab) => tab.key === hash)?.key ?? "today";
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const interval = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

export default function App() {
  const now = useNow();
  const day = dayInZone(now);
  const tracker = useTracker();
  const [tab, setTab] = useState(tabFromHash);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [jumpTo, setJumpTo] = useState<string | null>(null);

  useEffect(() => {
    const onChange = () => {
      setTab(tabFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  useEffect(() => {
    if (tab !== "catalogue" || !jumpTo) return;
    const frame = window.requestAnimationFrame(() => {
      const card = document.getElementById(`card-${jumpTo}`);
      card?.scrollIntoView({ block: "start" });
      card?.querySelector<HTMLButtonElement>(".details-button")?.focus({ preventScroll: true });
      setJumpTo(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tab, jumpTo]);

  function goTo(next: Tab) {
    if (tab !== next) window.location.hash = next;
    window.scrollTo(0, 0);
  }

  function showProgramme(id: string) {
    setFilters({ ...DEFAULT_FILTERS, hideIgnored: false });
    setExpanded(id);
    setJumpTo(id);
    goTo("catalogue");
  }

  const active = CATALOGUE.filter((entry) => isOpen(entry, now));
  const eligibleForDesk = CATALOGUE.filter((entry) => tracker.status[entry.id] !== "ignore");
  const priorities = dailyPick(eligibleForDesk, now);
  const applyList = CATALOGUE.filter((entry) => {
    const status = tracker.status[entry.id];
    return status === "shortlist" || status === "drafting" || status === "applied";
  }).sort((a, b) => deadlineOrder(a, b, now));
  const appliedCount = applyList.filter((entry) => tracker.status[entry.id] === "applied").length;

  const query = filters.query.toLowerCase().trim();
  const displayed = CATALOGUE.filter((entry) => {
    const isScholarship = entry.mode === "Scholarship";
    const searchText = `${entry.title} ${entry.institution} ${entry.city} ${entry.country} ${entry.field}`.toLowerCase();
    const status = windowStatus(entry, now);
    return (!query || searchText.includes(query))
      && (!filters.country || entry.country === filters.country)
      && (!filters.field || entry.field === filters.field || isScholarship)
      && (filters.window === "open" ? isOpen(entry, now) : !filters.window || status === filters.window)
      && (filters.type === "funding" ? isScholarship : filters.type === "degrees" ? !isScholarship : true)
      && (!filters.hideIgnored || tracker.status[entry.id] !== "ignore");
  }).sort((a, b) => filters.order === "deadline" ? deadlineOrder(a, b, now) : b.fit - a.fit);

  const deadlineEntries = eligibleForDesk.filter((entry) => isOpen(entry, now) && entry.admission.kind === "dated")
    .sort((a, b) => deadlineOrder(a, b, now));

  function renderCard(entry: Opportunity) {
    return <ProgrammeCard key={entry.id} entry={entry} now={now} tracker={tracker}
      expanded={expanded === entry.id}
      onToggle={() => setExpanded((current) => current === entry.id ? null : entry.id)} />;
  }

  function exportApplications() {
    const csv = applicationCsv(applyList, tracker.status, tracker.notes, now);
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "masters-applications.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <>
      <a href="#main" className="skip-link" onClick={(event) => {
        event.preventDefault();
        document.getElementById("main")?.focus();
      }}>Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#today">
            <span className="brand-icon"><FlaskConical size={19} aria-hidden="true" /></span>
            <span>Biotech Masters Desk</span>
          </a>
          <nav className="navigation" aria-label="Main navigation">
            {TABS.map(({ key, label, icon: Icon }) => (
              <a key={key} href={`#${key}`} aria-current={tab === key ? "page" : undefined}>
                <Icon size={16} aria-hidden="true" />
                {label}
                {key === "apply" && applyList.length > 0 && <span className="nav-count">{applyList.length}</span>}
              </a>
            ))}
          </nav>
          <span className="header-edition">2027 admissions</span>
        </div>
      </header>

      <main id="main" className="shell" tabIndex={-1}>
        {tracker.storageError && <p className="storage-warning" role="status">Browser storage is unavailable. Changes last for this visit. You can still export your application list.</p>}
        {tab === "today" && (
          <>
            <section className="hero">
              <div className="hero-body">
                <div className="hero-date"><CalendarDays size={15} aria-hidden="true" /> {formatDate(day)}</div>
                <h1>Find your next<br className="hero-break" /> master’s programme.</h1>
                <p>Clinical research, regulatory affairs and biotechnology in Ireland, Canada, Singapore and Malaysia.</p>
                <button className="button hero-button" onClick={() => goTo("catalogue")}>Browse programmes <ArrowRight size={16} aria-hidden="true" /></button>
              </div>
              <dl className="summary-grid">
                <Stat value={active.filter((entry) => entry.mode !== "Scholarship").length} label="Open programmes" />
                <Stat value={applyList.length - appliedCount} label="To apply" />
                <Stat value={appliedCount} label="Applied" />
                <Stat value={CATALOGUE.filter((entry) => entry.mode !== "Scholarship").length} label="Programmes tracked" />
              </dl>
            </section>

            <div className="main-grid">
              <section className="stack">
                <div className="section-heading">
                  <div>
                    <h2>Today’s priorities</h2>
                    <p>Near deadlines and strong matches for biotechnology, clinical data and quality experience.</p>
                  </div>
                </div>
                {priorities.length ? priorities.map(renderCard) : <Empty>Current matches will appear here when applications open.</Empty>}
                <div className="panel briefing">
                  <div className="briefing-heading">
                    <div>
                      <h2>Daily briefing</h2>
                      <p>Save today’s deadlines and eligibility checks as one note.</p>
                    </div>
                    <button className="button secondary" onClick={() => tracker.saveBriefing(day, writeBriefing(priorities, now))}>
                      <ClipboardList size={16} aria-hidden="true" /> Generate briefing
                    </button>
                  </div>
                  {tracker.briefing?.day === day && <p className="briefing-text" aria-live="polite">{tracker.briefing.text}</p>}
                </div>
              </section>

              <aside className="stack" aria-label="Deadlines and applicant profile">
                <div className="panel side-panel">
                  <h2><CalendarDays size={19} aria-hidden="true" /> Next deadlines</h2>
                  <p>International application dates</p>
                  {deadlineEntries.length ? (
                    <ul className="event-list">
                      {deadlineEntries.slice(0, 5).map((entry) => (
                        <EventRow key={entry.id} entry={entry} now={now} onOpen={() => showProgramme(entry.id)} />
                      ))}
                    </ul>
                  ) : <p>No fixed deadlines are on the active list.</p>}
                  <a className="text-link" href="#updates">View application updates <ArrowRight size={15} aria-hidden="true" /></a>
                </div>
                <EnglishProfile tracker={tracker} />
                <p className="side-note">Fit scores reflect subject and experience alignment. Confirm degree equivalency, places and cutoff times with each university.</p>
              </aside>
            </div>
          </>
        )}

        {tab === "catalogue" && (
          <>
            <PageHeading title="Programme catalogue">Search by university or subject and compare application windows.</PageHeading>
            <section className="panel filters" aria-label="Programme filters">
              <label className="filter-search">
                <span>Search programmes</span>
                <span className="search-field">
                  <Search size={17} aria-hidden="true" />
                  <input value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })}
                    type="search" placeholder="Programme, university or city" />
                </span>
              </label>
              <Filter label="Country" value={filters.country} onChange={(country) => setFilters({ ...filters, country })}
                options={[["", "All countries"], ...COUNTRIES.map((country) => [country, country] as const)]} />
              <Filter label="Field" value={filters.field} onChange={(field) => setFilters({ ...filters, field })}
                options={[["", "All fields"], ...FIELDS.map((field) => [field, field] as const)]} />
              <Filter label="Application window" value={filters.window} onChange={(window) => setFilters({ ...filters, window })}
                options={[["", "All windows"], ["open", "Open or rolling"], ["upcoming", "Upcoming"], ["watch", "Watch"], ["closed", "Closed"]]} />
              <Filter label="Type" value={filters.type} onChange={(type) => setFilters({ ...filters, type })}
                options={[["", "Programmes & funding"], ["degrees", "Programmes"], ["funding", "Funding"]]} />
              <Filter label="Sort by" value={filters.order} onChange={(order) => setFilters({ ...filters, order })}
                options={[["fit", "Best fit"], ["deadline", "Next deadline"]]} />
              <label className="checkbox-label"><input type="checkbox" checked={filters.hideIgnored}
                onChange={(event) => setFilters({ ...filters, hideIgnored: event.target.checked })} /> Hide ignored</label>
            </section>
            <div className="results-line">
              <p aria-live="polite">{displayed.length} {displayed.length === 1 ? "match" : "matches"}</p>
              <button className="text-button" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear filters</button>
            </div>
            <div className="cards-grid">
              {displayed.length ? displayed.map(renderCard) : <Empty>Try a different search or clear the filters.</Empty>}
            </div>
          </>
        )}

        {tab === "apply" && (
          <>
            <PageHeading title="Apply list"
              action={<button className="button secondary" onClick={exportApplications} disabled={!applyList.length}>
                <ArrowDownToLine size={17} aria-hidden="true" /> Download CSV
              </button>}>
              Track programmes from shortlist to submission. Notes and statuses are saved in this browser.
            </PageHeading>
            <div className="cards-grid">
              {applyList.length ? applyList.map(renderCard) : (
                <Empty>Shortlist a programme in the catalogue to see it here. <a href="#catalogue">Browse programmes</a></Empty>
              )}
            </div>
          </>
        )}

        {tab === "updates" && <Updates now={now} onOpen={showProgramme} />}
      </main>

      <footer className="shell footer">
        <span>Biotech Masters Desk</span>
        <span>Sources last reviewed {formatDate(LAST_CHECKED)} · Shortlists and scores stay in this browser</span>
      </footer>
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return <div className="stat"><dt>{label}</dt><dd>{value}</dd></div>;
}

function PageHeading({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p>{children}</p></div>
      {action}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

function Filter({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: readonly (readonly [string, string])[];
}) {
  const labelId = useId();
  return <label><span id={labelId}>{label}</span><select aria-labelledby={labelId} value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map(([optionValue, title]) => <option key={optionValue} value={optionValue}>{title}</option>)}
  </select></label>;
}

function ProgrammeCard({ entry, now, tracker, expanded, onToggle }: {
  entry: Opportunity; now: Date; tracker: Tracker; expanded: boolean; onToggle: () => void;
}) {
  const status = tracker.status[entry.id] ?? "new";
  const window = windowStatus(entry, now);
  const closing = window === "open" && daysUntilDeadline(entry, now) <= 14;
  const englishMatch = entry.english ? englishResult(entry.english, tracker.scores) : null;
  const quickSave = status === "new" || status === "ignore" || status === "shortlist";

  return (
    <article className="programme-card" id={`card-${entry.id}`} aria-labelledby={`title-${entry.id}`}>
      <div className="card-main">
        <div className="card-info">
          <div className="card-tags">
            <span className={`badge ${closing ? "closing" : window}`}>{closing ? "Closing soon" : WINDOW_LABELS[window]}</span>
            <span>{entry.mode === "Scholarship" ? "Funding" : entry.field}</span>
          </div>
          <h3 id={`title-${entry.id}`}>{entry.title}</h3>
          <p>{entry.institution} <span aria-hidden="true">·</span> {entry.country}</p>
        </div>
        <div className="fit-score" title="Subject and experience fit out of 100">
          <strong>{entry.fit}</strong><span>Fit / 100</span>
        </div>
      </div>
      <div className="card-footer">
        <span className="card-date"><CalendarDays size={15} aria-hidden="true" /> {windowText(entry, now)}</span>
        <div className="card-actions">
          {quickSave ? (
            <button className="button small secondary" aria-pressed={status === "shortlist"}
              onClick={() => tracker.setStatus(entry.id, status === "shortlist" ? "new" : "shortlist")}>
              <Bookmark size={15} fill={status === "shortlist" ? "currentColor" : "none"} aria-hidden="true" />
              {status === "shortlist" ? "Shortlisted" : "Shortlist"}
            </button>
          ) : <span className="tracker-status">{TRACKER_LABELS[status]}</span>}
          <button className="button small details-button" onClick={onToggle}
            aria-expanded={expanded} aria-controls={`details-${entry.id}`}>
            {expanded ? "Hide details" : "Details"} <ChevronDown size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div id={`details-${entry.id}`} className="card-details" hidden={!expanded}>
        <p>{entry.fitNote}</p>
        <dl className="detail-grid">
          <div><dt>Intake</dt><dd>{entry.intake} · {entry.mode}</dd></div>
          <div><dt>Location</dt><dd>{entry.city}, {entry.country}</dd></div>
          <div className="full-detail"><dt>Application window</dt><dd>{entry.admission.detail ?? windowText(entry, now)}</dd></div>
          <div className="full-detail"><dt>Eligibility to confirm</dt><dd>{entry.eligibility}</dd></div>
          {entry.mode !== "Scholarship" && (
            <div className="full-detail"><dt>English requirement</dt>
              <dd>
                {entry.english ? englishText(entry.english) : "Check the official programme page for its requirements."}
                {entry.english?.note && <span className="detail-note">{entry.english.note}</span>}
                {englishMatch !== null && <span className={`language-result ${englishMatch ? "good" : "review"}`}>
                  {englishMatch ? "Your scores meet the listed thresholds" : "Review your scores against the listed thresholds"}
                </span>}
              </dd>
            </div>
          )}
          {entry.fees && <div className="full-detail"><dt>Published fees</dt><dd>{entry.fees}</dd></div>}
          {entry.funding && <div className="full-detail"><dt>Funding</dt><dd>{entry.funding}</dd></div>}
        </dl>
        <div className="official-links">
          {entry.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
            {source.label} <ArrowUpRight size={14} aria-hidden="true" />
          </a>)}
        </div>
        <p className="verified">Sources checked {formatDate(entry.verifiedOn)}</p>
        <fieldset className="status-fieldset"><legend>Application status</legend>
          <div>
            {(Object.entries(TRACKER_LABELS) as [TrackerStatus, string][]).map(([value, label]) => (
              <button key={value} className="button small status-button" aria-pressed={status === value}
                onClick={() => tracker.setStatus(entry.id, value)}>{label}</button>
            ))}
          </div>
        </fieldset>
        <label className="note-label">Application note
          <textarea value={tracker.notes[entry.id] ?? ""} rows={3} placeholder="Referees, admissions questions or next steps"
            onChange={(event) => tracker.setNote(entry.id, event.target.value)} />
        </label>
      </div>
    </article>
  );
}

function EnglishProfile({ tracker }: { tracker: Tracker }) {
  const hasScores = Object.keys(tracker.scores).length > 0;
  const [message, setMessage] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const scores: Scores = {};
    for (const band of BANDS) {
      const value = form.get(band);
      if (typeof value === "string" && value !== "") scores[band] = Number(value);
    }
    tracker.setScores(scores);
    setMessage(Object.keys(scores).length ? "Scores saved in this browser." : "Score fields cleared.");
  }
  return (
    <div className="panel side-panel">
      <h2><UserRound size={18} aria-hidden="true" /> IELTS Academic</h2>
      <p>Compare your scores with published programme minimums.</p>
      <details className="profile">
        <summary>{hasScores ? "Edit scores" : "Enter scores"}</summary>
        <form onSubmit={save}>
          <div className="score-grid">
            {BANDS.map((band) => <label key={band}>{band[0].toUpperCase() + band.slice(1)}
              <input name={band} type="number" inputMode="decimal" min="0" max="9" step="0.5"
                defaultValue={tracker.scores[band]} />
            </label>)}
          </div>
          <p>Check accepted formats and test validity with the university.</p>
          <button className="button small secondary" type="submit">Save IELTS scores</button>
          <p className="profile-result" aria-live="polite">{message}</p>
        </form>
      </details>
    </div>
  );
}

function EventRow({ entry, now, onOpen }: { entry: Opportunity; now: Date; onOpen: () => void }) {
  return (
    <li>
      <button className="event" onClick={onOpen}>
        <span>
          <strong>{entry.institution}</strong>
          <span className="event-detail">{entry.title} · {entry.intake}</span>
        </span>
        <span className="event-date">{windowText(entry, now)}</span>
      </button>
    </li>
  );
}

function Updates({ now, onOpen }: { now: Date; onOpen: (id: string) => void }) {
  const day = dayInZone(now);
  const deadlines = CATALOGUE.filter((entry) => entry.admission.kind === "dated" && isOpen(entry, now))
    .sort((a, b) => deadlineOrder(a, b, now));
  const withoutDeadline = CATALOGUE.filter((entry) => entry.admission.kind !== "dated" && isOpen(entry, now))
    .sort((a, b) => b.fit - a.fit);
  const upcoming = CATALOGUE.filter((entry) => windowStatus(entry, now) === "upcoming")
    .sort((a, b) => {
      const opensA = "opens" in a.admission ? a.admission.opens ?? "" : "";
      const opensB = "opens" in b.admission ? b.admission.opens ?? "" : "";
      return opensA.localeCompare(opensB);
    });
  const recentlyOpened = CATALOGUE.filter((entry) => {
    if (!("opens" in entry.admission) || !entry.admission.opens || !isOpen(entry, now)) return false;
    const age = daysBetween(entry.admission.opens, day);
    return age >= 0 && age <= 14;
  });
  const watch = CATALOGUE.filter((entry) => windowStatus(entry, now) === "watch");
  return (
    <>
      <PageHeading title="Application updates">Track published openings, deadlines and rounds awaiting confirmation.</PageHeading>
      <div className="updates-grid">
        <div className="stack">
          <UpdatePanel title="Open rounds with deadlines" entries={deadlines} now={now} onOpen={onOpen}
            empty="No active deadlines in the current catalogue." />
          <UpdatePanel title="Open and rolling rounds" entries={withoutDeadline} now={now} onOpen={onOpen}
            empty="No other active rounds in the current catalogue." />
        </div>
        <section className="stack">
          <UpdatePanel title="Recently opened" entries={recentlyOpened} now={now} onOpen={onOpen}
            empty="No published openings in the past 14 days." />
          <UpdatePanel title="Upcoming openings" entries={upcoming} now={now} onOpen={onOpen}
            empty="No future opening dates have been confirmed in this catalogue." />
          <UpdatePanel title="Watch for confirmation" entries={watch} now={now} onOpen={onOpen}
            empty="All current listings have a verified application status." />
        </section>
      </div>
    </>
  );
}

function UpdatePanel({ title, entries, now, onOpen, empty }: {
  title: string; entries: Opportunity[]; now: Date; onOpen: (id: string) => void; empty: string;
}) {
  return (
    <section className="panel side-panel update-panel">
      <h2>{title}</h2>
      {entries.length ? <ul className="event-list">
        {entries.map((entry) => <EventRow key={entry.id} entry={entry} now={now} onOpen={() => onOpen(entry.id)} />)}
      </ul> : <p>{empty}</p>}
    </section>
  );
}
