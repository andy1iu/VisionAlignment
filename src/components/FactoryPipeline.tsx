import React, { useState, useEffect, FC, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Play, Pause, Settings, Camera, CheckCircle, 
  Activity, Clock, Package, Wrench, AlertTriangle, Move, Thermometer, Zap
} from 'lucide-react';
import AlignmentView from './AlignmentView';
import { STREAM_URLS } from '../config/streamUrls';
import { alignmentService, AlignmentData } from '../services/alignmentService';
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
  lineLabel: string;
  type: 'input' | 'process' | 'output' | 'camera-station';
  status: 'active' | 'processing' | 'idle' | 'error';
  value: number; unit: string; icon: React.ReactNode; color: string;
  efficiency: number; temp: number;
  efficiencyHistory: number[]; tempHistory: number[];
  cameraId?: string;
  streamUrl?: string;
  alignmentData?: AlignmentData;
  templateId?: string;
}

const RAW_MATERIALS_STREAM_URL = STREAM_URLS.rawMaterials
const LINE1_MAIN_STREAM_URL = STREAM_URLS.line1Main
const LINE1_SIDE_STREAM_URL = STREAM_URLS.line1Side
const LINE2_MAIN_STREAM_URL = STREAM_URLS.line2Main
const LINE2_SIDE_STREAM_URL = STREAM_URLS.line2Side
const FINISHED_GOODS_STREAM_URL = STREAM_URLS.finishedGoods

const initialFactoryNodes: FactoryNode[] = [
  { id: 'raw-materials', x: 50, y: 250, name: 'Raw Materials', lineLabel: 'Material Intake', type: 'camera-station', status: 'active', value: 0, unit: '% match', icon: <Package size={32} />, color: '#3b82f6', efficiency: 0, temp: 22, efficiencyHistory: [0], tempHistory: [22], cameraId: 'camera-raw-materials', streamUrl: RAW_MATERIALS_STREAM_URL, templateId: 'RAW-MAT' },
  { id: 'assembly-1', x: 300, y: 100, name: 'Main View', lineLabel: 'Assembly Line 1', type: 'camera-station', status: 'processing', value: 0, unit: '% match', icon: <Wrench size={32} />, color: '#10b981', efficiency: 0, temp: 45, efficiencyHistory: [0], tempHistory: [45], cameraId: 'camera-line1-main', streamUrl: LINE1_MAIN_STREAM_URL, templateId: 'LINE1-MAIN' },
  { id: 'quality-check', x: 550, y: 100, name: 'Side View', lineLabel: 'Assembly Line 1', type: 'camera-station', status: 'active', value: 0, unit: '% match', icon: <CheckCircle size={32} />, color: '#f59e0b', efficiency: 0, temp: 30, efficiencyHistory: [0], tempHistory: [30], cameraId: 'camera-line1-side', streamUrl: LINE1_SIDE_STREAM_URL, templateId: 'LINE1-SIDE' },
  { id: 'assembly-2', x: 300, y: 400, name: 'Main View', lineLabel: 'Assembly Line 2', type: 'camera-station', status: 'active', value: 0, unit: '% match', icon: <Settings size={32} />, color: '#8b5cf6', efficiency: 0, temp: 48, efficiencyHistory: [0], tempHistory: [48], cameraId: 'camera-line2-main', streamUrl: LINE2_MAIN_STREAM_URL, templateId: 'LINE2-MAIN' },
  { id: 'final-inspection', x: 550, y: 400, name: 'Side View', lineLabel: 'Assembly Line 2', type: 'camera-station', status: 'error', value: 0, unit: '% match', icon: <Camera size={32} />, color: '#ef4444', efficiency: 0, temp: 32, efficiencyHistory: [0], tempHistory: [32], cameraId: 'camera-line2-side', streamUrl: LINE2_SIDE_STREAM_URL, templateId: 'LINE2-SIDE' },
  { id: 'finished-goods', x: 800, y: 250, name: 'Finished Goods', lineLabel: 'Outbound QA', type: 'camera-station', status: 'active', value: 0, unit: '% match', icon: <Activity size={32} />, color: '#059669', efficiency: 0, temp: 25, efficiencyHistory: [0], tempHistory: [25], cameraId: 'camera-finished-goods', streamUrl: FINISHED_GOODS_STREAM_URL, templateId: 'FINISHED' },
];

