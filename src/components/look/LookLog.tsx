import type { LogStep } from './sentinelSearch'

const STATUS: Record<LogStep['status'], string> = { running: '…', ok: 'OK', skipped: 'Skip', failed: 'Failed' }

/** The search's steps as a numbered readout: what each did, how long it took, and its result in words. */
export function LookLog({ steps, live }: { steps: LogStep[]; live?: boolean }) {
  return (
    <ol className="sheet-meta m-0 grid list-none gap-1 p-3 uppercase">
      {steps.map((s, i) => (
        <li key={i} className="grid grid-cols-[1.75rem_4.5rem_1fr_auto_2.75rem] items-baseline gap-2">
          <span>{String(i + 1).padStart(2, '0')}</span>
          <span className="text-kumo-strong">{s.step}</span>
          <span className="truncate">{s.detail}</span>
          <span className="tabular-nums">{s.ms == null ? '' : `${(s.ms / 1000).toFixed(2)} s`}</span>
          <span className={s.status === 'failed' ? 'font-semibold text-kumo-strong' : s.status === 'ok' ? 'text-kumo-strong' : ''}>
            {s.status === 'running' && live ? <span className="look-caret" aria-hidden /> : STATUS[s.status]}
          </span>
        </li>
      ))}
    </ol>
  )
}
