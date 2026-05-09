import { useState, useEffect } from 'react'

const TYPES = ['PAYMENT', 'TRANSFER', 'CASH OUT', 'DEBIT', 'CASH IN']

const PRESETS = {
  normal: { step: 1,   type: 0, amount: 1200,  oldOrig: 25000, newOrig: 23800, oldDest: 5000, newDest: 6200 },
  fraud:  { step: 200, type: 2, amount: 89000, oldOrig: 91000, newOrig: 0,     oldDest: 200,  newDest: 200  },
}

// ── Risk Gauge ─────────────────────────────────────────────────
function RiskGauge({ prob }) {
  const pct   = Math.round(prob * 100)
  const angle = -135 + (pct / 100) * 270
  const color = pct >= 80 ? '#c0392b' : pct >= 50 ? '#e67e22' : pct >= 20 ? '#f39c12' : '#1a6e45'
  const label = pct >= 80 ? 'CRITICAL' : pct >= 50 ? 'HIGH' : pct >= 20 ? 'MEDIUM' : 'LOW'
  const cls   = pct >= 50 ? 'badge-danger' : pct >= 20 ? 'badge-warning' : 'badge-success'

  return (
    <div className="gauge-wrap" style={{ minWidth: 180 }}>
      <svg viewBox="0 0 200 130" width="190" height="125">
        <defs>
          <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="#1a6e45" />
            <stop offset="33%"  stopColor="#f39c12" />
            <stop offset="66%"  stopColor="#e67e22" />
            <stop offset="100%" stopColor="#c0392b" />
          </linearGradient>
        </defs>
        {/* Track */}
        <path d="M20 110 A90 90 0 0 1 180 110" fill="none" stroke="rgba(64,65,93,0.08)" strokeWidth="18" strokeLinecap="round"/>
        {/* Fill */}
        <path d="M20 110 A90 90 0 0 1 180 110" fill="none" stroke="url(#gaugeGrad)" strokeWidth="18" strokeLinecap="round"
          strokeDasharray="283" strokeDashoffset={283 - (pct / 100) * 283}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.34,1.56,0.64,1)' }}
        />
        {/* Needle */}
        <line x1="100" y1="110" x2="100" y2="30"
          stroke={color} strokeWidth="3" strokeLinecap="round"
          style={{ transformOrigin: '100px 110px', transform: `rotate(${angle}deg)`, transition: 'transform 1.2s cubic-bezier(0.34,1.56,0.64,1)' }}
        />
        <circle cx="100" cy="110" r="7" fill="#fff" stroke={color} strokeWidth="3"/>
      </svg>
      <div className="gauge-num" style={{ color }}>{pct}%</div>
      <div className="gauge-sub">FRAUD PROBABILITY</div>
      <div style={{ marginTop: 10 }}>
        <span className={`badge ${cls}`}>{label} RISK</span>
      </div>
    </div>
  )
}

