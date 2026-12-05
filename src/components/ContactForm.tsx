"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { HiringTurnstile } from "./HiringTurnstile";
import { FormErrors } from "./FormErrors";
import { track } from "./track";

const contactFields = {
  name: { id: "contact-name", label: "Name", max: 120, type: "text" },
  email: { id: "contact-email", label: "Email", max: 200, type: "email" },
  subject: { id: "contact-subject", label: "Subject", max: 200, type: "text" },
  message: { id: "contact-message", label: "Message", max: 10000 },
} as const;

export function ContactForm({ siteKey }: { siteKey?: string }) {
  const reportIssue = useSearchParams().get("topic") === "site-issue";
  return <ContactFields key={String(reportIssue)} reportIssue={reportIssue} siteKey={siteKey} />;
}

function ContactFields({ reportIssue, siteKey }: { reportIssue: boolean; siteKey?: string }) {
  const empty = { name: "", email: "", subject: reportIssue ? "Website issue" : "", message: "" };
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  const [company, setCompany] = useState("");
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnToForm = useRef(false);

  useEffect(() => {
    if (submitted) heading.current?.focus();
    else if (returnToForm.current) document.getElementById(contactFields.name.id)?.focus();
  }, [submitted]);

  function change(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || (siteKey && !token)) return;
    const local: Record<string, string> = {};
    if (!values.name.trim()) local.name = "Enter your name.";
    if (!event.currentTarget.querySelector<HTMLInputElement>("#contact-email")?.validity.valid || !values.email.trim()) local.email = "Enter a valid email address.";
    if (values.message.trim().length < 10) local.message = "Enter a message of at least 10 characters.";
    if (Object.keys(local).length) {
      setAttempt((current) => current + 1);
      setProblem("");
      setErrors(local);
      return;
    }
    busy.current = true;
    setSubmitting(true);
    setAttempt((current) => current + 1);
    setErrors({});
    setProblem("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, company, token }),
      });
      if (response.ok) {
        if (!company) track("contact_submit");
        setSubmitted(true);
        setValues(empty);
        setCompany("");
        return;
      }
      const result = await response.json().catch(() => null);
      if (response.status === 422 && result?.details) setErrors(result.details);
      else setProblem(result?.error ?? "Try sending again, or use the email address on this page.");
    } catch {
      setProblem("Check your connection and try again. Your message is still in the form.");
    } finally {
      if (siteKey) { setToken(""); setChallenge((current) => current + 1); }
      busy.current = false;
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="contact-received p-8 text-center">
        <h2 ref={heading} tabIndex={-1} className="stamp text-xl">Message received</h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed">The studio may reply at the email address you provided.</p>
        <button type="button" onClick={() => { returnToForm.current = true; setSubmitted(false); }} className="brut-toggle mt-6">
          Send another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={submitting} className="flex flex-col gap-4">
      {(problem || Object.values(errors).some(Boolean)) && (
        <FormErrors key={attempt} title={problem ? "Message not sent" : "Check the highlighted fields"}
          message={problem} errors={errors} fields={contactFields} />
      )}
      {reportIssue && <p>Include the page, what happened, and how to reproduce the issue. Leave out passwords and other sensitive details.</p>}
      <fieldset disabled={submitting} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <legend className="sr-only">Your message</legend>
        {(["name", "email", "subject"] as const).map((field) => {
          const { id, label, max, type } = contactFields[field];
          return (
            <div key={field} className={field === "subject" ? "sm:col-span-2" : ""}>
              <label htmlFor={id} className="mb-2 block text-sm">{label}{field === "subject" ? " (optional)" : ""}</label>
              <input id={id} name={field} type={type} autoComplete={field === "subject" ? undefined : field}
                required={field !== "subject"} maxLength={max} value={values[field]} onChange={(event) => change(field, event.target.value)}
                aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? id + "-error" : undefined}
                className="form-control w-full px-4 py-3 text-sm" />
              {errors[field] && <p id={id + "-error"} className="field-error">{errors[field]}</p>}
            </div>
          );
        })}
        <div className="sm:col-span-2">
          <label htmlFor={contactFields.message.id} className="mb-2 block text-sm">Message</label>
          <textarea id={contactFields.message.id} name="message" required rows={6} maxLength={contactFields.message.max}
            aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "contact-message-error" : undefined}
            value={values.message} onChange={(event) => change("message", event.target.value)}
            className="form-control w-full resize-y px-4 py-3 text-sm" />
          {errors.message && <p id="contact-message-error" className="field-error">{errors.message}</p>}
        </div>
      </fieldset>
      <div aria-hidden className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="company">Company (leave this blank)</label>
        <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" value={company} onChange={(event) => setCompany(event.target.value)} />
      </div>
      <p>We use your details to respond to your message. <Link className="underline" href="/privacy">Privacy Policy</Link></p>
      {siteKey && <HiringTurnstile key={challenge} siteKey={siteKey} action="contact" onToken={setToken} />}
      <div>
        <button type="submit" disabled={submitting || Boolean(siteKey && !token)} className="brut-toggle">
          {submitting ? "Sending…" : reportIssue ? "Report issue" : "Send message"}
        </button>
      </div>
    </form>
  );
}
