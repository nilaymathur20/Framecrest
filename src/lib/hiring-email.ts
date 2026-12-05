export function hiringEmailAvailable() {
  return Boolean(process.env.RESEND_API_KEY && process.env.HIRING_EMAIL_FROM);
}

export async function sendHiringEmail(to: string[], subject: string, text: string, idempotencyKey: string) {
  if (!to.length || !hiringEmailAvailable()) return;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ from: process.env.HIRING_EMAIL_FROM, to, subject, text }),
    });
    if (!response.ok) console.error("Hiring email delivery failed", response.status);
  } catch { console.error("Hiring email delivery failed"); }
}
