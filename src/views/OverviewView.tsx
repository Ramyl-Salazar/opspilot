import { Activity, Gauge, PencilLine, Timer } from 'lucide-react'

import { formatDuration, median, percent } from '../format'
import type { Evaluation, OpsRequest } from '../types'

export function OverviewView({ requests, evaluation }: { requests: OpsRequest[]; evaluation: Evaluation | null }) {
  const total = requests.length
  const review = requests.filter((request) => request.status === 'Needs review').length
  const reviewed = requests.filter((request) => request.reviewedAt)
  const corrected = reviewed.filter((request) => request.corrected).length
  const reviewTime = median(reviewed.map((request) => new Date(request.reviewedAt as string).getTime() - new Date(request.receivedAt).getTime()))
  const categories = Object.entries(requests.reduce<Record<string, number>>((counts, request) => {
    counts[request.category] = (counts[request.category] ?? 0) + 1
    return counts
  }, {})).sort((a, b) => b[1] - a[1])
  const statuses = ['Needs review', 'Ready to route', 'In progress', 'Resolved'].map((status) => ({
    label: status,
    value: requests.filter((request) => request.status === status).length,
  }))
  const holdout = evaluation?.holdout

  return (
    <section className="overview-layout" aria-label="Operations overview">
      <div className="overview-stats">
        <article><span className="metric-icon"><Activity size={17} /></span><div><small>Total requests</small><strong>{total}</strong><p>In this sandbox</p></div></article>
        <article><span className="metric-icon caution"><Gauge size={17} /></span><div><small>Needs review</small><strong>{review}</strong><p>Human decision required</p></div></article>
        <article><span className="metric-icon"><PencilLine size={17} /></span><div><small>Correction rate</small><strong>{reviewed.length ? percent(corrected / reviewed.length) : 'n/a'}</strong><p>{corrected} of {reviewed.length} reviewed requests</p></div></article>
        <article><span className="metric-icon"><Timer size={17} /></span><div><small>Median time to review</small><strong>{reviewTime === null ? 'n/a' : formatDuration(reviewTime)}</strong><p>Staged in seeded requests</p></div></article>
      </div>
      <div className="overview-grid">
        <article className="analysis-panel">
          <header><div><span>WORKLOAD</span><h2>Requests by category</h2></div><small>{total} total</small></header>
          <div className="bar-list">
            {categories.map(([category, count]) => <div className="bar-row" key={category}><span>{category}</span><div><i style={{ width: `${Math.max(12, (count / Math.max(total, 1)) * 100)}%` }} /></div><strong>{count}</strong></div>)}
          </div>
          <div className="status-breakdown status-breakdown-spaced">
            {statuses.map((status) => <div key={status.label}><span><i className={`status-dot status-${status.label.toLowerCase().replaceAll(' ', '-')}`} />{status.label}</span><strong>{status.value}</strong></div>)}
          </div>
        </article>
        <article className="analysis-panel">
          <header><div><span>EVALUATION</span><h2>Classifier results</h2></div><small>{evaluation?.classifier ?? 'Unavailable'}</small></header>
          {holdout ? (
            <>
              <dl className="evaluation-grid">
                <div><dt>Category accuracy</dt><dd>{percent(holdout.categoryAccuracy)}</dd></div>
                <div><dt>Priority accuracy</dt><dd>{percent(holdout.priorityAccuracy)}</dd></div>
                <div><dt>Auto-routed</dt><dd>{percent(holdout.autoReadyRate)}</dd></div>
                <div><dt>Auto-route precision</dt><dd>{percent(holdout.autoReadyPrecision)}</dd></div>
              </dl>
              <div className="evaluation-note"><strong>What these numbers are</strong><p>Measured on {holdout.examples} held-out messages kept out of rule tuning. They are synthetic and labelled by the developer, so they show the method works and are not evidence of real-world accuracy.</p></div>
            </>
          ) : <div className="evaluation-note"><strong>Results unavailable</strong><p>They load from the API, which cannot be reached right now.</p></div>}
        </article>
      </div>
    </section>
  )
}
