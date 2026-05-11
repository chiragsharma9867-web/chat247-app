import React, { useState, useEffect } from 'react';
import { getApiKey, setApiKey, getApiBase, setApiBase, healthCheck } from '../lib/api';
import Icon from './Icon';

interface SettingsViewProps {
  onLogout: () => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ onLogout }) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiBaseInput, setApiBaseInput] = useState('');
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [serverInfo, setServerInfo] = useState<any>(null);

  useEffect(() => {
    setApiKeyInput(getApiKey());
    setApiBaseInput(getApiBase());
    checkServerStatus();
  }, []);

  const checkServerStatus = async () => {
    setServerStatus('checking');
    try {
      const info = await healthCheck();
      setServerStatus('online');
      setServerInfo(info);
    } catch {
      setServerStatus('offline');
      setServerInfo(null);
    }
  };

  const handleSaveApiKey = () => {
    setApiKey(apiKeyInput);
    setSaveStatus('API Key saved!');
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const handleSaveApiBase = () => {
    setApiBase(apiBaseInput);
    setSaveStatus('API Base URL saved!');
    setTimeout(() => setSaveStatus(null), 3000);
    checkServerStatus();
  };

  return (
    <div className="animate-fade-in max-w-4xl mx-auto py-8">
      {/* API Configuration */}
      <div className="bg-white border border-slate-200 p-4 sm:p-8 rounded-3xl shadow-xl shadow-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center mb-6">
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center mb-4 sm:mb-0 sm:mr-4">
            <Icon name="lock" className="w-6 h-6 text-blue-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">API Configuration</h2>
        </div>
        <p className="text-slate-500 mb-8 md:mb-10 text-base md:text-lg">
          Connect Chat24/7 to your custom backend server.
        </p>

        {/* Server Status */}
        <div className="bg-slate-50 p-4 md:p-6 rounded-3xl border border-slate-100 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-xl font-bold text-slate-900 uppercase tracking-tighter italic">Server Status</h3>
              <p className="text-sm text-slate-500 mt-1 font-mono break-all">{apiBaseInput || getApiBase()}</p>
            </div>
            <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-200">
              <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider ${
                serverStatus === 'online' ? 'bg-green-100 text-green-700' :
                serverStatus === 'offline' ? 'bg-red-100 text-red-700' :
                'bg-yellow-100 text-yellow-700'
              }`}>
                <span className={`w-2 h-2 rounded-full mr-2 ${
                  serverStatus === 'online' ? 'bg-green-500' :
                  serverStatus === 'offline' ? 'bg-red-500' :
                  'bg-yellow-500 animate-pulse'
                }`}></span>
                {serverStatus === 'checking' ? 'Checking...' : serverStatus}
              </span>
              <button onClick={checkServerStatus} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
                <Icon name="refresh" className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
          {serverInfo && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white p-3 rounded-2xl border border-slate-100">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Chat Model</p>
                <p className="text-sm font-bold text-slate-700 mt-1 truncate">{serverInfo.models?.chat || 'N/A'}</p>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-100">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Code Model</p>
                <p className="text-sm font-bold text-slate-700 mt-1 truncate">{serverInfo.models?.code || 'N/A'}</p>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-slate-100">
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Image Model</p>
                <p className="text-sm font-bold text-slate-700 mt-1 truncate">{serverInfo.models?.image || 'N/A'}</p>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* API Key */}
          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <h3 className="text-xl font-bold mb-3 text-slate-900 uppercase tracking-tighter italic">API Key</h3>
            <p className="text-slate-500 mb-4 text-sm font-medium">
              Enter your Chat24/7 API key. Get one from your admin panel.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 relative">
                <input
                  type={isKeyVisible ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="chat247_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full bg-white border border-slate-200 text-slate-800 rounded-xl p-3 pr-12 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
                />
                <button
                  onClick={() => setIsKeyVisible(!isKeyVisible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Icon name={isKeyVisible ? 'eye-off' : 'eye'} className="w-5 h-5" />
                </button>
              </div>
              <button
                onClick={handleSaveApiKey}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-100"
              >
                Save
              </button>
            </div>
          </div>

          {/* API Base URL */}
          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <h3 className="text-xl font-bold mb-3 text-slate-900 uppercase tracking-tighter italic">Server URL</h3>
            <p className="text-slate-500 mb-4 text-sm font-medium">
              The URL of your Chat24/7 backend server.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={apiBaseInput}
                onChange={(e) => setApiBaseInput(e.target.value)}
                placeholder="http://localhost:3001"
                className="flex-1 bg-white border border-slate-200 text-slate-800 rounded-xl p-3 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-sm"
              />
              <button
                onClick={handleSaveApiBase}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-100"
              >
                Save
              </button>
            </div>
          </div>
        </div>

        {saveStatus && (
          <div className="mt-4 p-3 bg-green-50 text-green-700 border border-green-200 rounded-2xl text-center font-bold text-sm">
            ✅ {saveStatus}
          </div>
        )}
      </div>

      {/* Privacy & Security */}
      <div className="bg-white border border-slate-200 p-4 sm:p-8 rounded-3xl shadow-xl shadow-slate-100 mt-8">
        <div className="flex items-center mb-6">
          <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mr-4">
            <Icon name="settings" className="w-6 h-6 text-slate-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">Privacy & Security</h2>
        </div>
        <p className="text-slate-500 mb-10 text-lg">
          Your data is yours. Control how Chat24/7 learns and personalizes your experience.
        </p>

        <div className="space-y-8">
          {/* Memory Control */}
          <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <h3 className="text-xl font-bold mb-3 text-slate-900 uppercase tracking-tighter italic">Conversational Memory</h3>
            <div className="flex items-center justify-between">
              <p className="text-slate-600 font-medium italic mb-2">Enable memory for personalized responses</p>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" value="" className="sr-only peer" defaultChecked />
                <div className="w-12 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
            <button className="text-sm font-black text-blue-600 uppercase tracking-widest hover:underline mt-4">Clear Chat History</button>
          </div>

          {/* Data Handling */}
           <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
            <h3 className="text-xl font-bold mb-3 text-slate-900 uppercase tracking-tighter italic">Data Handling</h3>
            <p className="text-slate-500 mb-6 font-medium leading-relaxed">Your conversations are protected with end-to-end encryption. We do not use your personal data to train our models without your explicit consent.</p>
             <div className="flex items-center justify-between">
              <p className="text-slate-600 font-medium italic">Allow data for model improvement</p>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" value="" className="sr-only peer" />
                <div className="w-12 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>
        </div>
      </div>
      
      {/* Account Section */}
      <div className="bg-white border border-slate-200 p-4 sm:p-8 rounded-3xl shadow-xl shadow-slate-100 mt-8">
        <h2 className="text-2xl sm:text-3xl font-black mb-4 tracking-tight text-slate-900">Account</h2>
        <p className="text-slate-500 mb-8 text-lg font-medium">
          Manage your account session.
        </p>
        <button
          onClick={onLogout}
          className="bg-red-50 text-red-600 font-black py-4 px-8 rounded-full hover:bg-red-600 hover:text-white transition-all flex items-center shadow-sm uppercase tracking-widest text-xs active:scale-95"
        >
          <Icon name="logout" className="w-5 h-5 mr-3" />
          Log Out
        </button>
      </div>
    </div>
  );
};

export default SettingsView;