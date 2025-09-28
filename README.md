# Ford Vision Station Alignment UI

A modern, minimalist React dashboard for vision station alignment operations, designed with Google Docs-inspired styling and factory-optimized accessibility. This operator interface provides real-time visual feedback for precision alignment tasks in manufacturing environments.

## Features

### 🎛️ Operator Dashboard
- **Single-screen layout** optimized for desktop/tablet (ruggedized touchscreen)
- **Real-time alignment status** with color-coded percent match gauge
- **Live vs Preview camera feeds** with smooth toggle transitions
- **Intuitive movement instructions** with arrows and rotation dials
- **Master health monitoring** with traffic light indicators
- **Interactive morph slider** for preview validation

### 🎨 Design Principles
- **Google Docs minimalist style** with clean typography and spacing
- **High contrast colors** for factory environment visibility
- **Large touch targets** (44px minimum) for gloved hands
- **Smooth animations** using Framer Motion
- **Responsive design** for different screen sizes

### 🚀 Technical Stack
- **React 18** with TypeScript
- **Vite** for fast development and building
- **Framer Motion** for smooth animations
- **Lucide React** for consistent icons
- **CSS Custom Properties** for theming

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start development server:**
   ```bash
   npm run dev
   ```

3. **Open in browser:**
   Navigate to `http://localhost:5173` (Vite default port)

## Streaming a phone camera into Assembly Line 1 (Main View)

1. Install an IP camera app on your iPhone that exposes an MJPEG or RTSP stream (e.g., “IP Camera” by Everbest, EpocCam, or any similar app). Keep the phone and this workstation on the same Wi‑Fi network.
2. Launch the app and start broadcasting. Note the stream URL it provides—typically something like `http://<phone-ip>:8080/video` or an RTSP link.
3. In the project root, create a `.env.local` (or edit `.env`) and add:
   ```bash
   VITE_LINE1_MAIN_STREAM_URL=http://<phone-ip>:<port>/<path>
   ```
   Replace the URL with the exact value from the app. Restart `npm run dev` afterward so Vite picks up the new environment variable.
4. Start the backend (e.g., `python backend/start_server.py`). The updated server now bridges Basler hardware **or** any network stream via OpenCV.
5. Open the factory pipeline, select the “Main View” node on Assembly Line 1, and the overlay will request the stream. Keep the phone awake; most apps pause transmission when the device locks or the app moves to the background.

Tip: test the URL in a desktop browser or VLC first to confirm the stream is reachable before pointing the UI at it.

## Project Structure

```
src/
├── components/
│   ├── TopBar.tsx          # System status and match gauge
│   ├── CameraPanel.tsx     # Live/preview camera feeds
│   ├── GuidancePanel.tsx   # Movement instructions
│   ├── HealthPanel.tsx     # Master health indicators
│   └── MorphSlider.tsx     # Preview morph controls
├── App.tsx                 # Main dashboard layout
├── App.css                 # Dashboard styles
├── index.css               # Global styles and variables
└── main.tsx                # React entry point
```

## Key Components

### Alignment Status Gauge
- **Speedometer-style dial** showing percent match
- **Color-coded status**: Green (>90%), Yellow (70-90%), Red (<70%)
- **Smooth animations** with needle rotation and arc progress

### Camera Feeds
- **Side-by-side toggle** between live and preview
- **Ghost outline overlays** showing alignment features
- **Morph animation** when using the preview slider

### Operator Instructions
- **Visual arrows** for translation movements (← → ↑ ↓)
- **Rotation dial** with animated needle
- **Distance values** in mm and degrees
- **Progress bars** showing movement magnitude

### Master Health Check
- **Traffic light indicators** for focus, contrast, and lighting
- **Status descriptions**: Sharp/Soft/Blurry, Good/Weak/Unacceptable, etc.
- **Real-time updates** with smooth transitions

### Preview Morph Slider
- **Interactive slider** (0% → 100% correction)
- **Play/pause animation** for continuous preview
- **Reset functionality** to return to current view
- **Smooth color transitions** from red to green

## Accessibility Features

- **Large touch targets** (44px minimum) for factory gloves
- **High contrast colors** for visibility in bright environments
- **Clear typography** with Google Sans font family
- **Keyboard navigation** support
- **Screen reader friendly** with proper ARIA labels
- **Responsive design** for different screen sizes

## Development

### Available Scripts
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

### Customization
The UI uses CSS custom properties for easy theming. Key variables are defined in `src/index.css`:

```css
:root {
  --primary-blue: #1a73e8;
  --success-green: #137333;
  --warning-yellow: #ea8600;
  --error-red: #d93025;
  /* ... more variables */
}
```

## Factory Environment Considerations

- **Ruggedized touchscreen optimized** for industrial use
- **Minimal cognitive load** with icons and colors over text
- **Error-proofing** with clear status indicators
- **Preview-based trust** showing corrected view builds confidence
- **Large, clear controls** for gloved hand operation

## Current Status

✅ **Completed Features:**
- Responsive dashboard layout with proper flexbox constraints
- Animated percent match gauge with color-coded status
- Camera feed panel with live/preview toggle
- Movement guidance with visual arrows and rotation dials
- Master health monitoring with traffic light indicators
- Interactive morph slider for preview validation
- Google Docs-inspired minimalist styling
- Factory-optimized accessibility features

🔧 **Recent Fixes:**
- Fixed layout overlap issues between panels
- Improved gauge text visibility and positioning
- Enhanced camera feed display with proper image containment
- Added proper z-indexing and background styling for better visibility

## Troubleshooting

### Common Issues
1. **Gauge text not visible**: Ensure proper CSS positioning and z-index values
2. **Panel overlap**: Check flexbox constraints in App.css
3. **Image not displaying**: Verify CSS overflow and positioning properties

### Development Tips
- Use browser dev tools to inspect element positioning
- Check console for any import errors
- Ensure all CSS files are properly linked

## License

Built for Ford Hackathon - Vision Station Alignment System
