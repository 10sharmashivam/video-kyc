#!/usr/bin/env python3
"""
Video KYC AI Backend
Real-time face analysis and verification using OpenCV and MediaPipe
"""

import asyncio
import base64
import json
import logging
import time
from typing import Dict, List, Optional
import cv2
import numpy as np
import mediapipe as mp
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize MediaPipe
mp_face_detection = mp.solutions.face_detection
mp_face_mesh = mp.solutions.face_mesh
mp_drawing = mp.solutions.drawing_utils

class VideoFrame(BaseModel):
    frame: str  # base64 encoded image
    timestamp: int
    session_id: str

class FaceAnalysisResult(BaseModel):
    face_detected: bool
    face_centered: bool
    head_pose_detected: bool
    accessories_removed: bool
    liveness_detected: bool
    confidence: float
    timestamp: int
    face_box: Optional[Dict[str, float]] = None
    head_pose: Optional[Dict[str, float]] = None
    accessories: Optional[Dict[str, bool]] = None

class VideoKYCAI:
    def __init__(self):
        self.face_detection = mp_face_detection.FaceDetection(
            model_selection=1, min_detection_confidence=0.5
        )
        self.face_mesh = mp_face_mesh.FaceMesh(
            static_image_mode=False,
            max_num_faces=1,
            refine_landmarks=True,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5
        )
        
        # Session storage
        self.sessions: Dict[str, Dict] = {}
        
        # Head pose tracking
        self.head_pose_history: Dict[str, List] = {}
        
        # Accessory detection model (simplified)
        self.accessory_detector = self._load_accessory_detector()
    
    def _load_accessory_detector(self):
        """Load pre-trained accessory detection model"""
        # In a real implementation, you would load a trained model
        # For now, we'll use a simplified approach
        return None
    
    def _base64_to_image(self, base64_string: str) -> np.ndarray:
        """Convert base64 string to OpenCV image"""
        try:
            # Remove data URL prefix if present
            if base64_string.startswith('data:image'):
                base64_string = base64_string.split(',')[1]
            
            # Decode base64
            image_data = base64.b64decode(base64_string)
            nparr = np.frombuffer(image_data, np.uint8)
            image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if image is None:
                raise ValueError("Failed to decode image")
            
            return image
        except Exception as e:
            logger.error(f"Error decoding base64 image: {e}")
            raise
    
    def _detect_face(self, image: np.ndarray) -> Optional[Dict]:
        """Detect face in the image using MediaPipe"""
        try:
            # Convert BGR to RGB
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            
            # Detect faces
            results = self.face_detection.process(rgb_image)
            
            if results.detections:
                detection = results.detections[0]  # Get first face
                
                # Get bounding box
                bbox = detection.location_data.relative_bounding_box
                h, w, _ = image.shape
                
                x = int(bbox.xmin * w)
                y = int(bbox.ymin * h)
                width = int(bbox.width * w)
                height = int(bbox.height * h)
                
                # Calculate confidence
                confidence = detection.score[0]
                
                return {
                    'bbox': (x, y, width, height),
                    'confidence': confidence,
                    'landmarks': detection.location_data.relative_keypoints
                }
            
            return None
        except Exception as e:
            logger.error(f"Error in face detection: {e}")
            return None
    
    def _analyze_head_pose(self, image: np.ndarray, face_bbox: tuple) -> Optional[Dict]:
        """Analyze head pose using MediaPipe Face Mesh"""
        try:
            x, y, w, h = face_bbox
            
            # Extract face region
            face_region = image[y:y+h, x:x+w]
            if face_region.size == 0:
                return None
            
            # Convert to RGB
            rgb_face = cv2.cvtColor(face_region, cv2.COLOR_BGR2RGB)
            
            # Get face mesh
            results = self.face_mesh.process(rgb_face)
            
            if results.multi_face_landmarks:
                landmarks = results.multi_face_landmarks[0]
                
                # Calculate head pose from landmarks
                # This is a simplified calculation - in production you'd use more sophisticated methods
                nose_tip = landmarks.landmark[1]  # Nose tip
                left_eye = landmarks.landmark[33]  # Left eye
                right_eye = landmarks.landmark[263]  # Right eye
                
                # Calculate yaw (left-right rotation)
                eye_center_x = (left_eye.x + right_eye.x) / 2
                yaw = (nose_tip.x - eye_center_x) * 180  # Approximate yaw
                
                # Calculate pitch (up-down rotation)
                pitch = (nose_tip.y - eye_center_x) * 180  # Approximate pitch
                
                # Calculate roll (head tilt)
                roll = np.arctan2(right_eye.y - left_eye.y, right_eye.x - left_eye.x) * 180 / np.pi
                
                return {
                    'yaw': yaw,
                    'pitch': pitch,
                    'roll': roll
                }
            
            return None
        except Exception as e:
            logger.error(f"Error in head pose analysis: {e}")
            return None
    
    def _detect_accessories(self, image: np.ndarray, face_bbox: tuple) -> Dict[str, bool]:
        """Detect accessories like glasses, hats, masks"""
        try:
            x, y, w, h = face_bbox
            
            # Extract face region
            face_region = image[y:y+h, x:x+w]
            if face_region.size == 0:
                return {'glasses': False, 'hat': False, 'mask': False, 'sunglasses': False}
            
            # Convert to grayscale for analysis
            gray_face = cv2.cvtColor(face_region, cv2.COLOR_BGR2GRAY)
            
            # Simple edge detection for glasses
            edges = cv2.Canny(gray_face, 50, 150)
            glasses_detected = np.sum(edges) > 10000  # Threshold-based detection
            
            # Simple color analysis for hats and masks
            # This is a simplified approach - in production you'd use trained models
            hsv_face = cv2.cvtColor(face_region, cv2.COLOR_BGR2HSV)
            
            # Detect dark regions (potential hats)
            dark_mask = cv2.inRange(hsv_face, (0, 0, 0), (180, 255, 50))
            hat_detected = np.sum(dark_mask) > 5000
            
            # Detect skin-colored regions (potential masks)
            skin_lower = np.array([0, 20, 70])
            skin_upper = np.array([20, 255, 255])
            skin_mask = cv2.inRange(hsv_face, skin_lower, skin_upper)
            mask_detected = np.sum(skin_mask) > 10000
            
            return {
                'glasses': glasses_detected,
                'hat': hat_detected,
                'mask': mask_detected,
                'sunglasses': glasses_detected  # Simplified
            }
        except Exception as e:
            logger.error(f"Error in accessory detection: {e}")
            return {'glasses': False, 'hat': False, 'mask': False, 'sunglasses': False}
    
    def _detect_liveness(self, image: np.ndarray, face_bbox: tuple) -> bool:
        """Detect liveness (real person vs photo)"""
        try:
            # This is a simplified liveness detection
            # In production, you'd use more sophisticated methods like:
            # - Eye blink detection
            # - Head movement patterns
            # - Texture analysis
            # - Temporal consistency checks
            
            x, y, w, h = face_bbox
            face_region = image[y:y+h, x:x+w]
            
            if face_region.size == 0:
                return False
            
            # Simple texture analysis
            gray_face = cv2.cvtColor(face_region, cv2.COLOR_BGR2GRAY)
            
            # Calculate texture variance
            texture_variance = np.var(gray_face)
            
            # Higher variance usually indicates real face
            return texture_variance > 500
            
        except Exception as e:
            logger.error(f"Error in liveness detection: {e}")
            return False
    
    def _is_face_centered(self, face_bbox: tuple, image_shape: tuple) -> bool:
        """Check if face is centered in the frame"""
        try:
            x, y, w, h = face_bbox
            img_h, img_w = image_shape[:2]
            
            # Calculate face center
            face_center_x = x + w / 2
            face_center_y = y + h / 2
            
            # Calculate image center
            img_center_x = img_w / 2
            img_center_y = img_h / 2
            
            # Allow some tolerance (20% of image dimensions)
            tolerance_x = img_w * 0.2
            tolerance_y = img_h * 0.2
            
            return (abs(face_center_x - img_center_x) < tolerance_x and 
                   abs(face_center_y - img_center_y) < tolerance_y)
            
        except Exception as e:
            logger.error(f"Error in face centering check: {e}")
            return False
    
    def analyze_frame(self, frame_data: VideoFrame) -> FaceAnalysisResult:
        """Analyze a video frame for KYC verification"""
        try:
            # Convert base64 to image
            image = self._base64_to_image(frame_data.frame)
            
            # Detect face
            face_info = self._detect_face(image)
            
            if not face_info:
                return FaceAnalysisResult(
                    face_detected=False,
                    face_centered=False,
                    head_pose_detected=False,
                    accessories_removed=False,
                    liveness_detected=False,
                    confidence=0.0,
                    timestamp=frame_data.timestamp
                )
            
            bbox = face_info['bbox']
            confidence = face_info['confidence']
            
            # Check if face is centered
            face_centered = self._is_face_centered(bbox, image.shape)
            
            # Analyze head pose
            head_pose = self._analyze_head_pose(image, bbox)
            head_pose_detected = head_pose is not None
            
            # Detect accessories
            accessories = self._detect_accessories(image, bbox)
            accessories_removed = not any(accessories.values())
            
            # Detect liveness
            liveness_detected = self._detect_liveness(image, bbox)
            
            # Store session data
            if frame_data.session_id not in self.sessions:
                self.sessions[frame_data.session_id] = {
                    'start_time': time.time(),
                    'frames_analyzed': 0,
                    'head_poses': []
                }
            
            self.sessions[frame_data.session_id]['frames_analyzed'] += 1
            
            if head_pose:
                self.sessions[frame_data.session_id]['head_poses'].append(head_pose)
            
            # Calculate overall confidence
            overall_confidence = confidence * 0.4 + (0.6 if face_centered else 0.0)
            
            return FaceAnalysisResult(
                face_detected=True,
                face_centered=face_centered,
                head_pose_detected=head_pose_detected,
                accessories_removed=accessories_removed,
                liveness_detected=liveness_detected,
                confidence=overall_confidence,
                timestamp=frame_data.timestamp,
                face_box={
                    'x': float(bbox[0]),
                    'y': float(bbox[1]),
                    'width': float(bbox[2]),
                    'height': float(bbox[3])
                },
                head_pose=head_pose,
                accessories=accessories
            )
            
        except Exception as e:
            logger.error(f"Error analyzing frame: {e}")
            return FaceAnalysisResult(
                face_detected=False,
                face_centered=False,
                head_pose_detected=False,
                accessories_removed=False,
                liveness_detected=False,
                confidence=0.0,
                timestamp=frame_data.timestamp
            )