const connections = [
  { from: 'raw-materials', to: 'assembly-1' }, { from: 'raw-materials', to: 'assembly-2' },
  { from: 'assembly-1', to: 'quality-check' }, { from: 'assembly-2', to: 'final-inspection' },
  { from: 'quality-check', to: 'finished-goods' }, { from: 'final-inspection', to: 'finished-goods' },
];

interface FactoryPipelineProps {
  onBack?: () => void;
  selectedNodeId?: string | null;
  onNodeSelect?: (nodeId: string | null) => void;
  showFullLayout?: boolean;
}

const FactoryPipeline: FC<FactoryPipelineProps> = ({ 
  onBack, 
  selectedNodeId: externalSelectedNodeId, 
  onNodeSelect,
  showFullLayout = true
}) => {
  const [nodes, setNodes] = useState<FactoryNode[]>(initialFactoryNodes);
  const [isRunning, setIsRunning] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showAlignmentView, setShowAlignmentView] = useState(false);
  
  // Debug showAlignmentView changes
  useEffect(() => {
    console.log('showAlignmentView changed to:', showAlignmentView);
  }, [showAlignmentView]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [availableTemplates, setAvailableTemplates] = useState<string[]>([]);
  const [isCapturingTemplate, setIsCapturingTemplate] = useState(false);
  
  const svgRef = useRef<SVGSVGElement>(null);
  const { transform, resetZoom } = usePanZoom(svgRef);

  // Load available templates on component mount
  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const templates = await alignmentService.getTemplates();
        console.log('Templates from backend:', templates);
        setAvailableTemplates(templates);
      } catch (error) {
        console.error('Failed to load templates from backend:', error);
        setAvailableTemplates([]);
      }
    };
    loadTemplates();
  }, []);

  // Set up alignment service callback for real-time updates
  useEffect(() => {
    const handleAlignmentResult = (result: any) => {
      console.log('=== ALIGNMENT CALLBACK TRIGGERED ===');
      console.log('Raw result:', result);
      console.log('Current template ID:', alignmentService.getCurrentTemplateId());

      // Only update UI if alignment was successful
      // This ensures previous instructions persist when detection fails
      if (!result.success) {
        console.warn('Alignment detection failed, keeping previous data visible');
        return;
      }

      setNodes(currentNodes => {
        console.log('Current nodes:', currentNodes.map(n => ({ id: n.id, templateId: n.templateId })));

        return currentNodes.map(node => {
          // Update the node that matches the current template ID
          if (node.templateId === alignmentService.getCurrentTemplateId()) {
            console.log('MATCH FOUND for node:', node.id, 'with template:', node.templateId);

            const alignmentData = alignmentService.convertToUIFormat(result);
            console.log('Converted alignment data:', alignmentData);

            const newValue = Math.round(alignmentData.percentMatch);
            const newEfficiency = alignmentData.percentMatch;

            const updatedNode: FactoryNode = {
              ...node,
              value: newValue,
              efficiency: newEfficiency,
              alignmentData: alignmentData,
              efficiencyHistory: [...node.efficiencyHistory.slice(-14), newEfficiency],
              status: newEfficiency >= 90 ? 'active' : newEfficiency >= 70 ? 'processing' : 'error'
            };

            console.log('Updated node:', updatedNode);
            return updatedNode;
          }
          return node;
        });
      });
    };

    alignmentService.onAlignmentResult = handleAlignmentResult;

    return () => {
      alignmentService.onAlignmentResult = null;
    };
  }, []);

  // Start alignment detection for the first camera station when templates are available
  useEffect(() => {
    const startAlignmentDetection = async () => {
      // Find a camera station that has a template ID that exists in available templates
      const cameraStation = nodes.find(node => 
        node.type === 'camera-station' && 
        node.templateId && 
        availableTemplates.includes(node.templateId)
      );
      
      if (cameraStation) {
        try {
          console.log(`Starting alignment detection for ${cameraStation.id} with template ${cameraStation.templateId}`);
          await alignmentService.startContinuousDetection(cameraStation.templateId!, 'template', 2000);
        } catch (error) {
          console.error(`Failed to start alignment detection for ${cameraStation.id}:`, error);
        }
      } else if (availableTemplates.length > 0) {
        // If no camera station has a matching template, use the first available template
        const firstTemplate = availableTemplates[0];
        console.log(`Starting alignment detection with first available template: ${firstTemplate}`);
        try {
          await alignmentService.startContinuousDetection(firstTemplate, 'template', 2000);
        } catch (error) {
          console.error(`Failed to start alignment detection with template ${firstTemplate}:`, error);
        }
      }
    };

    if (availableTemplates.length > 0) {
      startAlignmentDetection();
    }

    return () => {
      alignmentService.stopContinuousDetection();
    };
  }, [availableTemplates, nodes]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      setNodes(currentNodes =>
        currentNodes.map(node => {
          // Only update non-camera stations with random data
          if (node.type !== 'camera-station') {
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
          }
          return node;
        })
      );
    }, 2000);
    return () => clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  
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

  const selectedNode = useMemo(() => {
    const node = nodes.find(n => n.id === selectedNodeId);
    console.log('Selected node:', selectedNodeId, 'Node found:', node);
    return node;
  }, [nodes, selectedNodeId]);

  const captureTemplate = useCallback(async (templateId: string) => {
    setIsCapturingTemplate(true);
    try {
      // Get current camera frame from the backend
      const response = await fetch('http://localhost:8000/camera/frame');
      if (!response.ok) {
        throw new Error('Failed to get camera frame');
      }
      
      const frameData = await response.json();
      const imageData = frameData.frame; // Base64 encoded image
      
      // Send template to backend
      const success = await alignmentService.addTemplate(templateId, imageData, {
        description: `Template for ${templateId}`,
        created_at: new Date().toISOString()
      });
      
      if (success) {
        console.log(`Template ${templateId} captured and saved successfully`);
        // Reload templates
        const templates = await alignmentService.getTemplates();
        setAvailableTemplates(templates);
      } else {
        console.error(`Failed to save template ${templateId}`);
      }
    } catch (error) {
      console.error('Failed to capture template:', error);
    } finally {
      setIsCapturingTemplate(false);
    }
  }, []);

  const switchToCameraStation = useCallback(async (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (node?.type === 'camera-station' && node.templateId) {
      // Check if the template exists in available templates
      if (availableTemplates.includes(node.templateId)) {
        // Stop current detection
        alignmentService.stopContinuousDetection();
        
        // Start detection for the selected camera station
        try {
          console.log(`Switching to camera station: ${nodeId} with template: ${node.templateId}`);
          await alignmentService.startContinuousDetection(node.templateId, 'hybrid', 2000);
        } catch (error) {
          console.error(`Failed to start alignment detection for ${node.id}:`, error);
        }
      } else {
        console.warn(`Template ${node.templateId} not available in backend for camera station ${nodeId}`);
        // Offer to capture template
        if (confirm(`Template ${node.templateId} not found. Would you like to capture it from the current camera frame?`)) {
          await captureTemplate(node.templateId);
        }
      }
    }
  }, [availableTemplates, captureTemplate, nodes]);

  useEffect(() => {
    if (typeof externalSelectedNodeId === 'undefined') {
      return;
    }

    if (externalSelectedNodeId === null) {
      if (showFullLayout) {
        if (selectedNodeId !== null) {
          setSelectedNodeId(null);
        }
      }
      setShowAlignmentView(false);
      return;
    }

    const targetNode = nodes.find(n => n.id === externalSelectedNodeId);

    if (externalSelectedNodeId !== selectedNodeId) {
      setSelectedNodeId(externalSelectedNodeId);
    }

    if (targetNode?.type === 'camera-station') {
      if (!showAlignmentView || selectedNodeId !== externalSelectedNodeId) {
        setShowAlignmentView(true);
        switchToCameraStation(externalSelectedNodeId);
      }
    } else {
      setShowAlignmentView(false);
    }
  }, [externalSelectedNodeId, nodes, selectedNodeId, showAlignmentView, switchToCameraStation, showFullLayout]);

  const handleCloseOverlay = useCallback(() => {
    setShowAlignmentView(false);
    if (onNodeSelect) {
      onNodeSelect(null);
    }
  }, [onNodeSelect]);

  const handleNodeClick = (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    console.log('Node clicked:', nodeId, 'Node type:', node?.type);
    
    if (selectedNodeId === nodeId) {
      // Toggle overlay visibility when re-clicking the same node
      if (showAlignmentView) {
        setShowAlignmentView(false);
        if (onNodeSelect) {
          onNodeSelect(null);
        }
      } else if (node?.type === 'camera-station') {
        setShowAlignmentView(true);
        switchToCameraStation(nodeId);
      } else {
        setShowAlignmentView(false);
      }
      return;
    }

    setSelectedNodeId(nodeId);
    if (onNodeSelect) {
      onNodeSelect(nodeId);
    }

    if (node?.type === 'camera-station') {
      console.log('Camera station selected, showing alignment view');
      setShowAlignmentView(true);
      switchToCameraStation(nodeId);
    } else {
      setShowAlignmentView(false);
    }
  };

  return (
    <>
      {showFullLayout && (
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
                            className={`factory-node ${selectedNodeId === node.id && showAlignmentView ? 'selected' : ''} ${node.status === 'error' ? 'error' : ''} ${node.type === 'camera-station' ? 'camera-station' : ''}`}
                            onClick={() => handleNodeClick(node.id)}
                        >
                            <div className="node-content">
                                <div className="node-name">{node.name}</div>
                                <div className="node-value">{node.value} {node.unit}</div>
                                <div className="node-status">
                                    {node.lineLabel}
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
                  <div className="stat-value">{availableTemplates.length}</div>
                  <div className="stat-label">Templates</div>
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
              <button 
                className="action-btn"
                onClick={() => {
                  const templateId = prompt('Enter template ID:');
                  if (templateId) {
                    captureTemplate(templateId);
                  }
                }}
                disabled={isCapturingTemplate}
              >
                <Camera size={16} />
                {isCapturingTemplate ? 'Capturing...' : 'Capture Template'}
              </button>
            </div>
          </div>
        </div>
      </div>
        </div>
      )}
      
      {/* Alignment View Overlay */}
      {selectedNode?.type === 'camera-station' && (
        <motion.div 
          className="alignment-overlay"
          initial={false}
          animate={{ opacity: showAlignmentView ? 1 : 0 }}
          transition={{ duration: 0.2 }}
          style={{ 
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: showAlignmentView ? 'auto' : 'none',
            visibility: showAlignmentView ? 'visible' : 'hidden'
          }}
        >
          <div className="alignment-overlay-content">
            <div className="alignment-header">
              <h3>Camera Station: {selectedNode.name}</h3>
              <button 
                className="close-alignment-btn"
                onClick={handleCloseOverlay}
              >
                ×
              </button>
            </div>
            <div className="alignment-preview">
              <AlignmentView
                alignmentData={selectedNode.alignmentData || {
                  percentMatch: 0,
                  masterId: selectedNode.templateId || 'Unknown',
                  timestamp: new Date().toLocaleTimeString(),
                  instructions: { moveRight: 0, moveUp: 0, rotateCCW: 0, moveCloser: 0 }
                }}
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
                onBackToGrid={handleCloseOverlay}
                cameraId={selectedNode.cameraId ?? selectedNode.id}
                cameraStreamUrl={selectedNode.streamUrl}
                useRealAlignment={true}
                availableTemplates={availableTemplates}
                selectedTemplate={selectedNode.templateId || undefined}
                onStartRealAlignment={() => {
                  if (selectedNode.templateId) {
                    alignmentService.startContinuousDetection(selectedNode.templateId, 'hybrid', 1000);
                  }
                }}
                onStopRealAlignment={() => {
                  alignmentService.stopContinuousDetection();
                }}
                onTemplateChange={(templateId) => {
                  setNodes(currentNodes =>
                    currentNodes.map(node =>
                      node.id === selectedNodeId
                        ? { ...node, templateId }
                        : node
                    )
                  );
                }}
                onTemplateCaptured={(templateId) => {
                  console.log(`Template ${templateId} captured successfully`);
                  // Reload templates to update the list
                  alignmentService.getTemplates().then(templates => {
                    setAvailableTemplates(templates);
                  });
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </>
  );
};

export default FactoryPipeline;
