import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, CircleHelp, Command, FileSearch, Inbox, LayoutDashboard, Menu, RotateCcw, Search, SlidersHorizontal, WifiOff, X } from 'lucide-react'

import { correctRequest, createRequest, forgetSession, getActivity, getEvaluation, getRequests, getRules, reviewRequest } from './api'
import { CreateRequestDialog } from './components/CreateRequestDialog'
import { DemoGuide } from './components/DemoGuide'
import { RequestDetail } from './components/RequestDetail'
import { formatRelative } from './format'
import type { ActivityEvent, AppView, CreateRequestInput, Evaluation, OpsRequest, RequestStatus, RoutingRule } from './types'
import { ActivityView } from './views/ActivityView'
import { OverviewView } from './views/OverviewView'
import { RulesView } from './views/RulesView'

const filters = ['All requests', 'Needs review', 'Ready to route', 'In progress', 'Resolved'] as const
const INTRO_KEY = 'opspilot-intro-dismissed'
const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)
const pageMeta: Record<AppView, { eyebrow: string; title: string }> = {
  queue: { eyebrow: 'OPERATIONS / REQUESTS', title: 'Request queue' },
  overview: { eyebrow: 'OPERATIONS / OVERVIEW', title: 'Workspace overview' },
  activity: { eyebrow: 'SYSTEM / AUDIT', title: 'Activity log' },
  rules: { eyebrow: 'AUTOMATION / CLASSIFICATION', title: 'Routing rules' },
}
const statusNotices: Record<RequestStatus, string> = {
  'Needs review': 'Back in the review queue.',
  'Ready to route': 'Approved and queued for routing.',
  'In progress': 'Work started.',
  Resolved: 'Resolved.',
}

