import { useState, useEffect, useRef } from 'react'

const TYPES = ['PAYMENT', 'TRANSFER', 'CASH OUT', 'DEBIT', 'CASH IN']

const SCENARIOS = [
  {
    id: 'safe', label: 'Safe Payment', color: '#1a6e45', desc: '$500 · PAYMENT',
    vals: { type: 0, amount: 500, oldOrig: 10000, newOrig: 9500, oldDest: 2000, newDest: 2500 },
  },
  {
    id: 'border', label: 'Borderline', color: '#8a5e00', desc: '$15k · TRANSFER',
    vals: { type: 1, amount: 15000, oldOrig: 20000, newOrig: 5000, oldDest: 500, newDest: 15500 },
  },
  {
    id: 'fraud', label: 'Classic Fraud', color: '#c0392b', desc: '$60k · CASH OUT',
    vals: { type: 2, amount: 60000, oldOrig: 62000, newOrig: 0, oldDest: 100, newDest: 100 },
  },
  {
    id: 'extreme', label: 'Extreme Fraud', color: '#7b1c1c', desc: '$95k · TRANSFER',
    vals: { type: 1, amount: 95000, oldOrig: 95000, newOrig: 0, oldDest: 0, newDest: 0 },
  },
]

const fmt = n => `$${Number(n).toLocaleString()}`

/* ── Gauge ────────────────────────────────────────────────────────
   270° arc from 7-o'clock → 12-o'clock → 5-o'clock
   Center (cx=110, cy=108), radius r=88

   Arc endpoints (SVG angles, y-down):
     Start: 135° → lower-left  (x=47.78, y=170.22)
     End:    45° → lower-right (x=172.22, y=170.22)

   Path: M start A r r 0 large-arc=1 sweep=1 end
   → clockwise 270° through the top ✓

   KEY FIX: pathLength="1" on the fill path so SVG normalises
   dashoffset to the *actual rendered* arc length — no geometry
   guessing, no overflow bug, always pixel-perfect.
─────────────────────────────────────────────────────────────────── */
const CX = 110, CY = 108, R = 88
const toRad = d => d * Math.PI / 180
const X1 = +(CX + R * Math.cos(toRad(135))).toFixed(2)   // 47.78
const Y1 = +(CY + R * Math.sin(toRad(135))).toFixed(2)   // 170.22
const X2 = +(CX + R * Math.cos(toRad(45))).toFixed(2)    // 172.22
const Y2 = +(CY + R * Math.sin(toRad(45))).toFixed(2)    // 170.22
const ARC = `M ${X1} ${Y1} A ${R} ${R} 0 1 1 ${X2} ${Y2}`

// Tick positions: 0 / 25 / 50 / 75 / 100 %
const TICKS = [0, 25, 50, 75, 100].map(v => {
  const a = toRad(-135 + v * 2.7)   // 270° span → 2.7° per %
  return {
    x1: CX + (R - 13) * Math.sin(a), y1: CY - (R - 13) * Math.cos(a),
    x2: CX + (R +  3) * Math.sin(a), y2: CY - (R +  3) * Math.cos(a),
    label: v,
    lx: CX + (R + 16) * Math.sin(a),
    ly: CY - (R + 16) * Math.cos(a),
  }
})

