interface PaginationProps {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}

export function Pagination({ total, limit, offset, onChange }: PaginationProps) {
  if (total === 0) return null
  const first = offset + 1
  const last = Math.min(offset + limit, total)
  return (
    <>
      <span className="tabular">
        {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}
      </span>
      <div className="pagination">
        <button type="button" className="btn btn--secondary btn--sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          Previous
        </button>
        <button type="button" className="btn btn--secondary btn--sm" disabled={last >= total} onClick={() => onChange(offset + limit)}>
          Next
        </button>
      </div>
    </>
  )
}
