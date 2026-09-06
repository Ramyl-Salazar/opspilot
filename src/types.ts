export type RequestStatus = 'Needs review' | 'Ready to route' | 'In progress' | 'Resolved'
export type RequestPriority = 'Urgent' | 'High' | 'Normal'

export interface OpsRequest {
  id: string
  title: string
  requester: string
  requesterInitials: string
  source: 'Form' | 'Email' | 'Upload'
  category: string
  priority: RequestPriority
  status: RequestStatus
  confidence: number
  receivedAt: string
  summary: string
  documentExcerpt: string
  suggestedOwner: string
  fields: Array<{ label: string; value: string }>
}

export interface CreateRequestInput {
  title: string
  requester: string
  source: OpsRequest['source']
  content: string
}

export interface ActivityEvent {
  id: string
  requestId: string
  actor: string
  action: string
  detail: string
  createdAt: string
}

export type AppView = 'queue' | 'overview' | 'activity' | 'rules'
