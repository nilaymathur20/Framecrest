import bcrypt from "bcryptjs";

async function main() {
  if (process.stdin.isTTY) process.stderr.write("Enter the password followed by Enter, then end input (Ctrl+D or Ctrl+Z).\n");
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const password = Buffer.concat(chunks).toString().replace(/\r?\n$/, "");
  if (!password || Buffer.byteLength(password) > 72 || /[\r\n]/.test(password)) {
    throw new Error("Enter one password between 1 and 72 UTF-8 bytes.");
  }
  console.log(`ADMIN_PASSWORD_HASH="${await bcrypt.hash(password, 12)}"`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Password hashing failed.");
  process.exitCode = 1;
});
