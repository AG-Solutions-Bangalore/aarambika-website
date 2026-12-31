import type { ReactNode } from 'react'
import styles from './PerspectiveShowcase.module.css'

/**
 * Editorial heading whose lines each sit inside an overflow-clipped mask.
 * The showcase timeline slides the inner [data-line] spans vertically through
 * these masks, so incoming and outgoing copy share one stable region.
 */
export function MaskedHeading({ lines, title }: { lines: { text: string; em?: boolean }[]; title: string }) {
  return <h2 className={styles.heading} aria-label={title}>
    {lines.map((line, i) => <span key={i} className={styles.lineMask} aria-hidden="true">
      <span className={styles.lineInner} data-line>{line.em ? <em>{line.text}</em> : line.text}</span>
    </span>)}
  </h2>
}

/** Supporting description inside the same masked editorial region. */
export function MaskedDescription({ text }: { text: string }) {
  return <p className={styles.description} aria-label={text}>
    <span className={styles.descMask} aria-hidden="true">
      <span className={styles.descInner} data-desc>{text}</span>
    </span>
  </p>
}

/** Single-line metadata that swaps through a compact mask. */
export function MaskedMeta({ children }: { children: ReactNode }) {
  return <span className={styles.metaText} data-meta>{children}</span>
}
