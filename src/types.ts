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
  reviewedAt: string | null
  summary: string
  documentExcerpt: string
  suggestedOwner: string
  suggestedCategory: string
  corrected: boolean
  matchedSignals: string[]
  rationale: string
  classifier: string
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

export interface RoutingRule {
  category: string
  owner: string
  signals: string[]
}

export interface EvaluationSplit {
  examples: number
  categoryAccuracy: number
  priorityAccuracy: number
  amountExtraction: number | null
  dateExtraction: number | null
  autoReadyRate: number
  autoReadyPrecision: number | null
  heldForReviewRate: number
  wronglyAutoReadied: number
}

export interface Evaluation {
  classifier: string
  dataset: string
  autoReadyThreshold: number
  dev: EvaluationSplit
  holdout: EvaluationSplit
}

export type AppView = 'queue' | 'overview' | 'activity' | 'rules'
