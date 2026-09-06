import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  Activity,
  Bell,
  Check,
  ChevronDown,
  CircleHelp,
  Command,
  FileSearch,
  Inbox,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react'

import { createRequest, getActivity, getRequests, reviewRequest } from './api'
import { CreateRequestDialog } from './components/CreateRequestDialog'
import type { ActivityEvent, AppView, CreateRequestInput, OpsRequest, RequestStatus } from './types'
import { ActivityView } from './views/ActivityView'
import { OverviewView } from './views/OverviewView'
import { RulesView } from './views/RulesView'

const filters = ['All requests', 'Needs review', 'Ready to route', 'In progress'] as const
const pageMeta: Record<AppView, { eyebrow: string; title: string }> = {
  queue: { eyebrow: 'OPERATIONS / REQUESTS', title: 'Request queue' },
  overview: { eyebrow: 'OPERATIONS / OVERVIEW', title: 'Workspace overview' },
  activity: { eyebrow: 'SYSTEM / AUDIT', title: 'Activity log' },
  rules: { eyebrow: 'AUTOMATION / CLASSIFICATION', title: 'Routing rules' },
}

function ConfidenceRing({ value }: { value: number }) {
  return <div className="confidence-ring" style={{ '--confidence': `${Math.round(value * 3.6)}deg` } as CSSProperties} aria-label={`${value}% AI confidence`}><span>{value}%</span></div>
}

