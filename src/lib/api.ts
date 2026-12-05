import { NextResponse } from "next/server";

export function ok<T>(data: T, status = 200, headers?: HeadersInit) {
  return NextResponse.json(data, { status, headers });
}

export function fail(error: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Shape of an invalid body/zod result. */
export function fromZodError(err: { issues: { path: PropertyKey[]; message: string }[] }) {
  const details: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!details[key]) details[key] = issue.message;
  }
  return NextResponse.json({ error: "Validation failed", details }, { status: 422 });
}

/** Parse and validate a JSON body safely (returns null on malformed JSON). */
export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}