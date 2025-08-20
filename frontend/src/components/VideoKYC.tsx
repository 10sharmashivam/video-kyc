import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PlayIcon, 
  PauseIcon, 
  CameraIcon, 
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon
} from '@heroicons/react/24/outline';
import VideoCapture from './VideoCapture';
import KYCSteps from './KYCSteps';
import FaceAnalysis from './FaceAnalysis';
import { KYCStep, KYCStatus, FaceAnalysisResult } from '../types/kyc';

const VideoKYC: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [kycStatus, setKycStatus] = useState<KYCStatus>('idle');
  const [faceAnalysis, setFaceAnalysis] = useState<FaceAnalysisResult | null>(null);
  const [sessionId, setSessionId] = useState<string>('');
  const [error, setError] = useState<string>('');

  const steps: KYCStep[] = [
    {
      id: 1,
      title: 'Face Detection',
      description: 'Position your face in the center of the frame',
      icon: '👤',
      status: 'pending'
    },
    {
      id: 2,
      title: 'Head Movement',
      description: 'Turn your head left and right slowly',
      icon: '🔄',
      status: 'pending'
    },
    {
      id: 3,
      title: 'Accessory Removal',
      description: 'Remove glasses, hats, or masks if wearing any',
      icon: '🧢',
      status: 'pending'
    },
    {
      id: 4,
      title: 'Liveness Check',
      description: 'Blink your eyes and make natural movements',
      icon: '👁️',
      status: 'pending'
    },
    {
      id: 5,
      title: 'Verification',
      description: 'Final verification and processing',
      icon: '✅',
      status: 'pending'
    }
  ];

  useEffect(() => {
    // Generate session ID
    setSessionId(`kyc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
  }, []);

  const startKYC = async () => {
    try {
      setKycStatus('starting');
      // Here you would call your Go backend to start the KYC session
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate API call
      setKycStatus('active');
      setCurrentStep(0);
    } catch (err) {
      setError('Failed to start KYC session');
      setKycStatus('error');
    }
  };

  const nextStep = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
      // Update step status
      const updatedSteps = [...steps];
      updatedSteps[currentStep].status = 'completed';
      // Here you would send step completion to backend
    }
  };

  const previousStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleFaceAnalysis = (result: FaceAnalysisResult) => {
    setFaceAnalysis(result);
    
    // Auto-advance steps based on analysis
    if (result.faceDetected && result.faceCentered && currentStep === 0) {
      setTimeout(() => nextStep(), 2000);
    }
    
    if (result.headPoseDetected && currentStep === 1) {
      setTimeout(() => nextStep(), 2000);
    }
    
    if (result.accessoriesRemoved && currentStep === 2) {
      setTimeout(() => nextStep(), 2000);
    }
    
    if (result.livenessDetected && currentStep === 3) {
      setTimeout(() => nextStep(), 2000);
    }
  };

  const completeKYC = async () => {
    try {
      setKycStatus('processing');
      // Here you would send final verification to backend
      await new Promise(resolve => setTimeout(resolve, 3000)); // Simulate processing
      setKycStatus('completed');
    } catch (err) {
      setError('Failed to complete KYC verification');
      setKycStatus('error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-bold text-gray-900 mb-4">
          Video KYC Verification
        </h2>
        <p className="text-lg text-gray-600">
          Complete your identity verification in just a few steps
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Video Capture */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl shadow-lg p-6">
            <div className="mb-6">
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                Video Capture
              </h3>
              <p className="text-gray-600">
                {steps[currentStep]?.description}
              </p>
            </div>

            <VideoCapture
              isRecording={isRecording}
              onRecordingChange={setIsRecording}
              onFaceAnalysis={handleFaceAnalysis}
              sessionId={sessionId}
            />

            <div className="mt-6 flex justify-center space-x-4">
              {!isRecording ? (
                <button
                  onClick={startKYC}
                  disabled={kycStatus === 'starting'}
                  className="flex items-center space-x-2 bg-primary-600 text-white px-6 py-3 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
                >
                  <CameraIcon className="w-5 h-5" />
                  <span>Start KYC</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={previousStep}
                    disabled={currentStep === 0}
                    className="flex items-center space-x-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 disabled:opacity-50 transition-colors"
                  >
                    <ArrowLeftIcon className="w-4 h-4" />
                    <span>Previous</span>
                  </button>
                  
                  {currentStep === steps.length - 1 ? (
                    <button
                      onClick={completeKYC}
                      disabled={kycStatus === 'processing'}
                      className="flex items-center space-x-2 bg-success-600 text-white px-6 py-3 rounded-lg hover:bg-success-700 disabled:opacity-50 transition-colors"
                    >
                      <CheckCircleIcon className="w-5 h-5" />
                      <span>Complete KYC</span>
                    </button>
                  ) : (
                    <button
                      onClick={nextStep}
                      className="flex items-center space-x-2 bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 transition-colors"
                    >
                      <span>Next</span>
                      <ArrowRightIcon className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Column - KYC Steps and Analysis */}
        <div className="space-y-6">
          {/* KYC Steps */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">
              KYC Steps
            </h3>
            <KYCSteps 
              steps={steps} 
              currentStep={currentStep} 
              kycStatus={kycStatus}
            />
          </div>

          {/* Face Analysis */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">
              Real-time Analysis
            </h3>
            <FaceAnalysis 
              analysis={faceAnalysis}
              currentStep={currentStep}
            />
          </div>

          {/* Status */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">
              Session Status
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Session ID:</span>
                <span className="font-mono text-sm text-gray-800">{sessionId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Status:</span>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  kycStatus === 'completed' ? 'bg-success-100 text-success-800' :
                  kycStatus === 'active' ? 'bg-primary-100 text-primary-800' :
                  kycStatus === 'error' ? 'bg-error-100 text-error-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {kycStatus.charAt(0).toUpperCase() + kycStatus.slice(1)}
                </span>
              </div>
              {error && (
                <div className="flex items-center space-x-2 text-error-600 text-sm">
                  <ExclamationTriangleIcon className="w-4 h-4" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoKYC;
