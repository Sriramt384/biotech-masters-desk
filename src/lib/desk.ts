export const COUNTRIES = ["Ireland", "Canada", "Singapore", "Malaysia"] as const;
export const FIELDS = [
  "Clinical Research",
  "Regulatory Affairs",
  "Medical Biotechnology",
  "Pharmaceutical Biotechnology",
] as const;

export const TRACKER_LABELS = {
  new: "New",
  shortlist: "Shortlist",
  drafting: "Drafting",
  applied: "Applied",
  ignore: "Ignore",
} as const;
export type TrackerStatus = keyof typeof TRACKER_LABELS;
export type Country = typeof COUNTRIES[number];
export type Field = typeof FIELDS[number];
export const BANDS = ["overall", "listening", "reading", "writing", "speaking"] as const;
type ComponentBand = Exclude<typeof BANDS[number], "overall">;
export type Scores = Partial<Record<typeof BANDS[number], number>>;

export type English = {
  overall: number;
  each?: number;
  minimum?: Partial<Record<ComponentBand, number>>;
  atMostOneAtOrBelow?: number;
  note?: string;
};

type Admission =
  | { kind: "dated"; opens?: string; closes: string; detail?: string }
  | { kind: "rolling" | "open"; opens?: string; detail: string }
  | { kind: "watch"; detail: string };

export type Opportunity = {
  id: string;
  title: string;
  institution: string;
  city: string;
  country: Country;
  field: Field;
  mode: "Taught" | "Research" | "Professional master’s" | "Scholarship";
  intake: string;
  intakeMonth?: string;
  fit: number;
  fitNote: string;
  eligibility: string;
  english?: English;
  fees?: string;
  funding?: string;
  admission: Admission;
  verifiedOn: string;
  sources: { label: string; url: string }[];
};

export const WINDOW_LABELS = {
  open: "Open",
  rolling: "Rolling",
  announced: "Open at last check",
  upcoming: "Upcoming",
  watch: "Watch",
  closed: "Closed",
} as const;
export type WindowStatus = keyof typeof WINDOW_LABELS;

const TIME_ZONE: Record<Country, string> = {
  Ireland: "Europe/Dublin",
  Canada: "America/Toronto",
  Singapore: "Asia/Singapore",
  Malaysia: "Asia/Kuala_Lumpur",
};
const DAY_MS = 86_400_000;
const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function dayInZone(now: Date, timeZone = "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function formatDate(day: string) {
  return DATE_FORMAT.format(new Date(`${day}T00:00:00Z`));
}

export function daysBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

export function windowStatus(opportunity: Opportunity, now: Date): WindowStatus {
  const { admission, intakeMonth } = opportunity;
  const today = dayInZone(now, TIME_ZONE[opportunity.country]);

  if (admission.kind === "dated") {
    if (today > admission.closes) return "closed";
    if (admission.opens && today < admission.opens) return "upcoming";
    return "open";
  }

  if (intakeMonth && today.slice(0, 7) >= intakeMonth) return "closed";
  if (admission.kind === "watch") return "watch";
  if (admission.opens && today < admission.opens) return "upcoming";
  return admission.kind === "rolling" ? "rolling" : "announced";
}

export function isOpen(opportunity: Opportunity, now: Date) {
  const status = windowStatus(opportunity, now);
  return status === "open" || status === "rolling" || status === "announced";
}

export function daysUntilDeadline(opportunity: Opportunity, now: Date) {
  if (opportunity.admission.kind !== "dated") return Infinity;
  return daysBetween(dayInZone(now, TIME_ZONE[opportunity.country]), opportunity.admission.closes);
}

export function windowText(opportunity: Opportunity, now: Date) {
  const { admission } = opportunity;
  const status = windowStatus(opportunity, now);

  if (status === "upcoming" && "opens" in admission && admission.opens) {
    return `Opens ${formatDate(admission.opens)}`;
  }
  if (admission.kind === "dated") {
    const label = status === "closed" ? "Closed" : "Closes";
    return `${label} ${formatDate(admission.closes)}`;
  }
  if (status === "closed") return "Intake has passed";
  if (status === "rolling") return "Check availability and cutoff";
  if (status === "announced") return "No fixed deadline verified";
  return "Check the official page for dates";
}

