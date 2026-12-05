export function FramecrestMark({
  className = "",
  prominent = false,
}: {
  className?: string;
  prominent?: boolean;
  tm?: boolean;
}) {
  return (
    <span className={`studio-mark ${prominent ? "studio-mark--large" : ""} ${className}`}>
      <img src="/brand/framecrest-logo.png" alt="Framecrest Studios" width={512} height={512} />
    </span>
  );
}
