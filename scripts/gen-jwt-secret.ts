// Generates a JWT_SECRET suitable for the .env file.
// Usage: npx tsx scripts/gen-jwt-secret.ts
import { randomBytes } from "crypto";

console.log("JWT_SECRET=" + randomBytes(48).toString("base64url"));