// Composite risk scorer
// Model is the base, but extreme fraud signals can override a "safe" prediction
function computeCompositeRisk(hasResult, modelProb, vals, ebo, ebd, ratio, zeroed, destUnchanged) {
  if (!hasResult) return 0

  const modelPct = (modelProb ?? 0) * 100

  // ── Hard fraud signal scoring (regardless of model) ──────────────
  let hardSignal = 0
  // Sender zeroed out — most critical single signal
  if (zeroed && vals.amount > 0)                          hardSignal += 30
  // Balance math doesn't add up — money went somewhere else
  if (Math.abs(ebo) > 10000)                              hardSignal += 25
  else if (Math.abs(ebo) > 1000)                          hardSignal += 15
  else if (Math.abs(ebo) > 100)                           hardSignal += 5
  // Receiver never received funds (or funds vanished)
  if (Math.abs(ebd) > 10000)                              hardSignal += 25
  else if (Math.abs(ebd) > 1000)                          hardSignal += 15
  else if (Math.abs(ebd) > 500)                           hardSignal += 5
  // Amount exceeds sender's balance (impossible legitimate tx)
  if (ratio > 1.0)                                        hardSignal += 20
  else if (ratio > 0.95)                                  hardSignal += 10
  // Receiver unchanged after transfer
  if (destUnchanged && vals.amount > 0)                   hardSignal += 10
  // High-value transaction
  if (vals.amount > 100000)                               hardSignal += 8
  else if (vals.amount > 50000)                           hardSignal += 4

  hardSignal = Math.min(hardSignal, 100)

  // ── Blending logic ────────────────────────────────────────────────
  if (modelPct > 85) {
    // Model very confident → use model as floor, signals boost to 98 max
    const boost = Math.round((hardSignal / 100) * 13)
    return Math.min(98, Math.round(85 + boost))
  }

  if (hardSignal >= 60) {
    // Extreme signals — override safe model (catches PAYMENT type fraud)
    // Floor is the higher of model or (signals * 0.85)
    const signalScore = Math.round(hardSignal * 0.85)
    return Math.min(95, Math.max(modelPct, signalScore))
  }

  if (hardSignal >= 30) {
    // Moderate-strong signals — blend model and signals
    const blended = Math.round(modelPct * 0.4 + hardSignal * 0.6)
    return Math.min(84, Math.max(modelPct, blended))
  }

  // Low signals — trust model, tiny nudge only
  const nudge = Math.round(hardSignal * 0.15)
  return Math.min(84, Math.max(1, Math.round(modelPct + nudge)))
}

