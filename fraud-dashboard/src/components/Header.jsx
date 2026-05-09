const ICONS = {
  analyzer: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
      <path d="M11 8v6M8 11h6" strokeWidth="1.8"/>
    </svg>
  ),
  batch: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>
    </svg>
  ),
  simulator: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/>
      <line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/>
      <line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>
      <line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/>
      <line x1="17" y1="16" x2="23" y2="16"/>
    </svg>
  ),
  tournament: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="8 6 2 6 2 18 8 18"/><polyline points="16 6 22 6 22 18 16 18"/>
      <rect x="8" y="3" width="8" height="18" rx="1"/>
      <line x1="12" y1="9" x2="12" y2="9" strokeWidth="3"/>
    </svg>
  ),
  analytics: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"/>
      <line x1="12" y1="20" x2="12" y2="4"/>
      <line x1="6" y1="20" x2="6" y2="14"/>
      <line x1="2" y1="20" x2="22" y2="20"/>
    </svg>
  ),
}

export default function Header({ tabs, activeTab, onTabChange, apiStatus }) {
  const isOnline = apiStatus === 'online'

  return (
    <header className="header">
      <div className="header-inner">

        {/* Logo */}
        <div className="logo-wrap">
          <div className="logo-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div className="logo-text">
            <div className="logo-title">AEGIS <span>AI</span></div>
            <div className="logo-sub">Fraud Detection</div>
          </div>
        </div>

        {/* Capsule Nav */}
        <nav className="capsule-nav">
          {tabs.map(tab => (
            <button
              key={tab.id}
              className={`capsule-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              <span className="capsule-icon">{ICONS[tab.id]}</span>
              <span className="capsule-label">{tab.label}</span>
            </button>
          ))}
        </nav>

        {/* API Status */}
        <div className="status-badge">
          <div className={`status-dot ${apiStatus}`} />
          <span style={{
            color: isOnline ? 'var(--success)' : apiStatus === 'offline' ? 'var(--danger)' : 'var(--warning)',
            fontWeight: 600, fontSize: '0.75rem',
          }}>
            {isOnline ? 'API Online' : apiStatus === 'offline' ? 'Offline' : 'Connecting…'}
          </span>
        </div>

      </div>
    </header>
  )
}
