import React from 'react';
import { AppView } from '../types';
import Icon from './Icon';

interface SidebarProps {
  currentView: AppView;
  setView: (view: AppView) => void;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  onLogout: () => void;
}

const navItems = [
  { view: AppView.CHAT, icon: 'chat' },
  { view: AppView.CODE_ASSISTANT, icon: 'code' },
  { view: AppView.WEBSITE_BUILDER, icon: 'website' },
  { view: AppView.DATA_VISUALIZER, icon: 'data' },
  { view: AppView.AI_DASHBOARD_GENERATOR, icon: 'magic' },
  { view: AppView.PRESENTATION_CREATOR, icon: 'presentation' },
  { view: AppView.TRADING_PREDICTOR, icon: 'trading' },
  { view: AppView.EDUCATIONAL_TOOLS, icon: 'education' },
  { view: AppView.IMAGE_GENERATOR, icon: 'image' },
  { view: AppView.VIDEO_GENERATOR, icon: 'video' },
  { view: AppView.VIDEO_EDITOR, icon: 'video' },
  { view: AppView.RECOMMENDATIONS, icon: 'recommendations' },
  { view: AppView.AI_SOFTWARE_ENGINEER, icon: 'code' },
];

const accountItems = [
    { view: AppView.PROFILE, icon: 'user' },
    { view: AppView.SETTINGS, icon: 'settings' },
];

const Sidebar: React.FC<SidebarProps> = ({ currentView, setView, isOpen, setOpen, onLogout }) => {
  const handleItemClick = (view: AppView) => {
    setView(view);
    setOpen(false); // Close sidebar on mobile after selection
  };
  
  return (
    <>
      <div 
        className={`fixed inset-0 bg-black bg-opacity-60 z-30 md:hidden transition-opacity ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setOpen(false)}
      ></div>
      <aside className={`absolute md:relative z-40 flex flex-col w-64 bg-slate-50 h-full border-r border-slate-200 transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-200">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Chat24/7</h1>
          <button onClick={() => setOpen(false)} className="md:hidden p-2 rounded-md hover:bg-slate-200 text-slate-600">
            <Icon name="close" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-4 custom-scrollbar">
          <ul>
            {navItems.map((item) => (
              <li key={item.view}>
                <button
                  onClick={() => handleItemClick(item.view)}
                  className={`flex items-center w-full p-2.5 my-0.5 rounded-xl transition-all duration-200 ${
                    currentView === item.view
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon name={item.icon} className={`w-5 h-5 mr-3 ${currentView === item.view ? 'text-white' : 'text-slate-400'}`} />
                  <span className="font-semibold text-sm tracking-tight">{item.view}</span>
                </button>
              </li>
            ))}
          </ul>
          <div>
            <span className="px-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Account Control</span>
            <ul className="mt-2">
                 {accountItems.map((item) => (
                    <li key={item.view}>
                        <button
                        onClick={() => handleItemClick(item.view)}
                        className={`flex items-center w-full p-2.5 my-0.5 rounded-xl transition-all duration-200 ${
                            currentView === item.view
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-200'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                        >
                        <Icon name={item.icon} className={`w-5 h-5 mr-3 ${currentView === item.view ? 'text-white' : 'text-slate-400'}`} />
                        <span className="font-semibold text-sm tracking-tight">{item.view}</span>
                        </button>
                    </li>
                ))}
            </ul>
          </div>
        </nav>
        <div className="p-2 mt-auto border-t border-slate-200">
          <button
            onClick={onLogout}
            className="flex items-center w-full p-2.5 my-0.5 rounded-xl transition-all duration-200 text-slate-600 hover:bg-red-50 hover:text-red-600"
          >
            <Icon name="logout" className="w-5 h-5 mr-3 text-slate-400" />
            <span className="font-semibold text-sm tracking-tight">Logout System</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
