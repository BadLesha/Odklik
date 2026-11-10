export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#c93b1a" />
      <circle cx="32" cy="32" r="13" fill="none" stroke="#fff" strokeWidth="7" />
    </svg>
  );
}
