# Factory Pipeline Match Percentage Display - Data Flow Analysis

## Overview
This document traces how match percentages from live video feed alignment results flow through the application and are displayed in the factory pipeline nodes.

---

## 1. PIPELINE NODE DISPLAY COMPONENTS

### Factory Pipeline Component
**File:** `/Users/andyliu/ford-vision-alignment/src/components/FactoryPipeline.tsx`

#### Node Definition (Lines 141-169)
The pipeline nodes are defined with the `FactoryNode` interface:

```typescript
interface FactoryNode {
  id: string
  x: number
  y: number
  name: string
  lineLabel: string
  type: 'input' | 'process' | 'output' | 'camera-station'
  status: 'active' | 'processing' | 'idle' | 'error'
  value: number              // Currently displaying 0 (this is the match percentage)
  unit: string              // "% match"
  icon: React.ReactNode
  color: string
  efficiency: number        // Also tracks match percentage
  temp: number
  efficiencyHistory: number[]  // Historical match data
  tempHistory: number[]
  cameraId?: string
  streamUrl?: string
  alignmentData?: AlignmentData
  templateId?: string
}
```

#### Initial Nodes (Lines 162-169)
Six camera stations are defined:

1. **Raw Materials** (Material Intake) - `RAW-MAT` template
2. **Main View** (Assembly Line 1) - `LINE1-MAIN` template
3. **Side View** (Assembly Line 1) - `LINE1-SIDE` template
4. **Main View** (Assembly Line 2) - `LINE2-MAIN` template
5. **Side View** (Assembly Line 2) - `LINE2-SIDE` template
6. **Finished Goods** (Outbound QA) - `FINISHED` template

All start with `value: 0` and `unit: '% match'`

#### Node Display (Lines 558-573)
```jsx
<div className="factory-node">
  <div className="node-content">
    <div className="node-name">{node.name}</div>
    <div className="node-value">{node.value} {node.unit}</div>  // Renders "0 % match"
    <div className="node-status">{node.lineLabel}</div>
  </div>
</div>
```

---

## 2. LIVE VIDEO FEED ALIGNMENT DATA SOURCE

### Alignment Service
**File:** `/Users/andyliu/ford-vision-alignment/src/services/alignmentService.ts`

#### AlignmentResult Interface (Lines 22-39)
Represents raw alignment detection from backend:
```typescript
interface AlignmentResult {
  success: boolean
  percent_match: number           // The match percentage (0-100)
  confidence: number
  method_used: string
  position_offset: [number, number]
  rotation_offset: number
  scale_factor: number
  instructions: Record<string, number>
  keypoints_matched: number
  processing_time: number
  timestamp: string
  error?: string
  lighting_offset?: RegionAlignmentResult['lighting_offset']
  raw_region_result?: RegionAlignmentResult
}
```

#### AlignmentData Interface (Lines 54-66)
UI-formatted version:
```typescript
interface AlignmentData {
  percentMatch: number          // Match percentage for display
  masterId: string
  timestamp: string
  instructions: AlignmentInstructions
  regionStatus?: string
  qualityMetrics?: { ... }
}
```

#### Continuous Detection (Lines 246-275)
```typescript
async startContinuousDetection(
  templateId: string,
  method: string = 'region_calibration',
  intervalMs: number = 1000,
  cameraId: string = 'default'
): Promise<boolean> {
  this.currentTemplateId = templateId
  this.currentMethod = method
  this.currentCameraId = cameraId
  this.isDetecting = true
  
  const detectOnce = async () => {
    const result = await this.detectAlignment(...)
    if (this.onAlignmentResult) {
      this.onAlignmentResult(result)  // CALLBACK TRIGGER
    }
  }
  
  await detectOnce()
  this.detectionInterval = window.setInterval(detectOnce, intervalMs)
}
```

#### Convert to UI Format (Lines 287-334)
```typescript
convertToUIFormat(result: AlignmentResult): AlignmentData {
  return {
    percentMatch: result.percent_match,  // Extracts match percentage
    masterId: this.currentTemplateId || 'Region Calibration',
    timestamp,
    instructions: { ... },
    regionStatus,
    qualityMetrics
  }
}
```

#### Callback System (Line 77)
```typescript
public onAlignmentResult: AlignmentCallback | null = null
```
This callback is invoked whenever alignment detection completes.

---

