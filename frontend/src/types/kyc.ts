export type KYCStatus = 'idle' | 'starting' | 'active' | 'processing' | 'completed' | 'error';

export type StepStatus = 'pending' | 'active' | 'completed' | 'failed';

export interface KYCStep {
  id: number;
  title: string;
  description: string;
  icon: string;
  status: StepStatus;
}

export interface FaceAnalysisResult {
  faceDetected: boolean;
  faceCentered: boolean;
  headPoseDetected: boolean;
  accessoriesRemoved: boolean;
  livenessDetected: boolean;
  confidence: number;
  timestamp: number;
  faceBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  headPose?: {
    yaw: number;
    pitch: number;
    roll: number;
  };
  accessories?: {
    glasses: boolean;
    hat: boolean;
    mask: boolean;
    sunglasses: boolean;
  };
}

export interface KYCSession {
  id: string;
  status: KYCStatus;
  currentStep: number;
  steps: KYCStep[];
  faceAnalysis: FaceAnalysisResult[];
  createdAt: Date;
  updatedAt: Date;
  userId?: string;
}

export interface VideoFrame {
  data: ImageData;
  timestamp: number;
  sessionId: string;
}

export interface KYCRequest {
  sessionId: string;
  step: number;
  data: any;
}

export interface KYCResponse {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
}

export interface WebSocketMessage {
  type: 'face_analysis' | 'step_complete' | 'error' | 'status_update';
  data: any;
  timestamp: number;
}
