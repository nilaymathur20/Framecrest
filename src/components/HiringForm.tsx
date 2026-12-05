"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { availableHiringAttachments, collaboration, callingCodes, craftExperience, creativeExperience, availability, hiringSteps, languages, maxHiringFileSize,
  roleFields, travel, type HiringPublic, type HiringType, type RoleField } from "@/lib/hiring-shared";
import { FormErrors } from "./FormErrors";
import { HiringTurnstile } from "./HiringTurnstile";
import { track } from "./track";

type Credit = { project: string; role: string; year: string };
type Uploaded = { id: string; filename: string; kind: string; mime: string };
type Draft = Record<string, unknown> & { primaryRole: string; otherRoles: string[]; languages: string[]; collaboration: string[];
  portfolio: string[]; credits: Credit[]; roleDetails: Record<string, string>; phoneCode: string; consent: boolean };
type Saved = { values: Draft; step: number; session: string; request: string; uploads: Uploaded[] };

const initial = (): Draft => ({
  name: "", stageName: "", email: "", phone: "", phoneCode: "+91", city: "", adult: false, primaryRole: "", otherRole: "",
  otherRoles: [], languages: [], collaboration: [], experience: "", ownsEquipment: "", equipment: "", software: "",
  availability: "", dates: "", travel: "", dayRate: "", portfolio: [""], credits: [], why: "", extraNote: "",
  bio: "", roleDetails: {}, consent: false, company: "",
});
const softwareSuggestions = ["DaVinci Resolve", "Premiere Pro", "After Effects", "Pro Tools", "Avid Media Composer", "Blender"];
const steps = ["About you", "Your role", "Availability and work", "Review and send"];
const titles: Record<string, string> = {
  name: "Full name", stageName: "Stage name", email: "Email", phone: "Phone / WhatsApp", phoneCode: "Country calling code",
  city: "City and state", adult: "I am 18 or older", primaryRole: "Primary role", otherRole: "Your role", otherRoles: "Other roles",
  languages: "Languages you work in", collaboration: "Type of collaboration", experience: "Experience", ownsEquipment: "Do you own equipment?",
  equipment: "Equipment list", software: "Software skills", availability: "Availability", dates: "Specific dates", travel: "Willing to travel",
  dayRate: "Expected day rate (INR)", portfolio: "Portfolio or sample links", credits: "Past credits", why: "Why Framecrest?",
  extraNote: "Anything else", bio: "Short bio", consent: "Consent",
};
const firstFields = ["name", "stageName", "email", "phoneCode", "phone", "city", "adult", "languages"];
const secondFields = ["primaryRole", "otherRole", "otherRoles", "experience", "ownsEquipment", "equipment", "software", "bio", "roleDetails"];

