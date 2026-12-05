export function AdminSkeleton({ mode }: { mode: "dashboard" | "films" | "messages" }) {
  const bar = "animate-pulse rounded-md bg-white/10 motion-reduce:animate-none";
  return (
    <div role="status" aria-label={`Loading ${mode}`} className="mx-auto max-w-6xl">
      <div aria-hidden="true">
        <div className={`${bar} h-8 w-40`} />
        {mode === "dashboard" && (
          <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className={`${bar} h-24`} />)}
          </div>
        )}
        <div className={`mt-5 grid gap-4 ${mode === "films" ? "" : "md:grid-cols-2"}`}>
          {Array.from({ length: mode === "films" ? 5 : 2 }, (_, index) => (
            <div key={index} className={`${bar} ${mode === "films" ? "h-17" : "h-64"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
