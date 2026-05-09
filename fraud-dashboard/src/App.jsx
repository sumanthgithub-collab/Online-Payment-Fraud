import { useState, useEffect } from 'react'
import './index.css'
import './App.css'
import Header from './components/Header'
import Analyzer from './components/Analyzer'
import BatchMode from './components/BatchMode'
import Simulator from './components/Simulator'
import ModelTournament from './components/ModelTournament'
import Analytics from './components/Analytics'
import Background from './components/Background'
import Toast from './components/Toast'

const TABS = [
  { id: 'analyzer',   label: 'AI Analyzer'    },
  { id: 'batch',      label: 'Batch Mode'     },
  { id: 'simulator',  label: 'Risk Simulator' },
  { id: 'tournament', label: 'Model Tour.'    },
  { id: 'analytics',  label: 'Analytics'      },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('analyzer')
  const [apiStatus, setApiStatus] = useState('checking')
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    fetch('http://localhost:8000/api/stats')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(() => setApiStatus('online'))
      .catch(() => setApiStatus('offline'))
  }, [])

  const addToast = (message, type = 'info') => {
    const id = Date.now()
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000)
  }

  const renderTab = () => {
    const props = { addToast }
    switch (activeTab) {
      case 'analyzer':   return <Analyzer {...props} />
      case 'batch':      return <BatchMode {...props} />
      case 'simulator':  return <Simulator {...props} />
      case 'tournament': return <ModelTournament />
      case 'analytics':  return <Analytics />
      default:           return <Analyzer {...props} />
    }
  }

  return (
    <>
      <Background />
      <div className="app-shell">
        <Header
          tabs={TABS}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          apiStatus={apiStatus}
        />
        <main className="main-content">
          <div className="tab-content fade-in-up" key={activeTab}>
            {renderTab()}
          </div>
        </main>
      </div>
      <Toast toasts={toasts} />
    </>
  )
}
