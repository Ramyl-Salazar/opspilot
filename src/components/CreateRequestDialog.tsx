import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Sparkles, X } from 'lucide-react'

import { sampleMessages } from '../data'
import type { CreateRequestInput, OpsRequest } from '../types'

interface CreateRequestDialogProps {
  open: boolean
  onClose: () => void
  onCreate: (input: CreateRequestInput) => Promise<OpsRequest>
}

const initialForm: CreateRequestInput = {
  title: '',
  requester: '',
  source: 'Form',
  content: '',
}

export function CreateRequestDialog({ open, onClose, onCreate }: CreateRequestDialogProps) {
  const [form, setForm] = useState(initialForm)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const closeRef = useRef<() => void>(() => undefined)

  function close() {
    setClosing(true)
    window.setTimeout(() => {
      setForm(initialForm)
      setClosing(false)
      onClose()
    }, 150)
  }
  closeRef.current = close

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setClosing(false)
    setError('')
    const focusTimer = window.setTimeout(() => titleRef.current?.focus(), 30)
    return () => {
      window.clearTimeout(focusTimer)
      previousFocusRef.current?.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])') ?? [])
      const first = focusable[0]
      const last = focusable.at(-1)
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, submitting])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await onCreate(form)
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request could not be created.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  return (
    <div className={`modal-overlay ${closing ? 'is-closing' : ''}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) close() }}>
      <section ref={dialogRef} className={`create-dialog t-modal ${closing ? 'is-closing' : 'is-open'}`} role="dialog" aria-modal="true" aria-labelledby="create-title">
        <header className="dialog-header">
          <div className="dialog-icon"><Sparkles size={18} /></div>
          <div><span>NEW INTAKE</span><h2 id="create-title">Create a request</h2></div>
          <button className="icon-button" type="button" onClick={close} disabled={submitting} aria-label="Close create request"><X size={18} /></button>
        </header>
        <p className="dialog-intro">Paste an incoming message. OpsPilot extracts details, suggests a route, and keeps uncertain decisions in the review queue. This is a public demo: use samples or fictional details only. Submitted requests are saved in the demo database, and expired sandboxes are cleared during later API activity.</p>
        <div className="sample-row" role="group" aria-label="Fill in a sample message">
          <span>Try a sample</span>
          {sampleMessages.map(({ label, ...sample }) => <button key={label} type="button" onClick={() => setForm(sample)}>{label}</button>)}
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="form-field form-field-wide"><span>Request title</span><input ref={titleRef} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} minLength={4} maxLength={140} required placeholder="e.g. Reimbursement for workshop materials" /></label>
            <label className="form-field"><span>Requester</span><input value={form.requester} onChange={(event) => setForm({ ...form, requester: event.target.value })} minLength={2} maxLength={100} required placeholder="Name or organization" /></label>
            <label className="form-field"><span>Source</span><select value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value as CreateRequestInput['source'] })}><option>Form</option><option>Email</option><option>Upload</option></select></label>
            <label className="form-field form-field-wide"><span>Original message</span><textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} minLength={12} maxLength={5000} required rows={6} placeholder="Paste the request, email, or document text here…" /><small>{form.content.length} / 5,000</small></label>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <footer className="dialog-footer">
            <button type="button" className="secondary-button" onClick={close} disabled={submitting}>Cancel</button>
            <button type="submit" className="approve-button create-submit" disabled={submitting}><span>{submitting ? 'Classifying…' : 'Create & classify'}</span><ArrowRight size={16} /></button>
          </footer>
        </form>
      </section>
    </div>
  )
}
