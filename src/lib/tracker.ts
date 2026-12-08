import { useEffect, useState } from "react";
import { BANDS, TRACKER_LABELS, type Scores, type TrackerStatus } from "./desk";

const STORAGE_KEY = "biotech-masters-desk-v1";
type TrackerState = {
  status: Record<string, TrackerStatus>;
  notes: Record<string, string>;
  scores: Scores;
  briefing?: { day: string; text: string };
};

const EMPTY: TrackerState = { status: {}, notes: {}, scores: {} };

function read(): TrackerState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<TrackerState> | null;
    if (!raw) return EMPTY;
    const status = Object.fromEntries(
      Object.entries(raw.status ?? {}).filter(([, value]) => Object.hasOwn(TRACKER_LABELS, value)),
    );
    const notes = Object.fromEntries(Object.entries(raw.notes ?? {}).filter(([, value]) => typeof value === "string"));
    const scores = Object.fromEntries(BANDS.flatMap((band) => {
      const value = raw.scores?.[band];
      return typeof value === "number" && value >= 0 && value <= 9 && Number.isInteger(value * 2)
        ? [[band, value]]
        : [];
    }));
    const briefing = raw.briefing;
    return {
      status, notes, scores,
      briefing: typeof briefing?.day === "string" && typeof briefing.text === "string" ? briefing : undefined,
    };
  } catch {
    return EMPTY;
  }
}

export function useTracker() {
  const [state, setState] = useState(read);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [state]);

  return {
    ...state,
    storageError,
    setStatus: (id: string, status: TrackerStatus) => {
      setState((old) => ({ ...old, status: { ...old.status, [id]: status } }));
    },
    setNote: (id: string, note: string) => {
      setState((old) => ({ ...old, notes: { ...old.notes, [id]: note } }));
    },
    setScores: (scores: Scores) => setState((old) => ({ ...old, scores })),
    saveBriefing: (day: string, text: string) => setState((old) => ({ ...old, briefing: { day, text } })),
  };
}
