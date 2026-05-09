const GLOBAL_SHAP = [
  { feature: 'orig_balance_error',      importance: 0.312, desc: 'Balance inconsistency in sender account' },
  { feature: 'dest_balance_error',       importance: 0.287, desc: 'Balance gap in destination account' },
  { feature: 'amount',                   importance: 0.198, desc: 'Raw transaction amount' },
  { feature: 'amount_deviation_ratio',   importance: 0.174, desc: 'Amount vs account historical average' },
  { feature: 'orig_zeroed_out',          importance: 0.161, desc: 'Sender account drained to zero' },
  { feature: 'log_amount',               importance: 0.143, desc: 'Log-scaled transaction amount' },
  { feature: 'dest_unchanged',           importance: 0.128, desc: 'Destination balance unchanged after transfer' },
  { feature: 'amount_to_balance_ratio',  importance: 0.112, desc: 'Transaction relative to sender balance' },
  { feature: 'type_encoded',             importance: 0.098, desc: 'CASH_OUT vs TRANSFER type flag' },
  { feature: 'is_3x_deviation',          importance: 0.087, desc: 'Amount is 3x the account average' },
  { feature: 'dest_received_count',      importance: 0.076, desc: 'Times destination received money (mule)' },
  { feature: 'tx_count_so_far',          importance: 0.065, desc: 'Transaction velocity for this account' },
]

const FRAUD_SAMPLES = [
  {
    id: 'TX-8821', prob: 0.9734, actual: 'FRAUD',
    flags: [
      { feature: 'orig_balance_error', shap: 2.14, dir: 'up', desc: 'Balance inconsistency: $89,000 missing' },
      { feature: 'orig_zeroed_out',    shap: 1.87, dir: 'up', desc: 'Account completely drained to $0' },
      { feature: 'amount',             shap: 1.23, dir: 'up', desc: 'Amount $89,400 — extremely high' },
      { feature: 'type_encoded',       shap: 0.92, dir: 'up', desc: 'TRANSFER type — highest risk category' },
      { feature: 'dest_unchanged',     shap: 0.78, dir: 'up', desc: 'Receiver balance unchanged (laundering)' },
    ],
  },
  {
    id: 'TX-3347', prob: 0.8812, actual: 'FRAUD',
    flags: [
      { feature: 'dest_balance_error',      shap: 1.91, dir: 'up', desc: 'Destination gap: $62,000 discrepancy' },
      { feature: 'amount_deviation_ratio',  shap: 1.55, dir: 'up', desc: 'Amount is 8.3x the account history' },
      { feature: 'is_3x_deviation',         shap: 1.12, dir: 'up', desc: '3x deviation flag triggered' },
      { feature: 'type_encoded',            shap: 0.88, dir: 'up', desc: 'CASH_OUT — funds extraction pattern' },
      { feature: 'dest_received_count',     shap: 0.71, dir: 'up', desc: 'Mule account — received 47 transfers' },
    ],
  },
  {
    id: 'TX-1129', prob: 0.0243, actual: 'LEGIT',
    flags: [
      { feature: 'orig_balance_error', shap: -1.82, dir: 'down', desc: 'Balance adds up correctly — no gap' },
      { feature: 'type_encoded',       shap: -1.11, dir: 'down', desc: 'PAYMENT type — lowest risk category' },
      { feature: 'amount',             shap: -0.92, dir: 'down', desc: 'Amount $1,200 — well within normal range' },
      { feature: 'dest_unchanged',     shap: -0.78, dir: 'down', desc: 'Destination balance updated correctly' },
      { feature: 'tx_count_so_far',    shap: -0.55, dir: 'down', desc: 'Normal transaction velocity for account' },
    ],
  },
]

