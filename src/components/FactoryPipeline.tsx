import React, { useState, useEffect, FC, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Play, Pause, RefreshCw, Settings, Camera, CheckCircle, 
  Activity, Clock, Package, Wrench, AlertTriangle, Move, Thermometer, Zap
} from 'lucide-react';
import AlignmentView from './AlignmentView';
import './FactoryPipeline.css';

// --- Reusable Sparkline Chart Component ---
const Sparkline: FC<{ data: number[]; color: string }> = ({ data, color }) => {
    if (data.length < 2) return null;
    const width = 100;
    const height = 25;
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min === 0 ? 1 : max - min;

    const points = data.map((d, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((d - min) / range) * height;
        return `${x},${y}`;
    }).join(' ');

    return (
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ overflow: 'visible' }}>
            <motion.polyline
                points={points}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.5 }}
            />
        </svg>
    );
};

// Custom hook for pan and zoom functionality
const usePanZoom = (svgRef: React.RefObject<SVGSVGElement>) => {
    const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
    const isPanning = useRef(false);
    const lastPoint = useRef({ x: 0, y: 0 });
    const animationFrame = useRef<number>();

    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return;

        const handleWheel = (e: WheelEvent) => {
            e.preventDefault();
            const { clientX, clientY, deltaY } = e;
            const { left, top } = svg.getBoundingClientRect();
            const svgPoint = { x: clientX - left, y: clientY - top };
            
            const zoomFactor = 1.1;
            const newScale = deltaY < 0 ? transform.k * zoomFactor : transform.k / zoomFactor;
            const newK = Math.max(0.2, Math.min(5, newScale));

            const dx = (svgPoint.x - transform.x) * (1 - newK / transform.k);
            const dy = (svgPoint.y - transform.y) * (1 - newK / transform.k);
            
            setTransform(t => ({ x: t.x + dx, y: t.y + dy, k: newK }));
        };
        
        const handleMouseDown = (e: MouseEvent) => {
            if ((e.target as HTMLElement).closest('.factory-node')) return;
            e.preventDefault();
            isPanning.current = true;
            lastPoint.current = { x: e.clientX, y: e.clientY };
            svg.style.cursor = 'grabbing';
            svg.style.userSelect = 'none';
        };

        const handleMouseMove = (e: MouseEvent) => {
            if (!isPanning.current) return;
            e.preventDefault();
            
            // Cancel any pending animation frame
            if (animationFrame.current) {
                cancelAnimationFrame(animationFrame.current);
            }
            
            // Use requestAnimationFrame for smooth updates
            animationFrame.current = requestAnimationFrame(() => {
                const dx = e.clientX - lastPoint.current.x;
                const dy = e.clientY - lastPoint.current.y;
                lastPoint.current = { x: e.clientX, y: e.clientY };
                setTransform(t => ({ ...t, x: t.x + dx, y: t.y + dy }));
            });
        };
        
        const handleMouseUp = (e: MouseEvent) => {
            e.preventDefault();
            isPanning.current = false;
            svg.style.cursor = 'grab';
            svg.style.userSelect = 'auto';
            
            // Cancel any pending animation frame
            if (animationFrame.current) {
                cancelAnimationFrame(animationFrame.current);
            }
        };

        const handleContextMenu = (e: MouseEvent) => {
            e.preventDefault(); // Prevent context menu during drag
        };

        svg.addEventListener('wheel', handleWheel, { passive: false });
        svg.addEventListener('mousedown', handleMouseDown);
        svg.addEventListener('mousemove', handleMouseMove);
        svg.addEventListener('mouseup', handleMouseUp);
        svg.addEventListener('mouseleave', handleMouseUp);
        svg.addEventListener('contextmenu', handleContextMenu);

        return () => {
            svg.removeEventListener('wheel', handleWheel);
            svg.removeEventListener('mousedown', handleMouseDown);
            svg.removeEventListener('mousemove', handleMouseMove);
            svg.removeEventListener('mouseup', handleMouseUp);
            svg.removeEventListener('mouseleave', handleMouseUp);
            svg.removeEventListener('contextmenu', handleContextMenu);
            
            if (animationFrame.current) {
                cancelAnimationFrame(animationFrame.current);
            }
        };
    }, [svgRef, transform]);
    
    const resetZoom = () => setTransform({ x: 0, y: 0, k: 1 });

    return { transform, resetZoom };
};