// ── SHAP Feature Row ───────────────────────────────────────────
function ShapRow({ feature, shap, raw_value, direction, pct, maxPct }) {
  const isFraud  = direction === 'up'
  const relWidth = maxPct > 0 ? Math.min((pct / maxPct) * 100, 100) : pct

  const fmtVal = (v) => {
    if (typeof v !== 'number') return String(v)
    if (Math.abs(v) > 9999)   return v.toLocaleString(undefined, { maximumFractionDigits: 0 })
    if (Number.isInteger(v))  return v.toString()
    return v.toFixed(3)
  }

  return (
    <div style={{
      padding: '9px 12px', marginBottom: 7, borderRadius: 8,
      background: isFraud ? 'rgba(192,57,43,0.03)' : 'rgba(26,110,69,0.03)',
      border: `1px solid ${isFraud ? 'rgba(192,57,43,0.1)' : 'rgba(26,110,69,0.1)'}`,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.8rem', color: 'var(--ink)', fontWeight: 500, flex: 1, marginRight: 10 }}>
          {feature}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <span style={{
            fontFamily: 'var(--font-ui)', fontSize: '0.67rem', color: 'var(--ink-faint)',
            background: 'rgba(64,65,93,0.06)', padding: '2px 6px', borderRadius: 4,
          }}>
            = {fmtVal(raw_value)}
          </span>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.73rem', fontWeight: 700, color: isFraud ? '#c0392b' : '#1a6e45', minWidth: 60, textAlign: 'right' }}>
            {shap > 0 ? '+' : ''}{shap.toFixed(4)}
          </span>
        </div>
      </div>
      <div style={{ height: 5, background: 'rgba(64,65,93,0.07)', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${relWidth}%`, borderRadius: 99,
          background: isFraud
            ? 'linear-gradient(90deg, rgba(192,57,43,0.55), #c0392b)'
            : 'linear-gradient(90deg, rgba(26,110,69,0.55), #1a6e45)',
          transition: 'width 0.9s cubic-bezier(0.34,1.56,0.64,1)',
        }} />
      </div>
    </div>
  )
}

// ── Money Flow Diagram ─────────────────────────────────────────
function MoneyFlow({ form, ebo, ebd }) {
  const amt     = Number(form.amount)
  const oldOrig = Number(form.oldOrig)
  const newOrig = Number(form.newOrig)
  const oldDest = Number(form.oldDest)
  const newDest = Number(form.newDest)

  const origDrained  = newOrig === 0 && oldOrig > 0
  const destUnchanged = Math.abs(oldDest - newDest) < 1
  const eBorig       = Math.abs(ebo) > 100
  const eBdest       = Math.abs(ebd) > 100 && !destUnchanged

  const fmt = v => v.toLocaleString(undefined, { maximumFractionDigits: 0 })

  const boxStyle = (warn) => ({
    padding: '12px 14px', borderRadius: 10,
    background: warn ? 'rgba(192,57,43,0.04)' : 'rgba(64,65,93,0.03)',
    border: `1px solid ${warn ? 'rgba(192,57,43,0.18)' : 'rgba(64,65,93,0.1)'}`,
  })

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 72px 1fr', gap: 10, alignItems: 'center' }}>
      {/* Sender */}
      <div style={boxStyle(origDrained || eBorig)}>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.6rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>SENDER</div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 3 }}>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.82rem', color: 'var(--ink-soft)' }}>${fmt(oldOrig)}</span>
          <span style={{ color: 'var(--ink-faint)', fontSize: '0.75rem' }}>→</span>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.82rem', fontWeight: 700, color: origDrained ? '#c0392b' : 'var(--ink)' }}>${fmt(newOrig)}</span>
        </div>
        {origDrained && <div style={{ fontSize: '0.67rem', color: '#c0392b', fontFamily: 'var(--font-ui)', fontWeight: 600 }}>Account drained to $0</div>}
        {eBorig && <div style={{ fontSize: '0.67rem', color: '#8a5e00', fontFamily: 'var(--font-ui)' }}>Math gap: ${fmt(Math.abs(ebo))}</div>}
      </div>

      {/* Arrow */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '1.4rem', color: 'var(--ink-soft)' }}>→</div>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink)', marginTop: 1 }}>${fmt(amt)}</div>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.57rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>AMOUNT</div>
      </div>

      {/* Receiver */}
      <div style={boxStyle(destUnchanged || eBdest)}>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.6rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>RECEIVER</div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 3 }}>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.82rem', color: 'var(--ink-soft)' }}>${fmt(oldDest)}</span>
          <span style={{ color: 'var(--ink-faint)', fontSize: '0.75rem' }}>→</span>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.82rem', fontWeight: 700, color: destUnchanged ? '#c0392b' : 'var(--ink)' }}>${fmt(newDest)}</span>
        </div>
        {destUnchanged && <div style={{ fontSize: '0.67rem', color: '#c0392b', fontFamily: 'var(--font-ui)', fontWeight: 600 }}>Balance unchanged — funds missing</div>}
        {eBdest && <div style={{ fontSize: '0.67rem', color: '#8a5e00', fontFamily: 'var(--font-ui)' }}>Math gap: ${fmt(Math.abs(ebd))}</div>}
      </div>
    </div>
  )
}

// ── Loading Animation ──────────────────────────────────────────
const LOAD_STEPS = ['Scoring transaction…', 'Computing SHAP values…', 'Generating AI report…']

function LoadingAnimation() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setStep(s => Math.min(s + 1, LOAD_STEPS.length - 1)), 1400)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="card" style={{ padding: '48px 32px', textAlign: 'center', overflow: 'hidden', position: 'relative' }}>
      {/* Scanning line */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 2,
        background: 'linear-gradient(90deg, transparent, var(--ink), transparent)',
        animation: 'scanLine 2s ease-in-out infinite',
      }} />

      {/* Shield with pulse rings */}
      <div style={{ position: 'relative', display: 'inline-block', marginBottom: 28 }}>
        {[1, 2, 3].map(i => (
          <div key={i} style={{
            position: 'absolute', inset: 0,
            border: '1.5px solid rgba(64,65,93,0.2)',
            borderRadius: '50%',
            animation: `pulseRing 2.4s ease-out ${i * 0.6}s infinite`,
          }} />
        ))}
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '1.8rem', position: 'relative', zIndex: 1,
          boxShadow: '0 8px 32px rgba(64,65,93,0.3)',
        }}>🛡️</div>
      </div>

      {/* Animated data bars */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 5, marginBottom: 28, alignItems: 'flex-end', height: 36 }}>
        {[0.4, 0.7, 1, 0.6, 0.9, 0.5, 0.8, 0.3, 0.95, 0.65].map((h, i) => (
          <div key={i} style={{
            width: 5, borderRadius: 3,
            background: `rgba(64,65,93,${0.2 + h * 0.5})`,
            animation: `barBounce 1.2s ease-in-out ${i * 0.1}s infinite alternate`,
            height: `${h * 100}%`,
          }} />
        ))}
      </div>

      {/* Step indicators */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
        {LOAD_STEPS.map((label, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: i < step ? 'var(--success)' : i === step ? 'var(--ink)' : 'rgba(64,65,93,0.1)',
              border: i === step ? '2px solid var(--ink)' : '2px solid transparent',
              transition: 'all 0.4s ease',
            }}>
              {i < step
                ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                : i === step
                  ? <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#fff', animation: 'blink 1s infinite' }} />
                  : null
              }
            </div>
            <span style={{
              fontFamily: 'var(--font-ui)', fontSize: '0.82rem',
              color: i <= step ? 'var(--ink)' : 'var(--ink-faint)',
              fontWeight: i === step ? 600 : 400,
              transition: 'all 0.4s ease',
            }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Groq AI Report Card ────────────────────────────────────────
function GroqReport({ report, isRejected }) {
  const accent       = isRejected ? '#c0392b' : '#1a6e45'
  const accentBg     = isRejected ? 'rgba(192,57,43,0.05)' : 'rgba(26,110,69,0.05)'
  const accentBorder = isRejected ? 'rgba(192,57,43,0.18)' : 'rgba(26,110,69,0.18)'

  const { assessment = '', pattern = '', signals = [], action = '' } = report || {}

  const SectionHeader = ({ icon, label, color }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
      <span style={{ fontSize: '0.82rem' }}>{icon}</span>
      <span style={{
        fontFamily: 'var(--font-ui)', fontSize: '0.62rem', fontWeight: 700,
        letterSpacing: '0.1em', textTransform: 'uppercase', color: color || 'var(--ink-faint)',
      }}>{label}</span>
    </div>
  )

  const prose = {
    fontFamily: 'var(--font-body)', fontSize: '0.875rem',
    color: 'var(--ink-soft)', lineHeight: 1.8, margin: 0,
  }

  return (
    <div className="card" style={{ padding: '20px 24px', borderLeft: `3px solid ${accent}` }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8, flexShrink: 0,
            background: accentBg, border: `1px solid ${accentBorder}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem',
          }}>
            {isRejected ? '🚨' : '✅'}
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink)' }}>
              AI Analyst Report
            </div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.62rem', color: 'var(--ink-faint)', marginTop: 1 }}>
              Llama 3.3 70B · Groq · RAG-enhanced
            </div>
          </div>
        </div>
        <span className="badge badge-accent" style={{ fontSize: '0.6rem', flexShrink: 0, alignSelf: 'flex-start' }}>
          llama-3.3-70b
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* ── Assessment ── */}
        {assessment && (
          <div style={{
            padding: '13px 16px', borderRadius: 9,
            background: 'rgba(64,65,93,0.03)', border: '1px solid rgba(64,65,93,0.09)',
          }}>
            <SectionHeader icon="📋" label="Assessment" />
            <p style={prose}>{assessment}</p>
          </div>
        )}

        {/* ── Pattern ── */}
        {pattern && (
          <div style={{
            padding: '13px 16px', borderRadius: 9,
            background: accentBg, border: `1px solid ${accentBorder}`,
          }}>
            <SectionHeader
              icon={isRejected ? '⚠️' : '🔍'}
              label={isRejected ? 'Fraud Pattern Identified' : 'Legitimacy Analysis'}
              color={accent}
            />
            <p style={{ ...prose, color: 'var(--ink)', fontWeight: 500 }}>{pattern}</p>
          </div>
        )}

        {/* ── Key Evidence ── */}
        {signals.length > 0 && (
          <div style={{
            padding: '13px 16px', borderRadius: 9,
            background: 'rgba(64,65,93,0.03)', border: '1px solid rgba(64,65,93,0.09)',
          }}>
            <SectionHeader icon="📡" label="Key Evidence" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {signals.map((sig, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{
                    marginTop: 7, width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                    background: i === 0
                      ? (isRejected ? '#c0392b' : '#1a6e45')
                      : i === 1 ? 'rgba(192,57,43,0.5)' : 'rgba(64,65,93,0.3)',
                  }} />
                  <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.855rem', color: 'var(--ink-soft)', lineHeight: 1.7 }}>
                    {sig}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Investigator Action ── */}
        {action && (
          <div style={{
            padding: '13px 16px', borderRadius: 9,
            background: accentBg, border: `1px solid ${accentBorder}`,
            display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <div style={{
              marginTop: 1, width: 26, height: 26, borderRadius: 7, flexShrink: 0,
              background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </div>
            <div>
              <div style={{
                fontFamily: 'var(--font-ui)', fontSize: '0.62rem', fontWeight: 700,
                letterSpacing: '0.1em', textTransform: 'uppercase', color: accent, marginBottom: 5,
              }}>
                Investigator Action
              </div>
              <p style={{ ...prose, color: 'var(--ink)', fontWeight: 600, margin: 0 }}>{action}</p>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────
export default function Analyzer({ addToast }) {
  const [form, setForm] = useState({ step: 1, type: 0, amount: '', oldOrig: '', newOrig: '', oldDest: '', newDest: '' })
  const [submitted, setSubmitted] = useState(null)
  const [result, setResult]       = useState(null)
  const [loading, setLoading]     = useState(false)
  const [shapTab, setShapTab]     = useState('fraud')

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const loadPreset = (key) => {
    const p = PRESETS[key]
    setForm({ step: p.step, type: p.type, amount: p.amount, oldOrig: p.oldOrig, newOrig: p.newOrig, oldDest: p.oldDest, newDest: p.newDest })
    setResult(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true); setResult(null)
    const snap = { ...form }
    try {
      const res = await fetch('http://localhost:8000/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          step:            Number(form.step)    || 1,
          type:            Number(form.type),
          amount:          Number(form.amount),
          oldbalanceOrg:   Number(form.oldOrig),
          newbalanceOrig:  Number(form.newOrig),
          oldbalanceDest:  Number(form.oldDest),
          newbalanceDest:  Number(form.newDest),
        }),
      })
      if (!res.ok) throw new Error('API error')
      const data = await res.json()
      setResult(data)
      setSubmitted(snap)
      addToast(
        data.status === 'REJECTED' ? 'Fraud detected — funds frozen' : 'Transaction approved',
        data.status === 'REJECTED' ? 'error' : 'success'
      )
    } catch {
      addToast('Cannot reach API — is the backend running?', 'error')
    } finally {
      setLoading(false)
    }
  }

  const fraudDrivers = result?.feature_contributions?.filter(f => f.direction === 'up')  || []
  const trustSignals = result?.feature_contributions?.filter(f => f.direction === 'down') || []
  const allFeats     = result?.feature_contributions || []
  const maxFraud     = fraudDrivers[0]?.pct || 100
  const maxTrust     = trustSignals[0]?.pct || 100
  const maxAll       = allFeats[0]?.pct     || 100
  const isRejected   = result?.status === 'REJECTED'

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">🔍</div> AI Transaction Analyzer</h1>
        <p>Real-time LightGBM fraud detection with SHAP explainability and Groq AI plain-English reasoning.</p>
      </div>

      <div className="analyzer-grid" style={{ display: 'grid', gridTemplateColumns: '370px 1fr', gap: 20, alignItems: 'start' }}>

        {/* ── LEFT: FORM ─────────────────────────────────────────── */}
        <div className="card" style={{ padding: 24, position: 'sticky', top: 80 }}>
          <div className="section-label">Transaction Details</div>
          <form onSubmit={handleSubmit}>

            <div className="fg">
              <label>Transaction Type</label>
              <div className="pill-group">
                {TYPES.map((t, i) => (
                  <button key={i} type="button"
                    className={`pill ${form.type === i ? 'active' : ''}`}
                    onClick={() => set('type', i)}
                  >{t}</button>
                ))}
              </div>
            </div>

            <div className="fg">
              <label>Amount</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)', fontFamily: 'var(--font-ui)' }}>$</span>
                <input type="number" placeholder="0.00" min="0" step="0.01" value={form.amount}
                  onChange={e => set('amount', e.target.value)} required style={{ paddingLeft: 28 }} />
              </div>
            </div>

            <div className="two-col">
              <div className="fg">
                <label>Sender Before</label>
                <input type="number" placeholder="$0.00" value={form.oldOrig}
                  onChange={e => set('oldOrig', e.target.value)} required />
              </div>
              <div className="fg">
                <label>Sender After</label>
                <input type="number" placeholder="$0.00" value={form.newOrig}
                  onChange={e => set('newOrig', e.target.value)} required />
              </div>
            </div>

            <div className="two-col">
              <div className="fg">
                <label>Receiver Before</label>
                <input type="number" placeholder="$0.00" value={form.oldDest}
                  onChange={e => set('oldDest', e.target.value)} required />
              </div>
              <div className="fg">
                <label>Receiver After</label>
                <input type="number" placeholder="$0.00" value={form.newDest}
                  onChange={e => set('newDest', e.target.value)} required />
              </div>
            </div>

            <div className="fg">
              <label>Time Step (1–744)</label>
              <input type="number" placeholder="1" min="1" max="744" value={form.step}
                onChange={e => set('step', e.target.value)} />
              <div style={{ fontSize: '0.67rem', color: 'var(--ink-faint)', marginTop: 4, fontFamily: 'var(--font-ui)' }}>
                Step {form.step || 1} → {(Number(form.step||1) - 1) % 24 < 6 || (Number(form.step||1) - 1) % 24 >= 22 ? '🌙 Late Night' : '☀️ Daytime'} · Hour {(Number(form.step||1) - 1) % 24}:00
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
              <span style={{ fontSize: '0.73rem', color: 'var(--ink-soft)', fontFamily: 'var(--font-ui)' }}>Presets:</span>
              <button type="button" className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                onClick={() => loadPreset('normal')}>Normal Tx</button>
              <button type="button" className="btn btn-danger" style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                onClick={() => loadPreset('fraud')}>Fraud Pattern</button>
            </div>

            <button type="submit" className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '13px' }} disabled={loading}>
              {loading
                ? <><span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> Analyzing…</>
                : <>Run AI Analysis</>
              }
            </button>
          </form>
        </div>

        {/* ── RIGHT: RESULTS ─────────────────────────────────────── */}
        <div>

          {/* Empty state */}
          {!result && !loading && (
            <div className="card" style={{ padding: 52, textAlign: 'center' }}>
              <div style={{ fontSize: '3.5rem', marginBottom: 16, animation: 'float 3s ease-in-out infinite' }}>🛡️</div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem', fontWeight: 700, color: 'var(--ink)', marginBottom: 8 }}>
                Ready to Analyze
              </div>
              <div style={{ color: 'var(--ink-soft)', fontSize: '0.88rem', fontFamily: 'var(--font-ui)', lineHeight: 1.7 }}>
                Enter transaction details and click <strong>Run AI Analysis</strong>.<br />
                LightGBM scores it instantly — SHAP explanations + Groq AI reasoning included.
              </div>
            </div>
          )}

          {/* Loading */}
          {loading && <LoadingAnimation />}

          {/* Results */}
          {result && (
            <div className="fade-in-up">

              {/* ── Card 1: Verdict + Gauge + Flags ── */}
              <div className="card" style={{ padding: 24, marginBottom: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 24, alignItems: 'start' }}>

                  <div>
                    {/* Verdict banner */}
                    <div className={`verdict-banner ${isRejected ? 'fraud' : 'legit'}`} style={{ marginTop: 0, marginBottom: 16 }}>
                      <div className="verdict-icon">{isRejected ? '🚨' : '✅'}</div>
                      <div>
                        <div className="verdict-title" style={{ color: isRejected ? 'var(--danger)' : 'var(--success)', fontSize: '1.15rem' }}>
                          {isRejected ? 'FRAUD DETECTED' : 'TRANSACTION APPROVED'}
                        </div>
                        <div className="verdict-sub">
                          {result.action} · {result.transaction_type} · {result.risk_level} RISK
                        </div>
                      </div>
                    </div>

                    {/* Risk flags */}
                    <div className="section-label">Detected Risk Signals</div>
                    {result.risk_flags?.map((flag, i) => {
                      const isOk    = flag.includes('No significant')
                      const isPrimary = isRejected && i === 0
                      return (
                        <div key={i} className="signal-item" style={{
                          background: isOk ? 'rgba(26,110,69,0.03)' : isPrimary ? 'rgba(192,57,43,0.04)' : undefined,
                          borderColor: isOk ? 'rgba(26,110,69,0.14)' : isPrimary ? 'rgba(192,57,43,0.18)' : undefined,
                          padding: '8px 12px',
                        }}>
                          <div className="signal-dot-sm" style={{
                            background: isOk ? 'var(--success)' : isPrimary ? 'var(--danger)' : 'var(--warning)',
                            marginTop: 4,
                          }} />
                          <span style={{ fontSize: '0.82rem', fontFamily: 'var(--font-ui)' }}>{flag}</span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Gauge */}
                  <RiskGauge prob={result.fraud_probability / 100} />
                </div>
              </div>

              {/* ── Card 2: Money Flow ── */}
              {submitted && (
                <div className="card" style={{ padding: '18px 22px', marginBottom: 16 }}>
                  <div className="section-label">Money Flow Analysis</div>
                  <MoneyFlow form={submitted} ebo={result.error_balance_orig} ebd={result.error_balance_dest} />
                  {(Math.abs(result.error_balance_orig) > 100 || Math.abs(result.error_balance_dest) > 100) && (
                    <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: 8, background: 'rgba(138,94,0,0.05)', border: '1px solid rgba(138,94,0,0.18)', fontSize: '0.78rem', color: 'var(--warning)', fontFamily: 'var(--font-ui)', lineHeight: 1.55 }}>
                      Balance inconsistencies detected — funds cannot be fully reconciled. This is a primary fraud signal used by the model.
                    </div>
                  )}
                </div>
              )}

              {/* ── Card 3: SHAP Feature Impact ── */}
              <div className="card" style={{ padding: '18px 22px', marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div className="section-label" style={{ marginBottom: 0 }}>SHAP Feature Impact</div>
                  <div className="inner-tabs" style={{ marginBottom: 0 }}>
                    {[
                      ['fraud', `Fraud Drivers (${fraudDrivers.length})`],
                      ['trust', `Trust Signals (${trustSignals.length})`],
                      ['all',   'All Features'],
                    ].map(([key, label]) => (
                      <button key={key} className={`inner-tab ${shapTab === key ? 'active' : ''}`}
                        style={{ padding: '4px 12px', fontSize: '0.72rem' }}
                        onClick={() => setShapTab(key)}
                      >{label}</button>
                    ))}
                  </div>
                </div>

                {shapTab === 'fraud' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#c0392b', flexShrink: 0 }} />
                      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.74rem', color: '#c0392b', fontWeight: 600 }}>
                        These features push the model toward FRAUD (positive SHAP values)
                      </span>
                    </div>
                    {fraudDrivers.length === 0
                      ? <div style={{ color: 'var(--ink-faint)', fontSize: '0.85rem', fontFamily: 'var(--font-ui)', padding: '10px 0' }}>No fraud-driving features for this transaction.</div>
                      : fraudDrivers.slice(0, 9).map((f, i) => <ShapRow key={i} {...f} maxPct={maxFraud} />)
                    }
                  </div>
                )}

                {shapTab === 'trust' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#1a6e45', flexShrink: 0 }} />
                      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.74rem', color: '#1a6e45', fontWeight: 600 }}>
                        These features push the model toward LEGITIMATE (negative SHAP values)
                      </span>
                    </div>
                    {trustSignals.length === 0
                      ? <div style={{ color: 'var(--ink-faint)', fontSize: '0.85rem', fontFamily: 'var(--font-ui)', padding: '10px 0' }}>No trust signals detected.</div>
                      : trustSignals.slice(0, 9).map((f, i) => <ShapRow key={i} {...f} maxPct={maxTrust} />)
                    }
                  </div>
                )}

                {shapTab === 'all' && (
                  <div>
                    {allFeats.slice(0, 14).map((f, i) => <ShapRow key={i} {...f} maxPct={maxAll} />)}
                  </div>
                )}

                <div style={{ marginTop: 14, padding: '9px 12px', borderRadius: 8, background: 'rgba(64,65,93,0.03)', border: '1px solid rgba(64,65,93,0.08)', fontSize: '0.69rem', color: 'var(--ink-faint)', fontFamily: 'var(--font-ui)', lineHeight: 1.65 }}>
                  <strong style={{ color: 'var(--ink-soft)' }}>How to read SHAP:</strong> Each bar shows how much that feature moved the model's fraud probability.
                  <span style={{ color: '#c0392b', fontWeight: 600 }}> Positive SHAP (red)</span> = pushes toward fraud.
                  <span style={{ color: '#1a6e45', fontWeight: 600 }}> Negative SHAP (green)</span> = pushes toward legitimate.
                  The small badge shows the raw feature value used by the model.
                </div>
              </div>

              {/* ── Card 4: Groq AI Analyst Report ── */}
              {result.ai_report && (
                <GroqReport report={result.ai_report} isRejected={isRejected} />
              )}

            </div>
          )}
        </div>
      </div>
    </div>
  )
}
