import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircleIcon, ClockIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { KYCStep, KYCStatus } from '../types/kyc';

interface KYCStepsProps {
  steps: KYCStep[];
  currentStep: number;
  kycStatus: KYCStatus;
}

const KYCSteps: React.FC<KYCStepsProps> = ({ steps, currentStep, kycStatus }) => {
  const getStepIcon = (step: KYCStep, index: number) => {
    if (step.status === 'completed') {
      return <CheckCircleIcon className="w-6 h-6 text-success-600" />;
    }
    
    if (index === currentStep && kycStatus === 'active') {
      return <div className="w-6 h-6 bg-primary-600 rounded-full animate-pulse" />;
    }
    
    if (step.status === 'failed') {
      return <ExclamationTriangleIcon className="w-6 h-6 text-error-600" />;
    }
    
    return <ClockIcon className="w-6 h-6 text-gray-400" />;
  };

  const getStepStatusColor = (step: KYCStep, index: number) => {
    if (step.status === 'completed') {
      return 'border-success-500 bg-success-50';
    }
    
    if (index === currentStep && kycStatus === 'active') {
      return 'border-primary-500 bg-primary-50';
    }
    
    if (step.status === 'failed') {
      return 'border-error-500 bg-error-50';
    }
    
    return 'border-gray-300 bg-gray-50';
  };

  const getStepTextColor = (step: KYCStep, index: number) => {
    if (step.status === 'completed') {
      return 'text-success-700';
    }
    
    if (index === currentStep && kycStatus === 'active') {
      return 'text-primary-700';
    }
    
    if (step.status === 'failed') {
      return 'text-error-700';
    }
    
    return 'text-gray-600';
  };

  return (
    <div className="space-y-4">
      {steps.map((step, index) => (
        <motion.div
          key={step.id}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.1 }}
          className={`relative p-4 rounded-lg border-2 transition-all duration-300 ${getStepStatusColor(step, index)}`}
        >
          {/* Step number and icon */}
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              {getStepIcon(step, index)}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-2 mb-1">
                <h4 className={`text-sm font-medium ${getStepTextColor(step, index)}`}>
                  {step.title}
                </h4>
                <span className="text-lg">{step.icon}</span>
              </div>
              
              <p className={`text-xs ${getStepTextColor(step, index)}`}>
                {step.description}
              </p>
            </div>
          </div>

          {/* Progress indicator */}
          {index === currentStep && kycStatus === 'active' && (
            <motion.div
              className="absolute bottom-0 left-0 h-1 bg-primary-600 rounded-b-lg"
              initial={{ width: 0 }}
              animate={{ width: '100%' }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            />
          )}

          {/* Step status badge */}
          <div className="absolute top-2 right-2">
            <span className={`px-2 py-1 text-xs font-medium rounded-full ${
              step.status === 'completed' ? 'bg-success-100 text-success-800' :
              step.status === 'active' ? 'bg-primary-100 text-primary-800' :
              step.status === 'failed' ? 'bg-error-100 text-error-800' :
              'bg-gray-100 text-gray-600'
            }`}>
              {step.status.charAt(0).toUpperCase() + step.status.slice(1)}
            </span>
          </div>

          {/* Connection line */}
          {index < steps.length - 1 && (
            <div className="absolute left-3 top-12 w-0.5 h-8 bg-gray-300"></div>
          )}
        </motion.div>
      ))}

      {/* Overall progress */}
      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">Overall Progress</span>
          <span className="text-sm text-gray-600">
            {Math.round(((currentStep + (kycStatus === 'completed' ? 1 : 0)) / steps.length) * 100)}%
          </span>
        </div>
        
        <div className="w-full bg-gray-200 rounded-full h-2">
          <motion.div
            className="bg-primary-600 h-2 rounded-full transition-all duration-500"
            initial={{ width: 0 }}
            animate={{ 
              width: `${((currentStep + (kycStatus === 'completed' ? 1 : 0)) / steps.length) * 100}%` 
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default KYCSteps;
