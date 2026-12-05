"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { applicationTypes, fieldGroups, type HiringRoleOption, type HiringType } from "@/lib/hiring-shared";
import { useToast } from "./ToastProvider";

type Settings = {
  crewOpen: boolean; teamOpen: boolean; closedMessage: string; reviewers: string[]; notifyEmails: string[];
  confirmEmailEnabled: boolean; confirmationText: string; retentionMonths: number;
};

export function HiringSettingsForm({ settings, roles: initial, emailAvailable, verificationAvailable }: {
  settings: Settings; roles: Record<HiringType, HiringRoleOption[]>; emailAvailable: boolean; verificationAvailable: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [roles, setRoles] = useState(initial);
  const [saving, setSaving] = useState("");
  const [problem, setProblem] = useState("");

  async function submit(section: "settings" | "roles", data: unknown) {
    setSaving(section);
    setProblem("");
    try {
      const response = await fetch("/api/admin/hiring-" + section, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const body = await response.json();
      if (!response.ok) {
        setProblem(Object.values(body.details ?? {}).join(". ") || body.error || "Could not save");
        return;
      }
      toast(section === "settings" ? "Hiring settings saved" : "Hiring roles saved");
      router.refresh();
    } catch { setProblem("Could not save. Try again."); }
    finally { setSaving(""); }
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const list = (name: string) => String(form.get(name) ?? "").split(/[,\n]/).map((entry) => entry.trim()).filter(Boolean);
    void submit("settings", {
      crewOpen: form.has("crewOpen"), teamOpen: form.has("teamOpen"), closedMessage: String(form.get("closedMessage")),
      reviewers: list("reviewers"), notifyEmails: list("notifyEmails"), confirmEmailEnabled: form.has("confirmEmailEnabled"),
      confirmationText: String(form.get("confirmationText")), retentionMonths: Number(form.get("retentionMonths")),
    });
  }

  function edit(type: HiringType, index: number, update: Partial<HiringRoleOption>) {
    setRoles((current) => ({ ...current, [type]: current[type].map((role, i) => i === index ? { ...role, ...update } : role) }));
  }

  function move(type: HiringType, index: number, offset: number) {
    setRoles((current) => {
      const next = [...current[type]];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return { ...current, [type]: next };
    });
  }

  return (
    <div className="grid gap-5">
      {problem && <p className="admin-panel field-error p-3" role="alert">{problem}</p>}
      <form onSubmit={saveSettings} className="admin-panel grid gap-3 p-4">
        <h2 className="text-xl font-semibold">Applications and review</h2>
        {!verificationAvailable && <p className="text-sm text-warning">Production applications stay closed until spam verification is configured.</p>}
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="crewOpen" defaultChecked={settings.crewOpen} />Crew applications open</label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="teamOpen" defaultChecked={settings.teamOpen} />Team applications open</label>
        <label className="grid gap-1 text-sm">Closed message<textarea className="admin-input" name="closedMessage" maxLength={500} required defaultValue={settings.closedMessage} /></label>
        <label className="grid gap-1 text-sm">Reviewer names, one per line<textarea className="admin-input" name="reviewers" defaultValue={settings.reviewers.join("\n")} /></label>
        <label className="grid gap-1 text-sm">Keep rejected and archived applications for (months)
          <input type="number" className="admin-input max-w-40" name="retentionMonths" min={1} max={36} required defaultValue={settings.retentionMonths} />
        </label>
        <h2 className="mt-2 text-xl font-semibold">Email</h2>
        {!emailAvailable && <p className="text-sm text-white/75">Email delivery is unconfigured. These preferences take effect once the service is connected.</p>}
        <label className="grid gap-1 text-sm">Notification addresses, one per line<textarea className="admin-input" name="notifyEmails" defaultValue={settings.notifyEmails.join("\n")} /></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="confirmEmailEnabled" defaultChecked={settings.confirmEmailEnabled} />Send applicant confirmations</label>
        <label className="grid gap-1 text-sm">Confirmation text<textarea className="admin-input" name="confirmationText" required maxLength={1000} defaultValue={settings.confirmationText} /></label>
        <button type="submit" className="brut-toggle w-fit bg-red" disabled={Boolean(saving)}>{saving === "settings" ? "Saving…" : "Save settings"}</button>
      </form>
      <form onSubmit={(event) => { event.preventDefault(); void submit("roles", roles); }} className="admin-panel grid gap-3 p-4">
        <h2 className="text-xl font-semibold">Role lists</h2>
        <p className="text-sm text-white/75">Uncheck a role to hide it from new applications. Existing applications keep their original answers.</p>
        {applicationTypes.map((type) => <details key={type} className="border border-white/25 p-3">
          <summary className="min-h-11 cursor-pointer py-2">{type === "CREW" ? "Crew roles" : "Team roles"} · {roles[type].length}</summary>
          <ul className="grid gap-2">
            {roles[type].map((role, index) => <li key={index} className="grid gap-2 border border-white/20 p-2 sm:grid-cols-[1fr_auto]">
              <label className="grid gap-1 text-sm">Role name<input className="admin-input" value={role.name} maxLength={120} required
                onChange={(event) => edit(type, index, { name: event.target.value })} /></label>
              {type === "TEAM" && <label className="grid gap-1 text-sm">Extra questions<select className="admin-input" value={role.fields ?? ""}
                onChange={(event) => edit(type, index, { fields: fieldGroups.find((key) => key === event.target.value) ?? null })}>
                <option value="">None</option>{fieldGroups.map((group) => <option key={group}>{group}</option>)}
              </select></label>}
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={role.active} onChange={(event) => edit(type, index, { active: event.target.checked })} />Visible</label>
                <button className="brut-toggle" type="button" disabled={index === 0} onClick={() => move(type, index, -1)} aria-label={`Move ${role.name} up`}>Up</button>
                <button className="brut-toggle" type="button" disabled={index === roles[type].length - 1} onClick={() => move(type, index, 1)} aria-label={`Move ${role.name} down`}>Down</button>
                <button className="brut-toggle" type="button" disabled={roles[type].length < 2} onClick={() =>
                  setRoles((current) => ({ ...current, [type]: current[type].filter((_, i) => i !== index) }))}>Remove</button>
              </div>
            </li>)}
          </ul>
          <button className="brut-toggle mt-2" type="button" disabled={roles[type].length >= 60} onClick={() =>
            setRoles((current) => ({ ...current, [type]: [...current[type], { name: "", fields: null, active: true }] }))}>Add role</button>
        </details>)}
        <button type="submit" className="brut-toggle w-fit bg-red" disabled={Boolean(saving)}>{saving === "roles" ? "Saving…" : "Save roles"}</button>
      </form>
    </div>
  );
}
