// Parses the DB's newline-separated body into an array of non-empty paragraphs.
export function paragraphs(body: string | null | undefined): string[] {
  if (!body) return [];
  return body
    .split(/\n{2,}|\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}