import { useState, useMemo } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from 'recharts'

const AVG_FRAUD_AMOUNT = 142450

function computeMetrics(threshold, probs, labels) {
  let tp = 0, fp = 0, tn = 0, fn = 0
  probs.forEach((p, i) => {
    const pred = p >= threshold ? 1 : 0
    if (pred === 1 && labels[i] === 1) tp++
    else if (pred === 1 && labels[i] === 0) fp++
    else if (pred === 0 && labels[i] === 0) tn++
    else fn++
  })
  return { tp, fp, tn, fn }
}

// Simulate realistic prob distribution
function generateSim() {
  const probs = [], labels = []
  for (let i = 0; i < 500; i++) {
    const isFraud = i < 50
    const prob = isFraud
      ? 0.5 + Math.random() * 0.5
      : Math.random() * 0.4
    probs.push(prob); labels.push(isFraud ? 1 : 0)
  }
  return { probs, labels }
}

const { probs: SIM_PROBS, labels: SIM_LABELS } = generateSim()

const thresholdData = Array.from({ length: 99 }, (_, i) => {
  const t = (i + 1) / 100
  const { tp, fp, tn, fn } = computeMetrics(t, SIM_PROBS, SIM_LABELS)
  const total = tp + fn
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0
  const recall = total > 0 ? tp / total : 0
  const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0
  const cost100  = fn * AVG_FRAUD_AMOUNT + fp * 100
  const cost200  = fn * AVG_FRAUD_AMOUNT + fp * 200
  const cost500  = fn * AVG_FRAUD_AMOUNT + fp * 500
  return { t: parseFloat(t.toFixed(2)), precision: parseFloat((precision * 100).toFixed(1)), recall: parseFloat((recall * 100).toFixed(1)), f1: parseFloat((f1 * 100).toFixed(1)), cost100, cost200, cost500, tp, fp, fn }
})

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--night-dark)', border: '1px solid rgba(64,65,93,0.18)', borderRadius: 8, padding: '10px 14px', fontSize: '0.8rem', maxWidth: 220 }}>
      <div style={{ color: 'var(--ink-soft)', marginBottom: 6 }}>Threshold: {label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontWeight: 600, marginBottom: 2 }}>{p.name}: {typeof p.value === 'number' && p.value > 1000 ? `₹${(p.value / 1e6).toFixed(2)}M` : p.value}</div>
      ))}
    </div>
  )
}

