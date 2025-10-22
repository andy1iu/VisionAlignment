# Factory Pipeline Alignment Data Flow - Analysis Index

Complete analysis of how match percentages are displayed in the factory pipeline nodes and connected to live video feed alignment data.

**Analysis Date:** October 22, 2025  
**Branch:** algorithm  
**Status:** Complete

---

## Documents in This Analysis

### 1. ANALYSIS_SUMMARY.txt (12 KB) - START HERE
**Best for:** Quick overview, executive summary, key findings
- Executive summary with key finding
- Component breakdown tree
- Data flow summary (initialization → node click → result)
- State storage locations
- Critical limitations (5 main issues)
- Update frequencies table
- Key decision points in code
- Testing checklist
- Recommendations

**Read this first** if you want a 5-minute understanding.

### 2. ALIGNMENT_DATA_FLOW_ANALYSIS.md (12 KB) - DETAILED DIVE
**Best for:** Understanding the complete architecture and implementation
- 1. Pipeline node display components (FactoryNode interface, 6 cameras)
- 2. Live video feed alignment data source (AlignmentResult interface)
- 3. Data flow from video to pipeline nodes (3 key steps)
- 4. State management (node state, alignment service state, persistence)
- 5. Live view alignment display (CameraPanel)
- 6. Current architecture summary (data flow diagram)
- 7. Issues & limitations (5 detailed issues)
- 8. Key code locations table (10 entries with line numbers)
- 9. Match percentage flow example (step-by-step walkthrough)

**Read this** for comprehensive understanding with code examples.

### 3. ALIGNMENT_ARCHITECTURE.md (11 KB) - SYSTEMS DESIGN
**Best for:** Understanding how components interact and system design
- Architecture overview (component hierarchy tree)
- Service layer (AlignmentService, CalibrationService, BaslerCameraService)
- State management architecture (3 state domains)
- Data flow sequences (4 detailed sequences with ASCII art)
- Critical design points (4 key architectural decisions)
- Type definitions map
- Environment configuration
- Update frequency analysis table
- Memory & performance considerations
- Error handling strategy
- Testing & debugging tips

**Read this** for system-level understanding and integration points.

### 4. QUICK_REFERENCE.md (6.5 KB) - CHEAT SHEET
**Best for:** Quick lookups, common problems, code snippets
- TL;DR of how it works
- Key files and critical line numbers
- Current limitations table with workarounds
- Finding match percentage (3 locations)
- Making changes (display format, polling interval, persistence, parallel detection)
- Debugging checklist
- CSS classes
- Type chain diagram
- Common issues & fixes (5 detailed issues)
- Testing code snippets
- Performance notes

**Read this** when you need to find something specific or fix a problem.

---

## Key Findings Summary

### The Main Architecture Pattern
```
VIDEO FRAME → alignmentService polling (every 2 seconds)
           → calibrationService backend call
           → AlignmentResult { percent_match: 87.3 }
           → onAlignmentResult callback
           → FactoryPipeline.handleAlignmentResult
           → Template matching check
           → node.value = Math.round(87.3)
           → React re-render
           → Display: "87 % match"
```

### Critical Limitation: Single Active Detection
- Only ONE camera can be analyzed at a time
- When user clicks a node, detection switches to that node's template
- Other nodes freeze at their last known value
- This is by architectural design, not a bug

### No Persistent Storage
- All match percentages stored in React component state only
- Lost on page refresh
- No database or localStorage
- No audit trail of alignment scores

### Two Independent Display Systems
1. **Factory Pipeline Nodes** - Show last known value per node (updates every 2 seconds)
2. **Camera Panel Live View** - Shows real-time detection for selected node (updates every 1 second)

---

## Component Map

```
App
└── MainDashboard
    └── FactoryPipeline (FactoryPipeline.tsx)
        ├── SVG Canvas
        │   ├── FactoryNode: Raw Materials (RAW-MAT)
        │   ├── FactoryNode: Main View - Line 1 (LINE1-MAIN)
        │   ├── FactoryNode: Side View - Line 1 (LINE1-SIDE)
        │   ├── FactoryNode: Main View - Line 2 (LINE2-MAIN)
        │   ├── FactoryNode: Side View - Line 2 (LINE2-SIDE)
        │   └── FactoryNode: Finished Goods (FINISHED)
        ├── Side Panel (shows selected node details)
        └── AlignmentView Overlay (when node selected)
            └── CameraPanel (live feed + match display)

Services (Singletons):
├── alignmentService (manages continuous detection polling)
├── calibrationService (performs actual alignment detection)
└── baslerCameraService (manages camera connections)
```

