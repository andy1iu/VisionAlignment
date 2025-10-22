# Alignment Data Architecture & Component Dependencies

## Architecture Overview

### Component Hierarchy
```
App
└── MainDashboard
    └── FactoryPipeline (manages pipeline nodes & alignment updates)
        ├── SVG Canvas (renders nodes)
        │   ├── FactoryNode 1 (Raw Materials)
        │   ├── FactoryNode 2 (Main View - Line 1)
        │   ├── FactoryNode 3 (Side View - Line 1)
        │   ├── FactoryNode 4 (Main View - Line 2)
        │   ├── FactoryNode 5 (Side View - Line 2)
        │   └── FactoryNode 6 (Finished Goods)
        ├── Side Panel (shows selected node details)
        └── AlignmentView Overlay (when node selected)
            └── CameraPanel (live feed + match display)
```

---

## Service Layer

### Core Services

#### 1. AlignmentService
**Purpose:** Manage template-based alignment detection
**Key Methods:**
- `detectAlignment(templateId, method, cameraId)` - One-time detection
- `startContinuousDetection(templateId, method, interval, cameraId)` - Polling detection
- `stopContinuousDetection()` - Stop polling
- `convertToUIFormat(result)` - Format backend result for UI
- `getTemplates()` - List available templates

**Key Properties:**
- `onAlignmentResult: AlignmentCallback | null` - Callback invoked on each detection
- `currentTemplateId: string | null` - Currently being detected
- `currentCameraId: string` - Currently being analyzed
- `detectionInterval: number | null` - Polling interval handle

#### 2. CalibrationService
**Purpose:** Manage region calibration and coordinate detection
**Key Methods:**
- `calibrate(templateId, points, cameraId, imageBase64)` - Create calibration
- `detectAlignment(templateId, cameraId, frameBase64)` - Region-based detection
- `getStatus(templateId)` - Check calibration status

**Data Returned:**
- `RegionAlignmentResult` - Includes position, rotation, lighting metrics

#### 3. BaslerCameraService
**Purpose:** Manage camera connections and frame capture
**Key Methods:**
- `initialize(cameraId, config)` or `initializeStream(cameraId, url, config)`
- `subscribe(cameraId, callback)` - Get frame updates
- `captureFrameBase64(cameraId)` - Capture single frame
- `getLatestLiveFrame(cameraId)` - Get most recent frame

---

## State Management Architecture

### FactoryPipeline State
```typescript
const [nodes, setNodes] = useState<FactoryNode[]>([
  // 6 nodes, each with:
  // - value: number (current match percentage)
  // - efficiency: number (also match percentage)
  // - efficiencyHistory: number[] (last 15 values)
  // - alignmentData?: AlignmentData (full result)
  // - status: 'active' | 'processing' | 'error'
])

const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
const [showAlignmentView, setShowAlignmentView] = useState(boolean)
const [availableTemplates, setAvailableTemplates] = useState<string[]>([])
```

### CameraPanel State (in AlignmentView overlay)
```typescript
const [regionAlignmentData, setRegionAlignmentData] = useState<RegionAlignmentResult | null>(null)
  // - percent_match: number
  // - instructions: { moveRight, moveUp, rotateCCW, moveCloser }
  // - lighting_offset: { brightness, contrast, clipping, saturation, ... }
  // - position_offset: { x, y }
  // - rotation_offset: number

const [isCalibrated, setIsCalibrated] = useState(boolean)
const [calibrationPoints, setCalibrationPoints] = useState<CalibrationPoint[]>([])
const [calibrationMode, setCalibrationMode] = useState(boolean)
const [gameMode, setGameMode] = useState(boolean)
```

### Alignment Service State (Singleton)
```typescript
private currentTemplateId: string | null = null
private currentMethod: string = 'region_calibration'
private currentCameraId: string = 'default'
private isDetecting: boolean = false
private detectionInterval: number | null = null
public onAlignmentResult: AlignmentCallback | null = null
```

---

## Data Flow Sequences

### Sequence 1: Application Startup
```
1. FactoryPipeline mounts
2. useEffect: Load templates
   alignmentService.getTemplates()
   → calibrationService.getStatus()
   → setAvailableTemplates([...])
3. useEffect: Set up callback
   alignmentService.onAlignmentResult = handleAlignmentResult
4. useEffect: Start detection
   alignmentService.startContinuousDetection(firstTemplate)
   → Start interval, first result comes in 2-4 seconds
5. handleAlignmentResult fires
   → Updates node.value with percent_match
   → Updates node.status based on confidence
```

### Sequence 2: User Clicks Node
```
1. handleNodeClick(nodeId)
2. setSelectedNodeId(nodeId)
3. setShowAlignmentView(true)
4. switchToCameraStation(nodeId)
   a. alignmentService.stopContinuousDetection()
   b. alignmentService.startContinuousDetection(nodeTemplate)
5. AlignmentView overlay renders
   → Passes currentNode to CameraPanel
6. CameraPanel mounts with selectedTemplate
7. CameraPanel's region detection useEffect starts
   → Runs calibrationService.detectAlignment() every 1 second
   → Updates regionAlignmentData
   → Match percentage displays in overlay
```

