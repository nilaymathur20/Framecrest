import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin-page-guard";
import { db } from "@/lib/db";
import { applicationOrder, applicationWhere, parseApplicationFilters, readApplication } from "@/lib/application-review";
import { hiringSettings } from "@/lib/hiring-config";
import { roleFields, statusLabel, type FieldGroup } from "@/lib/hiring-shared";
import { ApplicationReviewForm } from "@/components/admin/ApplicationReviewForm";
import { HiringAttachments } from "@/components/admin/HiringAttachments";

export const metadata: Metadata = { title: "Review application" };
export const instant = false;

const labels: Record<string, string> = {
  stageName: "Stage name", languages: "Languages", adult: "18 or older", ownsEquipment: "Own equipment", equipment: "Equipment",
  otherRoles: "Other roles", software: "Software skills", travel: "Willing to travel", dayRate: "Expected day rate (INR)", extraNote: "Applicant note",
  why: "Why Framecrest?", bio: "Short bio", collaboration: "Collaboration", availability: "Availability", dates: "Specific dates",
  portfolio: "Work samples", credits: "Past credits",
};

function answer(value: unknown): React.ReactNode {
  if (Array.isArray(value)) return <ul className="ml-5 list-disc">{value.map((item, index) => <li key={index}>{answer(item)}</li>)}</ul>;
  if (value && typeof value === "object") {
    const item = value as Record<string, unknown>;
    return [item.project, item.role, item.year].filter(Boolean).join(" · ");
  }
  if (typeof value === "string" && /^https?:\/\//i.test(value)) return <a className="break-all underline" href={value} target="_blank" rel="noopener noreferrer nofollow">{value}</a>;
  return value === true ? "Confirmed" : value === false ? "No" : String(value ?? "");
}

export default async function ApplicationPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-z\d]{16,60}$/i.test(id)) notFound();
  const [application, settings] = await Promise.all([readApplication(id), hiringSettings()]);
  if (!application) notFound();
  const parsed = parseApplicationFilters(query);
  const filters = parsed.success ? parsed.data : { sort: "newest" as const, page: 1 };
  const queryString = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string")).toString();
  const listUrl = "/adminframe/applications" + (queryString ? "?" + queryString : "");
  const [duplicates, adjacent] = await Promise.all([
    db.application.findMany({ where: { emailHash: application.emailHash, id: { not: id } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, ref: true } }),
    db.application.findMany({ where: applicationWhere(filters), orderBy: applicationOrder(filters.sort), take: 10000, select: { id: true } }),
  ]);
  const position = adjacent.findIndex((row) => row.id === id);
  const previous = position > 0 ? adjacent[position - 1] : null;
  const next = position >= 0 ? adjacent[position + 1] : null;
  const destination = (applicationId: string) => `/adminframe/applications/${applicationId}${queryString ? "?" + queryString : ""}`;
  const fields = application.details as Record<string, unknown>;
  const specific = (fields.roleDetails ?? {}) as Record<string, unknown>;
  const group = roleFields[fields.roleFieldSet as FieldGroup] ?? [];
  const details = Object.entries(labels).filter(([key]) => fields[key] && (!Array.isArray(fields[key]) || fields[key].length));
  const reply = new URLSearchParams({ subject: `Framecrest application ${application.ref}`, body: `Hello ${application.name},\n\nThank you for applying to Framecrest Studios.\n\n` });

  return <section className="mx-auto max-w-7xl">
    <nav aria-label="Application navigation" className="mb-4 flex flex-wrap gap-2">
      <Link href={listUrl} className="brut-toggle">Applications</Link>
      {previous && <Link prefetch={false} href={destination(previous.id)} className="brut-toggle">Previous applicant</Link>}
      {next && <Link prefetch={false} href={destination(next.id)} className="brut-toggle">Next applicant</Link>}
    </nav>
    <header className="mb-4 grid gap-2">
      <p className="font-mono text-sm">{application.ref} · {application.type} · {statusLabel(application.status)}</p>
      <h1 className="break-words">{application.name}</h1>
      <p className="break-words">{application.primaryRole} · {application.city} · {application.experience}</p>
    </header>
    {duplicates.length > 0 && <section className="admin-panel mb-4 p-3">
      <h2 className="font-semibold">Repeat applicant</h2>
      <p className="text-sm">Other applications from this email address:</p>
      <div className="mt-2 flex flex-wrap gap-2">{duplicates.map((row) => <Link prefetch={false} className="brut-toggle" key={row.id} href={destination(row.id)}>{row.ref}</Link>)}</div>
    </section>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-4">
        <section className="admin-panel p-4">
          <h2 className="text-xl font-semibold">Contact</h2>
          <p className="mt-2 break-all">{application.email} · <a className="underline" href={`tel:${application.phone}`}>{application.phone}</a></p>
          <p className="mt-1 text-sm text-white/75">Consent recorded {application.consentAt.toISOString().slice(0, 10)} UTC</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="brut-toggle" href={`mailto:${encodeURIComponent(application.email)}?${reply}`}>Reply by email</a>
            <a className="brut-toggle" href={`https://wa.me/${application.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          </div>
        </section>
        <section className="admin-panel p-4">
          <h2 className="text-xl font-semibold">Answers</h2>
          <dl className="mt-3 grid gap-3">
            {details.map(([key, label]) => <div key={key}><dt className="text-sm text-white/75">{label}</dt><dd className="whitespace-pre-wrap break-words">{answer(fields[key])}</dd></div>)}
            {group.map(({ name, label }) => specific[name] ? <div key={name}><dt className="text-sm text-white/75">{label}</dt><dd className="whitespace-pre-wrap break-words">{answer(specific[name])}</dd></div> : null)}
          </dl>
        </section>
        <HiringAttachments applicationId={id} files={application.attachments} />
        <section className="admin-panel p-4">
          <h2 className="text-xl font-semibold">Activity</h2>
          <ol className="mt-2 divide-y divide-white/25">{application.events.map((event) => <li className="grid gap-1 py-2 text-sm" key={event.id}>
            <span className="capitalize">{event.action.replaceAll("_", " ")}{event.from || event.to ? ` · ${event.from ?? "—"} → ${event.to ?? "—"}` : ""}</span>
            <span className="break-all text-white/70">{event.actor} · <time dateTime={event.createdAt.toISOString()}>{event.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</time></span>
          </li>)}</ol>
        </section>
      </div>
      <ApplicationReviewForm id={id} refNumber={application.ref} status={application.status} rating={application.rating}
        assignedTo={application.assignedTo} tags={application.tags} reviewers={settings.reviewers} listUrl={listUrl}
        notes={application.notes.map((note) => ({ ...note, createdAt: note.createdAt.toISOString() }))} />
    </div>
  </section>;
}
