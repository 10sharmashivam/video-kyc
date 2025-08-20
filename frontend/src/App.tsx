import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import VideoKYC from './components/VideoKYC';
import Header from './components/Header';
import './App.css';

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <Routes>
            <Route path="/" element={<VideoKYC />} />
            <Route path="/kyc" element={<VideoKYC />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
