/** Brand mark: two nodes joined by an elbowed path, drawn on a 20px grid. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect width="20" height="20" rx="5" fill="var(--primary)" />
      <path d="M6 14V9.5a3.5 3.5 0 0 1 3.5-3.5H14" stroke="var(--primary-text)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="6" cy="14" r="1.9" fill="var(--primary-text)" />
      <circle cx="14" cy="6" r="1.9" fill="var(--primary)" stroke="var(--primary-text)" strokeWidth="1.6" />
    </svg>
  )
}
