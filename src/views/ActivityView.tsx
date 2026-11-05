import { Bot, CheckCircle2, Clock3 } from 'lucide-react'

import { formatDateTime } from '../format'
import type { ActivityEvent } from '../types'

export function ActivityView({ events }: { events: ActivityEvent[] }) {
  return (
    <section className="activity-layout" aria-label="Activity log">
      <div className="activity-explainer"><Bot size={19} /><div><strong>Auditable by default</strong><p>Every classification and human decision is recorded with the request, actor, and time.</p></div></div>
      <div className="activity-table">
        <div className="activity-table-head"><span>Event</span><span>Request</span><span>Actor</span><span>Time</span></div>
        {events.length ? events.map((event) => (
          <article className="activity-row" key={event.id}>
            <span className="event-copy"><i><CheckCircle2 size={15} /></i><span><strong>{event.action}</strong><small>{event.detail}</small></span></span>
            <strong>{event.requestId}</strong><span>{event.actor}</span><time dateTime={event.createdAt}><Clock3 size={13} />{formatDateTime(event.createdAt)}</time>
          </article>
        )) : <div className="empty-state"><Clock3 size={28} /><strong>No activity to show</strong><span>Create or review a request to start the audit trail.</span></div>}
      </div>
    </section>
  )
}
