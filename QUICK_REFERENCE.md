# Quick Reference: Match Percentage Display System

## What It Does
The factory pipeline displays match percentages (0-100%) from real-time video alignment analysis in SVG nodes on the canvas.

## Key Components

### Files You Need to Know
1. **FactoryPipeline.tsx** - Renders nodes, manages pipeline state
2. **alignmentService.ts** - Runs video analysis polling
3. **calibrationService.ts** - Performs actual alignment detection
4. **CameraPanel.tsx** - Shows live feed details when node selected

### Critical Line Numbers
```
FactoryPipeline.tsx:
  - 162-169: Node definitions (6 camera stations)
  - 222-271: Callback setup (receives alignment results)
  - 235-263: Node value update (writes match % to UI)
  - 274-309: Start detection (begins polling)
  - 397-419: Switch cameras (stops/starts detection for selected node)
  - 558-573: Render nodes (displays "X % match")
  - 566: <div className="node-value">{node.value} {node.unit}</div>

alignmentService.ts:
  - 246-275: startContinuousDetection() - polling loop
  - 268-269: this.onAlignmentResult(result) - callback invocation
  - 287-334: convertToUIFormat() - transforms backend data

calibrationService.ts:
  - 26-72: RegionAlignmentResult interface - has percent_match field
```

## How It Works (TL;DR)

```
1. App starts → Load templates
2. Start polling: alignmentService.startContinuousDetection("RAW-MAT", 2000ms)
3. Every 2 seconds:
   a. Get video frame from camera
   b. Send to backend with template ID
   c. Backend returns: { percent_match: 87.3, ... }
4. Callback fires: alignmentService.onAlignmentResult(result)
5. FactoryPipeline checks: Does this result match the node's template?
6. If YES: Update node.value = Math.round(87.3) = 87
7. React re-renders: Shows "87 % match"
```

## Current Limitations

| Limitation | Impact | Workaround |
|-----------|--------|-----------|
| Only 1 camera detects at a time | Other nodes freeze | Click nodes to see live data |
| Data lost on refresh | No history | Add persistent storage |
| Starts at "0 % match" | Confusing initial state | Pre-load with last known values |
| No error indication | Silent failures possible | Watch browser console |
| Single callback | Only 1 listener | Use event emitter pattern |

## Finding Match Percentage

### In Node State
```typescript
// In FactoryPipeline component
node.value                // Displayed value (87)
node.efficiency          // Decimal value (87.3)
node.efficiencyHistory   // Last 15 values [0, 0, ..., 87.3]
node.alignmentData?.percentMatch  // Full data object
```

### In Alignment Result
```typescript
// From alignmentService callback
result.percent_match                    // Raw value (87.3)
alignmentService.convertToUIFormat(result).percentMatch  // UI format
```

### In Live Camera Feed
```typescript
// In CameraPanel component
regionAlignmentData.percent_match      // Live region detection (87.3)
matchPercent                           // Derived display value
```

## Making Changes

### To Update Display Format
Edit: `FactoryPipeline.tsx` line 566
```jsx
// Current
<div className="node-value">{node.value} {node.unit}</div>

// To show decimal places
<div className="node-value">{node.efficiency.toFixed(1)}%</div>
```

### To Change Polling Interval
Edit: `FactoryPipeline.tsx` line 286
```typescript
// Current: 2000ms (2 seconds)
await alignmentService.startContinuousDetection(cameraStation.templateId!, 'template', 2000)

// Change to 1 second
await alignmentService.startContinuousDetection(cameraStation.templateId!, 'template', 1000)
```

### To Persist Values
Edit: `FactoryPipeline.tsx` in `handleAlignmentResult`
```typescript
// Add after updating node
localStorage.setItem(`node_${node.id}`, JSON.stringify(updatedNode))

// Add at startup
const loadedNode = localStorage.getItem(`node_${node.id}`)
if (loadedNode) { /* restore */ }
```

### To Show All Nodes Simultaneously
Modify: `alignmentService.ts` and `FactoryPipeline.tsx`
- Instead of one detection, start N parallel detections
- Use `Map<templateId, callback>` for multiple listeners
- Requires callback pattern redesign

## Debugging Checklist

- [ ] Are templates loading? `console.log(availableTemplates)`
- [ ] Is detection running? Search console for "Starting continuous"
- [ ] Is callback firing? Add `console.log` in `handleAlignmentResult`
- [ ] Do values update? Watch node.value in React DevTools
- [ ] Is backend responding? Check Network tab in DevTools
- [ ] Multiple listeners? Only last `onAlignmentResult = ...` survives

## CSS Classes

```css
.node-value        /* Font size 14px, weight 700 */
.factory-node      /* White bg, blue border, rounded */
.factory-node.error  /* Red border, light red bg, shake animation */
.factory-node.camera-station  /* Blue border emphasis */
```

## Type Chain

```
Backend Response
     ↓ (calibrationService)
RegionAlignmentResult { percent_match: 87.3 }
     ↓ (alignmentService.detectAlignment)
AlignmentResult { percent_match: 87.3 }
     ↓ (alignmentService.onAlignmentResult)
FactoryPipeline.handleAlignmentResult
     ↓
FactoryNode { value: 87, efficiency: 87.3 }
     ↓
JSX: "{node.value} {node.unit}"
     ↓
DOM: "87 % match"
```

## Common Issues & Fixes

### Issue: Nodes Show "0 % match" Forever
**Cause:** Templates not loading or detection not starting
**Fix:** Check browser console for errors, verify backend is running

### Issue: Only First Node Shows Real Values
**Cause:** Detection only runs for one template at a time
**Fix:** Click different nodes to see their latest values

### Issue: Values Jump Around Erratically
**Cause:** Detection rate too fast, backend struggling
**Fix:** Increase interval in startContinuousDetection (e.g., 3000 instead of 2000)

### Issue: Clicking Node Doesn't Show Overlay
**Cause:** Node type is not 'camera-station'
**Fix:** Verify node.type === 'camera-station' in definition

### Issue: Camera Feed Doesn't Load in Overlay
**Cause:** streamUrl missing or incorrect, or camera not responding
**Fix:** Check STREAM_URLS config, verify stream is online

## Testing Values

To simulate different match percentages without real video:

1. Open browser DevTools
2. Find FactoryPipeline component
3. Manually trigger callback:
```javascript
// In console
alignmentService.onAlignmentResult({
  success: true,
  percent_match: 92.5,
  instructions: { moveRight: 0, moveUp: 0, rotateCCW: 0, moveCloser: 0 },
  timestamp: new Date().toISOString(),
  // ... other required fields
})
```

## Performance Notes

- Node history keeps 15 values (memory efficient)
- Rendering 6 nodes is very fast
- Main cost is backend API call every 2 seconds
- No issues with typical use (~40 requests/minute)