interface FactoryNode {
  id: string; x: number; y: number; name: string;
  type: 'input' | 'process' | 'output' | 'camera-station';
  status: 'active' | 'processing' | 'idle' | 'error';
  value: number; unit: string; icon: React.ReactNode; color: string;
  efficiency: number; temp: number;
  efficiencyHistory: number[]; tempHistory: number[];
  cameraId?: string;
  alignmentData?: {
    percentMatch: number;
    masterId: string;
    timestamp: string;
    instructions: {
      moveRight: number;
      moveUp: number;
      rotateCCW: number;
      moveCloser: number;
    };
  };
}

const initialFactoryNodes: FactoryNode[] = [
  { id: 'raw-materials', x: 50, y: 250, name: 'Raw Materials', type: 'camera-station', status: 'active', value: 98, unit: '% match', icon: <Package size={32} />, color: '#3b82f6', efficiency: 98.2, temp: 22, efficiencyHistory: [98.2], tempHistory: [22], cameraId: 'cam-001', alignmentData: { percentMatch: 98.2, masterId: 'MASTER-001', timestamp: new Date().toISOString(), instructions: { moveRight: 0, moveUp: 0, rotateCCW: 0, moveCloser: 0 } } },
  { id: 'assembly-1', x: 300, y: 100, name: 'Assembly A', type: 'camera-station', status: 'processing', value: 95, unit: '% match', icon: <Wrench size={32} />, color: '#10b981', efficiency: 95.1, temp: 45, efficiencyHistory: [95.1], tempHistory: [45], cameraId: 'cam-002', alignmentData: { percentMatch: 95.1, masterId: 'MASTER-002', timestamp: new Date().toISOString(), instructions: { moveRight: 1, moveUp: 0, rotateCCW: 0.3, moveCloser: 0 } } },
  { id: 'quality-check', x: 550, y: 100, name: 'Quality Check', type: 'camera-station', status: 'active', value: 92, unit: '% match', icon: <CheckCircle size={32} />, color: '#f59e0b', efficiency: 92.3, temp: 30, efficiencyHistory: [92.3], tempHistory: [30], cameraId: 'cam-003', alignmentData: { percentMatch: 92.3, masterId: 'MASTER-003', timestamp: new Date().toISOString(), instructions: { moveRight: 2, moveUp: 1, rotateCCW: 0.8, moveCloser: 1 } } },
  { id: 'assembly-2', x: 300, y: 400, name: 'Assembly B', type: 'camera-station', status: 'active', value: 89, unit: '% match', icon: <Settings size={32} />, color: '#8b5cf6', efficiency: 89.7, temp: 48, efficiencyHistory: [89.7], tempHistory: [48], cameraId: 'cam-004', alignmentData: { percentMatch: 89.7, masterId: 'MASTER-004', timestamp: new Date().toISOString(), instructions: { moveRight: 0, moveUp: 2, rotateCCW: 1.1, moveCloser: 0 } } },
  { id: 'final-inspection', x: 550, y: 400, name: 'Inspection', type: 'camera-station', status: 'error', value: 76, unit: '% match', icon: <Camera size={32} />, color: '#ef4444', efficiency: 76.4, temp: 32, efficiencyHistory: [76.4], tempHistory: [32], cameraId: 'cam-005', alignmentData: { percentMatch: 76.4, masterId: 'MASTER-005', timestamp: new Date().toISOString(), instructions: { moveRight: 4, moveUp: 3, rotateCCW: 2.2, moveCloser: 2 } } },
  { id: 'finished-goods', x: 800, y: 250, name: 'Finished Goods', type: 'camera-station', status: 'active', value: 97, unit: '% match', icon: <Activity size={32} />, color: '#059669', efficiency: 97.8, temp: 25, efficiencyHistory: [97.8], tempHistory: [25], cameraId: 'cam-006', alignmentData: { percentMatch: 97.8, masterId: 'MASTER-006', timestamp: new Date().toISOString(), instructions: { moveRight: 0, moveUp: 0, rotateCCW: 0.2, moveCloser: 0 } } },
];

