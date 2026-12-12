// Attempt history and the progress strip.
import type { Verdict } from "./feedback";
import type { Sound } from "./lexicon";

export interface Attempt {
  word: string;
  sound: Sound;
  verdict: Verdict;
  match: number | null;
  at: string;
}

const STORE = "lipwise.progress.v1";
const MAX = 500;

export function loadAttempts(): Attempt[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

export function addAttempt(a: Attempt) {
  const all = loadAttempts();
  all.push(a);
  localStorage.setItem(STORE, JSON.stringify(all.slice(-MAX)));
}

export function clearAttempts() {
  localStorage.removeItem(STORE);
}

const ICON: Record<Verdict, string> = { right: "✓", wrong: "✗", unsure: "?" };
const LABEL: Record<Verdict, string> = { right: "right", wrong: "not quite", unsure: "not sure" };

export function renderProgress(root: HTMLElement) {
  const all = loadAttempts();
  if (!all.length) {
    root.innerHTML = `<p class="muted small">Your attempts will show up here.</p>`;
    return;
  }
  const recent = all.slice(-24);
  const cells = recent
    .map((a) => `<span class="cell ${a.verdict}" title="${a.word}: ${LABEL[a.verdict]}${a.match != null ? ` · lip match ${Math.round(a.match * 100)}%` : ""}">${ICON[a.verdict]}<small>${a.word}</small></span>`)
    .join("");
  const sounds: Sound[] = ["v", "w", "f", "p"];
  const tallies = sounds
    .map((s) => {
      const last = all.filter((a) => a.sound === s && a.verdict !== "unsure").slice(-10);
      if (!last.length) return "";
      const ok = last.filter((a) => a.verdict === "right").length;
      return `<span class="tally"><strong>${s}</strong> ${ok}/${last.length} right <span class="muted">(last ${last.length})</span></span>`;
    })
    .join("");
  root.innerHTML = `<div class="strip">${cells}</div><div class="tallies">${tallies}</div>`;
}