function StatusDot({ status }: { status: RequestStatus }) {
  return <span className={`status-dot status-${status.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true" />
}

export default function App() {
  const [requests, setRequests] = useState<OpsRequest[]>([])
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [rules, setRules] = useState<RoutingRule[] | null>(null)
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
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
  const [guideOpen, setGuideOpen] = useState(false)
  const [introVisible, setIntroVisible] = useState(() => window.localStorage.getItem(INTRO_KEY) === null)
  const searchRef = useRef<HTMLInputElement>(null)
  const detailRef = useRef<HTMLElement>(null)
  const loadId = useRef(0)

  const refreshActivity = useCallback(async () => setActivity(await getActivity()), [])

  const load = useCallback(async () => {
    const currentLoad = ++loadId.current
    setLoading(true)
    const [requestResult, activityResult, ruleResult, evaluationResult] = await Promise.all([getRequests(), getActivity(), getRules(), getEvaluation()])
    if (currentLoad !== loadId.current) return
    setRequests(requestResult.items)
    setSelectedId(requestResult.items[0]?.id ?? '')
    setOffline(requestResult.offline)
    setActivity(activityResult)
    setRules(ruleResult)
    setEvaluation(evaluationResult)
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setActiveView('queue')
        window.setTimeout(() => searchRef.current?.focus(), 0)
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey || createOpen || guideOpen || offline) return
      if (event.key.toLowerCase() === 'n' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        event.preventDefault()
        setCreateOpen(true)
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [createOpen, guideOpen, offline])

  const filteredRequests = useMemo(() => requests.filter((request) => {
    const matchesFilter = activeFilter === 'All requests' || request.status === activeFilter
    const searchable = `${request.id} ${request.title} ${request.requester} ${request.category}`.toLowerCase()
    return matchesFilter && searchable.includes(query.trim().toLowerCase())
  }), [requests, activeFilter, query])

  const selected = requests.find((request) => request.id === selectedId) ?? filteredRequests[0]
  const reviewCount = requests.filter((request) => request.status === 'Needs review').length
  const routedCount = requests.filter((request) => request.status === 'Ready to route').length
  const urgentCount = requests.filter((request) => request.priority === 'Urgent' && request.status !== 'Resolved').length
  const heldCount = requests.filter((request) => request.confidence < 85).length
  const categories = rules?.map((rule) => rule.category) ?? []

  function navigate(view: AppView) {
    setActiveView(view)
    setSidebarOpen(false)
    setNotice('')
    setError('')
    if (view === 'activity') void refreshActivity()
  }

  function selectRequest(id: string) {
    setSelectedId(id)
    setNotice('')
    setError('')
    // On phones the detail sits below the list, so a tap would otherwise look like nothing happened.
    if (window.matchMedia?.('(max-width: 900px)').matches) window.setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }

  function dismissIntro() {
    window.localStorage.setItem(INTRO_KEY, '1')
    setIntroVisible(false)
  }

  async function applyChange(change: () => Promise<OpsRequest>, message: (updated: OpsRequest) => string) {
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const updated = await change()
      setRequests((current) => current.map((request) => request.id === updated.id ? updated : request))
      setNotice(message(updated))
      await refreshActivity()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The change could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreate(input: CreateRequestInput) {
    const created = await createRequest(input)
    setRequests((current) => [created, ...current])
    setSelectedId(created.id)
    setActiveView('queue')
    setActiveFilter('All requests')
    setQuery('')
    setNotice(`${created.id} was classified as ${created.category} and is ${created.status === 'Needs review' ? 'waiting for review' : 'ready to route'}.`)
    setError('')
    await refreshActivity()
    return created
  }

  async function startFreshSandbox() {
    setGuideOpen(false)
    forgetSession()
    setActiveView('queue')
    setActiveFilter('All requests')
    setQuery('')
    setNotice('')
    setError('')
    await load()
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <button className="mobile-menu" type="button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`} aria-label="Primary navigation">
        <div className="brand-row">
          <button className="brand" type="button" onClick={() => navigate('queue')} aria-label="OpsPilot home"><span className="brand-mark"><Command size={18} strokeWidth={2.4} /></span><span>OpsPilot</span></button>
          <button type="button" className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="workspace-switcher"><div className="workspace-avatar">AC</div><div><strong>ACM Student Chapter</strong><span>Private demo sandbox</span></div></div>
        <nav>
          <p className="nav-label">Workspace</p>
          <button className={`nav-item ${activeView === 'queue' ? 'active' : ''}`} type="button" aria-current={activeView === 'queue' ? 'page' : undefined} onClick={() => navigate('queue')}><Inbox size={18} /><span>Request queue</span><b aria-label={`${reviewCount} need review`}>{reviewCount}</b></button>
          <button className={`nav-item ${activeView === 'overview' ? 'active' : ''}`} type="button" aria-current={activeView === 'overview' ? 'page' : undefined} onClick={() => navigate('overview')}><LayoutDashboard size={18} /><span>Overview</span></button>
          <button className={`nav-item ${activeView === 'rules' ? 'active' : ''}`} type="button" aria-current={activeView === 'rules' ? 'page' : undefined} onClick={() => navigate('rules')}><SlidersHorizontal size={18} /><span>Routing rules</span></button>
          <p className="nav-label nav-label-secondary">System</p>
          <button className={`nav-item ${activeView === 'activity' ? 'active' : ''}`} type="button" aria-current={activeView === 'activity' ? 'page' : undefined} onClick={() => navigate('activity')}><Activity size={18} /><span>Activity log</span></button>
        </nav>
        <div className="sidebar-footer">
          <div className="automation-status"><span className={`pulse ${offline ? 'pulse-off' : ''}`} /><div><strong>{loading ? 'Connecting…' : offline ? 'Offline sample' : 'API connected'}</strong><span>{offline ? 'Read-only data' : 'Decisions are saved'}</span></div></div>
          <button type="button" className="reset-button" onClick={() => void startFreshSandbox()} disabled={loading}><RotateCcw size={14} />Start a fresh sandbox</button>
          <div className="profile-row"><span className="avatar" aria-hidden="true">RJ</span><span><strong>Rafael Javier</strong><small>Demo administrator</small></span></div>
        </div>
      </aside>
      {sidebarOpen && <button className="sidebar-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close navigation overlay" />}

      <main id="main" className="main-content" tabIndex={-1}>
        <header className="topbar">
          <div><div className="eyebrow">{pageMeta[activeView].eyebrow}</div><h1>{pageMeta[activeView].title}</h1></div>
          <div className="topbar-actions">
            <button className="icon-button" type="button" onClick={() => setGuideOpen(true)} aria-label="Open demo guide" title="Demo guide"><CircleHelp size={19} /></button>
            <button className="primary-button" type="button" disabled={offline} onClick={() => setCreateOpen(true)}><span>New request</span><kbd>N</kbd></button>
          </div>
        </header>

        {offline ? <div className="offline-banner" role="status"><WifiOff size={16} /><span>The API can't be reached, so this is a read-only sample.</span><button type="button" onClick={() => void load()}>Try again</button></div> : null}
        {introVisible && !offline && activeView === 'queue' ? (
          <div className="intro-banner"><div><strong>Messy requests in, reviewable decisions out.</strong><span>This is your own sandbox with made-up data. Use sample or fictional details only.</span></div><div className="intro-actions"><button type="button" className="approve-button" onClick={() => { setGuideOpen(true); dismissIntro() }}>Take the two-minute tour</button><button type="button" className="icon-button" aria-label="Dismiss introduction" onClick={dismissIntro}><X size={16} /></button></div></div>
        ) : null}

        {activeView === 'queue' ? (
          <>
            <section className="metrics-strip" aria-label="Queue summary">
              <div><span>Needs review</span><strong>{reviewCount}</strong><small>{urgentCount} urgent open</small></div>
              <div><span>Ready to route</span><strong>{routedCount}</strong><small>Approved or high confidence</small></div>
              <div><span>Records stored</span><strong>{requests.length}</strong><small>In this workspace</small></div>
              <div><span>Low confidence</span><strong>{heldCount}</strong><small>Rules were unsure</small></div>
            </section>
            <section className="workspace-grid">
              <div className="queue-panel">
                <div className="queue-toolbar">
                  <div className="filter-tabs" role="group" aria-label="Filter by status">
                    {filters.map((filter) => <button key={filter} type="button" aria-pressed={activeFilter === filter} className={activeFilter === filter ? 'selected' : ''} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
                  </div>
                  <label className="search-field"><Search size={17} aria-hidden="true" /><input ref={searchRef} aria-label="Search requests" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search requests" /><kbd>{isMac ? '⌘ K' : 'Ctrl K'}</kbd></label>
                </div>
                <div className="queue-heading" aria-hidden="true"><span>Request</span><span>Classification</span><span>Status</span><span>Received</span></div>
                <div className="request-list" aria-busy={loading}>
                  {loading ? Array.from({ length: 5 }).map((_, index) => <div className="request-row skeleton" key={index} />) : null}
                  {!loading && filteredRequests.map((request) => (
                    <button type="button" key={request.id} aria-current={selected?.id === request.id ? 'true' : undefined} className={`request-row ${selected?.id === request.id ? 'is-selected' : ''}`} onClick={() => selectRequest(request.id)}>
                      <span className="request-main"><span className={`priority-marker priority-${request.priority.toLowerCase()}`} title={`${request.priority} priority`} /><span className="request-avatar">{request.requesterInitials}</span><span className="request-copy"><strong>{request.title}</strong><small>{request.id} · {request.requester}</small></span></span>
                      <span className="classification"><strong>{request.category}</strong><small>{request.confidence}% confidence</small></span>
                      <span className="request-status"><StatusDot status={request.status} />{request.status}</span><span className="received">{formatRelative(request.receivedAt)}</span>
                    </button>
                  ))}
                  {!loading && filteredRequests.length === 0 ? <div className="empty-state"><FileSearch size={28} /><strong>No matching requests</strong><span>Try another filter or search term.</span></div> : null}
                </div>
              </div>
              <aside ref={detailRef} className="detail-panel" aria-label="Selected request details">
                {selected ? <RequestDetail request={selected} events={activity} categories={categories} saving={saving} readOnly={offline} notice={notice} error={error} onStatus={(status) => void applyChange(() => reviewRequest(selected.id, status), () => statusNotices[status])} onCorrect={(category) => void applyChange(() => correctRequest(selected.id, category), (updated) => `Corrected to ${updated.category}. Now routed to ${updated.suggestedOwner}.`)} /> : <div className="empty-state"><Inbox size={28} /><strong>{loading ? 'Loading…' : 'Select a request'}</strong></div>}
              </aside>
            </section>
          </>
        ) : null}
        {activeView === 'overview' ? <OverviewView requests={requests} evaluation={evaluation} /> : null}
        {activeView === 'activity' ? <ActivityView events={activity} /> : null}
        {activeView === 'rules' ? <RulesView rules={rules} /> : null}
      </main>
      <CreateRequestDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
      <DemoGuide open={guideOpen} onClose={() => setGuideOpen(false)} onReset={() => void startFreshSandbox()} />
    </div>
  )
}