const connections = [
  { from: 'raw-materials', to: 'assembly-1' }, { from: 'raw-materials', to: 'assembly-2' },
  { from: 'assembly-1', to: 'quality-check' }, { from: 'assembly-2', to: 'final-inspection' },
  { from: 'quality-check', to: 'finished-goods' }, { from: 'final-inspection', to: 'finished-goods' },
];

const FactoryPipeline: FC<{onBack?: () => void}> = ({ onBack }) => {
  const [nodes, setNodes] = useState<FactoryNode[]>(initialFactoryNodes);
  const [isRunning, setIsRunning] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showAlignmentView, setShowAlignmentView] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  const svgRef = useRef<SVGSVGElement>(null);
  const { transform, resetZoom } = usePanZoom(svgRef);

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      setNodes(currentNodes =>
        currentNodes.map(node => {
          const change = Math.floor(Math.random() * 5) - 2;
          let newStatus = node.status;
          if (node.status === 'error') {
            if (Math.random() < 0.2) newStatus = 'active';
          } else {
            if (Math.random() < 0.03) newStatus = 'error';
            else if (Math.random() < 0.5) newStatus = 'processing';
            else newStatus = 'active';
          }
          const newEfficiency = Math.min(100, Math.max(85, node.efficiency + (Math.random()*2-1)));
          const newTemp = Math.min(60, Math.max(20, node.temp + (Math.random()*4-2)));
          return {
            ...node, value: Math.max(0, node.value + change), status: newStatus,
            efficiency: newEfficiency, temp: newTemp,
            efficiencyHistory: [...node.efficiencyHistory.slice(-14), newEfficiency],
            tempHistory: [...node.tempHistory.slice(-14), newTemp],
          };
        })
      );
    }, 2000);
    return () => clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  
  const resetSimulation = () => { setNodes(initialFactoryNodes); resetZoom(); }
  const getStatusColor = (status: string) => ({ active: '#10b981', processing: '#3b82f6', idle: '#6b7280', error: '#ef4444' }[status] || '#6b7280');

  const getConnectionPoints = (fromNode: FactoryNode, toNode: FactoryNode) => {
    const nodeSize = 120; // UPDATED SIZE
    const fromHalf = nodeSize/2; const toHalf = nodeSize/2;
    const fromCenterX = fromNode.x + fromHalf; const fromCenterY = fromNode.y + fromHalf;
    const toCenterX = toNode.x + toHalf; const toCenterY = toNode.y + toHalf;
    const dx = toCenterX - fromCenterX; const dy = toCenterY - fromCenterY;
    const getIntersection = (cx: number, cy: number, deltaX: number, deltaY: number, halfSize: number) => {
      if (deltaX === 0 && deltaY === 0) return { x: cx, y: cy };
      const ratio = halfSize / Math.max(Math.abs(deltaX), Math.abs(deltaY));
      return { x: cx + deltaX * ratio, y: cy + deltaY * ratio };
    };
    const fromPoint = getIntersection(fromCenterX, fromCenterY, dx, dy, fromHalf);
    const toPoint = getIntersection(toCenterX, toCenterY, -dx, -dy, toHalf);
    return { fromX: fromPoint.x, fromY: fromPoint.y, toX: toPoint.x, toY: toPoint.y };
  };

  const selectedNode = useMemo(() => nodes.find(n => n.id === selectedNodeId), [nodes, selectedNodeId]);

  const handleNodeClick = (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    } else {
      setSelectedNodeId(nodeId);
    }
    
    // Show alignment view for camera stations
    if (node?.type === 'camera-station' && node.alignmentData) {
      setShowAlignmentView(true);
    }
  };

  return (
    <div className="factory-pipeline">
      <div className="pipeline-header">
        <div className="header-left">
          {onBack && (
            <button className="back-button" onClick={onBack}>
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="ford-logo">
            <span className="logo-text">FORD</span>
          </div>
          <div className="header-title">
            <h1>Factory Pipeline</h1>
            <p>Live Production Monitoring</p>
          </div>
        </div>
        
        <div className="header-right">
          <div className="time-display">
            <Clock size={16} />
            <span>{currentTime.toLocaleTimeString()}</span>
          </div>
          
          <button 
            className={`control-btn ${isRunning ? 'pause' : 'play'}`}
            onClick={() => setIsRunning(!isRunning)}
          >
            {isRunning ? <Pause size={16} /> : <Play size={16} />}
            {isRunning ? 'Pause' : 'Resume'}
          </button>
          
          <button 
            className="control-btn refresh"
            onClick={resetSimulation}
          >
            <RefreshCw size={16} />
            Reset
          </button>
        </div>
      </div>
      <div className="factory-container">
        <div className="factory-canvas">
          <svg ref={svgRef} className="connections-svg">
            <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto" markerUnits="strokeWidth">
                    <polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
                </marker>
            </defs>
            <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}>
                {connections.map((connection) => {
                    const fromNode = nodes.find(n => n.id === connection.from); 
                    const toNode = nodes.find(n => n.id === connection.to);
                    if (!fromNode || !toNode) return null;
                    const { fromX, fromY, toX, toY } = getConnectionPoints(fromNode, toNode);
                    const path = `M ${fromX} ${fromY} L ${toX} ${toY}`;
                    const statusClass = fromNode.status;
                    return (
                        <path 
                            key={`${fromNode.id}-${toNode.id}`} 
                            d={path} 
                            stroke={statusClass === 'error' ? 'var(--color-error)' : '#cbd5e1'} 
                            strokeWidth="2" 
                            fill="none" 
                            strokeDasharray="6, 6" 
                            className={`connection-line ${statusClass}`} 
                            markerEnd="url(#arrowhead)" 
                        />
                    );
                })}
                {nodes.map((node) => (
                    <foreignObject key={node.id} x={node.x} y={node.y} width="120" height="120" style={{ overflow: 'visible' }}>
                        <div 
                            className={`factory-node ${selectedNodeId === node.id ? 'selected' : ''} ${node.status === 'error' ? 'error' : ''} ${node.type === 'camera-station' ? 'camera-station' : ''}`}
                            onClick={() => handleNodeClick(node.id)}
                        >
                            <div className="node-icon" style={{ color: node.status === 'error' ? 'var(--color-error)' : node.color }}>
                                {node.icon}
                            </div>
                            <div className="node-content">
                                <div className="node-name">{node.name}</div>
                                <div className="node-value">{node.value} {node.unit}</div>
                                <div className="node-status">
                                    {node.status === 'active' ? 'LIVE' : node.status === 'error' ? 'ERROR' : 'OFFLINE'}
                                </div>
                            </div>
                        </div>
                    </foreignObject>
                ))}
            </g>
          </svg>
          <div className="zoom-controls">
            <button className="zoom-btn" onClick={resetZoom} title="Reset View"><Move size={16}/></button>
          </div>
        </div>
        <div className="side-panel">
          <div className="panel-section">
            <h3><Activity size={20} />Production Overview</h3>
            <div className="overview-stats">
              <div className="stat-item">
                <div className="stat-icon">
                  <Activity size={20} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">47</div>
                  <div className="stat-label">Units/Hour</div>
                </div>
              </div>
              <div className="stat-item">
                <div className="stat-icon">
                  <CheckCircle size={20} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">98.2%</div>
                  <div className="stat-label">Quality Rate</div>
                </div>
              </div>
              <div className="stat-item">
                <div className="stat-icon">
                  <Camera size={20} />
                </div>
                <div className="stat-content">
                  <div className="stat-value">12</div>
                  <div className="stat-label">Active Cameras</div>
                </div>
              </div>
            </div>
          </div>
          <AnimatePresence>
            {selectedNode ? (
              <motion.div className="panel-section" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} key={selectedNode.id}>
                <h3>{selectedNode.status === 'error' ? <AlertTriangle size={20} color="var(--color-error)" /> : <Package size={20}/> }Node Details</h3>
                <div className="node-details">
                    <div className="detail-item"><div className="detail-label">Name</div><div className="detail-value">{selectedNode.name}</div></div>
                    <div className="detail-item"><div className="detail-label">Status</div><div className="detail-value" style={{ color: getStatusColor(selectedNode.status) }}>{selectedNode.status}</div></div>
                    <div className="detail-item"><div className="detail-label">Output</div><div className="detail-value">{selectedNode.value} {selectedNode.unit}</div></div>
                    <div className="detail-item-sparkline">
                        <div className="detail-label"><span><Zap size={14}/> Efficiency</span><span className='detail-value'>{selectedNode.efficiency?.toFixed(1)}%</span></div>
                        <Sparkline data={selectedNode.efficiencyHistory} color={'#10b981'} />
                    </div>
                     <div className="detail-item-sparkline">
                        <div className="detail-label"><span><Thermometer size={14}/> Temperature</span><span className='detail-value'>{selectedNode.temp?.toFixed(1)}°C</span></div>
                        <Sparkline data={selectedNode.tempHistory} color={'#f59e0b'} />
                    </div>
                </div>
              </motion.div>
            ) : (
               <div className="panel-section"><div className="no-node-selected">Select a node to view its live details.</div></div>
            )}
          </AnimatePresence>
          <div className="panel-section">
            <h3><Settings size={20}/>Quick Actions</h3>
            <div className="action-buttons">
              <button className="action-btn">
                <Settings size={16} />
                System Settings
              </button>
              <button className="action-btn">
                <Camera size={16} />
                Camera Control
              </button>
              <button className="action-btn">
                <RefreshCw size={16} />
                Reset Production
              </button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Alignment View Overlay */}
      <AnimatePresence>
        {showAlignmentView && selectedNode?.type === 'camera-station' && selectedNode.alignmentData && (
          <motion.div 
            className="alignment-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="alignment-overlay-content">
              <div className="alignment-header">
                <h3>Camera Station: {selectedNode.name}</h3>
                <button 
                  className="close-alignment-btn"
                  onClick={() => setShowAlignmentView(false)}
                >
                  ×
                </button>
              </div>
              <div className="alignment-preview">
                <AlignmentView
                  alignmentData={selectedNode.alignmentData}
                  isLiveView={true}
                  auditEntries={[]}
                  alerts={[]}
                  showSMSSettings={false}
                  showHeader={false}
                  onToggleView={() => {}}
                  onClearAuditHistory={() => {}}
                  onExportAuditHistory={() => {}}
                  onAcknowledgeAlert={() => {}}
                  onDismissAlert={() => {}}
                  onSendNotification={() => {}}
                  onToggleSound={() => {}}
                  onOpenSMSSettings={() => {}}
                  onCloseSMSSettings={() => {}}
                  onOpenDashboard={() => {}}
                  onBackToGrid={() => setShowAlignmentView(false)}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FactoryPipeline;
