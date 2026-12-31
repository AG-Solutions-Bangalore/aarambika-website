import { PhotoLabel, Picture } from '../Views'
import styles from './PerspectiveShowcase.module.css'
import type { SpaceView } from './showcaseViews'

export function EditorialCard({ view, index }: { view: SpaceView; index: number }) {
  return <figure className={styles.card} data-card={index}>
    <Picture src={view.src} alt="" eager />
    <PhotoLabel src={view.src} />
  </figure>
}
