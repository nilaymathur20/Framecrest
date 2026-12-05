import { db } from "./db";
import { defaultRoles, fieldGroups, type FieldGroup, type HiringPublic, type HiringType } from "./hiring-shared";
import { privateUploadAvailable } from "./hiring-storage";

export const hiringDefaults = {
  crewOpen: false, teamOpen: false, closedMessage: "This application path is closed. Please check back for future openings.",
  reviewers: [] as string[], notifyEmails: [] as string[], confirmEmailEnabled: false,
  confirmationText: "We received your application. If your experience fits an upcoming project, we will contact you directly.",
  retentionMonths: 12,
};

export async function hiringSettings() {
  return await db.hiringSettings.findUnique({ where: { id: "singleton" } }) ?? hiringDefaults;
}

export async function hiringRoles(database: Pick<typeof db, "hiringRole"> = db) {
  const rows = await database.hiringRole.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  function list(type: HiringType) {
    const roles = rows.filter((role) => role.type === type);
    return roles.length ? roles.map(({ name, fields, active }) => ({ name, active,
      fields: type === "TEAM" ? fieldGroups.find((key) => key === fields) as FieldGroup | undefined ?? null : null,
    })) : defaultRoles[type];
  }
  return { CREW: list("CREW"), TEAM: list("TEAM") };
}

export function hiringVerificationAvailable() {
  return process.env.NODE_ENV === "development" || Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
}

export async function publicHiring(): Promise<HiringPublic> {
  const [settings, roles] = await Promise.all([hiringSettings(), hiringRoles()]);
  const available = hiringVerificationAvailable();
  return {
    open: { CREW: available && settings.crewOpen && roles.CREW.some((role) => role.active), TEAM: available && settings.teamOpen && roles.TEAM.some((role) => role.active) },
    roles: { CREW: roles.CREW.filter((role) => role.active), TEAM: roles.TEAM.filter((role) => role.active) },
    closedMessage: available ? settings.closedMessage : hiringDefaults.closedMessage, retentionMonths: settings.retentionMonths,
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || undefined,
    filesAvailable: privateUploadAvailable(),
  };
}
