import { useState, useRef } from 'react'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'

const PALETTE = ['#7c7ff5', '#f87171', '#34d399', '#fbbf24', '#60a5fa', '#a78bfa']

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--night-dark)', border: '1px solid rgba(64,65,93,0.18)', borderRadius: 8, padding: '10px 14px', fontSize: '0.82rem' }}>
      <div style={{ color: 'var(--ink-soft)', marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => <div key={i} style={{ color: p.color, fontWeight: 600 }}>{p.name}: {p.value}</div>)}
    </div>
  )
}

export default function BatchMode({ addToast }) {
  const [drag, setDrag] = useState(false)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState(null)
  const fileRef = useRef(null)

  const processFile = async (file) => {
    if (!file) return
    setLoading(true); setProgress(0); setResult(null)
    const interval = setInterval(() => setProgress(p => Math.min(p + 8, 90)), 200)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await fetch('http://localhost:8000/api/batch', { method: 'POST', body: fd })
      if (!res.ok) throw new Error('API error')
      const data = await res.json()
      setProgress(100); setResult(data)
      addToast(`✅ Processed ${data.total} transactions — ${data.fraud_count} fraud found`, 'success')
    } catch {
      addToast('❌ Batch processing failed — check API', 'error')
    } finally {
      clearInterval(interval); setLoading(false)
    }
  }

  const runDemo = async () => {
    setLoading(true); setProgress(0); setResult(null)
    const interval = setInterval(() => setProgress(p => Math.min(p + 10, 90)), 250)
    try {
      const sampleRes = await fetch('http://localhost:8000/api/generate-sample-csv')
      const blob = await sampleRes.blob()
      const file = new File([blob], 'demo.csv', { type: 'text/csv' })
      clearInterval(interval)
      await processFile(file)
    } catch {
      clearInterval(interval); addToast('❌ Demo failed', 'error'); setLoading(false)
    }
  }

  const downloadSample = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/generate-sample-csv')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = 'fraud_sample.csv'; a.click()
      addToast('📥 Sample CSV downloaded', 'success')
    } catch { addToast('❌ Download failed', 'error') }
  }

  const onDrop = (e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) processFile(f) }

  // Chart data
  const pieData = result ? [
    { name: 'Fraud', value: result.fraud_count },
    { name: 'Normal', value: result.normal_count },
  ] : []

  const barData = result
    ? Object.entries(result.fraud_by_type || {}).map(([k, v]) => ({ name: k, fraud: v }))
    : []

  const riskData = result
    ? Object.entries(result.risk_distribution || {}).map(([k, v]) => ({ name: k, count: v }))
    : []

  return (
    <div>
      <div className="page-header">
        <h1><div className="head-icon">📂</div> Batch Transaction Analysis</h1>
        <p>Upload a CSV or run the auto-demo (100 rows, 30 fraud + 70 normal). AI scans all and shows a full report.</p>
      </div>

      {/* Upload Zone */}
      <div
        className={`upload-zone ${drag ? 'drag-over' : ''}`}
        style={{ marginBottom: 24 }}
        onDragOver={e => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current.click()}
      >
        <div className="upload-icon">📁</div>
        <div className="upload-title">Drop your CSV here or click to browse</div>
        <div className="upload-sub" style={{ marginBottom: 20 }}>Supports PaySim format: step · type · amount · oldbalanceOrg · newbalanceOrig · oldbalanceDest · newbalanceDest</div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
          <button className="btn btn-primary" onClick={() => fileRef.current.click()}>📂 Browse File</button>
          <button className="btn btn-ghost" onClick={runDemo}>▶ Run Auto Demo</button>
          <button className="btn btn-success" onClick={downloadSample}>⬇ Download Sample CSV</button>
        </div>
        <input ref={fileRef} type="file" accept=".csv" hidden onChange={e => processFile(e.target.files[0])} />
      </div>

      {/* Loading */}
      {loading && (
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
            <div className="spinner" style={{ width: 48, height: 48 }} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 12 }}>Processing with XGBoost…</div>
          <div className="prog-wrap"><div className="prog-fill" style={{ width: `${progress}%` }} /></div>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', marginTop: 8 }}>{progress}% — Analyzing transactions…</div>
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
            {[
              { icon: '📊', label: 'Total Transactions', val: result.total?.toLocaleString(), color: 'purple' },
              { icon: '🚨', label: 'Fraud Detected', val: result.fraud_count?.toLocaleString(), color: 'red' },
              { icon: '✅', label: 'Normal', val: result.normal_count?.toLocaleString(), color: 'green' },
              { icon: '📈', label: 'Fraud Rate', val: `${result.fraud_percentage?.toFixed(1)}%`, color: 'gold' },
              { icon: '💰', label: 'Amount Blocked', val: `$${(result.total_amount_blocked / 1000).toFixed(0)}K`, color: 'blue' },
            ].map((k, i) => (
              <div key={i} className="card kpi-card">
                <div className={`kpi-icon-wrap ${k.color}`}>{k.icon}</div>
                <div>
                  <div className="kpi-val">{k.val}</div>
                  <div className="kpi-label">{k.label}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="three-col" style={{ marginBottom: 24 }}>
            {/* Pie */}
            <div className="card" style={{ padding: 20 }}>
              <div className="section-label">🥧 Fraud vs Normal</div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value" label={({ name, percent }) => `${name} ${(percent*100).toFixed(0)}%`}>
                    <Cell fill="#f87171" />
                    <Cell fill="#34d399" />
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Bar by type */}
            <div className="card" style={{ padding: 20 }}>
              <div className="section-label">📊 Fraud by Type</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={barData}>
                  <XAxis dataKey="name" tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="fraud" fill="#7c7ff5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Risk distribution */}
            <div className="card" style={{ padding: 20 }}>
              <div className="section-label">⚠️ Risk Distribution</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={riskData}>
                  <XAxis dataKey="name" tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--ink-soft)', fontSize: 11 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {riskData.map((_, i) => <Cell key={i} fill={PALETTE[i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <div className="section-label">📋 Summary</div>
            <div style={{ color: 'var(--ink-soft)', fontSize: '0.9rem' }}>
              Avg fraud probability: <strong style={{ color: 'var(--danger)' }}>{result.avg_fraud_probability?.toFixed(1)}%</strong> &nbsp;|&nbsp;
              Total blocked: <strong style={{ color: 'var(--warning)' }}>${result.total_amount_blocked?.toLocaleString()}</strong>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