function StatusDot({ status }: { status: RequestStatus }) {
  return <span className={`status-dot status-${status.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true" />
}

export default function App() {
  const [requests, setRequests] = useState<OpsRequest[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]>('All requests')
  const [activeView, setActiveView] = useState<AppView>('queue')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  async function refreshActivity() {
    setActivity(await getActivity())
  }

  useEffect(() => {
    Promise.all([getRequests(), getActivity()]).then(([requestResult, activityResult]) => {
      setRequests(requestResult.items)
      setSelectedId(requestResult.items[0]?.id ?? '')
      setOffline(requestResult.offline)
      setActivity(activityResult)
      setLoading(false)
    })
  }, [])

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key.toLowerCase() === 'n' && !createOpen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        event.preventDefault()
        setCreateOpen(true)
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [createOpen])

  const filteredRequests = useMemo(() => requests.filter((request) => {
    const matchesFilter = activeFilter === 'All requests' || request.status === activeFilter
    const searchable = `${request.id} ${request.title} ${request.requester} ${request.category}`.toLowerCase()
    return matchesFilter && searchable.includes(query.toLowerCase())
  }), [requests, activeFilter, query])

  const selected = requests.find((request) => request.id === selectedId) ?? filteredRequests[0]
  const reviewCount = requests.filter((request) => request.status === 'Needs review').length
  const routedCount = requests.filter((request) => request.status === 'Ready to route').length
  const urgentCount = requests.filter((request) => request.priority === 'Urgent' && request.status !== 'Resolved').length
  const averageConfidence = requests.length ? Math.round(requests.reduce((sum, request) => sum + request.confidence, 0) / requests.length) : 0

  function navigate(view: AppView) {
    setActiveView(view)
    setSidebarOpen(false)
    setNotice('')
    setError('')
    if (view === 'activity') void refreshActivity()
  }

  async function updateStatus(status: RequestStatus) {
    if (!selected) return
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const updated = await reviewRequest(selected.id, status)
      setRequests((current) => current.map((request) => request.id === selected.id ? updated : request))
      if (status === 'Ready to route' || status === 'Needs review') setActiveFilter(status)
      setNotice(status === 'Ready to route' ? 'Suggestion approved and queued for routing.' : 'Request kept in the manual review queue.')
      await refreshActivity()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The review could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreate(input: CreateRequestInput) {
    const created = await createRequest(input)
    setRequests((current) => [created, ...current])
    setSelectedId(created.id)
    setActiveFilter('All requests')
    setQuery('')
    setNotice(`${created.id} was classified as ${created.category} and added to the queue.`)
    await refreshActivity()
    return created
  }

  return (
    <div className="app-shell">
      <button className="mobile-menu" type="button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`} aria-label="Primary navigation">
        <div className="brand-row">
          <button className="brand" type="button" onClick={() => navigate('queue')} aria-label="OpsPilot home"><span className="brand-mark"><Command size={18} strokeWidth={2.4} /></span><span>OpsPilot</span></button>
          <button type="button" className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="workspace-switcher"><div className="workspace-avatar">AC</div><div><strong>ACM Student Chapter</strong><span>Operations workspace</span></div><ChevronDown size={16} /></div>
        <nav>
          <p className="nav-label">Workspace</p>
          <button className={`nav-item ${activeView === 'queue' ? 'active' : ''}`} type="button" onClick={() => navigate('queue')}><Inbox size={18} /><span>Request queue</span><b>{reviewCount}</b></button>
          <button className={`nav-item ${activeView === 'overview' ? 'active' : ''}`} type="button" onClick={() => navigate('overview')}><LayoutDashboard size={18} /><span>Overview</span></button>
          <button className={`nav-item ${activeView === 'rules' ? 'active' : ''}`} type="button" onClick={() => navigate('rules')}><SlidersHorizontal size={18} /><span>Routing rules</span></button>
          <p className="nav-label nav-label-secondary">System</p>
          <button className={`nav-item ${activeView === 'activity' ? 'active' : ''}`} type="button" onClick={() => navigate('activity')}><Activity size={18} /><span>Activity log</span></button>
        </nav>
        <div className="sidebar-footer">
          <div className="automation-status"><span className="pulse" /><div><strong>{offline ? 'Offline demo mode' : 'API connected'}</strong><span>{offline ? 'Seed data is active' : 'Persistent audit enabled'}</span></div></div>
          <button type="button" className="profile-row"><span className="avatar">RJ</span><span><strong>Rafael Javier</strong><small>Administrator</small></span><MoreHorizontal size={17} /></button>
        </div>
      </aside>
      {sidebarOpen && <button className="sidebar-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close navigation overlay" />}

      <main id="main" className="main-content">
        <header className="topbar">
          <div><div className="eyebrow">{pageMeta[activeView].eyebrow}</div><h1>{pageMeta[activeView].title}</h1></div>
          <div className="topbar-actions">
            <button className="icon-button" type="button" aria-label="Help"><CircleHelp size={19} /></button>
            <button className="icon-button notification-button" type="button" aria-label="Notifications"><Bell size={19} /><span /></button>
            {activeView === 'queue' ? <button className="primary-button" type="button" onClick={() => setCreateOpen(true)}><span>New request</span><kbd>N</kbd></button> : null}
          </div>
        </header>

        {offline ? <div className="offline-banner" role="status"><WifiOff size={16} /><span>The API is unavailable, so OpsPilot is showing read-only demo data.</span></div> : null}

        {activeView === 'queue' ? (
          <>
            <section className="metrics-strip" aria-label="Queue summary">
              <div><span>Needs review</span><strong>{reviewCount}</strong><small>{urgentCount} urgent</small></div>
              <div><span>Ready to route</span><strong>{routedCount}</strong><small>Human approved or high confidence</small></div>
              <div><span>Records stored</span><strong>{requests.length}</strong><small>Organization scoped</small></div>
              <div><span>AI confidence</span><strong>{averageConfidence}%</strong><small>Across current records</small></div>
            </section>
            <section className="workspace-grid">
              <div className="queue-panel">
                <div className="queue-toolbar">
                  <div className="filter-tabs" role="tablist" aria-label="Request filters">
                    {filters.map((filter) => <button key={filter} type="button" role="tab" aria-selected={activeFilter === filter} className={activeFilter === filter ? 'selected' : ''} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
                  </div>
                  <label className="search-field"><Search size={17} aria-hidden="true" /><span className="sr-only">Search requests</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search requests" /><kbd>⌘ K</kbd></label>
                </div>
                <div className="queue-heading" aria-hidden="true"><span>Request</span><span>Classification</span><span>Status</span><span>Received</span></div>
                <div className="request-list" aria-live="polite">
                  {loading ? Array.from({ length: 5 }).map((_, index) => <div className="request-row skeleton" key={index} />) : null}
                  {!loading && filteredRequests.map((request) => (
                    <button type="button" key={request.id} className={`request-row ${selected?.id === request.id ? 'is-selected' : ''}`} onClick={() => { setSelectedId(request.id); setNotice(''); setError('') }}>
                      <span className="request-main"><span className={`priority-marker priority-${request.priority.toLowerCase()}`} /><span className="request-avatar">{request.requesterInitials}</span><span className="request-copy"><strong>{request.title}</strong><small>{request.id} · {request.requester}</small></span></span>
                      <span className="classification"><strong>{request.category}</strong><small>{request.confidence}% confidence</small></span>
                      <span className="request-status"><StatusDot status={request.status} />{request.status}</span><span className="received">{request.receivedAt}</span>
                    </button>
                  ))}
                  {!loading && filteredRequests.length === 0 ? <div className="empty-state"><FileSearch size={28} /><strong>No matching requests</strong><span>Try another filter or search term.</span></div> : null}
                </div>
              </div>
              <aside className="detail-panel" aria-label="Selected request details">
                {selected ? (
                  <>
                    <div className="detail-heading"><div><span className="detail-id">{selected.id}</span><h2>{selected.title}</h2></div><button className="icon-button" type="button" aria-label="More request actions"><MoreHorizontal size={19} /></button></div>
                    <div className="requester-line"><span className="request-avatar large">{selected.requesterInitials}</span><div><strong>{selected.requester}</strong><span>via {selected.source.toLowerCase()} · {selected.receivedAt}</span></div></div>
                    <section className="ai-review" aria-labelledby="ai-review-title">
                      <div className="ai-review-heading"><span className="spark-icon"><Sparkles size={16} /></span><div><h3 id="ai-review-title">AI review</h3><p>Suggested classification and routing</p></div><ConfidenceRing value={selected.confidence} /></div>
                      <p className="ai-summary">{selected.summary}</p><div className="route-suggestion"><span>Suggested route</span><strong>{selected.suggestedOwner}</strong></div>
                      <div className="review-actions"><button className="approve-button" type="button" disabled={saving || offline || selected.status === 'Ready to route'} onClick={() => updateStatus('Ready to route')}><Check size={17} />{saving ? 'Saving…' : selected.status === 'Ready to route' ? 'Ready to route' : 'Approve & route'}</button><button className="secondary-button" type="button" disabled={saving || offline || selected.status === 'Needs review'} onClick={() => updateStatus('Needs review')}>{selected.status === 'Needs review' ? 'Kept for review' : 'Keep for review'}</button></div>
                      {notice ? <p className="success-notice" role="status"><ShieldCheck size={16} />{notice}</p> : null}
                      {error ? <p className="form-error" role="alert">{error}</p> : null}
                    </section>
                    <section className="detail-section"><div className="section-heading"><h3>Extracted fields</h3><span>{selected.confidence >= 85 ? 'High confidence' : 'Verify values'}</span></div><dl className="field-grid">{selected.fields.map((field) => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl></section>
                    <section className="detail-section source-section"><div className="section-heading"><h3>Source excerpt</h3><span>{selected.source}</span></div><blockquote>{selected.documentExcerpt}</blockquote></section>
                  </>
                ) : <div className="empty-state"><Inbox size={28} /><strong>Select a request</strong></div>}
              </aside>
            </section>
          </>
        ) : null}
        {activeView === 'overview' ? <OverviewView requests={requests} /> : null}
        {activeView === 'activity' ? <ActivityView events={activity} /> : null}
        {activeView === 'rules' ? <RulesView /> : null}
      </main>
      <CreateRequestDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
    </div>
  )
}