## 3. DATA FLOW: FROM VIDEO TO PIPELINE NODES

### Step 1: Set Up Callback (FactoryPipeline.tsx, Lines 222-271)

```typescript
useEffect(() => {
  const handleAlignmentResult = (result: any) => {
    if (!result.success) {
      console.warn('Alignment detection failed')
      return
    }

    setNodes(currentNodes => {
      return currentNodes.map(node => {
        // CRITICAL: Match only if node's templateId === current template being detected
        if (node.templateId === alignmentService.getCurrentTemplateId()) {
          
          const alignmentData = alignmentService.convertToUIFormat(result)
          const newValue = Math.round(alignmentData.percentMatch)  // Convert to integer
          const newEfficiency = alignmentData.percentMatch        // Keep decimal for history
          
          return {
            ...node,
            value: newValue,                              // UPDATE: "0 % match" becomes "85 % match"
            efficiency: newEfficiency,
            alignmentData: alignmentData,
            efficiencyHistory: [...history.slice(-14), newEfficiency],
            status: newEfficiency >= 90 ? 'active' : 
                    newEfficiency >= 70 ? 'processing' : 'error'
          }
        }
        return node
      })
    })
  }

  alignmentService.onAlignmentResult = handleAlignmentResult  // REGISTER CALLBACK
  
  return () => {
    alignmentService.onAlignmentResult = null
  }
}, [])
```

### Step 2: Start Continuous Detection (Lines 274-309)

```typescript
useEffect(() => {
  if (availableTemplates.length > 0) {
    const cameraStation = nodes.find(node => 
      node.type === 'camera-station' && 
      node.templateId && 
      availableTemplates.includes(node.templateId)
    )
    
    if (cameraStation) {
      await alignmentService.startContinuousDetection(
        cameraStation.templateId!,    // Which template to detect for
        'template',
        2000                          // 2-second intervals
      )
    }
  }
}, [availableTemplates, nodes])
```

### Step 3: Node Selection & Detection Switch (Lines 397-419)

```typescript
const switchToCameraStation = useCallback(async (nodeId: string) => {
  const node = nodes.find(n => n.id === nodeId)
  if (node?.type === 'camera-station' && node.templateId) {
    alignmentService.stopContinuousDetection()
    
    try {
      // Start detection for THIS node's template
      await alignmentService.startContinuousDetection(
        node.templateId,
        'region_calibration',
        2000,
        node.cameraId || 'default'
      )
    } catch (error) {
      console.error(`Failed for ${node.id}:`, error)
    }
  }
}, [availableTemplates, nodes])
```

---

## 4. STATE MANAGEMENT

### Node State
- **Location:** `FactoryPipeline` component state
- **Updated via:** `setNodes()` React state setter
- **Trigger:** `alignmentService.onAlignmentResult` callback
- **Storage:** Component-local state only

### Alignment Service State
- **Current Template ID:** `alignmentService.currentTemplateId`
- **Current Method:** `alignmentService.currentMethod`
- **Current Camera ID:** `alignmentService.currentCameraId`
- **Detection Status:** `alignmentService.isDetecting`
- **Callback:** `alignmentService.onAlignmentResult`

### Data Persistence
**CRITICAL ISSUE:** Match percentages are:
- Stored ONLY in the FactoryPipeline component's local state
- NOT persisted to any global state management
- NOT stored in localStorage or a database
- Lost when component unmounts or page refreshes

---

## 5. LIVE VIEW ALIGNMENT DISPLAY (CameraPanel)

### CameraPanel Component
**File:** `/Users/andyliu/ford-vision-alignment/src/components/CameraPanel.tsx`

#### State Management (Lines 69, 125-126)
```typescript
const [regionAlignmentData, setRegionAlignmentData] = useState<RegionAlignmentResult | null>(null)

const instructionSource = regionAlignmentData?.instructions ?? instructions
const matchPercent = regionAlignmentData?.percent_match ?? percentMatch
```

#### Region Alignment Detection (Lines 560-590)
```typescript
useEffect(() => {
  if (isCalibrated && templateId && !calibrationMode) {
    const runDetection = async () => {
      const frameBase64 = baslerCameraService.getLatestLiveFrame(cameraId)
      
      const result = await calibrationService.detectAlignment(
        templateId,
        cameraId,
        frameBase64
      )
      setRegionAlignmentData(result)  // Updates match percentage display
    }
    
    runDetection()
    intervalId = window.setInterval(runDetection, 1000)  // Every second
  }
}, [isCalibrated, templateId, cameraId])
```