export function HiringForm({ type, settings, email, onComplete }: {
  type: HiringType; settings: HiringPublic; email: string; onComplete: () => void;
}) {
  const draftKey = "framecrest-application-" + type;
  const form = useForm<Draft>({ defaultValues: initial() });
  const values = useWatch({ control: form.control }) as Draft;
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [ref, setRef] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorCount, setErrorCount] = useState(0);
  const [problem, setProblem] = useState("");
  const [uploads, setUploads] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const [customCode, setCustomCode] = useState(false);
  const [softwareInput, setSoftwareInput] = useState("");
  const identity = useRef({ session: "", request: "" });
  const sent = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  const loadingFiles = useRef(false);
  const group = settings.roles[type].find((role) => role.name === values.primaryRole)?.fields ?? null;
  const roleOptions = settings.roles[type].map((role) => role.name);
  const fieldSets = group ? roleFields[group] : [];
  const labels = { ...titles, ...Object.fromEntries(fieldSets.map(({ name, label }) => ["roleDetails." + name, label])) };

  useEffect(() => {
    identity.current = { session: crypto.randomUUID(), request: crypto.randomUUID() };
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null") as Saved | null;
      if (saved?.values && saved.session && saved.request) {
        form.reset({ ...initial(), ...saved.values, consent: false, company: "" });
        setStep(Number.isInteger(saved.step) ? Math.max(0, Math.min(3, saved.step)) : 0);
        setUploads(Array.isArray(saved.uploads) ? saved.uploads : []);
        setCustomCode(!callingCodes.some(([code]) => code === saved.values.phoneCode));
        identity.current = { session: saved.session, request: saved.request };
      }
    } catch { /* A disabled browser store leaves the in-memory form usable. */ }
    setReady(true);
  }, [draftKey, form]);

  useEffect(() => {
    if (!ready || ref || sent.current) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({
        values: { ...values, consent: false, company: "" }, step, uploads, ...identity.current,
      } satisfies Saved));
    } catch { /* Storage is optional. */ }
  }, [ready, ref, values, step, uploads, draftKey]);

  useEffect(() => {
    if (focusHeading.current || ref) {
      title.current?.focus();
      focusHeading.current = false;
    }
  }, [step, ref]);

  function fieldId(name: string) { return "h-" + name.replaceAll(".", "-"); }
  function fieldError(name: string) { return errors[name] || Object.entries(errors).find(([key]) => key.startsWith(name + "."))?.[1]; }
  function described(name: string) { return fieldError(name) ? fieldId(name) + "-error" : undefined; }
  function inline(name: string) { return fieldError(name) ? <p className="field-error" id={fieldId(name) + "-error"}>{fieldError(name)}</p> : null; }
  function showErrors(next: Record<string, string>, message = "") {
    setErrors(next); setProblem(message); setErrorCount((count) => count + 1);
  }
  function go(next: number) { focusHeading.current = true; setStep(next); setErrors({}); setProblem(""); }

  function textField(name: string, options: { label?: string; max?: number; kind?: string; required?: boolean; autocomplete?: string } = {}) {
    const id = fieldId(name);
    const shared = { id, ...form.register(name), maxLength: options.max ?? 120, required: options.required,
      "aria-invalid": Boolean(fieldError(name)), "aria-describedby": described(name), className: "admin-input" };
    return <div key={name} className="grid gap-1 text-sm">
      <label htmlFor={id}>{options.label ?? labels[name]}{options.required ? "" : " (optional)"}</label>
      {options.kind === "textarea" ? <textarea {...shared} rows={4} /> : <input {...shared} type={options.kind ?? "text"} autoComplete={options.autocomplete} />}
      {inline(name)}
    </div>;
  }

  function selectField(name: string, options: readonly string[], label = labels[name]) {
    return <div className="grid gap-1 text-sm">
      <label htmlFor={fieldId(name)}>{label}</label>
      <select id={fieldId(name)} required aria-invalid={Boolean(fieldError(name))} aria-describedby={described(name)}
        className="admin-input" {...form.register(name)}
        onChange={(event) => {
          form.setValue(name, event.target.value);
          if (name === "primaryRole") {
            form.setValue("roleDetails", {});
            form.setValue("otherRoles", values.otherRoles.filter((item) => item !== event.target.value));
            setUploads([]);
          }
        }}>
        <option value="">Choose</option>{options.map((option) => <option key={option}>{option}</option>)}
      </select>
      {inline(name)}
    </div>;
  }

  function choices(name: "otherRoles" | "collaboration" | "languages", options: readonly string[], max: number) {
    const checked = values[name] ?? [];
    return <fieldset className="hiring-choices">
      <legend>{labels[name]}{name === "otherRoles" ? " (optional, up to 3)" : ""}</legend>
      <div className="flex max-h-52 flex-wrap gap-1 overflow-auto" id={fieldId(name)} tabIndex={-1}>
        {options.map((option) => <label key={option} className="flex min-h-11 items-center gap-2 border border-white/25 px-2 text-sm">
          <input type="checkbox" checked={checked.includes(option)} disabled={!checked.includes(option) && checked.length >= max}
            aria-describedby={described(name)}
            onChange={(event) => form.setValue(name, event.target.checked ? [...checked, option] : checked.filter((value) => value !== option))} />
          {option}
        </label>)}
      </div>
      {inline(name)}
    </fieldset>;
  }

  function softwareTags() {
    return String(form.getValues("software") ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
  }

  function addSoftware() {
    const next = [...new Set([...softwareTags(), ...softwareInput.split(",").map((tag) => tag.trim()).filter(Boolean)])].slice(0, 10).join(", ");
    if (next.length > 300) return;
    form.setValue("software", next);
    setSoftwareInput("");
  }

  function validate(index: number) {
    const payload = { ...form.getValues(), portfolio: form.getValues("portfolio").filter(Boolean) };
    const result = hiringSteps(type, group)[index].safeParse(payload);
    if (result.success) return null;
    return Object.fromEntries(result.error.issues.map(({ path, message }) => [path.join("."), message]));
  }

  async function addFiles(event: ChangeEvent<HTMLInputElement>, kind: string, max: number) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || loadingFiles.current) return;
    if (uploads.length + files.length > 4 || uploads.filter((file) => file.kind === kind).length + files.length > max) {
      showErrors({}, `Choose up to ${max} for this file type.`); return;
    }
    if (files.some((file) => file.size === 0 || file.size > maxHiringFileSize)) { showErrors({}, "Each file must be at most 5 MB."); return; }
    loadingFiles.current = true;
    setProblem("");
    try {
      for (const file of files) {
        setUploading(file.name);
        const signed = await fetch("/api/applications/upload-url", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, session: identity.current.session, kind, filename: file.name, mime: file.type, size: file.size }) });
        const result = await signed.json();
        if (!signed.ok) throw Error(result.error ?? "Could not start the upload.");
        const uploaded = await fetch(result.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        if (!uploaded.ok) throw Error("Upload failed. Choose the file to retry.");
        setUploads((current) => [...current, { id: result.id, filename: file.name, kind, mime: file.type }]);
      }
    } catch (error) { showErrors({}, error instanceof Error ? error.message : "Upload failed. Please retry."); }
    finally { loadingFiles.current = false; setUploading(""); }
  }

  async function submit() {
    if (sent.current || loadingFiles.current) return;
    if (step < 3) {
      if (step === 1 && softwareInput.trim()) addSoftware();
      const problems = validate(step);
      if (problems) showErrors(problems, "Review the fields below.");
      else go(step + 1);
      return;
    }
    for (let index = 0; index < 3; index++) {
      const problems = validate(index);
      if (problems) { setStep(index); showErrors(problems); return; }
    }
    if (!values.consent) { showErrors({ consent: "Consent is required before sending" }); return; }
    if (settings.turnstileSiteKey && !token) { showErrors({}, "Complete the spam check before sending."); return; }
    sent.current = true;
    setSubmitting(true);
    setProblem("");
    setErrors({});
    try {
      const response = await fetch(`/api/applications/${type.toLowerCase()}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form.getValues(), portfolio: values.portfolio.filter(Boolean), requestId: identity.current.request,
          uploadSession: identity.current.session, uploads: uploads.map((file) => file.id), token: token || undefined }),
      });
      const result = await response.json();
      if (!response.ok) {
        const details = result.details ?? {};
        const first = Object.keys(details)[0]?.split(".")[0];
        if (first && first !== "consent") setStep(firstFields.includes(first) ? 0 : secondFields.includes(first) ? 1 : 2);
        showErrors(details, result.error === "Validation failed" ? "" : result.error);
        return;
      }
      try { sessionStorage.removeItem(draftKey); } catch {}
      setRef(result.ref);
      track("apply_submit", undefined, type.toLowerCase());
    } catch { showErrors({}, "Could not send your application. Your answers are still here. Try again."); }
    finally { sent.current = false; setSubmitting(false); setToken(""); setChallenge((value) => value + 1); }
  }

  if (ref) return <div className="grid gap-4 py-4">
    <h3 ref={title} tabIndex={-1} className="stamp">Application received</h3>
    <p>Reference <strong className="font-mono">{ref}</strong></p>
    <p>Keep this number. If your experience fits an upcoming project, the studio will contact you directly.</p>
    <button type="button" className="brut-toggle w-fit" onClick={onComplete}>Done</button>
  </div>;
  if (!ready) return <p role="status">Loading your application…</p>;

  const fieldMap = Object.fromEntries(Object.keys(errors).map((name) => {
    const field = name.startsWith("roleDetails.") ? name : name.split(".")[0];
    return [name, { id: fieldId(field), label: labels[field] ?? field }];
  }));

  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }} className="grid gap-4" aria-busy={submitting}>
      <div>
        <p className="text-sm text-white/75">Step {step + 1} of 4</p>
        {step === 0 && <p className="mt-1 text-sm text-white/70">Draft answers are saved in this browser tab so you can refresh without losing your place.</p>}
        <progress aria-label="Application progress" value={step + 1} max={4} className="w-full accent-red" />
        <h3 ref={title} tabIndex={-1} className="mt-2 text-xl font-semibold">{steps[step]}</h3>
      </div>
      {(Object.keys(errors).length > 0 || problem) && <FormErrors key={errorCount} title="Check your application" errors={errors} message={problem} fields={fieldMap} />}
      <fieldset disabled={submitting} className="grid min-w-0 gap-4">
        <legend className="sr-only">{steps[step]}</legend>
        {step === 0 && <>
          {textField("name", { required: true, autocomplete: "name" })}
          {type === "TEAM" && textField("stageName")}
          {textField("email", { required: true, kind: "email", max: 200, autocomplete: "email" })}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Country code<select className="admin-input" value={customCode ? "other" : values.phoneCode}
              onChange={(event) => { const code = event.target.value; setCustomCode(code === "other"); form.setValue("phoneCode", code === "other" ? "+" : code); }}>
              {callingCodes.map(([code, country]) => <option key={code} value={code}>{country}{code === "other" ? "" : ` (${code})`}</option>)}
            </select></label>
            {customCode && textField("phoneCode", { required: true, kind: "tel", max: 5 })}
            {textField("phone", { required: true, kind: "tel", max: 24, autocomplete: "tel-national" })}
          </div>
          {textField("city", { required: true, max: 140 })}
          {type === "TEAM" && choices("languages", languages, languages.length)}
          <label className="flex min-h-11 items-center gap-3 text-sm"><input id={fieldId("adult")} type="checkbox" required {...form.register("adult")} aria-describedby={described("adult")} />{titles.adult}</label>
          {inline("adult")}
        </>}
        {step === 1 && <>
          {selectField("primaryRole", roleOptions)}
          {values.primaryRole === "Other" && textField("otherRole", { required: true })}
          {choices("otherRoles", roleOptions.filter((role) => role !== values.primaryRole && role !== "Other"), 3)}
          {selectField("experience", type === "CREW" ? craftExperience : creativeExperience)}
          {type === "CREW" ? <>
            {selectField("ownsEquipment", ["Yes", "No"])}
            {values.ownsEquipment === "Yes" && textField("equipment", { kind: "textarea", max: 1000, required: true })}
            <div className="grid gap-2 text-sm">
              <label htmlFor={fieldId("software")}>Software skills (optional)</label>
              <div className="flex flex-wrap gap-2">
                <input id={fieldId("software")} className="admin-input min-w-0 flex-1" list="hiring-software" maxLength={60}
                  value={softwareInput} onChange={(event) => setSoftwareInput(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addSoftware(); } }} />
                <datalist id="hiring-software">{softwareSuggestions.map((item) => <option key={item} value={item} />)}</datalist>
                <button type="button" className="brut-toggle" disabled={!softwareInput.trim()} onClick={addSoftware}>Add skill</button>
              </div>
              <div className="flex flex-wrap gap-2">{softwareTags().map((tag) => <button key={tag} type="button" className="brut-toggle"
                aria-label={`Remove ${tag}`} onClick={() => form.setValue("software", softwareTags().filter((entry) => entry !== tag).join(", "))}>{tag} [X]</button>)}</div>
              {inline("software")}
            </div>
          </> : <>
            {textField("bio", { kind: "textarea", max: 500, required: true })}
            {fieldSets.map((field: RoleField) => textField("roleDetails." + field.name, {
              label: field.label, kind: field.kind, required: field.required, max: field.max ?? (field.kind === "url" ? 500 : field.kind === "textarea" ? 600 : 180),
            }))}
          </>}
        </>}
        {step === 2 && <>
          {selectField("availability", availability)}
          {values.availability === "Specific dates" && textField("dates", { required: true, max: 180 })}
          {type === "CREW" ? <>{selectField("travel", travel)}{textField("dayRate", { max: 100 })}</> : choices("collaboration", collaboration, 4)}
          <fieldset id={fieldId("portfolio")} tabIndex={-1} className="grid min-w-0 gap-2">
            <legend className="mb-2 text-sm">Portfolio, reel or sample links · at least one</legend>
            {(values.portfolio ?? []).map((link, index) => <div className="flex flex-wrap items-end gap-2" key={index}>
              <label className="min-w-0 flex-1 text-sm">Link {index + 1}<input className="admin-input" type="url" value={link} maxLength={500}
                aria-invalid={Boolean(fieldError("portfolio"))}
                onChange={(event) => form.setValue("portfolio", values.portfolio.map((entry, i) => i === index ? event.target.value : entry))} /></label>
              {values.portfolio.length > 1 && <button className="brut-toggle" type="button" onClick={() => form.setValue("portfolio", values.portfolio.filter((_, i) => i !== index))}>Remove</button>}
            </div>)}
            {values.portfolio.length < 5 && <button className="brut-toggle w-fit" type="button" onClick={() => form.setValue("portfolio", [...values.portfolio, ""])}>Add link</button>}
            {inline("portfolio")}
          </fieldset>
          <fieldset id={fieldId("credits")} tabIndex={-1} className="grid gap-2">
            <legend className="text-sm">Past credits (optional)</legend>
            {(values.credits ?? []).map((credit, index) => <fieldset key={index} className="grid gap-2 border border-white/25 p-2 sm:grid-cols-3">
              <legend className="text-sm">Credit {index + 1}</legend>
              {(["project", "role", "year"] as const).map((key) => <label key={key} className="grid gap-1 text-sm capitalize">{key}
                <input maxLength={key === "year" ? 4 : key === "role" ? 100 : 120} className="admin-input" value={credit[key]}
                  onChange={(event) => form.setValue("credits", values.credits.map((entry, i) => i === index ? { ...entry, [key]: event.target.value } : entry))} /></label>)}
              <button className="brut-toggle w-fit" type="button" onClick={() => form.setValue("credits", values.credits.filter((_, i) => i !== index))}>Remove credit</button>
            </fieldset>)}
            {values.credits.length < 5 && <button className="brut-toggle w-fit" type="button"
              onClick={() => form.setValue("credits", [...values.credits, { project: "", role: "", year: "" }])}>Add credit</button>}
            {inline("credits")}
          </fieldset>
          {settings.filesAvailable && availableHiringAttachments(type, group).map(({ kind, label, accept, max }) => <div key={kind} className="grid gap-2 text-sm">
            <label className="grid gap-1">{label} (optional, 5 MB per file)
              <input type="file" className="min-h-11" accept={accept} multiple={max > 1} disabled={Boolean(uploading)} onChange={(event) => void addFiles(event, kind, max)} />
            </label>
          </div>)}
          {uploading && <p role="status">Uploading {uploading}…</p>}
          {uploads.length > 0 && <ul className="grid gap-1">
            {uploads.map((file) => <li key={file.id} className="flex items-center gap-3 text-sm"><span className="min-w-0 flex-1 break-all">{file.filename}</span>
              <button type="button" className="brut-toggle" disabled={Boolean(uploading)} onClick={() => setUploads((current) => current.filter((entry) => entry.id !== file.id))}>Remove</button>
            </li>)}
          </ul>}
          {type === "CREW" ? textField("extraNote", { max: 600, kind: "textarea" }) : textField("why", { max: 500, kind: "textarea" })}
        </>}
        {step === 3 && <>
          {[firstFields, secondFields, ["availability", "dates", "travel", "dayRate", "portfolio", "credits", "collaboration", "extraNote", "why"]].map((keys, index) => (
            <section key={index} className="border-2 border-white/25 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{steps[index]}</h4>
                <button type="button" className="brut-toggle" onClick={() => go(index)}>Edit {steps[index].toLowerCase()}</button></div>
              <dl className="mt-2 grid gap-2 text-sm">
                {keys.flatMap((key) => {
                  const value = values[key];
                  if (!value || (Array.isArray(value) && !value.length) || (key === "equipment" && values.ownsEquipment !== "Yes") ||
                    (key === "dates" && values.availability !== "Specific dates")) return [];
                  if (key === "roleDetails") return fieldSets.filter(({ name }) => values.roleDetails[name]).map(({ name, label }) =>
                    <div key={name}><dt className="text-white/70">{label}</dt><dd className="break-words">{values.roleDetails[name]}</dd></div>);
                  const display = key === "credits" ? values.credits.map((credit) => `${credit.project} · ${credit.role} · ${credit.year}`).join("; ") :
                    Array.isArray(value) ? value.filter(Boolean).join(", ") : value === true ? "Confirmed" : String(value);
                  return [<div key={key}><dt className="text-white/70">{labels[key]}</dt><dd className="break-words">{display}</dd></div>];
                })}
              </dl>
              {index === 2 && uploads.length > 0 && <p className="mt-2 break-words text-sm">Files: {uploads.map((file) => file.filename).join(", ")}</p>}
            </section>
          ))}
          <p className="text-sm text-white/85">Studio reviewers use your answers and files to consider you for work. Rejected or archived applications are scheduled for deletion after {settings.retentionMonths} months. To request deletion, email <a href={`mailto:${email}`} className="underline">{email}</a>. <a className="underline" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a></p>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input id={fieldId("consent")} className="mt-1" type="checkbox" required {...form.register("consent")} aria-describedby={described("consent")} />
            I agree that Framecrest Studios may store and use this information to consider me for work.
          </label>
          {inline("consent")}
          {settings.turnstileSiteKey && <HiringTurnstile key={challenge} siteKey={settings.turnstileSiteKey} onToken={setToken} />}
        </>}
      </fieldset>
      <div className="absolute -left-[9999px]" aria-hidden="true"><label>Company<input autoComplete="off" tabIndex={-1} {...form.register("company")} /></label></div>
      <div className="flex flex-wrap justify-between gap-2 border-t-2 border-white/25 pt-3">
        {step > 0 && <button type="button" className="brut-toggle" disabled={submitting || Boolean(uploading)} onClick={() => go(step - 1)}>Back</button>}
        <button type="submit" className="brut-toggle ml-auto bg-red" disabled={submitting || Boolean(uploading)}>
          {submitting ? "Sending…" : step === 3 ? "Send application" : "Next"}
        </button>
      </div>
    </form>
  );
}
