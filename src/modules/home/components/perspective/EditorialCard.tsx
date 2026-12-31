import { PhotoLabel, Picture } from '../Views'
import styles from './PerspectiveShowcase.module.css'
import type { SpaceView } from './showcaseViews'

/**
 * One architectural panel on the perspective stage.
 * All depth (position, scale, rotation, translateZ) is applied to the outer
 * figure by the GSAP timeline; the inner media layer carries the parallax
 * drift and the shade layer carries the receding tone.
 */
export function EditorialCard({ view, index }: { view: SpaceView; index: number }) {
  return <figure className={styles.card} data-card={index}>
    <div className={styles.cardFigure}>
      <div className={styles.cardMedia} data-card-media={index}>
        <Picture src={view.src} alt="" eager />
      </div>
      <div className={styles.cardShade} data-card-shade={index} />
      <PhotoLabel src={view.src} />
    </div>
  </figure>
}
