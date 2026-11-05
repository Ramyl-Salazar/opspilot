import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

const steps = [
  ['Add a messy request', 'Press N or New request, then pick a sample message. OpsPilot classifies it on the server and shows why.'],
  ['Check the reasoning', 'Open the request. The matched signals, confidence, and extracted fields are all visible and all come from the rules, with no hidden model.'],
  ['See it refuse to guess', 'Try the ambiguous sample, or open REQ-1047. Tied signals drop the confidence and hold it for a person. Anything with money is never auto-routed.'],
  ['Make the human decision', 'Approve it, or use Correct route to overrule the suggestion. Move it through In progress to Resolved.'],
  ['Show the evidence', 'The request history and Activity log record each decision. Overview shows the correction rate and measured classifier results.'],
]

export function DemoGuide({ open, onClose, onReset }: { open: boolean; onClose: () => void; onReset: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog ref={dialogRef} className="guide-dialog" aria-labelledby="guide-title" onClose={onClose}>
      <header><div><span>DEMO GUIDE</span><h2 id="guide-title">A two-minute tour</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label="Close demo guide"><X size={18} /></button></header>
      <p className="guide-intro">OpsPilot turns messy operational messages into a queue a person can review. This is your own private sandbox with made-up data, so change anything you like.</p>
      <ol>{steps.map(([title, body]) => <li key={title}><strong>{title}</strong><span>{body}</span></li>)}</ol>
      <footer><button className="secondary-button" type="button" onClick={onReset}>Start a fresh sandbox</button><button className="approve-button" type="button" onClick={onClose}>Got it</button></footer>
    </dialog>
  )
}
