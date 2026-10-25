import { SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui/EmptyState'

export function NotFoundPage() {
  return (
    <div className="card">
      <EmptyState
        icon={SearchX}
        title="Page not found"
        description="The page you’re looking for doesn’t exist or has moved."
        actions={
          <Link to="/" className="btn btn--secondary">
            Go to overview
          </Link>
        }
      />
    </div>
  )
}