---

## Critical Code Locations

| Task | File | Line | Code |
|------|------|------|------|
| Display match % | FactoryPipeline.tsx | 566 | `{node.value} {node.unit}` |
| Node definitions | FactoryPipeline.tsx | 162-169 | 6 camera stations initialized |
| Set up callback | FactoryPipeline.tsx | 222-271 | `alignmentService.onAlignmentResult = ...` |
| Update node value | FactoryPipeline.tsx | 235-263 | `value: Math.round(alignmentData.percentMatch)` |
| Start detection | FactoryPipeline.tsx | 274-309 | `startContinuousDetection(template, 2000)` |
| Switch cameras | FactoryPipeline.tsx | 397-419 | `switchToCameraStation(nodeId)` |
| Invoke callback | alignmentService.ts | 268-269 | `this.onAlignmentResult(result)` |
| Polling loop | alignmentService.ts | 246-275 | `startContinuousDetection()` |
| Convert format | alignmentService.ts | 287-334 | `convertToUIFormat()` |
| Live detection | CameraPanel.tsx | 560-590 | `calibrationService.detectAlignment()` |

---

## State Storage Locations

### FactoryPipeline Component State
- `nodes: FactoryNode[]` - 6 nodes with { value, efficiency, alignmentData, status }
- `selectedNodeId: string | null` - Currently selected node
- `showAlignmentView: boolean` - Overlay visibility
- `availableTemplates: string[]` - List from backend

### CameraPanel Component State
- `regionAlignmentData: RegionAlignmentResult | null` - Current detection
- `isCalibrated: boolean` - Region calibration status
- `calibrationPoints: CalibrationPoint[]` - Calibration reference points
- `gameMode: boolean` - Game mode toggle

### AlignmentService (Singleton)
- `currentTemplateId: string | null` - What's being detected
- `currentCameraId: string` - Which camera
- `isDetecting: boolean` - Polling active?
- `detectionInterval: number | null` - setInterval handle
- `onAlignmentResult: AlignmentCallback | null` - Callback function

### No Persistence
- Data NOT in localStorage
- Data NOT in database
- Data NOT in Redux/Context
- All lost on page refresh

---

## Update Frequencies

| Component | Source | Interval | Condition |
|-----------|--------|----------|-----------|
| Factory Nodes | alignmentService callback | 2 seconds | After templates load |
| CameraPanel | calibrationService polling | 1 second | Node selected + calibrated |
| Side Panel | React state update | Instant | Node selected |
| Efficiency History | Node update | 2 seconds | Continuous |

---

## Data Types

### Backend Response
```typescript
RegionAlignmentResult {
  success: boolean
  percent_match: number           // The key value
  confidence: number
  position_offset: { x, y }
  rotation_offset: number
  scale_factor: number
  instructions: { moveRight, moveUp, rotateCCW, moveCloser }
  lighting_offset: { brightness, contrast, ... }
}
```

### Service-Layer
```typescript
AlignmentResult {
  success: boolean
  percent_match: number           // Preserved from backend
  instructions: Record<string, number>
  timestamp: string
  // ... other fields
}
```

### UI-Formatted
```typescript
AlignmentData {
  percentMatch: number            // percent_match from backend
  masterId: string               // templateId
  timestamp: string              // Formatted time
  instructions: { moveRight, moveUp, rotateCCW, moveCloser }
}
```

### Display in Node
```typescript
FactoryNode {
  value: number                  // Math.round(percentMatch)
  efficiency: number             // percentMatch (decimal)
  efficiencyHistory: number[]    // Last 15 values
  alignmentData?: AlignmentData // Full result
  status: 'active' | 'processing' | 'error'
}
```

---

## Common Modifications

