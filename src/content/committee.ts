import type { L10n } from "@/lib/i18n";

// The Sri Lanka Athletics committee (17 members), in the order shown on
// /committee. Photos are in public/media/committee (480×600 WebP, 4:5). Names stay
// as SLA writes them; add si/ta spellings in `local` when SLA provides them.
export type CommitteeMember = {
  name: string;
  local?: Partial<Record<"si" | "ta", string>>;
  role: L10n;
  photo?: string;
};

export const COMMITTEE_SIZE = 17;

export const COMMITTEE: CommitteeMember[] = [
  {
    name: "Bimal Wijayasinghe",
    role: { en: "President", si: "සභාපති", ta: "தலைவர்" },
    photo: "/media/committee/president-bimal-wijayasinghe.webp",
  },
];
