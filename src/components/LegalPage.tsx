import { PublicHeader } from "./PublicHeader";
import { Footer } from "./Footer";
import { fetchSettings } from "./data";

export async function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const settings = await fetchSettings();
  return (
    <>
      <PublicHeader />
      <main className="legal-page flex-1">
        <article>
          <h1>{title}</h1>
          {children}
        </article>
      </main>
      <Footer settings={settings} />
    </>
  );
}
