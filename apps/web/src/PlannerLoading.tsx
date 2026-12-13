import { useEffect, useState, type ReactNode } from 'react'

export default function PlannerLoading({ label, actions }: { label: string; actions?: ReactNode }) {
  const [slow, setSlow] = useState(false)
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 6500)
    return () => window.clearTimeout(timer)
  }, [])

  if (slow && !waiting) return <section className="planner-slow">
    <img src="/brand-mark.svg" alt="" width="72" height="72" />
    <div role="status">
      <h1>Taking longer than usual…</h1>
      <p className="muted">{label} You can retry or keep waiting.</p>
    </div>
    <button className="button primary" onClick={() => location.reload()}>Retry</button>
    <button className="text-button" onClick={() => setWaiting(true)}>Keep waiting</button>
    {actions}
  </section>

  return <section className="planner-loading">
    <p className="muted" role="status">{label}</p>
    <div className="planner-skeleton" aria-hidden="true">
      <div className="skeleton-heading"><span /><span /></div>
      <div className="skeleton-metrics"><span /><span /></div>
      <span className="skeleton-strip" />
      <div className="skeleton-week"><span /><span /><span /><span /><span /><span /><span /></div>
      <span className="skeleton-card" />
      <span className="skeleton-card skeleton-card-short" />
    </div>
    {actions}
  </section>
}
