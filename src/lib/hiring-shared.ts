import { z } from "zod";

export const applicationTypes = ["CREW", "TEAM"] as const;
export const applicationStatuses = ["NEW", "IN_REVIEW", "SHORTLISTED", "CONTACTED", "HIRED", "REJECTED", "ARCHIVED"] as const;
export type HiringType = typeof applicationTypes[number];
export type HiringStatus = typeof applicationStatuses[number];
export const statusLabel = (status: HiringStatus) => ({ NEW: "New", IN_REVIEW: "In review", SHORTLISTED: "Shortlisted", CONTACTED: "Contacted", HIRED: "Hired", REJECTED: "Rejected", ARCHIVED: "Archived" })[status];
export const craftExperience = ["Less than 1 year", "1 to 3 years", "3 to 5 years", "5 to 10 years", "10+ years"] as const;
export const creativeExperience = ["Beginner", "Some work", "Professional"] as const;
export const availability = ["Immediately", "Within a month", "Specific dates", "Weekends only"] as const;
export const travel = ["Yes", "No", "Within state"] as const;
export const languages = ["Hindi", "English", "Rajasthani", "Punjabi", "Marathi", "Gujarati", "Bengali", "Tamil", "Telugu", "Malayalam", "Kannada", "Urdu", "Other"] as const;
export const collaboration = ["Paid", "Revenue share", "Credit and experience", "Open to any"] as const;
export const callingCodes = [
  ["+91", "India"], ["+1", "US / Canada"], ["+44", "UK"], ["+971", "UAE"], ["+61", "Australia"],
  ["+977", "Nepal"], ["+880", "Bangladesh"], ["+94", "Sri Lanka"], ["+65", "Singapore"], ["other", "Other country"],
] as const;

export const fieldGroups = ["actor", "writer", "director", "producer", "music", "casting", "artist", "marketing"] as const;
export type FieldGroup = typeof fieldGroups[number];
export type RoleField = { name: string; label: string; kind?: "url" | "textarea"; max?: number; required?: boolean };

export const roleFields: Record<FieldGroup, RoleField[]> = {
  actor: [
    { name: "ageRange", label: "Playing age range", required: true }, { name: "height", label: "Height" },
    { name: "gender", label: "Gender" }, { name: "accents", label: "Languages and accents", required: true },
    { name: "actingReel", label: "Acting reel", kind: "url", required: true },
  ],
  writer: [
    { name: "writingSample", label: "Writing sample link (or add a PDF below)", kind: "url" },
    { name: "genres", label: "Genres you write", required: true },
    { name: "storyIdea", label: "One story idea", kind: "textarea", max: 800, required: true },
  ],
  director: [
    { name: "showreel", label: "Showreel or short film link", kind: "url", required: true },
    { name: "vision", label: "Your vision for a short film", kind: "textarea", required: true },
    { name: "pastFilms", label: "Past films directed" },
  ],
  producer: [
    { name: "produced", label: "Projects produced", required: true },
    { name: "budget", label: "Typical budget range handled" },
    { name: "funds", label: "How you raise or manage funds", kind: "textarea", required: true },
  ],
  music: [
    { name: "audio", label: "Audio portfolio", kind: "url", required: true },
    { name: "genres", label: "Music genres", required: true },
    { name: "studio", label: "Home studio setup" },
  ],
  casting: [
    { name: "pastCasting", label: "Past casting work", required: true },
    { name: "network", label: "Network size" }, { name: "regions", label: "Regions covered", required: true },
  ],
  artist: [{ name: "artPortfolio", label: "Artwork portfolio link (or add images below)", kind: "url" }, { name: "tools", label: "Tools used", required: true }],
  marketing: [{ name: "campaigns", label: "Accounts or campaigns you worked on", required: true }, { name: "results", label: "Results you can share", kind: "textarea" }],
};

const crewNames = ["Director of Photography", "Camera Operator", "1st Assistant Camera (Focus Puller)", "Gaffer", "Lighting Technician",
  "Grip", "Drone Pilot", "Sound Recordist", "Boom Operator", "Sound Designer", "Re-recording Mixer", "Video Editor", "Colorist",
  "VFX Artist", "Motion Graphics Artist", "Production Designer", "Art Assistant", "Costume Assistant", "Makeup and Hair Artist",
  "Script Supervisor", "Location Manager", "Production Assistant", "Other"];
const creativeRoles: [string, FieldGroup?][] = [
  ["Director", "director"], ["Assistant Director", "director"], ["Screenwriter", "writer"], ["Dialogue Writer", "writer"],
  ["Story Developer", "writer"], ["Producer", "producer"], ["Line Producer", "producer"], ["Casting Director", "casting"],
  ["Actor", "actor"], ["Music Composer", "music"], ["Lyricist", "music"], ["Playback Singer", "music"],
  ["Storyboard Artist", "artist"], ["Concept Artist", "artist"], ["Content Strategist", "marketing"], ["Social Media Manager", "marketing"], ["Other"],
];

export type HiringRoleOption = { name: string; fields: FieldGroup | null; active: boolean };
export const defaultRoles: Record<HiringType, HiringRoleOption[]> = {
  CREW: crewNames.map((name) => ({ name, active: true, fields: null })),
  TEAM: creativeRoles.map(([name, fields]) => ({ name, active: true, fields: fields ?? null })),
};

export type HiringPublic = {
  open: Record<HiringType, boolean>;
  roles: Record<HiringType, HiringRoleOption[]>;
  closedMessage: string;
  retentionMonths: number;
  turnstileSiteKey?: string;
  filesAvailable: boolean;
};

