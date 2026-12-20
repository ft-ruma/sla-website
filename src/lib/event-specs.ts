// Throws are contested with different implement weights, hurdle races over
// different heights and triple jump from different boards, so a mark in these
// events only means something next to the value it was set with. Same lists as
// EVENT_SPECS in src/lib/reference.ts of the registration portal (a test there
// compares them).

export type SpecKind = "weight" | "height" | "board";

export const EVENT_SPECS: Record<string, { kind: SpecKind; options: string[] }> = {
  SP: { kind: "weight", options: ["2kg", "3kg", "4kg", "5kg", "6kg", "7.26kg"] },
  DT: { kind: "weight", options: ["0.75kg", "1kg", "1.5kg", "1.75kg", "2kg"] },
  HT: { kind: "weight", options: ["3kg", "4kg", "5kg", "6kg", "7.26kg"] },
  JT: { kind: "weight", options: ["400g", "500g", "600g", "700g", "800g"] },
  "80mH": { kind: "height", options: ["68.6cm", "76.2cm"] },
  "100mH": { kind: "height", options: ["76.2cm", "83.8cm", "91.4cm"] },
  "110mH": { kind: "height", options: ["91.4cm", "99.1cm", "106.7cm"] },
  "300mH": { kind: "height", options: ["76.2cm", "83.8cm", "91.4cm"] },
  "400mH": { kind: "height", options: ["76.2cm", "83.8cm", "91.4cm"] },
  "3000mSC": { kind: "height", options: ["76.2cm", "91.4cm"] },
  TJ: { kind: "board", options: ["5m", "7m", "9m", "11m", "13m", "15m"] },
};

/** Ranked in a separate list per weight or height: web_auth.rank_group in db/member_dashboard.sql. */
export const rankedBySpec = (event: string) => EVENT_SPECS[event] !== undefined && EVENT_SPECS[event].kind !== "board";

/** "7.26kg" → "7.26 kg". */
export const specLabel = (spec: string) => spec.replace(/(kg|g|cm|m)$/, " $1");

/** A mark belongs on the same chart line as a personal best unless both name a different weight, height or board. */
export const sameSpec = (a?: string | null, b?: string | null) => !a || !b || a === b;