#### Match Percentage Display (Lines 763-765)
```jsx
<div className="match-indicator" style={{ backgroundColor: getMatchColor(matchPercent) }}>
  {matchPercentFormatted ? `${matchPercentFormatted}% Match` : 'N/A'}
</div>
```

---

## 6. CURRENT ARCHITECTURE SUMMARY

### Data Flow Diagram
```
BACKEND (Video Analysis)
    ↓
alignmentService.detectAlignment()
    ↓
AlignmentResult { percent_match: 85 }
    ↓
alignmentService.onAlignmentResult callback
    ↓
FactoryPipeline.handleAlignmentResult()
    ↓
setNodes() → Update node.value & node.efficiency
    ↓
FactoryPipeline Node Display: "{node.value} % match"
    ↓
RENDERED: "85 % match"
```

### Dual Display Systems
1. **Factory Pipeline Nodes**
   - Show historical match percentages
   - Updated by alignment service callback
   - Component-local state only
   - One node at a time (switched by detection)

2. **Camera Panel Live View**
   - Shows real-time match percentage
   - Updated from regionAlignmentData state
   - Updates every 1 second when calibrated
   - Displayed in overlay when node is selected

---

## 7. ISSUES & LIMITATIONS

### Issue 1: Single Active Detection
- Only ONE template can be detected at a time
- When you click a node, detection switches to that template
- Other nodes' values freeze at their last known value
- **Impact:** You can't see real-time updates for multiple lines

### Issue 2: No Persistent Storage
- Match percentages are lost on page refresh
- No history database
- No audit trail of alignment scores
- **Impact:** Can't see historical trends across sessions

### Issue 3: Initial Zero Values
- All nodes start with value: 0
- User sees "0 % match" until detection runs and first result arrives
- Takes 2-4 seconds for first update
- **Impact:** Confusing initial state

### Issue 4: Detection Starting Logic
- Detection starts only when templates are loaded
- Waits for `availableTemplates.length > 0`
- First camera station found is used if available
- **Impact:** May not start for expected template if multiple exist

### Issue 5: No Error Recovery
- If alignment detection fails, node shows last known value
- No indication that detection is failing
- Silent failures possible
- **Impact:** Users don't know if system is working

---

## 8. KEY CODE LOCATIONS

| Purpose | File | Lines |
|---------|------|-------|
| Node definition & state | FactoryPipeline.tsx | 141-169 |
| Node display rendering | FactoryPipeline.tsx | 558-573 |
| Alignment callback setup | FactoryPipeline.tsx | 222-271 |
| Detection startup | FactoryPipeline.tsx | 274-309 |
| Detection switching | FactoryPipeline.tsx | 397-419 |
| Node value update | FactoryPipeline.tsx | 235-263 |
| Alignment service | alignmentService.ts | 246-275 |
| Convert to UI format | alignmentService.ts | 287-334 |
| Region detection | CameraPanel.tsx | 560-590 |
| Live display | CameraPanel.tsx | 763-765 |

---

## 9. MATCH PERCENTAGE FLOW EXAMPLE

When user clicks "Side View" (Assembly Line 1):

1. **handleNodeClick()** called with `nodeId: 'quality-check'`
2. **switchToCameraStation('quality-check')** called
3. **alignmentService.stopContinuousDetection()** stops previous detection
4. **alignmentService.startContinuousDetection('LINE1-SIDE', ...)** starts new detection
5. Every 2 seconds:
   - Backend analyzes live frame against LINE1-SIDE template
   - Returns `AlignmentResult { percent_match: 87.3, ... }`
6. **alignmentService.onAlignmentResult(result)** callback fires
7. **handleAlignmentResult()** checks `result.templateId === 'LINE1-SIDE'`
8. **Finds matching node** with `templateId: 'LINE1-SIDE'`
9. **Updates node:**
   ```
   value: 87
   efficiency: 87.3
   alignmentData: { percentMatch: 87.3, ... }
   status: 'processing' (87.3 is between 70-90)
   ```
10. **Re-renders:** `<div className="node-value">87 % match</div>`
11. If node is selected, **AlignmentView overlay** also shows live feed with `matchPercent={87}`

