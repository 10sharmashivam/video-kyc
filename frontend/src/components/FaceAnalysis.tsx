import React from 'react';
import { motion } from 'framer-motion';
import { 
  CheckCircleIcon, 
  ExclamationTriangleIcon, 
  ClockIcon,
  FaceSmileIcon,
  EyeIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { FaceAnalysisResult } from '../types/kyc';

interface FaceAnalysisProps {
  analysis: FaceAnalysisResult | null;
  currentStep: number;
}

const FaceAnalysis: React.FC<FaceAnalysisProps> = ({ analysis, currentStep }) => {
  if (!analysis) {
    return (
      <div className="text-center py-8">
        <ClockIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-500 text-sm">Waiting for video analysis...</p>
      </div>
    );
  }

  const getStepSpecificInfo = () => {
    switch (currentStep) {
      case 0: // Face Detection
        return {
          title: 'Face Detection Status',
          icon: <FaceSmileIcon className="w-5 h-5" />,
          metrics: [
            {
              label: 'Face Detected',
              value: analysis.faceDetected,
              success: analysis.faceDetected,
              description: 'Face is visible in the frame'
            },
            {
              label: 'Face Centered',
              value: analysis.faceCentered,
              success: analysis.faceCentered,
              description: 'Face is positioned in the center'
            }
          ]
        };
      
      case 1: // Head Movement
        return {
          title: 'Head Pose Analysis',
          icon: <EyeIcon className="w-5 h-5" />,
          metrics: [
            {
              label: 'Head Movement',
              value: analysis.headPoseDetected,
              success: analysis.headPoseDetected,
              description: 'Head pose changes detected'
            },
            {
              label: 'Yaw Angle',
              value: analysis.headPose?.yaw ? `${Math.abs(analysis.headPose.yaw).toFixed(1)}°` : 'N/A',
              success: analysis.headPoseDetected,
              description: 'Left-right head rotation'
            }
          ]
        };
      
      case 2: // Accessory Removal
        return {
          title: 'Accessory Detection',
          icon: <SparklesIcon className="w-5 h-5" />,
          metrics: [
            {
              label: 'Glasses Removed',
              value: !analysis.accessories?.glasses,
              success: !analysis.accessories?.glasses,
              description: 'No glasses detected'
            },
            {
              label: 'Hat Removed',
              value: !analysis.accessories?.hat,
              success: !analysis.accessories?.hat,
              description: 'No hat detected'
            }
          ]
        };
      
      case 3: // Liveness Check
        return {
          title: 'Liveness Detection',
          icon: <EyeIcon className="w-5 h-5" />,
          metrics: [
            {
              label: 'Liveness Detected',
              value: analysis.livenessDetected,
              success: analysis.livenessDetected,
              description: 'Natural movements detected'
            },
            {
              label: 'Confidence',
              value: `${(analysis.confidence * 100).toFixed(1)}%`,
              success: analysis.confidence > 0.7,
              description: 'Analysis confidence level'
            }
          ]
        };
      
      default:
        return {
          title: 'General Analysis',
          icon: <FaceSmileIcon className="w-5 h-5" />,
          metrics: [
            {
              label: 'Overall Status',
              value: 'Good',
              success: true,
              description: 'All checks passed'
            }
          ]
        };
    }
  };

  const stepInfo = getStepSpecificInfo();

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center space-x-2 mb-4">
        {stepInfo.icon}
        <h4 className="text-sm font-medium text-gray-900">{stepInfo.title}</h4>
      </div>

      {/* Metrics */}
      <div className="space-y-3">
        {stepInfo.metrics.map((metric, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
          >
            <div className="flex-1">
              <div className="flex items-center space-x-2">
                {metric.success ? (
                  <CheckCircleIcon className="w-4 h-4 text-success-600" />
                ) : (
                  <ExclamationTriangleIcon className="w-4 h-4 text-error-600" />
                )}
                <span className="text-sm font-medium text-gray-700">{metric.label}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">{metric.description}</p>
            </div>
            <span className={`text-sm font-medium ${
              metric.success ? 'text-success-600' : 'text-error-600'
            }`}>
              {typeof metric.value === 'boolean' ? (metric.value ? 'Yes' : 'No') : metric.value}
            </span>
          </motion.div>
        ))}
      </div>

      {/* Confidence Bar */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-gray-600">Confidence Level</span>
          <span className="text-xs font-medium text-gray-700">
            {(analysis.confidence * 100).toFixed(1)}%
          </span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <motion.div
            className={`h-2 rounded-full transition-all duration-500 ${
              analysis.confidence > 0.8 ? 'bg-success-600' :
              analysis.confidence > 0.6 ? 'bg-warning-500' : 'bg-error-600'
            }`}
            initial={{ width: 0 }}
            animate={{ width: `${analysis.confidence * 100}%` }}
          />
        </div>
      </div>

      {/* Face Box Info */}
      {analysis.faceBox && (
        <div className="mt-4 p-3 bg-blue-50 rounded-lg">
          <h5 className="text-xs font-medium text-blue-800 mb-2">Face Position</h5>
          <div className="grid grid-cols-2 gap-2 text-xs text-blue-700">
            <div>
              <span className="font-medium">X:</span> {analysis.faceBox.x.toFixed(0)}px
            </div>
            <div>
              <span className="font-medium">Y:</span> {analysis.faceBox.y.toFixed(0)}px
            </div>
            <div>
              <span className="font-medium">Width:</span> {analysis.faceBox.width.toFixed(0)}px
            </div>
            <div>
              <span className="font-medium">Height:</span> {analysis.faceBox.height.toFixed(0)}px
            </div>
          </div>
        </div>
      )}

      {/* Head Pose Info */}
      {analysis.headPose && (
        <div className="mt-4 p-3 bg-green-50 rounded-lg">
          <h5 className="text-xs font-medium text-green-800 mb-2">Head Pose</h5>
          <div className="grid grid-cols-3 gap-2 text-xs text-green-700">
            <div>
              <span className="font-medium">Yaw:</span> {analysis.headPose.yaw.toFixed(1)}°
            </div>
            <div>
              <span className="font-medium">Pitch:</span> {analysis.headPose.pitch.toFixed(1)}°
            </div>
            <div>
              <span className="font-medium">Roll:</span> {analysis.headPose.roll.toFixed(1)}°
            </div>
          </div>
        </div>
      )}

      {/* Timestamp */}
      <div className="text-xs text-gray-400 text-center pt-2">
        Last updated: {new Date(analysis.timestamp).toLocaleTimeString()}
      </div>
    </div>
  );
};

export default FaceAnalysis;