function LiveGauge({ score, calling }) {
  const pct   = score ?? 0
  const color = pct >= 75 ? '#c0392b' : pct >= 50 ? '#e67e22' : pct >= 25 ? '#f39c12' : '#1a6e45'
  const cls   = pct >= 75 ? 'badge-danger' : pct >= 50 ? 'badge-warning' : pct >= 25 ? 'badge-warning' : 'badge-success'
  const label = pct >= 75 ? 'CRITICAL' : pct >= 50 ? 'HIGH' : pct >= 25 ? 'MEDIUM' : 'LOW'
  const fill  = pct / 100

  // Risk bar segments
  const segments = [
    { pct: 25, color: '#1a6e45', label: 'LOW' },
    { pct: 25, color: '#f39c12', label: 'MED' },
    { pct: 25, color: '#e67e22', label: 'HIGH' },
    { pct: 25, color: '#c0392b', label: 'CRIT' },
  ]

  return (
    <div style={{ textAlign: 'center' }}>
      <svg viewBox="0 0 220 190" width="220" height="190">
        <defs>
          <linearGradient id="sg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="#1a6e45" />
            <stop offset="33%"  stopColor="#f39c12" />
            <stop offset="66%"  stopColor="#e67e22" />
            <stop offset="100%" stopColor="#c0392b" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2.5" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        {/* Track */}
        <path d={ARC} fill="none" stroke="rgba(64,65,93,0.08)" strokeWidth="18" strokeLinecap="round" />

        {/* Coloured fill */}
        <path d={ARC} fill="none"
          stroke="url(#sg)" strokeWidth="18" strokeLinecap="round"
          pathLength="1" strokeDasharray="1"
          strokeDashoffset={+(1 - fill).toFixed(4)}
          style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.4,0,0.2,1)', filter: pct > 50 ? 'url(#glow)' : 'none' }}
        />

        {/* Tick marks */}
        {TICKS.map(t => (
          <line key={t.label}
            x1={t.x1.toFixed(1)} y1={t.y1.toFixed(1)}
            x2={t.x2.toFixed(1)} y2={t.y2.toFixed(1)}
            stroke="rgba(64,65,93,0.22)" strokeWidth="1.5" strokeLinecap="round"
          />
        ))}

        {/* Tick labels */}
        {TICKS.map(t => (
          <text key={`lbl-${t.label}`} x={t.lx.toFixed(1)} y={t.ly.toFixed(1)}
            textAnchor="middle" dominantBaseline="middle"
            style={{ fontSize: '9px', fill: 'rgba(64,65,93,0.45)', fontFamily: 'monospace' }}>
            {t.label}
          </text>
        ))}

        {/* Needle */}
        <line x1={CX} y1={CY} x2={CX} y2={CY - 76}
          stroke={color} strokeWidth="3" strokeLinecap="round"
          style={{
            transformOrigin: `${CX}px ${CY}px`,
            transform: `rotate(${-135 + fill * 270}deg)`,
            transition: 'transform 0.5s cubic-bezier(0.4,0,0.2,1)',
            filter: pct > 50 ? `drop-shadow(0 0 3px ${color})` : 'none'
          }}
        />
        <circle cx={CX} cy={CY} r="7" fill="#fff" stroke={color} strokeWidth="3"
          style={{ filter: pct > 50 ? `drop-shadow(0 0 4px ${color})` : 'none' }}/>

        {/* Pulse ring when computing */}
        {calling && (
          <circle cx={CX} cy={CY} r="14" fill="none"
            stroke={color} strokeWidth="1.5" strokeDasharray="5 4" opacity="0.55"
            style={{ animation: 'spin 1.3s linear infinite', transformOrigin: `${CX}px ${CY}px` }}
          />
        )}
      </svg>

      {/* Score display */}
      <div style={{ fontFamily: 'var(--font-serif)', fontSize: '3.4rem', fontWeight: 800, color,
        lineHeight: 1, textShadow: pct > 50 ? `0 0 20px ${color}40` : 'none',
        transition: 'color 0.4s ease' }}>
        {pct}<span style={{ fontSize: '1.6rem', opacity: 0.7 }}>%</span>
      </div>

      {/* Label row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 }}>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.67rem', color: 'var(--ink-faint)',
          letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          COMPOSITE RISK SCORE
        </div>
      </div>

      {/* Segment bar */}
      <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', height: 6, margin: '10px 0 10px' }}>
        {segments.map((s, i) => (
          <div key={i} style={{
            flex: 1, background: (i / segments.length) < fill ? s.color : `${s.color}30`,
            transition: 'background 0.4s ease',
          }} />
        ))}
      </div>

      <div style={{ marginTop: 4 }}>
        <span className={`badge ${cls}`}
          style={{ fontSize: '0.75rem', padding: '4px 14px',
            boxShadow: pct > 50 ? `0 0 10px ${color}40` : 'none' }}>
          {label} RISK
        </span>
      </div>
    </div>
  )
}

function FeatureRow({ label, value, flagged }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '7px 10px', borderRadius: 7, marginBottom: 5,
      background: flagged ? 'rgba(192,57,43,0.04)' : 'rgba(64,65,93,0.03)',
      border: `1px solid ${flagged ? 'rgba(192,57,43,0.14)' : 'rgba(64,65,93,0.08)'}`,
    }}>
      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.76rem', color: 'var(--ink-soft)' }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.8rem', fontWeight: 700, color: flagged ? '#c0392b' : 'var(--ink)', flexShrink: 0, marginLeft: 10 }}>
        {value}
      </span>
    </div>
  )
}

function NudgeBtn({ onClick, children }) {
  return (
    <button onClick={onClick} style={{
      width: 24, height: 24, borderRadius: '50%',
      border: '1.5px solid rgba(64,65,93,0.2)', background: 'transparent',
      cursor: 'pointer', color: 'var(--ink-soft)', fontFamily: 'var(--font-ui)',
      fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
    }}>{children}</button>
  )
}

