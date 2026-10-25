import { useState } from 'react'
import { Link } from 'react-router-dom'
import { capitalize, SEVERITY_ORDER } from '../../lib/format'

interface SeverityBreakdownProps {
  counts: Partial<Record<string, number>>
  scanId?: string
}

/**
 * Proportional meter of findings by severity. Identity is carried by the legend's
 * label + count beside each swatch, so the meter never relies on color alone.
 */
export function SeverityBreakdown({ counts, scanId }: SeverityBreakdownProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const rows = SEVERITY_ORDER.map((level) => ({ level, count: counts[level] ?? 0 }))
  const total = rows.reduce((sum, row) => sum + row.count, 0)

  return (
    <div>
      {total === 0 ? (
        <div className="meter meter--empty" role="img" aria-label="No findings" />
      ) : (
        <div className="meter" role="img" aria-label={rows.map((row) => `${row.count} ${row.level}`).join(', ')}>
          {rows
            .filter((row) => row.count > 0)
            .map((row) => (
              <div
                key={row.level}
                className="meter__segment"
                style={{ flexGrow: row.count, background: `var(--sev-${row.level})` }}
                onPointerEnter={() => setHovered(row.level)}
                onPointerLeave={() => setHovered(null)}
              >
                {hovered === row.level ? (
                  <div className="chart-tooltip meter__tooltip">
                    <span className="chart-tooltip__value">{row.count}</span> <span className="chart-tooltip__label">{row.level} · {Math.round((row.count / total) * 100)}%</span>
                  </div>
                ) : null}
              </div>
            ))}
        </div>
      )}

      <div className="legend">
        {rows.map((row) => {
          const query = new URLSearchParams({ severity: row.level, ...(scanId ? { scan: scanId } : {}) })
          return (
            <Link key={row.level} to={`/findings?${query.toString()}`} className="legend__row" onPointerEnter={() => setHovered(row.level)} onPointerLeave={() => setHovered(null)}>
              <span className={`severity severity--${row.level}`}>
                <span className="severity__mark" aria-hidden="true" />
                {capitalize(row.level)}
              </span>
              <span className="legend__value">{row.count}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
