import React, { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Camera,
  Settings,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Activity,
  Clock,
  CheckCircle,
  RefreshCw,
  Bell,
  Zap,
  Shield,
  Wifi,
  WifiOff,
  Gamepad2
} from 'lucide-react'
import CameraDashboard from './CameraDashboard'
import FactoryPipeline from './FactoryPipeline'
import { useNavigate } from 'react-router-dom'
import './MainDashboard.css'

interface MainDashboardProps {
}

const MainDashboard: React.FC<MainDashboardProps> = () => {
  const navigate = useNavigate()
  const [currentView, setCurrentView] = useState<'overview' | 'cameras' | 'camera-view' | 'analytics' | 'pipeline' | 'users' | 'settings'>('overview')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [pipelineSelectedNodeId, setPipelineSelectedNodeId] = useState<string | null>(null)

  const handleCameraSelect = (_cameraId: string, pipelineNodeId?: string) => {
    if (!pipelineNodeId) {
      setPipelineSelectedNodeId(null)
      return
    }

    if (pipelineSelectedNodeId === pipelineNodeId) {
      setPipelineSelectedNodeId(null)
      setTimeout(() => {
        setPipelineSelectedNodeId(pipelineNodeId)
      }, 0)
    } else {
      setPipelineSelectedNodeId(pipelineNodeId)
    }
  }

  const handleBackToMain = () => {
    setCurrentView('overview')
    setPipelineSelectedNodeId(null)
  }

  const handlePipelineNodeSelect = (nodeId: string | null) => {
    setPipelineSelectedNodeId(nodeId)
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    // Simulate refresh delay
    await new Promise(resolve => setTimeout(resolve, 1000))
    setIsRefreshing(false)
  }


  const dashboardItems = [
    {
      id: 'pipeline',
      title: 'Factory Pipeline',
      description: 'Monitor production flow and quality checkpoints',
      icon: Activity,
      color: '#9c27b0',
      count: 4,
      trend: '+1',
      status: 'active'
    },
    {
      id: 'cameras',
      title: 'Camera Management',
      description: 'View and control all camera feeds',
      icon: Camera,
      color: '#1a73e8',
      count: 6,
      trend: '+2',
      status: 'active'
    },
    {
      id: 'demo',
      title: 'Gamified Demo',
      description: 'Interactive alignment demo with scoring & achievements',
      icon: Gamepad2,
      color: '#667eea',
      count: null,
      trend: 'NEW',
      status: 'active',
      special: true
    },
    {
      id: 'analytics',
      title: 'Analytics & Reports',
      description: 'View performance metrics and reports',
      icon: BarChart3,
      color: '#34a853',
      count: 12,
      trend: '+5',
      status: 'active'
    },
    {
      id: 'settings',
      title: 'System Settings',
      description: 'Configure system parameters',
      icon: Settings,
      color: '#5f6368',
      count: null,
      trend: null,
      status: 'inactive'
    }
  ]

  const systemStats = [
    { 
      label: 'Active Cameras', 
      value: '4', 
      status: 'good',
      icon: Camera,
      trend: '+1',
      change: 'vs last hour',
      color: '#1a73e8',
      clickable: true,
      onClick: () => setCurrentView('cameras')
    },
    { 
      label: 'Alignment Success Rate', 
      value: '94.2%', 
      status: 'excellent',
      icon: TrendingUp,
      trend: '+2.1%',
      change: 'vs yesterday',
      color: '#34a853'
    },
    { 
      label: 'Active Operators', 
      value: '3', 
      status: 'good',
      icon: Shield,
      trend: '0',
      change: 'vs last hour',
      color: '#ea8600'
    },
    { 
      label: 'System Uptime', 
      value: '99.8%', 
      status: 'excellent',
      icon: Shield,
      trend: '+0.1%',
      change: 'vs last week',
      color: '#137333'
    }
  ]

  const recentAlerts = [
    { 
      id: 1, 
      message: 'Camera 3 disconnected', 
      time: '2 min ago', 
      type: 'warning',
      icon: WifiOff,
      priority: 'high'
    },
    { 
      id: 2, 
      message: 'Alignment quality improved to 95%', 
      time: '5 min ago', 
      type: 'success',
      icon: CheckCircle,
      priority: 'low'
    },
    { 
      id: 3, 
      message: 'New operator logged in', 
      time: '8 min ago', 
      type: 'info',
      icon: Shield,
      priority: 'low'
    },
    { 
      id: 4, 
      message: 'System maintenance scheduled', 
      time: '1 hour ago', 
      type: 'info',
      icon: Clock,
      priority: 'medium'
    }
  ]

  const performanceMetrics = [
    { label: 'CPU Usage', value: 45, max: 100, color: '#1a73e8' },
    { label: 'Memory Usage', value: 67, max: 100, color: '#34a853' },
    { label: 'Network I/O', value: 23, max: 100, color: '#ea8600' },
    { label: 'Disk Usage', value: 34, max: 100, color: '#ea4335' }
  ]

  if (currentView === 'cameras') {
    return (
      <>
        <CameraDashboard 
          onBackToMain={handleBackToMain}
          onSelectCamera={handleCameraSelect}
        />
        <FactoryPipeline 
          selectedNodeId={pipelineSelectedNodeId}
          onNodeSelect={handlePipelineNodeSelect}
          showFullLayout={false}
        />
      </>
    )
  }

  if (currentView === 'pipeline') {
    return (
      <FactoryPipeline 
        onBack={handleBackToMain} 
        selectedNodeId={pipelineSelectedNodeId}
        onNodeSelect={handlePipelineNodeSelect}
        showFullLayout={true}
      />
    )
  }


  return (
    <div className="main-dashboard">
      <div className="dashboard-header">
        <div className="header-left">
          <div className="ford-logo">
            <span className="logo-text">FORD</span>
          </div>
        </div>

        <div className="header-center">
        </div>

        <div className="header-right">
          <button 
            className={`refresh-button ${isRefreshing ? 'refreshing' : ''}`}
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={16} className={isRefreshing ? 'spinning' : ''} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <div className="status-details">
            <Wifi size={12} />
            <span>All systems operational</span>
          </div>
        </div>
      </div>

      <div className="dashboard-content">
        {currentView === 'overview' && (
          <motion.div
            className="overview-content"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {/* Dashboard Items */}
            <div className="dashboard-grid">
              {dashboardItems.map((item, index) => (
                <motion.div
                  key={item.id}
                  className={`dashboard-item ${item.status} ${item.id === 'cameras' ? 'glassmorphism' : ''} ${item.special ? 'special-demo' : ''}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: index * 0.1 }}
                  onClick={() => item.id === 'demo' ? navigate('/demo') : setCurrentView(item.id as any)}
                  whileHover={{ scale: 1.02, y: -4 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="item-header">
                    <div className="item-icon" style={{ color: item.color }}>
                      <item.icon size={28} />
                    </div>
                    <div className="item-status">
                      {item.status === 'active' ? (
                        <div className="status-dot active" />
                      ) : (
                        <div className="status-dot inactive" />
                      )}
                    </div>
                  </div>
                  <div className="item-content">
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <div className="item-footer">
                      {item.count && (
                        <div className="item-count">{item.count}</div>
                      )}
                      {item.trend && (
                        <div className={`item-trend ${item.trend.startsWith('+') ? 'positive' : 'neutral'}`}>
                          {item.trend}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="item-arrow">
                    <motion.div
                      animate={{ x: [0, 4, 0] }}
                      transition={{ duration: 1.5, repeat: Infinity }}
                    >
                      →
                    </motion.div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* System Stats */}
            <div className="stats-grid">
              {systemStats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  className={`stat-card ${stat.status} ${stat.clickable ? 'clickable' : ''}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  whileHover={{ scale: 1.02, y: -2 }}
                  onClick={stat.clickable ? stat.onClick : undefined}
                  style={{ cursor: stat.clickable ? 'pointer' : 'default' }}
                >
                  <div className="stat-header">
                    <div className="stat-icon" style={{ color: stat.color }}>
                      <stat.icon size={16} />
                    </div>
                    <div className="stat-trend">
                      {stat.trend.startsWith('+') ? (
                        <TrendingUp size={8} className="trend-up" />
                      ) : stat.trend.startsWith('-') ? (
                        <TrendingDown size={8} className="trend-down" />
                      ) : (
                        <Activity size={8} className="trend-neutral" />
                      )}
                      <span className={stat.trend.startsWith('+') ? 'trend-up' : stat.trend.startsWith('-') ? 'trend-down' : 'trend-neutral'}>
                        {stat.trend}
                      </span>
                    </div>
                  </div>
                  <div className="stat-content">
                    <div className="stat-value">{stat.value}</div>
                    <div className="stat-label">{stat.label}</div>
                    <div className="stat-change">{stat.change}</div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Performance Metrics */}
            <div className="performance-section">
              <h3>System Performance</h3>
              <div className="performance-grid">
                {performanceMetrics.map((metric, index) => (
                  <motion.div
                    key={metric.label}
                    className="performance-card"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <div className="performance-header">
                      <span className="performance-label">{metric.label}</span>
                      <span className="performance-value">{metric.value}%</span>
                    </div>
                    <div className="performance-bar">
                      <motion.div
                        className="performance-fill"
                        style={{ backgroundColor: metric.color }}
                        initial={{ width: 0 }}
                        animate={{ width: `${metric.value}%` }}
                        transition={{ delay: index * 0.1 + 0.5, duration: 0.8 }}
                      />
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Recent Alerts */}
            <div className="recent-alerts">
              <div className="alerts-header">
                <h3>Recent Alerts</h3>
                <div className="alerts-badge">
                  <Bell size={14} />
                  <span>{recentAlerts.length}</span>
                </div>
              </div>
              <div className="alerts-list">
                {recentAlerts.map((alert, index) => (
                  <motion.div
                    key={alert.id}
                    className={`alert-item ${alert.type} ${alert.priority}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={{ x: 4 }}
                  >
                    <div className="alert-icon">
                      <alert.icon size={16} />
                    </div>
                    <div className="alert-content">
                      <span className="alert-message">{alert.message}</span>
                      <div className="alert-meta">
                        <span className="alert-time">{alert.time}</span>
                        <span className={`alert-priority ${alert.priority}`}>
                          {alert.priority.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <div className="alert-actions">
                      <button className="alert-action-btn">
                        <Zap size={12} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {currentView === 'analytics' && (
          <motion.div
            className="analytics-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <h2>Analytics & Reports</h2>
            <div className="coming-soon">
              <BarChart3 size={64} />
              <h3>Analytics Dashboard</h3>
              <p>Advanced analytics and reporting features coming soon</p>
            </div>
          </motion.div>
        )}


        {currentView === 'users' && (
          <motion.div
            className="users-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <h2>System Settings</h2>
            <div className="coming-soon">
              <Settings size={64} />
              <h3>System Settings</h3>
              <p>System configuration and settings coming soon</p>
            </div>
          </motion.div>
        )}

        {currentView === 'settings' && (
          <motion.div
            className="settings-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <h2>System Settings</h2>
            <div className="coming-soon">
              <Settings size={64} />
              <h3>System Settings</h3>
              <p>System configuration and settings coming soon</p>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}

export default MainDashboard