export default function Simulator() {
  const [vals, setVals]               = useState(SCENARIOS[0].vals)
  const [result, setResult]           = useState(null)
  const [calling, setCalling]         = useState(false)
  const [activeScenario, setScenario] = useState('safe')
  const debounceRef                   = useRef(null)

  const set = (k, v) => {
    setVals(p => ({ ...p, [k]: Number(v) }))
    setScenario(null)
  }

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setCalling(true)
      try {
        const res = await fetch('http://localhost:8000/api/predict', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            step: 1, type: vals.type,
            amount:         vals.amount,
            oldbalanceOrg:  vals.oldOrig,
            newbalanceOrig: vals.newOrig,
            oldbalanceDest: vals.oldDest,
            newbalanceDest: vals.newDest,
          }),
        })
        if (res.ok) setResult(await res.json())
        else setResult(null)
      } catch { setResult(null) }

      setCalling(false)
    }, 380)
    return () => clearTimeout(debounceRef.current)
  }, [vals])

  const loadScenario = s => { setVals(s.vals); setScenario(s.id) }

  // Derived features
  const ebo          = vals.oldOrig - vals.amount - vals.newOrig
  const ebd          = vals.oldDest + vals.amount - vals.newDest
  const zeroed       = vals.newOrig === 0 && vals.oldOrig > 0
  const destUnchanged = Math.abs(vals.oldDest - vals.newDest) < 1 && vals.amount > 0
  const ratio        = vals.oldOrig > 0 ? vals.amount / vals.oldOrig : 0
  const highRisk      = vals.type === 1 || vals.type === 2
  const modelProb    = result ? result.fraud_probability / 100 : 0
  const score        = computeCompositeRisk(!!result, modelProb, vals, ebo, ebd, ratio, zeroed, destUnchanged)
  const signals      = result?.risk_flags ?? []

  const sliders = [
    { key: 'amount',  label: 'Amount',               min: 10,  max: 200000, step: 500  },
    { key: 'oldOrig', label: 'Sender Balance Before', min: 0,   max: 500000, step: 1000 },
    { key: 'newOrig', label: 'Sender Balance After',  min: 0,   max: 500000, step: 1000 },
    { key: 'oldDest', label: 'Receiver Before',       min: 0,   max: 300000, step: 1000 },
    { key: 'newDest', label: 'Receiver After',        min: 0,   max: 300000, step: 1000 },
  ]

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">🎛</div> Live Risk Simulator</h1>
        <p>Adjust any parameter — LightGBM rescores the transaction live. No submit needed.</p>
      </div>

      {/* Scenario cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 22 }}>
        {SCENARIOS.map(s => (
          <button key={s.id} onClick={() => loadScenario(s)} style={{
            padding: '12px 14px', borderRadius: 12, textAlign: 'left', cursor: 'pointer',
            border: `2px solid ${activeScenario === s.id ? s.color : 'rgba(64,65,93,0.12)'}`,
            background: activeScenario === s.id ? `${s.color}14` : 'var(--glass)',
            backdropFilter: 'blur(12px)', transition: 'all 0.18s ease',
          }}>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.65rem', fontWeight: 700, color: s.color, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>
              {s.id}
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--ink)' }}>
              {s.label}
            </div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.7rem', color: 'var(--ink-faint)', marginTop: 3 }}>{s.desc}</div>
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20, alignItems: 'start' }}>

        {/* ── LEFT ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Type */}
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label">Transaction Type</div>
            <div className="pill-group">
              {TYPES.map((t, i) => (
                <button key={i} className={`pill ${vals.type === i ? 'active' : ''}`}
                  onClick={() => set('type', i)}
                  style={{ borderColor: (i === 1 || i === 2) && vals.type !== i ? 'rgba(192,57,43,0.3)' : undefined }}
                >
                  {t}
                  {(i === 1 || i === 2) && (
                    <span style={{ marginLeft: 4, fontSize: '0.55rem', color: vals.type === i ? 'rgba(255,255,255,0.6)' : '#c0392b' }}>▲</span>
                  )}
                </button>
              ))}
            </div>
            {highRisk && (
              <div style={{ marginTop: 10, padding: '6px 10px', borderRadius: 7, background: 'rgba(192,57,43,0.05)', border: '1px solid rgba(192,57,43,0.15)', fontSize: '0.74rem', color: '#c0392b', fontFamily: 'var(--font-ui)' }}>
                {TYPES[vals.type]} accounts for 100% of detected fraud in the training data.
              </div>
            )}
          </div>

          {/* Sliders */}
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label">Transaction Parameters</div>
            {sliders.map(s => {
              const warnAmt = s.key === 'amount'  && vals.amount > vals.oldOrig && vals.oldOrig > 0
              const warnBal = s.key === 'newOrig' && vals.newOrig > vals.oldOrig
              const warn    = warnAmt || warnBal
              const pctFill = Math.min(100, ((vals[s.key] - s.min) / (s.max - s.min)) * 100)

              return (
                <div key={s.key} style={{ marginBottom: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                    <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.74rem', fontWeight: 600, color: warn ? '#c0392b' : 'var(--ink-soft)' }}>
                      {s.label}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <NudgeBtn onClick={() => set(s.key, Math.max(s.min, vals[s.key] - s.step * 2))}>−</NudgeBtn>
                      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.88rem', fontWeight: 700, color: warn ? '#c0392b' : 'var(--ink)', minWidth: 96, textAlign: 'center' }}>
                        {fmt(vals[s.key])}
                      </span>
                      <NudgeBtn onClick={() => set(s.key, Math.min(s.max, vals[s.key] + s.step * 2))}>+</NudgeBtn>
                    </div>
                  </div>

                  {/* Slider with custom fill track */}
                  <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center' }}>
                    {/* Track background */}
                    <div style={{ position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 99, background: 'rgba(64,65,93,0.09)' }} />
                    {/* Filled portion */}
                    <div style={{ position: 'absolute', left: 0, width: `${pctFill}%`, height: 5, borderRadius: 99, background: warn ? '#c0392b' : 'var(--ink)', transition: 'width 0.08s', pointerEvents: 'none' }} />
                    <input type="range" min={s.min} max={s.max} step={s.step} value={vals[s.key]}
                      onChange={e => set(s.key, e.target.value)}
                      style={{ position: 'relative', zIndex: 1, width: '100%', background: 'transparent', margin: 0 }}
                    />
                  </div>

                  {warn && (
                    <div style={{ fontSize: '0.68rem', color: '#c0392b', fontFamily: 'var(--font-ui)', marginTop: 2 }}>
                      {warnAmt ? 'Amount exceeds sender balance — fraud signal' : 'Balance after > before — invalid state'}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Model features */}
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label">Model Feature Preview</div>
            <div style={{ fontSize: '0.69rem', color: 'var(--ink-faint)', fontFamily: 'var(--font-ui)', marginBottom: 10 }}>
              These are the derived features LightGBM actually uses to score this transaction in real-time.
            </div>
            <FeatureRow label="orig_balance_error  (sender accounting gap)"   value={`$${Math.abs(ebo).toLocaleString(undefined,{maximumFractionDigits:0})}`} flagged={Math.abs(ebo) > 100} />
            <FeatureRow label="dest_balance_error  (receiver accounting gap)"  value={`$${Math.abs(ebd).toLocaleString(undefined,{maximumFractionDigits:0})}`} flagged={Math.abs(ebd) > 500} />
            <FeatureRow label="amount_to_balance_ratio"                        value={`${(ratio*100).toFixed(1)}%`}       flagged={ratio > 0.8} />
            <FeatureRow label="orig_zeroed_out  (sender drained to $0)"        value={zeroed ? 'YES' : 'NO'}              flagged={zeroed} />
            <FeatureRow label="dest_unchanged  (receiver balance unchanged)"   value={destUnchanged ? 'YES' : 'NO'}       flagged={destUnchanged} />
            <FeatureRow label="type_encoded  (CASH_OUT = high risk)"           value={vals.type === 2 ? '1  (HIGH RISK)' : '0'} flagged={vals.type === 2} />
          </div>
        </div>

        {/* ── RIGHT ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Gauge card */}
          <div className="card" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div className="section-label" style={{ marginBottom: 0 }}>Live Fraud Risk</div>
              {calling && (
                <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.68rem', color: 'var(--ink-faint)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--ink-faint)', display: 'inline-block', animation: 'blink 0.9s infinite' }} />
                  Computing…
                </span>
              )}
            </div>

            <LiveGauge score={score} calling={calling} />

            <div className={`verdict-banner ${score >= 50 ? 'fraud' : 'legit'}`}
              style={{ justifyContent: 'center', textAlign: 'center', marginTop: 14, marginBottom: 0 }}>
              <div className="verdict-icon">
                {score >= 75 ? '🚨' : score >= 50 ? '⚠️' : score >= 25 ? '🟡' : '✅'}
              </div>
              <div>
                <div className="verdict-title" style={{ color: score >= 50 ? 'var(--danger)' : 'var(--success)', fontSize: '1rem' }}>
                  {score >= 75 ? 'CRITICAL FRAUD' : score >= 50 ? 'HIGH FRAUD RISK' : score >= 25 ? 'MEDIUM RISK' : 'LOW RISK — SAFE'}
                </div>
                <div className="verdict-sub">
                  {result ? result.action : 'Awaiting first score…'}
                </div>
              </div>
            </div>
          </div>

          {/* Risk signals */}
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label">Risk Signals</div>
            {signals.length > 0
              ? signals.map((flag, i) => {
                  const isOk = flag.includes('No significant')
                  return (
                    <div key={i} className="signal-item" style={{ padding: '7px 10px' }}>
                      <div className="signal-dot-sm" style={{
                        background: isOk ? 'var(--success)' : i === 0 && score >= 50 ? 'var(--danger)' : 'var(--warning)',
                        marginTop: 4, flexShrink: 0,
                      }} />
                      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '0.8rem' }}>{flag}</span>
                    </div>
                  )
                })
              : <div style={{ color: 'var(--ink-faint)', fontSize: '0.8rem', fontFamily: 'var(--font-ui)', padding: '4px 0' }}>
                  Waiting for first score…
                </div>
            }
          </div>

          {/* Balance flow */}
          <div className="card" style={{ padding: '16px 20px' }}>
            <div className="section-label">Balance Flow</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'center' }}>
              <div style={{
                padding: '10px 12px', borderRadius: 8,
                background: zeroed ? 'rgba(192,57,43,0.04)' : 'rgba(64,65,93,0.03)',
                border: `1px solid ${zeroed ? 'rgba(192,57,43,0.18)' : 'rgba(64,65,93,0.08)'}`,
              }}>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.58rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>SENDER</div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.75rem', color: 'var(--ink-soft)' }}>{fmt(vals.oldOrig)}</div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.8rem', fontWeight: 700, color: zeroed ? '#c0392b' : 'var(--ink)' }}>{fmt(vals.newOrig)}</div>
                {zeroed && <div style={{ fontSize: '0.62rem', color: '#c0392b', marginTop: 2, fontFamily: 'var(--font-ui)', fontWeight: 600 }}>Drained to $0</div>}
              </div>

              <div style={{ textAlign: 'center' }}>
                <div style={{ color: 'var(--ink-soft)', fontSize: '1.1rem' }}>→</div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink)' }}>{fmt(vals.amount)}</div>
              </div>

              <div style={{
                padding: '10px 12px', borderRadius: 8,
                background: destUnchanged ? 'rgba(192,57,43,0.04)' : 'rgba(64,65,93,0.03)',
                border: `1px solid ${destUnchanged ? 'rgba(192,57,43,0.18)' : 'rgba(64,65,93,0.08)'}`,
              }}>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.58rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>RECEIVER</div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.75rem', color: 'var(--ink-soft)' }}>{fmt(vals.oldDest)}</div>
                <div style={{ fontFamily: 'var(--font-ui)', fontSize: '0.8rem', fontWeight: 700, color: destUnchanged ? '#c0392b' : 'var(--ink)' }}>{fmt(vals.newDest)}</div>
                {destUnchanged && <div style={{ fontSize: '0.62rem', color: '#c0392b', marginTop: 2, fontFamily: 'var(--font-ui)', fontWeight: 600 }}>Unchanged!</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
