import { ArrowRight, Info } from 'lucide-react'

const rules = [
  ['Finance', 'receipt, invoice, reimbursement, payment', 'Finance committee'],
  ['IT support', 'login, password, access, account, portal', 'Systems team'],
  ['Events', 'event, speaker, venue, attendance, program', 'Programs team'],
  ['Partnerships', 'partner, sponsor, proposal, brand', 'External affairs'],
  ['People', 'volunteer, shift, member, schedule', 'Volunteer coordinator'],
]

export function RulesView() {
  return (
    <section className="rules-layout" aria-label="Classification rules">
      <div className="activity-explainer"><Info size={19} /><div><strong>Transparent offline classifier</strong><p>The default configuration uses deterministic rules so it works without API credentials. Replace the classifier through the backend interface when connecting an evaluated model.</p></div></div>
      <div className="rules-table">
        <div className="rules-table-head"><span>Category</span><span>Signals</span><span>Suggested route</span></div>
        {rules.map(([category, signals, route]) => <article key={category}><strong>{category}</strong><span>{signals}</span><span className="rule-route"><ArrowRight size={14} />{route}</span></article>)}
      </div>
    </section>
  )
}
