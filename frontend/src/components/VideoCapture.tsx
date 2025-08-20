import React, { useRef, useEffect, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import { motion } from 'framer-motion';
import { 
  PlayIcon, 
  PauseIcon, 
  CameraIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon
} from '@heroicons/react/24/outline';
import { FaceAnalysisResult } from '../types/kyc';

interface VideoCaptureProps {
  isRecording: boolean;
  onRecordingChange: (recording: boolean) => void;
  onFaceAnalysis: (result: FaceAnalysisResult) => void;
  sessionId: string;
}

const VideoCapture: React.FC<VideoCaptureProps> = ({
  isRecording,
  onRecordingChange,
  onFaceAnalysis,
  sessionId
}) => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [analysisInterval, setAnalysisInterval] = useState<NodeJS.Timeout | null>(null);
  const [lastAnalysis, setLastAnalysis] = useState<FaceAnalysisResult | null>(null);

  // WebSocket connection for real-time communication
  const [wsConnection, setWsConnection] = useState<WebSocket | null>(null);

  useEffect(() => {
    // Initialize WebSocket connection
    const ws = new WebSocket(`ws://localhost:8082/ws/kyc/${sessionId}`);
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnection(ws);
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'face_analysis') {
          onFaceAnalysis(message.data);
          setLastAnalysis(message.data);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setCameraError('Connection error');
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setWsConnection(null);
    };

    return () => {
      ws.close();
    };
  }, [sessionId, onFaceAnalysis]);

  useEffect(() => {
    if (isRecording && isCameraReady) {
      // Start real-time analysis
      const interval = setInterval(() => {
        captureAndAnalyze();
      }, 100); // 10 FPS for real-time analysis
      
      setAnalysisInterval(interval);
    } else if (analysisInterval) {
      clearInterval(analysisInterval);
      setAnalysisInterval(null);
    }

    return () => {
      if (analysisInterval) {
        clearInterval(analysisInterval);
      }
    };
  }, [isRecording, isCameraReady]);

  const captureAndAnalyze = useCallback(() => {
    if (webcamRef.current && canvasRef.current) {
      const video = webcamRef.current.video;
      if (video && video.readyState === 4) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        
        if (ctx) {
          // Set canvas dimensions to match video
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          
          // Draw video frame to canvas
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          // Get image data for analysis
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          
          // Send frame to backend for AI analysis
          sendFrameForAnalysis(imageData);
        }
      }
    }
  }, []);

  const sendFrameForAnalysis = async (imageData: ImageData) => {
    if (!wsConnection || wsConnection.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      // Convert ImageData to base64 for transmission
      const canvas = document.createElement('canvas');
      canvas.width = imageData.width;
      canvas.height = imageData.height;
      const ctx = canvas.getContext('2d');
      
      if (ctx) {
        ctx.putImageData(imageData, 0, 0);
        const base64Data = canvas.toDataURL('image/jpeg', 0.8);
        
        // Send frame to backend
        wsConnection.send(JSON.stringify({
          type: 'video_frame',
          data: {
            frame: base64Data,
            timestamp: Date.now(),
            sessionId: sessionId
          }
        }));
      }
    } catch (error) {
      console.error('Failed to send frame for analysis:', error);
    }
  };

  const handleUserMedia = useCallback(() => {
    setIsCameraReady(true);
    setCameraError('');
  }, []);

  const handleUserMediaError = useCallback((error: string | DOMException) => {
    console.error('Camera error:', error);
    setCameraError('Failed to access camera. Please check permissions.');
    setIsCameraReady(false);
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      onRecordingChange(false);
    } else {
      onRecordingChange(true);
    }
  };

  const getVideoConstraints = () => ({
    width: { ideal: 1280, min: 640 },
    height: { ideal: 720, min: 480 },
    facingMode: 'user',
    aspectRatio: 16 / 9
  });

  return (
    <div className="space-y-4">
      {/* Camera Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <CameraIcon className="w-5 h-5 text-gray-600" />
          <span className="text-sm text-gray-600">
            {isCameraReady ? 'Camera Ready' : 'Initializing Camera...'}
          </span>
        </div>
        
        {isRecording && (
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
            <span className="text-sm text-red-600 font-medium">Recording</span>
          </div>
        )}
      </div>

      {/* Video Container */}
      <div className="relative video-container">
        <Webcam
          ref={webcamRef}
          audio={false}
          videoConstraints={getVideoConstraints()}
          onUserMedia={handleUserMedia}
          onUserMediaError={handleUserMediaError}
          className="w-full h-auto rounded-lg"
          screenshotFormat="image/jpeg"
          screenshotQuality={0.8}
        />
        
        {/* Hidden canvas for frame processing */}
        <canvas
          ref={canvasRef}
          className="hidden"
        />
        
        {/* Face detection overlay */}
        {lastAnalysis?.faceBox && (
          <div
            className="face-overlay"
            style={{
              left: `${lastAnalysis.faceBox.x}px`,
              top: `${lastAnalysis.faceBox.y}px`,
              width: `${lastAnalysis.faceBox.width}px`,
              height: `${lastAnalysis.faceBox.height}px`
            }}
          />
        )}
        
        {/* Recording indicator */}
        {isRecording && (
          <div className="absolute top-4 right-4 bg-red-500 text-white px-3 py-1 rounded-full text-sm font-medium">
            LIVE
          </div>
        )}
      </div>

      {/* Camera Error */}
      {cameraError && (
        <div className="flex items-center space-x-2 text-error-600 text-sm">
          <ExclamationTriangleIcon className="w-4 h-4" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Recording Controls */}
      <div className="flex justify-center">
        <button
          onClick={toggleRecording}
          disabled={!isCameraReady || !!cameraError}
          className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-all ${
            isRecording
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-primary-600 text-white hover:bg-primary-700'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isRecording ? (
            <>
              <PauseIcon className="w-5 h-5" />
              <span>Stop Recording</span>
            </>
          ) : (
            <>
              <PlayIcon className="w-5 h-5" />
              <span>Start Recording</span>
            </>
          )}
        </button>
      </div>

      {/* Analysis Status */}
      {lastAnalysis && (
        <div className="bg-gray-50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-900 mb-2">Analysis Results</h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center space-x-2">
              <span className="text-gray-600">Face Detected:</span>
              {lastAnalysis.faceDetected ? (
                <CheckCircleIcon className="w-4 h-4 text-success-600" />
              ) : (
                <ExclamationTriangleIcon className="w-4 h-4 text-error-600" />
              )}
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-gray-600">Confidence:</span>
              <span className="font-medium">{(lastAnalysis.confidence * 100).toFixed(1)}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoCapture;