export default function BusinessLab() {
  const [threshold, setThreshold] = useState(0.5)
  const [fpCost, setFpCost] = useState(200)

  const idx = Math.round(threshold * 100) - 1
  const row = thresholdData[Math.max(0, Math.min(idx, thresholdData.length - 1))]

  const caught = row.tp
  const missed = row.fn
  const falseAlarms = row.fp
  const fraudValue = caught * AVG_FRAUD_AMOUNT
  const missedValue = missed * AVG_FRAUD_AMOUNT
  const fpCostTotal = falseAlarms * fpCost
  const totalCost = missedValue + fpCostTotal
  const savings = missed === 0 && caught === 0 ? 0 : (1 - totalCost / ((caught + missed) * AVG_FRAUD_AMOUNT)) * 100

  const bestF1Idx = thresholdData.reduce((best, row, i) => row.f1 > thresholdData[best].f1 ? i : best, 0)
  const bestF1T = thresholdData[bestF1Idx].t

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">💰</div> Business Cost Lab</h1>
        <p>Interactive threshold vs cost analysis from Cell 8. Drag the slider to find the optimal business threshold in ₹.</p>
      </div>

      {/* Interactive Control */}
      <div className="card" style={{ padding: 24, marginBottom: 24 }}>
        <div className="section-label">⚙️ Threshold Controls</div>
        <div className="two-col">
          <div>
            <div className="slider-meta" style={{ marginBottom: 10 }}>
              <span className="slider-label">🎯 Decision Threshold</span>
              <span className="slider-val">{threshold.toFixed(2)}</span>
            </div>
            <input type="range" min="0.01" max="0.99" step="0.01" value={threshold} onChange={e => setThreshold(Number(e.target.value))} />
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 12px' }} onClick={() => setThreshold(0.3)}>Conservative (0.30)</button>
              <button className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 12px' }} onClick={() => setThreshold(0.5)}>Balanced (0.50)</button>
              <button className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 12px' }} onClick={() => setThreshold(bestF1T)}>Best F1 ({bestF1T})</button>
            </div>
          </div>
          <div>
            <div className="slider-meta" style={{ marginBottom: 10 }}>
              <span className="slider-label">💸 False Positive Cost (₹ per alert)</span>
              <span className="slider-val">₹{fpCost}</span>
            </div>
            <div className="pill-group">
              {[100, 200, 500, 1000].map(c => (
                <button key={c} className={`pill ${fpCost === c ? 'active' : ''}`} onClick={() => setFpCost(c)}>₹{c}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Metrics */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', marginBottom: 24 }}>
        {[
          { icon: '✅', label: 'Fraud Caught',     val: caught,                          color: 'green' },
          { icon: '❌', label: 'Fraud Missed',      val: missed,                          color: 'red'   },
          { icon: '⚠️', label: 'False Alarms',      val: falseAlarms,                     color: 'gold'  },
          { icon: '📈', label: 'Precision',         val: `${row.precision.toFixed(1)}%`,  color: 'blue'  },
          { icon: '🎯', label: 'Recall',            val: `${row.recall.toFixed(1)}%`,     color: 'purple'},
          { icon: '💡', label: 'F1-Score',          val: `${row.f1.toFixed(1)}%`,         color: 'green' },
        ].map((k, i) => (
          <div key={i} className="card kpi-card">
            <div className={`kpi-icon-wrap ${k.color}`}>{k.icon}</div>
            <div>
              <div className="kpi-val">{typeof k.val === 'number' ? k.val.toLocaleString() : k.val}</div>
              <div className="kpi-label">{k.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Cost Summary */}
      <div className="card" style={{ padding: 24, marginBottom: 24, background: 'linear-gradient(135deg, rgba(248,113,113,0.06), rgba(64,65,93,0.45))', borderColor: 'rgba(248,113,113,0.2)' }}>
        <div className="section-label">💰 Business Cost Breakdown (Test Period)</div>
        <div className="three-col" style={{ gap: 20 }}>
          {[
            { label: 'Fraud Value Caught',   val: `₹${(fraudValue / 1e6).toFixed(2)}M`,    color: 'var(--success)' },
            { label: 'Fraud Value Missed',   val: `₹${(missedValue / 1e6).toFixed(2)}M`,   color: 'var(--danger)'  },
            { label: 'False Alarm Cost',     val: `₹${fpCostTotal.toLocaleString()}`,       color: 'var(--warning)' },
            { label: 'Total Cost (Our System)', val: `₹${(totalCost / 1e6).toFixed(2)}M`,  color: 'var(--accent)'  },
            { label: 'Cost Without System',  val: `₹${((caught + missed) * AVG_FRAUD_AMOUNT / 1e6).toFixed(2)}M`, color: 'var(--danger)' },
            { label: 'Estimated Savings',    val: `${Math.max(0, savings).toFixed(1)}%`,    color: 'var(--success)' },
          ].map((item, i) => (
            <div key={i} style={{ padding: '14px 16px', background: 'rgba(221,223,238,0.04)', borderRadius: 10, border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>{item.label}</div>
              <div style={{ fontFamily: 'var(--font-head)', fontSize: '1.3rem', fontWeight: 700, color: item.color }}>{item.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="two-col">
        <div className="card" style={{ padding: 20 }}>
          <div className="section-label">📉 Precision / Recall / F1 vs Threshold</div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={thresholdData}>
              <XAxis dataKey="t" tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} tickFormatter={v => v.toFixed(1)} />
              <YAxis tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} domain={[0, 100]} tickFormatter={v => `${v}%`} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }} />
              <ReferenceLine x={threshold} stroke="rgba(221,223,238,0.3)" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="precision" stroke="#60a5fa" dot={false} strokeWidth={2} name="Precision" />
              <Line type="monotone" dataKey="recall"    stroke="#f87171" dot={false} strokeWidth={2} name="Recall" />
              <Line type="monotone" dataKey="f1"        stroke="#fbbf24" dot={false} strokeWidth={2} name="F1" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div className="section-label">💸 Business Cost vs Threshold (₹)</div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={thresholdData}>
              <XAxis dataKey="t" tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} tickFormatter={v => v.toFixed(1)} />
              <YAxis tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} tickFormatter={v => `₹${(v/1e6).toFixed(1)}M`} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }} />
              <ReferenceLine x={threshold} stroke="rgba(221,223,238,0.3)" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="cost100" stroke="#34d399" dot={false} strokeWidth={1.5} name="FP=₹100" />
              <Line type="monotone" dataKey="cost200" stroke="#fbbf24" dot={false} strokeWidth={2}   name="FP=₹200" />
              <Line type="monotone" dataKey="cost500" stroke="#f87171" dot={false} strokeWidth={1.5} name="FP=₹500" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
