import { Activity, ArrowDownRight, Gauge, ShieldCheck } from 'lucide-react'

import type { OpsRequest } from '../types'

export function OverviewView({ requests }: { requests: OpsRequest[] }) {
  const total = requests.length
  const review = requests.filter((request) => request.status === 'Needs review').length
  const resolved = requests.filter((request) => request.status === 'Resolved').length
  const average = total ? Math.round(requests.reduce((sum, request) => sum + request.confidence, 0) / total) : 0
  const categories = Object.entries(requests.reduce<Record<string, number>>((counts, request) => {
    counts[request.category] = (counts[request.category] ?? 0) + 1
    return counts
  }, {})).sort((a, b) => b[1] - a[1])
  const statuses = ['Needs review', 'Ready to route', 'In progress', 'Resolved'].map((status) => ({
    label: status,
    value: requests.filter((request) => request.status === status).length,
  }))

  return (
    <section className="overview-layout" aria-label="Operations overview">
      <div className="overview-stats">
        <article><span className="metric-icon"><Activity size={17} /></span><div><small>Total requests</small><strong>{total}</strong><p>Current workspace volume</p></div></article>
        <article><span className="metric-icon caution"><Gauge size={17} /></span><div><small>Needs review</small><strong>{review}</strong><p>Human decision required</p></div></article>
        <article><span className="metric-icon"><ShieldCheck size={17} /></span><div><small>Resolved</small><strong>{resolved}</strong><p>Completed workflow items</p></div></article>
        <article><span className="metric-icon"><ArrowDownRight size={17} /></span><div><small>Mean confidence</small><strong>{average}%</strong><p>Across the current queue</p></div></article>
      </div>
      <div className="overview-grid">
        <article className="analysis-panel">
          <header><div><span>WORKLOAD</span><h2>Requests by category</h2></div><small>{total} total</small></header>
          <div className="bar-list">
            {categories.map(([category, count]) => <div className="bar-row" key={category}><span>{category}</span><div><i style={{ width: `${Math.max(12, (count / Math.max(total, 1)) * 100)}%` }} /></div><strong>{count}</strong></div>)}
          </div>
        </article>
        <article className="analysis-panel">
          <header><div><span>PIPELINE</span><h2>Status distribution</h2></div><small>Live</small></header>
          <div className="status-breakdown">
            {statuses.map((status) => <div key={status.label}><span><i className={`status-dot status-${status.label.toLowerCase().replaceAll(' ', '-')}`} />{status.label}</span><strong>{status.value}</strong></div>)}
          </div>
          <div className="evaluation-note"><strong>Evaluation baseline</strong><p>Accuracy is intentionally not claimed yet. Add a reviewed 50-request dataset before publishing model-quality metrics.</p></div>
        </article>
      </div>
    </section>
  )
}
