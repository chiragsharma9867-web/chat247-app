import React, { useState } from 'react';
import Icon from './Icon';

interface ShareModalProps {
  shareUrl: string;
  onClose: () => void;
}

const ShareModal: React.FC<ShareModalProps> = ({ shareUrl, onClose }) => {
  const [copyText, setCopyText] = useState('Copy Link');

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopyText('Copied!');
      setTimeout(() => setCopyText('Copy Link'), 2000);
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md flex items-center justify-center z-50 animate-fade-in-zoom">
      <div className="bg-white rounded-[40px] shadow-2xl shadow-slate-900/20 p-10 w-full max-w-sm sm:max-w-xl m-4 border border-slate-100 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-teal-400 to-blue-500" />
        
        <div className="mb-8 text-center">
            <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Icon name="share" className="w-8 h-8 text-blue-600" />
            </div>
            <h3 className="text-3xl font-black text-slate-900 mb-2 italic uppercase tracking-tighter">Broadcast Success</h3>
            <p className="text-slate-500 font-medium">Anyone with this link can interact with your creation.</p>
        </div>
        
        <div className="bg-slate-50 rounded-3xl p-6 mb-8 border border-slate-100">
          <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1 block mb-3">Public Access Vector</label>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="w-full bg-white border border-slate-200 text-slate-900 rounded-2xl p-4 text-sm font-bold truncate focus:outline-none focus:ring-2 focus:ring-blue-600/20 shadow-sm"
            />
            <button 
                onClick={handleCopy} 
                className={`w-full sm:w-auto text-xs font-black flex-shrink-0 flex items-center justify-center px-6 py-4 rounded-2xl uppercase tracking-widest transition-all active:scale-95 whitespace-nowrap shadow-sm ${copyText === 'Copied!' ? 'bg-black text-white' : 'bg-white border border-slate-200 text-slate-900 hover:bg-slate-50'}`}
            >
              <Icon name="copy" className="w-4 h-4 mr-2" />
              {copyText}
            </button>
          </div>
        </div>

        <button 
            onClick={onClose} 
            className="bg-slate-900 hover:bg-black text-white font-black py-4 px-8 rounded-2xl w-full uppercase tracking-widest text-sm transition-all shadow-lg active:scale-[0.98]"
        >
          Close Dashboard
        </button>
      </div>
    </div>
  );
};

export default ShareModal;