function ShapBar({ importance, max, color }) {
  const pct = (importance / max) * 100
  return (
    <div className="shap-bar-bg">
      <div className="shap-bar-fill" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export default function ShapHub() {
  const max = GLOBAL_SHAP[0].importance

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">🧠</div> SHAP Explainability Hub</h1>
        <p>Global feature importance + per-transaction reason codes. Powered by TreeExplainer on the LightGBM winner.</p>
      </div>

      {/* ── Global Feature Importance ── */}
      <div className="card" style={{ padding: 24, marginBottom: 24 }}>
        <div className="section-label">📊 Global Feature Importance — Mean |SHAP|</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 40px' }}>
          {GLOBAL_SHAP.map((f, i) => (
            <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <div style={{
                  width: 24, height: 24, borderRadius: 6,
                  background: 'linear-gradient(135deg, rgba(124,127,245,0.25), rgba(167,139,250,0.2))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.65rem', fontWeight: 700, color: 'var(--accent)', flexShrink: 0,
                }}>#{i + 1}</div>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>{f.feature}</span>
                <span style={{ marginLeft: 'auto', fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink)' }}>{f.importance.toFixed(3)}</span>
              </div>
              <ShapBar importance={f.importance} max={max} color={`linear-gradient(90deg, var(--accent), var(--ink))`} />
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-faint)', marginTop: 4 }}>{f.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Per-Transaction Reason Codes ── */}
      <div className="section-label">🔎 Per-Transaction SHAP Reason Codes</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {FRAUD_SAMPLES.map((tx) => {
          const isFraud = tx.actual === 'FRAUD'
          const prob = Math.round(tx.prob * 100)
          return (
            <div key={tx.id} className="card" style={{
              padding: 22,
              borderColor: isFraud ? 'rgba(248,113,113,0.3)' : 'rgba(52,211,153,0.3)',
              background: isFraud
                ? 'linear-gradient(135deg, rgba(248,113,113,0.05), rgba(64,65,93,0.45))'
                : 'linear-gradient(135deg, rgba(52,211,153,0.05), rgba(64,65,93,0.45))',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, flexWrap: 'wrap' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontSize: '1rem', fontWeight: 700, color: 'var(--ink)' }}>{tx.id}</div>
                <span className={`badge ${isFraud ? 'badge-danger' : 'badge-success'}`}>{isFraud ? '🚨 FRAUD' : '✅ LEGIT'}</span>
                <div style={{ marginLeft: 'auto', fontSize: '0.85rem', color: 'var(--ink-soft)' }}>
                  Fraud Probability: <strong style={{ color: isFraud ? 'var(--danger)' : 'var(--success)', fontSize: '1rem' }}>{prob}%</strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {tx.flags.map((flag, j) => (
                  <div key={j} style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 14px', borderRadius: 10,
                    background: 'rgba(221,223,238,0.04)',
                    border: '1px solid var(--border)',
                  }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                      background: flag.dir === 'up' ? 'rgba(248,113,113,0.15)' : 'rgba(52,211,153,0.15)',
                      border: `1px solid ${flag.dir === 'up' ? 'rgba(248,113,113,0.3)' : 'rgba(52,211,153,0.3)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.85rem',
                    }}>
                      {flag.dir === 'up' ? '⬆️' : '⬇️'}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: flag.dir === 'up' ? 'var(--danger)' : 'var(--success)', marginBottom: 2 }}>
                        {flag.dir === 'up' ? 'INCREASES' : 'DECREASES'} fraud risk
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>{flag.desc}</div>
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: flag.dir === 'up' ? 'var(--danger)' : 'var(--success)', flexShrink: 0 }}>
                      {flag.shap > 0 ? '+' : ''}{flag.shap.toFixed(2)}
                    </div>
                    <div style={{ width: 80, flexShrink: 0 }}>
                      <div style={{ height: 6, background: 'rgba(221,223,238,0.1)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 99,
                          width: `${Math.min(Math.abs(flag.shap) / 2.5 * 100, 100)}%`,
                          background: flag.dir === 'up' ? 'var(--danger)' : 'var(--success)',
                          transition: 'width 0.7s ease',
                        }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