const required = (label: string, max: number) => z.string().trim().min(1, `Enter ${label.toLowerCase()}`).max(max);
const text = (max: number) => z.string().trim().max(max).optional().default("");
export const hiringWebUrl = z.url({ protocol: /^https?$/ }).max(500);
const optionalUrl = z.union([hiringWebUrl, z.literal("")]).optional().default("");
const credit = z.object({
  project: required("a project name", 120), role: required("your role", 100),
  year: z.string().regex(/^(19|20)\d{2}$/, "Use a four-digit year"),
});
const extras = z.array(z.string().trim().min(1).max(120)).max(3).default([]);
const phoneCode = z.string().regex(/^\+[1-9]\d{0,3}$/, "Enter an international calling code");

const who = z.object({
  name: required("your full name", 120),
  email: z.string().trim().email("Enter a valid email address").max(200).transform((value) => value.toLowerCase()),
  phoneCode, phone: z.string().trim().transform((value) => value.replace(/[\s()-]/g, ""))
    .pipe(z.string().regex(/^\d{5,14}$/, "Enter a phone number without its country code")),
  city: required("your city and state", 140),
  adult: z.literal(true, { error: "You must confirm that you are 18 or older" }),
});
const commonRole = {
  primaryRole: required("your primary role", 120),
  otherRole: text(120),
  otherRoles: extras,
};
const commonWork = {
  availability: z.enum(availability, { error: "Choose your availability" }),
  dates: text(180),
  portfolio: z.array(hiringWebUrl).min(1, "Add at least one portfolio or sample link").max(5),
  credits: z.array(credit).max(5).default([]),
};
const detailsShape = (group: FieldGroup | null) => z.object(Object.fromEntries((group ? roleFields[group] : []).map((field) => [
  field.name, field.kind === "url" ? field.required ? hiringWebUrl : optionalUrl : field.required
    ? required(field.label, field.max ?? (field.kind === "textarea" ? 600 : 180))
    : text(field.max ?? (field.kind === "textarea" ? 600 : 180)),
])));

export function hiringSteps(type: HiringType, group: FieldGroup | null) {
  const identity = type === "CREW" ? who : who.extend({
    stageName: text(120), languages: z.array(z.enum(languages)).min(1, "Choose at least one language").max(languages.length),
  });
  const role = type === "CREW"
    ? z.object({ ...commonRole, experience: z.enum(craftExperience, { error: "Choose your experience" }),
      ownsEquipment: z.enum(["Yes", "No"], { error: "Choose Yes or No" }), equipment: text(1000), software: text(300) })
    : z.object({ ...commonRole, experience: z.enum(creativeExperience, { error: "Choose your experience" }),
      bio: required("a short bio", 500), roleDetails: detailsShape(group) });
  const work = type === "CREW"
    ? z.object({ ...commonWork, travel: z.enum(travel, { error: "Choose a travel option" }), dayRate: text(100), extraNote: text(600) })
    : z.object({ ...commonWork, collaboration: z.array(z.enum(collaboration)).min(1, "Choose at least one collaboration type").max(4), why: text(500) });
  return [
    identity.superRefine((data, ctx) => {
      if (data.phoneCode.length + data.phone.length > 16) ctx.addIssue({ code: "custom", path: ["phone"], message: "The international number is too long" });
    }),
    role.superRefine((data, ctx) => {
      if (data.primaryRole === "Other" && !data.otherRole) ctx.addIssue({ code: "custom", path: ["otherRole"], message: "Specify your role" });
      if ("ownsEquipment" in data && data.ownsEquipment === "Yes" && !data.equipment) {
        ctx.addIssue({ code: "custom", path: ["equipment"], message: "List the equipment you own" });
      }
    }),
    work.superRefine((data, ctx) => {
      if (data.availability === "Specific dates" && !data.dates) ctx.addIssue({ code: "custom", path: ["dates"], message: "Enter the dates you are available" });
    }),
  ] as const;
}

export const hiringMeta = z.object({
  requestId: z.uuid(), uploadSession: z.uuid(),
  uploads: z.array(z.uuid()).max(4).default([]).refine((ids) => new Set(ids).size === ids.length, "Remove duplicate files"),
  consent: z.literal(true, { error: "Confirm that we can use your application to consider you for work" }),
  company: z.string().max(120).optional().default(""), token: z.string().max(2048).optional(),
});

export const fileKinds = ["resume", "headshot", "script", "portfolio", "other"] as const;
export const fileMimes = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const maxHiringFileSize = 5 * 1024 * 1024;
export const hiringUploadInput = z.object({
  type: z.enum(applicationTypes), session: z.uuid(), kind: z.enum(fileKinds),
  filename: z.string().trim().min(1).max(180), mime: z.enum(fileMimes), size: z.number().int().positive().max(maxHiringFileSize),
});


export function availableHiringAttachments(type: HiringType, group: FieldGroup | null) {
  if (type === "CREW") return [{ kind: "resume", label: "Resume or CV (PDF)", accept: "application/pdf", max: 1 }];
  if (group === "actor") return [{ kind: "headshot", label: "Headshots and full-length photos", accept: "image/jpeg,image/png,image/webp", max: 3 }];
  if (group === "writer") return [{ kind: "script", label: "Writing sample (PDF)", accept: "application/pdf", max: 1 }];
  if (group === "artist") return [{ kind: "portfolio", label: "Artwork images", accept: "image/jpeg,image/png,image/webp", max: 3 }];
  return [{ kind: "resume", label: "Resume (PDF)", accept: "application/pdf", max: 1 }];
}
