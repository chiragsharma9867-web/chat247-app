import React, { useState, useEffect } from 'react';
import { AppView } from './types';
import Sidebar from './components/Sidebar';
import ChatView from './components/ChatView';
import CodeAssistantView from './components/CodeAssistantView';
import WebsiteBuilderView from './components/WebsiteBuilderView';
import DataVisualizerView from './components/DataVisualizerView';
import AiDashboardGeneratorView from './components/AiDashboardGeneratorView';
import PresentationCreatorView from './components/PresentationCreatorView';
import TradingPredictorView from './components/TradingPredictorView';
import EducationalToolsView from './components/EducationalToolsView';
import ImageGeneratorView from './components/ImageGeneratorView';
import VideoGeneratorView from './components/VideoGeneratorView';
import VideoEditorView from './components/VideoEditorView';
import RecommendationsView from './components/RecommendationsView';
import AiSoftwareEngineerView from './components/AiSoftwareEngineerView';
import SettingsView from './components/SettingsView';
import Icon from './components/Icon';
import LoginView from './components/LoginView';
import ProfileView from './components/ProfileView';
import { auth, signOut } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.CHAT);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  
  // State for offline notification
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    setIsAuthenticated(true);
    setIsAuthLoading(false);
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      // Bypassed
    });

    // Network status listeners
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const params = new URLSearchParams(window.location.search);
    const viewName = params.get('view');
    if (viewName) {
      const targetView = Object.values(AppView).find(v => v === viewName);
      if (targetView) {
        setCurrentView(targetView);
      }
    }
    
    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleLoginSuccess = () => {
    // onAuthStateChanged will handle it
  };

  const handleLogout = async () => {
    try {
      await signOut();
      setIsAuthenticated(false);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <>
      <div className="flex h-full w-full bg-white text-slate-900 font-sans overflow-hidden">
        <Sidebar currentView={currentView} setView={setCurrentView} isOpen={isSidebarOpen} setOpen={setIsSidebarOpen} onLogout={handleLogout} />
        <main className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden">
          <header className="flex-shrink-0 bg-white/80 backdrop-blur-lg shadow-sm flex items-center justify-between px-4 h-16 border-b border-slate-200 z-10">
             <button 
               onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
               className="md:hidden p-2 -ml-2 rounded-xl hover:bg-slate-100 transition-colors"
             >
               <Icon name="menu" className="w-6 h-6 text-slate-600" />
             </button>
            <h1 className="text-lg md:text-xl font-extrabold text-slate-800 truncate px-2">{currentView}</h1>
            <div className="w-10 md:hidden"></div> {/* Balance for the menu button */}
          </header>
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-6 custom-scrollbar">
            {/* Render all views, but only show the current one to preserve state */}
            <div className={`h-full ${currentView === AppView.CHAT ? '' : 'hidden'}`}>
              <ChatView />
            </div>
            <div className={`h-full ${currentView === AppView.CODE_ASSISTANT ? '' : 'hidden'}`}>
              <CodeAssistantView />
            </div>
            <div className={`h-full ${currentView === AppView.WEBSITE_BUILDER ? '' : 'hidden'}`}>
              <WebsiteBuilderView />
            </div>
            <div className={`h-full ${currentView === AppView.DATA_VISUALIZER ? '' : 'hidden'}`}>
              <DataVisualizerView />
            </div>
            <div className={`h-full ${currentView === AppView.AI_DASHBOARD_GENERATOR ? '' : 'hidden'}`}>
              <AiDashboardGeneratorView />
            </div>
            <div className={`h-full ${currentView === AppView.PRESENTATION_CREATOR ? '' : 'hidden'}`}>
              <PresentationCreatorView />
            </div>
            <div className={`h-full ${currentView === AppView.TRADING_PREDICTOR ? '' : 'hidden'}`}>
              <TradingPredictorView />
            </div>
            <div className={`h-full ${currentView === AppView.EDUCATIONAL_TOOLS ? '' : 'hidden'}`}>
              <EducationalToolsView />
            </div>
            <div className={`h-full ${currentView === AppView.IMAGE_GENERATOR ? '' : 'hidden'}`}>
              <ImageGeneratorView />
            </div>
            <div className={`h-full ${currentView === AppView.VIDEO_GENERATOR ? '' : 'hidden'}`}>
              <VideoGeneratorView />
            </div>
            <div className={`h-full ${currentView === AppView.VIDEO_EDITOR ? '' : 'hidden'}`}>
              <VideoEditorView />
            </div>
            <div className={`h-full ${currentView === AppView.RECOMMENDATIONS ? '' : 'hidden'}`}>
              <RecommendationsView />
            </div>
            <div className={`h-full ${currentView === AppView.AI_SOFTWARE_ENGINEER ? '' : 'hidden'}`}>
              <AiSoftwareEngineerView />
            </div>
            <div className={`h-full ${currentView === AppView.PROFILE ? '' : 'hidden'}`}>
              <ProfileView />
            </div>
            <div className={`h-full ${currentView === AppView.SETTINGS ? '' : 'hidden'}`}>
              <SettingsView onLogout={handleLogout} />
            </div>
          </div>
        </main>
      </div>

      {/* Offline Indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 bg-yellow-500 text-black p-3 rounded-lg shadow-lg flex items-center gap-2 animate-fade-in-zoom z-50">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636a9 9 0 010 12.728m-12.728 0a9 9 0 010-12.728m12.728 0L5.636 18.364m12.728-12.728L5.636 5.636" /></svg>
          <span className="text-sm font-medium">You are currently offline.</span>
        </div>
      )}
    </>
  );
};

export default App;
