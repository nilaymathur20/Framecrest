import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in — Admin",
  robots: { index: false, follow: false },
};

/**
 * Sign-in page (server shell).
 *
 * Metadata lives here (server-only); the interactive form is a client
 * component. The API redirects back here with ?error=invalid or
 * ?error=locked on failure, which the form surfaces.
 */
export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}