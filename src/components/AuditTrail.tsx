import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  History, 
  User, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Settings,
  Filter,
  Search,
  Download
} from 'lucide-react'
import './AuditTrail.css'

export interface AuditEntry {
  id: string
  timestamp: Date
  userId: string
  action: string
  details: string
  status: 'success' | 'warning' | 'error' | 'info'
  component: string
  data?: any
}

interface AuditTrailProps {
  entries: AuditEntry[]
  onClearHistory?: () => void
  onExportHistory?: () => void
}

const AuditTrail: React.FC<AuditTrailProps> = ({ 
  entries, 
  onClearHistory, 
  onExportHistory 
}) => {
  const [filter, setFilter] = useState<'all' | 'success' | 'warning' | 'error' | 'info'>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [isExpanded, setIsExpanded] = useState(false)

  const filteredEntries = entries
    .filter(entry => {
      if (filter !== 'all' && entry.status !== filter) return false
      if (searchTerm && !entry.action.toLowerCase().includes(searchTerm.toLowerCase()) && 
          !entry.details.toLowerCase().includes(searchTerm.toLowerCase())) return false
      return true
    })
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return <CheckCircle size={16} className="status-icon success" />
      case 'warning': return <AlertTriangle size={16} className="status-icon warning" />
      case 'error': return <XCircle size={16} className="status-icon error" />
      case 'info': return <Settings size={16} className="status-icon info" />
      default: return <Clock size={16} className="status-icon" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success': return '#137333'
      case 'warning': return '#ea8600'
      case 'error': return '#d93025'
      case 'info': return '#1a73e8'
      default: return '#5f6368'
    }
  }

  const formatTimestamp = (timestamp: Date) => {
    return timestamp.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  const getStatusCounts = () => {
    const counts = { success: 0, warning: 0, error: 0, info: 0, total: entries.length }
    entries.forEach(entry => {
      counts[entry.status]++
    })
    return counts
  }

  const statusCounts = getStatusCounts()

  return (
    <div className="audit-trail">
      <div className="audit-header">
        <div className="audit-title">
          <History size={20} />
          <span>Audit Trail</span>
          <div className="entry-count">{entries.length}</div>
        </div>
        <div className="audit-controls">
          <button 
            className="control-button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? '−' : '+'}
          </button>
          {onClearHistory && (
            <button 
              className="control-button"
              onClick={onClearHistory}
              aria-label="Clear History"
            >
              Clear
            </button>
          )}
          {onExportHistory && (
            <button 
              className="control-button"
              onClick={onExportHistory}
              aria-label="Export History"
            >
              <Download size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="audit-stats">
        <div className="stat-item">
          <span className="stat-label">Total</span>
          <span className="stat-value">{statusCounts.total}</span>
        </div>
        <div className="stat-item success">
          <span className="stat-label">Success</span>
          <span className="stat-value">{statusCounts.success}</span>
        </div>
        <div className="stat-item warning">
          <span className="stat-label">Warnings</span>
          <span className="stat-value">{statusCounts.warning}</span>
        </div>
        <div className="stat-item error">
          <span className="stat-label">Errors</span>
          <span className="stat-value">{statusCounts.error}</span>
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            className="audit-content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="audit-filters">
              <div className="filter-group">
                <Filter size={16} />
                <select 
                  value={filter} 
                  onChange={(e) => setFilter(e.target.value as any)}
                  className="filter-select"
                >
                  <option value="all">All Events</option>
                  <option value="success">Success</option>
                  <option value="warning">Warnings</option>
                  <option value="error">Errors</option>
                  <option value="info">Info</option>
                </select>
              </div>
              <div className="search-group">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
              </div>
            </div>

            <div className="audit-entries">
              {filteredEntries.length === 0 ? (
                <div className="no-entries">
                  <History size={32} />
                  <span>No audit entries found</span>
                </div>
              ) : (
                filteredEntries.map((entry, index) => (
                  <motion.div
                    key={entry.id}
                    className="audit-entry"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <div className="entry-icon">
                      {getStatusIcon(entry.status)}
                    </div>
                    <div className="entry-content">
                      <div className="entry-header">
                        <span className="entry-action">{entry.action}</span>
                        <span className="entry-time">{formatTimestamp(entry.timestamp)}</span>
                      </div>
                      <div className="entry-details">{entry.details}</div>
                      <div className="entry-meta">
                        <span className="entry-user">
                          <User size={12} />
                          {entry.userId}
                        </span>
                        <span className="entry-component">{entry.component}</span>
                      </div>
                    </div>
                    <div 
                      className="entry-status-indicator"
                      style={{ backgroundColor: getStatusColor(entry.status) }}
                    />
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default AuditTrail
