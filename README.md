# Neodhan Video KYC System

A comprehensive real-time Video KYC system with AI-powered face analysis and verification.

## Architecture

- **Frontend**: React with TypeScript, WebRTC for real-time video
- **AI Backend**: Python with OpenCV, MediaPipe, and TensorFlow
- **Backend**: Go with WebSocket support for real-time communication
- **Video Streaming**: WebRTC for low-latency video transmission

## Features

- Real-time video capture and streaming
- AI-powered face detection and analysis
- Head pose estimation (left/right movement)
- Object detection (glasses, hats, masks removal)
- Liveness detection
- Real-time feedback and guidance
- Secure video processing

## Project Structure

```
video-kyc/
├── frontend/          # React frontend application
├── ai-backend/        # Python AI processing backend
├── backend/           # Go backend server
├── shared/            # Shared utilities and types
└── docker/            # Docker configuration files
```

## Quick Start

### Prerequisites
- Node.js 18+
- Python 3.9+
- Go 1.21+
- Docker (optional)

### Frontend Setup
```bash
cd frontend
npm install
npm start
```

### AI Backend Setup
```bash
cd ai-backend
pip install -r requirements.txt
python main.py
```

### Go Backend Setup
```bash
cd backend
go mod tidy
go run main.go
```

## API Endpoints

- `POST /api/kyc/start` - Start KYC session
- `POST /api/kyc/verify` - Verify captured video
- `GET /api/kyc/status/:sessionId` - Get KYC status
- `WS /ws/kyc/:sessionId` - WebSocket for real-time communication

## AI Models Used

- MediaPipe Face Detection
- OpenCV for image processing
- Custom head pose estimation
- Object detection for accessories

## Security Features

- End-to-end encryption for video streams
- Secure session management
- Data privacy compliance
- Audit logging

## License

MIT License
