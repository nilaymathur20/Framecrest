import { z } from "zod";

export const reviewStatuses = ["PENDING", "PUBLISHED", "FLAGGED", "HIDDEN", "DELETED"] as const;
export const reviewModes = ["INHERIT", "OPEN", "APPROVE"] as const;
export const reviewSorts = ["top", "newest", "highest", "lowest"] as const;
export type ReviewSort = typeof reviewSorts[number];
export type ReviewStatus = typeof reviewStatuses[number];
export const reportReasons = {
  SPAM: "Spam or promotion", ABUSIVE: "Abusive or hateful", SPOILER: "Unmarked spoiler",
  PERSONAL_INFO: "Personal information", OTHER: "Other",
} as const;
export const personLabels = { DIRECTOR: "Director", WRITER: "Writer", CAST: "Cast" } as const;

export const reviewGuidelines = "Be honest and respectful. Rate the work, not anyone’s private life. Mark spoilers. Avoid hate, harassment, personal attacks, private information, and promotion.";
export const reviewDefaults = {
  reviewsEnabled: true, defaultModeration: "OPEN" as "OPEN" | "APPROVE", showDislikes: false,
  minRatingsToShow: 3, allowLinks: false, autoHideReports: 3, blockedWords: [] as string[],
  reservedNames: ["Framecrest", "Official", "Admin", "Moderator"], rateLimits: { review: 3, reply: 10, vote: 60, report: 10 },
  reviewNotifyEmails: [] as string[], deletedRetentionDays: 30, guidelinesText: reviewGuidelines, studioName: "Framecrest Studios",
};
export const reviewSettingsInput = z.object({
  reviewsEnabled: z.boolean(), defaultModeration: z.enum(["OPEN", "APPROVE"]), showDislikes: z.boolean(),
  minRatingsToShow: z.number().int().min(1).max(100), allowLinks: z.boolean(),
  autoHideReports: z.number().int().min(1).max(100), blockedWords: z.array(z.string().trim().min(1).max(60)).max(250),
  reservedNames: z.array(z.string().trim().min(1).max(40)).max(40), rateLimits: z.object({
    review: z.number().int().min(1).max(100), reply: z.number().int().min(1).max(300),
    vote: z.number().int().min(1).max(500), report: z.number().int().min(1).max(200),
  }),
  reviewNotifyEmails: z.array(z.string().email().max(200)).max(10),
  deletedRetentionDays: z.number().int().min(1).max(180), guidelinesText: z.string().trim().min(20).max(2500),
  studioName: z.string().trim().min(2).max(40),
});

function plain(max: number) {
  return z.string().max(max).transform((value) => value.normalize("NFKC").replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}\p{Cf}]/gu, (char) => char === "\n" ? "\n" : char === "\t" ? " " : "")
    .replace(/ {2,}/g, " ").replace(/\n{4,}/g, "\n\n\n").trim())
    .pipe(z.string().max(max).refine((value) => !/<\/?[a-z!][^>]*>/i.test(value), "Use plain text without HTML"));
}
const name = plain(40).pipe(z.string().min(2, "Enter a name with at least two characters").max(40)
  .refine((value) => !value.includes("\n"), "Enter your name on one line"));
const stars = z.number({ error: "Choose a star rating" }).int().min(1).max(5);
export const objectId = z.string().regex(/^[a-z0-9]{16,60}$/i);
const proof = { company: z.string().max(120).optional(), token: z.string().max(2048).optional() };
export const reviewInput = z.object({
  ...proof, authorName: name, rating: stars, title: plain(80).optional().default(""),
  body: plain(2000).refine((value) => !value || value.length >= 20, "Write at least 20 characters, or leave the review blank").optional().default(""),
  spoiler: z.boolean().default(false), guidelines: z.literal(true, { error: "Agree to the review guidelines" }),
  people: z.array(z.object({ personId: objectId, rating: stars, comment: plain(200).optional().default("") })).max(32).default([])
    .refine((items) => items.length === new Set(items.map((item) => item.personId)).size, "Rate each credited person once"),
});
export const replyInput = z.object({ ...proof, authorName: name, body: plain(500).pipe(z.string().min(1, "Write a reply")),
  replyToId: objectId.optional() });
export const studioReplyInput = z.object({ body: plain(500).pipe(z.string().min(1, "Write a reply")), replyToId: objectId.optional() });
export const voteInput = z.object({ value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });
export const reportInput = z.object({ ...proof, reason: z.enum(["SPAM", "ABUSIVE", "SPOILER", "PERSONAL_INFO", "OTHER"]),
  note: plain(300).optional().default("") }).refine(({ reason, note }) => reason !== "OTHER" || note.length > 0,
  { path: ["note"], message: "Tell us what happened" });

export type ReviewSummary = {
  available: boolean; writable: boolean; message: string; count: number; average: number | null; showDislikes: boolean;
  distribution: Record<string, number>; people: { id: string; name: string; role: keyof typeof personLabels; count: number; average: number | null }[];
  guidelines: string; siteKey?: string; top: { authorName: string; rating: number; excerpt: string | null } | null;
};
export type PublicReview = {
  id: string; authorName: string; rating: number; title: string | null; body: string | null; spoiler: boolean;
  pinned: boolean; createdAt: string; editedAt: string | null; likeCount: number; dislikeCount?: number; replyCount: number; status: ReviewStatus;
  people: { personId: string; name: string; role: keyof typeof personLabels; rating: number; comment: string | null }[];
};
export type PublicReply = {
  id: string; reviewId: string; authorName: string; body: string; isOfficial: boolean; replyToName?: string;
  likeCount: number; dislikeCount?: number; createdAt: string; editedAt: string | null; status: ReviewStatus;
};
