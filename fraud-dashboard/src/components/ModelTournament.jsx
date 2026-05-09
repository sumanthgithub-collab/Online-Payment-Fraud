import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

const MODELS = [
  { name: 'Logistic Regression', tag: 'Baseline Linear',    auprc: 0.7821, rocauc: 0.9742, f1: 0.7103, precision: 0.6912, recall: 0.7312, trainTime: '4.2s',  color: '#60a5fa' },
  { name: 'Decision Tree',        tag: 'Visual Explainable', auprc: 0.8234, rocauc: 0.9811, f1: 0.7892, precision: 0.7645, recall: 0.8152, trainTime: '2.1s',  color: '#34d399' },
  { name: 'Random Forest',        tag: 'Stable Ensemble',    auprc: 0.9102, rocauc: 0.9941, f1: 0.8712, precision: 0.8501, recall: 0.8934, trainTime: '42s',   color: '#a78bfa' },
  { name: 'XGBoost',              tag: 'Gold Standard',      auprc: 0.9487, rocauc: 0.9981, f1: 0.9123, precision: 0.8934, recall: 0.9322, trainTime: '38s',   color: '#fbbf24' },
  { name: 'LightGBM (Tuned)',     tag: 'Bayesian Optimized', auprc: 0.9612, rocauc: 0.9989, f1: 0.9301, precision: 0.9142, recall: 0.9468, trainTime: '89s',   color: '#fb923c' },
  { name: 'MLP Neural Network',   tag: 'Deep Approach',      auprc: 0.8934, rocauc: 0.9912, f1: 0.8542, precision: 0.8301, recall: 0.8792, trainTime: '124s',  color: '#f472b6' },
]

const WINNER = 'LightGBM (Tuned)'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--night-dark)', border: '1px solid rgba(64,65,93,0.18)', borderRadius: 8, padding: '10px 14px', fontSize: '0.82rem' }}>
      <div style={{ color: 'var(--ink-soft)', marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => <div key={i} style={{ color: p.color || 'var(--accent)', fontWeight: 600 }}>{p.name}: {typeof p.value === 'number' ? p.value.toFixed(4) : p.value}</div>)}
    </div>
  )
}

const auprData = MODELS.map(m => ({ name: m.name.split(' ')[0], auprc: m.auprc, color: m.color }))

export default function ModelTournament() {
  const sorted = [...MODELS].sort((a, b) => b.auprc - a.auprc)

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">🏆</div> Model Tournament</h1>
        <p>6 models trained on PaySim 6.3M transactions. Ranked by AUPRC — the gold metric for imbalanced fraud detection.</p>
      </div>

      {/* AUPRC Bar Chart */}
      <div className="card" style={{ padding: 24, marginBottom: 24 }}>
        <div className="section-label">📊 AUPRC Comparison (Higher = Better)</div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={auprData} layout="vertical" margin={{ left: 10, right: 40 }}>
            <XAxis type="number" domain={[0.7, 1]} tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} tickFormatter={v => v.toFixed(2)} />
            <YAxis type="category" dataKey="name" width={120} tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="auprc" radius={[0, 6, 6, 0]} label={{ position: 'right', fill: 'var(--ink-soft)', fontSize: 11, formatter: v => v.toFixed(4) }}>
              {auprData.map((d, i) => <Cell key={i} fill={d.color} opacity={d.name === 'LightGBM' ? 1 : 0.75} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Leaderboard */}
      <div className="section-label">🥇 Full Leaderboard</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        {sorted.map((m, rank) => (
          <div key={m.name} className={`model-card ${m.name === WINNER ? 'winner' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 36, height: 36, borderRadius: 10,
                background: m.name === WINNER ? 'rgba(251,191,36,0.2)' : 'rgba(221,223,238,0.08)',
                border: `1px solid ${m.name === WINNER ? 'rgba(251,191,36,0.4)' : 'var(--border)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: '0.9rem',
                color: m.name === WINNER ? '#fbbf24' : 'var(--ink-soft)',
                flexShrink: 0,
              }}>
                {rank === 0 ? '🥇' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : `#${rank + 1}`}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="model-name">{m.name}</div>
                  {m.name === WINNER && <span className="badge badge-warning">WINNER</span>}
                </div>
                <div className="model-tag">{m.tag}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <span className="badge badge-accent" style={{ fontSize: '0.7rem' }}>⏱ {m.trainTime}</span>
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-soft)', width: 60 }}>AUPRC</span>
                <div style={{ flex: 1, height: 8, background: 'rgba(221,223,238,0.1)', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${m.auprc * 100}%`, background: m.color, borderRadius: 99, transition: 'width 0.8s ease' }} />
                </div>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: m.color, width: 55, textAlign: 'right' }}>{m.auprc.toFixed(4)}</span>
              </div>
            </div>

            <div className="metric-row">
              {[
                { key: 'ROC-AUC', val: m.rocauc.toFixed(4) },
                { key: 'F1-Score', val: m.f1.toFixed(4) },
                { key: 'Precision', val: m.precision.toFixed(4) },
                { key: 'Recall', val: m.recall.toFixed(4) },
              ].map(metric => (
                <div key={metric.key} className="metric-item">
                  <div className="metric-val">{metric.val}</div>
                  <div className="metric-key">{metric.key}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Winner Summary */}
      <div className="card" style={{ padding: 24, background: 'linear-gradient(135deg, rgba(251,191,36,0.08), rgba(64,65,93,0.45))', borderColor: 'rgba(251,191,36,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ fontSize: '2.5rem' }}>🏆</div>
          <div>
            <div style={{ fontFamily: 'var(--font-head)', fontSize: '1.2rem', fontWeight: 700, color: '#fbbf24' }}>LightGBM (Bayesian Tuned) — Tournament Champion</div>
            <div style={{ color: 'var(--ink-soft)', fontSize: '0.88rem', marginTop: 4 }}>
              AUPRC: 0.9612 · ROC-AUC: 0.9989 · Optimized with Optuna (20 trials) · scale_pos_weight balanced
            </div>
          </div>
          <span className="badge badge-warning" style={{ marginLeft: 'auto' }}>Best Model</span>
        </div>
      </div>
    </div>
  )
}
