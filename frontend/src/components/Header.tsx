import React from 'react';
import { ShieldCheckIcon, CameraIcon } from '@heroicons/react/24/outline';

const Header: React.FC = () => {
  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="flex items-center justify-center w-10 h-10 bg-primary-600 rounded-lg">
              <ShieldCheckIcon className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Neodhan Video KYC</h1>
              <p className="text-sm text-gray-500">Secure Identity Verification</p>
            </div>
          </div>
          
          <nav className="flex items-center space-x-6">
            <a href="/" className="flex items-center space-x-2 text-gray-600 hover:text-primary-600 transition-colors">
              <CameraIcon className="w-5 h-5" />
              <span>Start KYC</span>
            </a>
            <a href="/about" className="text-gray-600 hover:text-primary-600 transition-colors">
              About
            </a>
            <a href="/help" className="text-gray-600 hover:text-primary-600 transition-colors">
              Help
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