# Initialize AI system
ai_system = VideoKYCAI()

# FastAPI app
app = FastAPI(title="Video KYC AI Backend", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
    
    async def connect(self, websocket: WebSocket, session_id: str):
        await websocket.accept()
        self.active_connections[session_id] = websocket
        logger.info(f"WebSocket connected for session: {session_id}")
    
    def disconnect(self, session_id: str):
        if session_id in self.active_connections:
            del self.active_connections[session_id]
            logger.info(f"WebSocket disconnected for session: {session_id}")
    
    async def send_personal_message(self, message: str, session_id: str):
        if session_id in self.active_connections:
            try:
                await self.active_connections[session_id].send_text(message)
            except Exception as e:
                logger.error(f"Error sending message to session {session_id}: {e}")
                self.disconnect(session_id)

manager = ConnectionManager()

@app.get("/")
async def root():
    return {"message": "Video KYC AI Backend", "status": "running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": time.time()}

@app.websocket("/ws/kyc/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    await manager.connect(websocket, session_id)
    
    try:
        while True:
            # Receive message
            data = await websocket.receive_text()
            
            try:
                message = json.loads(data)
                
                if message.get('type') == 'video_frame':
                    # Analyze video frame
                    frame_data = VideoFrame(**message['data'])
                    analysis_result = ai_system.analyze_frame(frame_data)
                    
                    # Send analysis result back
                    response = {
                        'type': 'face_analysis',
                        'data': analysis_result.dict(),
                        'timestamp': time.time()
                    }
                    
                    await manager.send_personal_message(
                        json.dumps(response), session_id
                    )
                
                elif message.get('type') == 'ping':
                    # Respond to ping
                    await manager.send_personal_message(
                        json.dumps({'type': 'pong', 'timestamp': time.time()}),
                        session_id
                    )
                
            except json.JSONDecodeError:
                logger.error(f"Invalid JSON received from session {session_id}")
            except Exception as e:
                logger.error(f"Error processing message from session {session_id}: {e}")
                
    except WebSocketDisconnect:
        manager.disconnect(session_id)
    except Exception as e:
        logger.error(f"WebSocket error for session {session_id}: {e}")
        manager.disconnect(session_id)

@app.post("/api/analyze")
async def analyze_frame_api(frame_data: VideoFrame):
    """REST API endpoint for frame analysis"""
    try:
        result = ai_system.analyze_frame(frame_data)
        return result
    except Exception as e:
        logger.error(f"API error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/sessions/{session_id}")
async def get_session_info(session_id: str):
    """Get session information"""
    if session_id in ai_system.sessions:
        return ai_system.sessions[session_id]
    else:
        raise HTTPException(status_code=404, detail="Session not found")

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
