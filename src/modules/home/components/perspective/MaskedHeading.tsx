import styles from './PerspectiveShowcase.module.css'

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