export function deadlineOrder(a: Opportunity, b: Opportunity, now: Date) {
  const activeA = isOpen(a, now);
  const activeB = isOpen(b, now);
  if (activeA !== activeB) return activeA ? -1 : 1;
  const deadlineA = daysUntilDeadline(a, now);
  const deadlineB = daysUntilDeadline(b, now);
  if (activeA && deadlineA !== deadlineB) return deadlineA - deadlineB;
  return b.fit - a.fit;
}

export function dailyPick(catalogue: Opportunity[], now: Date) {
  const open = catalogue.filter((entry) => isOpen(entry, now));
  const urgent = open.filter((entry) => daysUntilDeadline(entry, now) <= 45)
    .sort((a, b) => deadlineOrder(a, b, now)).slice(0, 2);
  const remaining = open.filter((entry) => !urgent.includes(entry)).sort((a, b) => b.fit - a.fit);
  const rotation = daysBetween("2026-12-08", dayInZone(now));
  const start = remaining.length ? ((rotation % remaining.length) + remaining.length) % remaining.length : 0;
  return [...urgent, ...remaining.slice(start), ...remaining.slice(0, start)].slice(0, 5);
}

export function englishText(english: English) {
  const details = [`IELTS Academic ${english.overall.toFixed(1)} overall`];
  if (english.each !== undefined) details.push(`${english.each.toFixed(1)} in each band`);
  if (english.minimum) {
    for (const [band, score] of Object.entries(english.minimum)) {
      details.push(`${score.toFixed(1)} in ${band}`);
    }
  }
  if (english.atMostOneAtOrBelow !== undefined) {
    details.push(`at most one band at or below ${english.atMostOneAtOrBelow.toFixed(1)}`);
  }
  return details.join(" · ");
}

export function englishResult(english: English, scores: Scores) {
  const overall = scores.overall;
  const components = [scores.listening, scores.reading, scores.writing, scores.speaking];
  const requiresComponents = english.each !== undefined || english.minimum || english.atMostOneAtOrBelow !== undefined;

  if (overall === undefined || (requiresComponents && components.some((score) => score === undefined))) return null;
  if (overall < english.overall) return false;
  if (components.some((score) => score !== undefined && score < (english.each ?? 0))) return false;
  for (const band of ["listening", "reading", "writing", "speaking"] as const) {
    if ((scores[band] ?? 0) < (english.minimum?.[band] ?? 0)) return false;
  }
  const ceiling = english.atMostOneAtOrBelow;
  return ceiling === undefined || components.filter((score) => score !== undefined && score <= ceiling).length <= 1;
}

export function writeBriefing(programmes: Opportunity[], now: Date) {
  if (!programmes.length) return "There are no active matches in the current catalogue. Check the application updates and official programme pages for the next round.";
  return programmes.map((entry) =>
    `${entry.institution} · ${entry.title} — ${windowText(entry, now)}. ${entry.eligibility}`
  ).join("\n\n");
}

function csvCell(value: string) {
  const escaped = /^[\s]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${escaped.replaceAll('"', '""')}"`;
}

export function applicationCsv(
  entries: Opportunity[],
  status: Record<string, TrackerStatus>,
  notes: Record<string, string>,
  now: Date,
) {
  const rows = entries.map((entry) => [
    TRACKER_LABELS[status[entry.id] ?? "new"], entry.title, entry.institution, entry.country,
    entry.field, entry.intake, WINDOW_LABELS[windowStatus(entry, now)],
    entry.admission.kind === "dated" ? entry.admission.closes : "",
    String(entry.fit), entry.sources[0].url, notes[entry.id] ?? "",
  ]);
  return [
    ["Status", "Programme", "University", "Country", "Field", "Intake", "Window", "Deadline", "Fit", "Official page", "Notes"],
    ...rows,
  ].map((row) => row.map(csvCell).join(",")).join("\r\n");
}
