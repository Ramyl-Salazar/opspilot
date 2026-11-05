import { useEffect, useState, type CSSProperties } from 'react'
import { Check, Clock3, PencilLine, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'

import { formatDateTime, formatRelative } from '../format'
import type { ActivityEvent, OpsRequest, RequestStatus } from '../types'

interface Action {
  status: RequestStatus
  label: string
  primary?: boolean
}

const actionsByStatus: Record<RequestStatus, Action[]> = {
  'Needs review': [{ status: 'Ready to route', label: 'Approve & route', primary: true }],
  'Ready to route': [{ status: 'In progress', label: 'Start work', primary: true }, { status: 'Needs review', label: 'Send back to review' }],
  'In progress': [{ status: 'Resolved', label: 'Mark resolved', primary: true }, { status: 'Ready to route', label: 'Return to routing' }],
  Resolved: [{ status: 'Needs review', label: 'Reopen' }],
}

function ConfidenceRing({ value }: { value: number }) {
  return <div className="confidence-ring" style={{ '--confidence': `${Math.round(value * 3.6)}deg` } as CSSProperties} role="img" aria-label={`${value}% rule confidence`}><span>{value}%</span></div>
}

interface RequestDetailProps {
  request: OpsRequest
  events: ActivityEvent[]
  categories: string[]
  saving: boolean
  readOnly: boolean
  notice: string
  error: string
  onStatus: (status: RequestStatus) => void
  onCorrect: (category: string) => void
}

export function RequestDetail({ request, events, categories, saving, readOnly, notice, error, onStatus, onCorrect }: RequestDetailProps) {
  const [correcting, setCorrecting] = useState(false)
  const [category, setCategory] = useState(request.category)
  const timeline = events.filter((event) => event.requestId === request.id)

  useEffect(() => {
    setCorrecting(false)
    setCategory(request.category)
  }, [request.id, request.category])

  return (
    <>
      <div className="detail-heading"><div><span className="detail-id">{request.id}</span><h2>{request.title}</h2></div><span className={`priority-tag priority-tag-${request.priority.toLowerCase()}`}>{request.priority}</span></div>
      <div className="requester-line"><span className="request-avatar large">{request.requesterInitials}</span><div><strong>{request.requester}</strong><span>via {request.source.toLowerCase()} · {formatRelative(request.receivedAt)}</span></div></div>

      <section className="ai-review" aria-labelledby="review-title">
        <div className="ai-review-heading"><span className="spark-icon"><Sparkles size={16} /></span><div><h3 id="review-title">Suggested routing</h3><p>{request.classifier} · a person decides</p></div><ConfidenceRing value={request.confidence} /></div>
        <p className="ai-summary">{request.rationale}</p>
        {request.matchedSignals.length ? <ul className="signal-list" aria-label="Matched signals">{request.matchedSignals.map((signal) => <li key={signal}>{signal}</li>)}</ul> : null}
        <div className="route-suggestion"><span>Category</span><strong>{request.category}{request.corrected ? <em> corrected from {request.suggestedCategory}</em> : null}</strong></div>
        <div className="route-suggestion route-suggestion-last"><span>Route to</span><strong>{request.suggestedOwner}</strong></div>
        <div className="review-actions">
          {actionsByStatus[request.status].map((action) => (
            <button key={action.status} className={action.primary ? 'approve-button' : 'secondary-button'} type="button" disabled={saving || readOnly} onClick={() => onStatus(action.status)}>
              {action.primary ? <Check size={16} /> : action.status === 'Needs review' ? <RotateCcw size={14} /> : null}{saving ? 'Saving…' : action.label}
            </button>
          ))}
          {request.status !== 'Resolved' ? <button className="secondary-button" type="button" disabled={saving || readOnly} aria-expanded={correcting} onClick={() => setCorrecting(!correcting)}><PencilLine size={14} />Correct route</button> : null}
        </div>
        {correcting ? (
          <form className="correct-form" onSubmit={(event) => { event.preventDefault(); onCorrect(category); setCorrecting(false) }}>
            <label><span>Correct category</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((option) => <option key={option}>{option}</option>)}</select></label>
            <button className="approve-button" type="submit" disabled={saving || category === request.category}>Save correction</button>
          </form>
        ) : null}
        {readOnly ? <p className="muted-notice">Actions are off while the API is unavailable.</p> : null}
        {notice ? <p className="success-notice" role="status"><ShieldCheck size={15} />{notice}</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </section>

      <section className="detail-section"><div className="section-heading"><h3>Extracted fields</h3><span>Verify values</span></div><dl className="field-grid">{request.fields.map((field) => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl></section>
      <section className="detail-section source-section"><div className="section-heading"><h3>Original message</h3><span>{request.source}</span></div><blockquote>{request.documentExcerpt}</blockquote></section>
      {timeline.length ? (
        <section className="detail-section"><div className="section-heading"><h3>History</h3><span>{timeline.length} events</span></div>
          <ol className="timeline">{timeline.map((event) => <li key={event.id}><Clock3 size={13} aria-hidden="true" /><div><strong>{event.action}</strong><span>{event.detail}</span><small>{event.actor} · <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time></small></div></li>)}</ol>
        </section>
      ) : null}
    </>
  )
}
