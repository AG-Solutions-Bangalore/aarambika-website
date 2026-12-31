import { Fragment } from 'react'
import styles from './PerspectiveShowcase.module.css'
import type { SpaceView } from './showcaseViews'

/**
 * Index rail under the editorial copy. Each segment fills with its focus
 * transition (driven by the scrubbed timeline) and doubles as a jump control.
 */
export function ProgressRail({ views, active, onSelect }: {
  views: SpaceView[]
  active: number
  onSelect: (index: number) => void
}) {
  return <div className={styles.indexBar} role="group" aria-label="Choose a space">
    {views.map((view, i) => <Fragment key={view.id}>
      {i > 0 && <span className={styles.rail} aria-hidden="true"><span data-rail-fill={i} /></span>}
      <button
        type="button"
        className={styles.indexBtn}
        aria-pressed={active === i}
        aria-label={`Show ${view.number} ${view.title}`}
        onClick={() => onSelect(i)}
      >
        {view.number}
      </button>
    </Fragment>)}
  </div>
}