### Sequence 3: Match Percentage Update (Factory Pipeline)
```
Backend Video Frame
       ↓
alignmentService.detectAlignment()
       ↓
calibrationService.detectAlignment()
       ↓
Backend returns: { percent_match: 87.3, ... }
       ↓
alignmentService maps to AlignmentResult
       ↓
alignmentService.onAlignmentResult(result) CALLBACK
       ↓
FactoryPipeline.handleAlignmentResult(result)
       ↓
Check: result.templateId === node.templateId?
       ↓
YES: Update node
     value: Math.round(87.3) = 87
     efficiency: 87.3
     efficiencyHistory: [...previous, 87.3]
     status: newEfficiency >= 90 ? 'active' : 
             newEfficiency >= 70 ? 'processing' : 'error'
       ↓
setNodes([...updatedNodes])
       ↓
React re-renders
       ↓
Display: "<div>87 % match</div>"
```

### Sequence 4: Match Percentage Update (Live CameraPanel)
```
Video Frame
    ↓
CameraPanel.useEffect (region detection)
    ↓
Get latest frame:
  baslerCameraService.getLatestLiveFrame(cameraId)
    ↓
calibrationService.detectAlignment(templateId, cameraId, frameBase64)
    ↓
Backend returns: { percent_match: 87.3, ... }
    ↓
setRegionAlignmentData(result)
    ↓
const matchPercent = regionAlignmentData?.percent_match
    ↓
Render: "{matchPercentFormatted}% Match"
    ↓
Display: "87.3% Match"
```

---

## Critical Design Points

### 1. Single Active Detection
- Only ONE template can be detected at a time
- Service tracks `currentTemplateId`
- When switching nodes, previous detection stops
- Node matching uses: `node.templateId === alignmentService.getCurrentTemplateId()`

**Implication:** Non-active nodes show stale values

### 2. Callback Pattern (Observer)
- `alignmentService.onAlignmentResult` is a public property
- Any component can register by assigning a function
- Called on each detection result
- No guarantee of execution order if multiple listeners

**Implication:** Only one component can listen at a time; setting new callback overwrites previous

### 3. Dual Update Paths
- **Path 1:** alignmentService callback → FactoryPipeline node state
- **Path 2:** calibrationService direct → CameraPanel state

These are independent, no synchronization between them

### 4. No Global State
- React Context/Redux not used
- State scattered across components
- No persistence layer
- On refresh: all match percentages reset to 0

---

## Type Definitions Map

### Data Types by Source

**From Backend/Services:**
- `AlignmentResult` (alignmentService.ts:22)
- `RegionAlignmentResult` (calibrationService.ts:26)
- `CalibrationResult` (calibrationService.ts:18)

**Formatted for UI:**
- `AlignmentData` (alignmentService.ts:54)
- `FactoryNode` (FactoryPipeline.tsx:141)

**Component Props:**
- `CameraPanelProps` (CameraPanel.tsx:22)
- `AlignmentViewProps` (AlignmentView.tsx:18)
- `FactoryPipelineProps` (FactoryPipeline.tsx:177)

---

## Environment Configuration

### Stream URLs
**File:** `src/config/streamUrls.ts`

```typescript
STREAM_URLS = {
  rawMaterials: string
  line1Main: string
  line1Side: string
  line2Main: string
  line2Side: string
  finishedGoods: string
}
```

Each node has a corresponding `streamUrl` from this config.

### API Endpoints
**Backend Base URL:** 
- From env: `VITE_REGION_CALIBRATION_API_URL` or `VITE_API_URL`
- Default: `http://localhost:5001/api`

**Endpoints used:**
- `POST /api/calibration/calibrate` - Create calibration
- `POST /api/calibration/detectAlignment` - Region detection
- `GET /api/calibration/status` - Check status

---

## Update Frequency Analysis

| Component | Update Source | Interval | Active When |
|-----------|---------------|----------|-------------|
| Factory Nodes | alignmentService callback | 2 seconds (configurable) | Always (after templates load) |
| CameraPanel live | calibrationService polling | 1 second | Node selected + calibrated |
| Side panel details | FactoryNode state | Instant | Node selected |
| Efficiency history | FactoryNode update | Every 2 seconds | Continuous |

---

## Memory & Performance Considerations

### Node Efficiency History
- Last 15 values stored per node
- Rendered as sparkline chart
- Array slice operation: `[...history.slice(-14), newValue]`

### Detection Intervals
- Factory pipeline: 2000ms (configurable)
- Camera panel region: 1000ms
- Running intervals persist across navigation

### No Cleanup
- Intervals NOT cleared when components unmount
- Potential memory leak if user navigates away
- Detection continues running globally

---

## Error Handling Strategy

### Alignment Detection Failure
```typescript
if (!result.success) {
  console.warn('Alignment detection failed, keeping previous data visible')
  return  // Node not updated
}
```

### Silent Failures
- Failed detections don't update UI
- No error indicator shown
- Node shows last known value indefinitely

### Recovery
- No automatic retry
- No error state tracking
- User can only see it stopped working by noting no value changes

---

## Testing & Debugging Tips

### Check Active Detection
```javascript
alignmentService.getCurrentTemplateId()  // Current template
alignmentService.isCurrentlyDetecting()  // Is polling active
alignmentService.getCurrentCameraId()    // Current camera
```

### Monitor Callbacks
```javascript
alignmentService.onAlignmentResult = (result) => {
  console.log('Alignment update:', result)
}
```

### Check Node State
```javascript
// In browser DevTools, find FactoryPipeline component
// Inspect nodes state to see current values
```

### Trace Data Flow
1. Check if templates loaded: `console.log('templates:', availableTemplates)`
2. Check if detection started: Look for "Starting continuous detection" in console
3. Check for callback invocations: Monitor `onAlignmentResult`
4. Check node updates: Look for "MATCH FOUND for node" in console

