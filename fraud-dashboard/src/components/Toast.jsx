export default function Toast({ toasts }) {
  const iconMap = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' }
  const colorMap = {
    success: 'rgba(52,211,153,0.3)',
    error: 'rgba(248,113,113,0.3)',
    warning: 'rgba(251,191,36,0.3)',
    info: 'rgba(96,165,250,0.3)',
  }

  return (
    <div className="toast-container">
      {toasts.map(t => (
        <div
          key={t.id}
          className="toast"
          style={{ borderColor: colorMap[t.type] || colorMap.info }}
        >
          <span style={{ fontSize: '1.1rem' }}>{iconMap[t.type] || iconMap.info}</span>
          <span style={{ fontSize: '0.875rem', color: 'var(--text)' }}>{t.message}</span>
        </div>
      ))}
    </div>
  )
}
