import { ArrowRight, Info } from 'lucide-react'

import type { RoutingRule } from '../types'

export function RulesView({ rules }: { rules: RoutingRule[] | null }) {
  return (
    <section className="rules-layout" aria-label="Classification rules">
      <div className="activity-explainer"><Info size={19} /><div><strong>Transparent rules, not a model</strong><p>This list is served by the classifier itself, so it cannot drift from what runs. Signals match whole words, a * also matches word endings, and a signal in the title counts double. A tie or no match is held for a person, and anything with a money amount always gets human sign-off.</p></div></div>
      <div className="rules-table">
        <div className="rules-table-head"><span>Category</span><span>Signals</span><span>Suggested route</span></div>
        {rules?.map((rule) => <article key={rule.category}><strong>{rule.category}</strong><span>{rule.signals.join(', ') || 'Fallback when nothing matches'}</span><span className="rule-route"><ArrowRight size={14} />{rule.owner}</span></article>)}
        {rules === null ? <div className="empty-state"><Info size={28} /><strong>Rules unavailable</strong><span>They load from the API, which cannot be reached right now.</span></div> : null}
      </div>
    </section>
  )
}
