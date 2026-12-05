"use client";

import { useEffect, useRef } from "react";

export function FormErrors({ title, message, errors, fields }: {
  title: string;
  message?: string;
  errors: Record<string, string>;
  fields: Record<string, { id: string; label: string }>;
}) {
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => { summary.current?.focus(); }, []);
  const items = Object.entries(errors).filter(([key, value]) => fields[key] && value);

  return (
    <div ref={summary} tabIndex={-1} className="form-errors">
      <p className="font-semibold">{title}</p>
      {message && <p>{message}</p>}
      {items.length > 0 && <ul>
        {items.map(([key, value]) => (
          <li key={key}>
            <button type="button" onClick={() => document.getElementById(fields[key].id)?.focus()}>
              {fields[key].label}: {value}
            </button>
          </li>
        ))}
      </ul>}
    </div>
  );
}
