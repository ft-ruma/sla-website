import type { L10n } from "@/lib/i18n";

// The Sri Lanka Athletics committee (17 members), in the order shown on
// /committee. Photos are in public/media/committee (480×600 WebP, 4:5). Names stay
// as SLA writes them; add si/ta spellings in `local` when SLA provides them.
export type CommitteeMember = {
  /** Left out until SLA confirms it; the card then shows the role alone. */
  name?: string;
  local?: Partial<Record<"si" | "ta", string>>;
  role: L10n;
  photo?: string;
  /** Overrides the section worked out from the role. */
  group?: CommitteeGroup;
};

export const COMMITTEE_SIZE = 17;

/** The sections of /committee, in page order. */
export type CommitteeGroup = "lead" | "office" | "exco";

/** Which section a member sits in, from the English role unless `group` says otherwise. */
export function groupOf(m: CommitteeMember): CommitteeGroup {
  if (m.group) return m.group;
  const r = m.role.en.toLowerCase();
  if (r === "president") return "lead";
  if (/vice president|secretary|treasurer/.test(r)) return "office";
  // SLA has no separate "committee members": everyone else is on the executive committee
  return "exco";
}

export const COMMITTEE: CommitteeMember[] = [
  {
    name: "Bimal Wijayasinghe",
    role: { en: "President", si: "සභාපති", ta: "தலைவர்" },
    photo: "/media/committee/president-bimal-wijayasinghe.webp",
  },
  {
    name: "P. Chaminda Perera",
    role: { en: "Vice President", si: "උප සභාපති", ta: "துணைத் தலைவர்" },
    photo: "/media/committee/vice-president-chaminda-perera.webp",
  },
  {
    name: "Sugath Galagamage",
    role: { en: "Vice President", si: "උප සභාපති", ta: "துணைத் தலைவர்" },
    photo: "/media/committee/vice-president-sugath-galagamage.webp",
  },
  {
    name: "Alloy Wickramasinghe",
    role: { en: "Secretary General (Acting)", si: "මහ ලේකම් (වැඩබලන)", ta: "பொதுச் செயலாளர் (பதில்)" },
    photo: "/media/committee/secretary-general-alloy-wickramasinghe.webp",
  },
  {
    name: "K.G Rasika Nilanganee",
    role: { en: "Treasurer", si: "භාණ්ඩාගාරික", ta: "பொருளாளர்" },
    photo: "/media/committee/treasurer-rasika-nilanganee.webp",
  },
  {
    name: "M.K.W.S.De Silva",
    role: { en: "Assistant Treasurer", si: "සහකාර භාණ්ඩාගාරික", ta: "உதவிப் பொருளாளர்" },
    photo: "/media/committee/assistant-treasurer-mkws-de-silva.webp",
  },
  {
    name: "SMAB Samarakoon",
    role: { en: "Recorder", si: "වාර්තා සටහන්කරු", ta: "பதிவாளர்" },
    group: "office",
    photo: "/media/committee/recorder-smab-samarakoon.webp",
  },
  {
    name: "P.K.Aluwihare",
    role: { en: "Committee Member", si: "කමිටු සාමාජික", ta: "குழு உறுப்பினர்" },
    photo: "/media/committee/member-pk-aluwihare.webp",
  },
  {
    name: "Neville Rodrigo",
    role: { en: "Committee Member", si: "කමිටු සාමාජික", ta: "குழு உறுப்பினர்" },
    photo: "/media/committee/member-neville-rodrigo.webp",
  },
  {
    name: "Tenisan Siriwarnasigha",
    role: { en: "EXCO Member", si: "විධායක කමිටු සාමාජික", ta: "நிறைவேற்றுக் குழு உறுப்பினர்" },
    photo: "/media/committee/exco-tenisan-siriwarnasigha.webp",
  },
  {
    name: "Geetha Pathiranawasam",
    role: { en: "Committee Member", si: "කමිටු සාමාජික", ta: "குழு உறுப்பினர்" },
    photo: "/media/committee/member-geetha-pathiranawasam.webp",
  },
  {
    name: "Velupillai Easparan",
    role: { en: "EXCO Member", si: "විධායක කමිටු සාමාජික", ta: "நிறைவேற்றுக் குழு உறுப்பினர்" },
    photo: "/media/committee/exco-velupillai-easparan.webp",
  },
  {
    name: "Group Captain P.A.P Priyadarshana",
    role: { en: "EXCO Member", si: "විධායක කමිටු සාමාජික", ta: "நிறைவேற்றுக் குழு உறுப்பினர்" },
    photo: "/media/committee/exco-pap-priyadarshana.webp",
  },
  {
    name: "Prasan Asiri Manawadu",
    role: { en: "Committee Member", si: "කමිටු සාමාජික", ta: "குழு உறுப்பினர்" },
    photo: "/media/committee/member-prasan-asiri-manawadu.webp",
  },
];