### Change Update Interval
**File:** FactoryPipeline.tsx, line 286
```typescript
// From: 2000 (2 seconds)
await alignmentService.startContinuousDetection(cameraStation.templateId!, 'template', 2000)

// To: 1000 (1 second)
await alignmentService.startContinuousDetection(cameraStation.templateId!, 'template', 1000)
```

### Show Decimal Places
**File:** FactoryPipeline.tsx, line 566
```jsx
// From: {node.value} {node.unit}
// To:
{node.efficiency.toFixed(1)}%
```

### Add Persistence
**File:** FactoryPipeline.tsx, handleAlignmentResult
```typescript
localStorage.setItem(`node_${node.id}`, JSON.stringify(updatedNode))
// And restore on mount:
const savedNode = localStorage.getItem(`node_${node.id}`)
```

### Enable Parallel Detection
Modify alignmentService.ts to track multiple detections with Map<templateId, detection>

---

## Troubleshooting Guide

### Nodes Show "0 % match" Forever
1. Check browser console for errors
2. Verify backend is running (`http://localhost:5001`)
3. Check if templates loaded: `console.log(availableTemplates)`
4. Look for "Starting continuous detection" in console

### Only One Node Shows Real Values
This is by design - single detection architecture. Click different nodes to see their latest values.

### Values Jump Around Erratically
Reduce detection frequency (increase interval from 2000 to 3000ms) if backend is struggling.

### Clicking Node Doesn't Show Overlay
Verify node.type is 'camera-station' in node definition.

### Camera Feed Doesn't Load
Check STREAM_URLS config and verify video stream is online.

---

## Testing Methods

### Check Detection Status
```javascript
alignmentService.getCurrentTemplateId()    // e.g., "LINE1-MAIN"
alignmentService.isCurrentlyDetecting()    // true/false
alignmentService.getCurrentCameraId()      // which camera
```

### Monitor Callback
```javascript
alignmentService.onAlignmentResult = (result) => {
  console.log('Alignment update:', result.percent_match)
}
```

### Manually Test
```javascript
alignmentService.onAlignmentResult({
  success: true,
  percent_match: 92.5,
  instructions: { moveRight: 0, moveUp: 0, rotateCCW: 0, moveCloser: 0 },
  timestamp: new Date().toISOString(),
})
```

---

## Recommended Reading Order

**For Understanding the System:**
1. ANALYSIS_SUMMARY.txt (5 min) - Get the big picture
2. QUICK_REFERENCE.md (5 min) - Learn key terms and line numbers
3. ALIGNMENT_DATA_FLOW_ANALYSIS.md (15 min) - Understand detailed flow
4. ALIGNMENT_ARCHITECTURE.md (15 min) - Learn system design

**For Making Changes:**
1. QUICK_REFERENCE.md - Find what you need to modify
2. ALIGNMENT_DATA_FLOW_ANALYSIS.md - Understand implications
3. Source code - Make your changes

**For Debugging:**
1. QUICK_REFERENCE.md - Check troubleshooting section
2. ANALYSIS_SUMMARY.txt - Review key decision points
3. Browser DevTools - Inspect state and console

---

## Related Files in Repository

- **Config:** `/src/config/streamUrls.ts` - Stream URLs for each camera
- **Services:** `/src/services/alignmentService.ts` - Polling logic
- **Services:** `/src/services/calibrationService.ts` - Detection backend
- **Components:** `/src/components/FactoryPipeline.tsx` - Main pipeline UI
- **Components:** `/src/components/CameraPanel.tsx` - Live feed display
- **Styles:** `/src/components/FactoryPipeline.css` - Node styling

---

## Key Takeaways

1. **Single Detection Design:** Only one template is detected at a time by architectural choice
2. **Callback Pattern:** `alignmentService.onAlignmentResult` is the main integration point
3. **No Persistence:** Data is lost on refresh - all values in component state
4. **Template Matching:** Node.templateId must match alignmentService.currentTemplateId to update
5. **Dual Displays:** Pipeline nodes (2s updates) and live panel (1s updates) are independent
6. **Silent Failures:** Failed detections don't update UI - hard to debug

---

**Generated:** October 22, 2025  
**For questions:** See relevant document or examine source code with line numbers provided
