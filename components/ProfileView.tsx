import React, { useState, useEffect, useRef } from 'react';
import { AppView, ActivityLog, logActivity, UserProfile, DEFAULT_PROFILE, PROFILE_KEY } from '../types';
import Icon from './Icon';
import { auth } from '../lib/firebase';
import { firebaseService } from '../services/firebaseService';

const PICTURE_KEY = 'chat247-user-profile-picture';
const ACTIVITY_LOG_KEY = 'chat247-activity-log';

const timeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
    const minutes = Math.round(seconds / 60);
    const hours = Math.round(minutes / 60);
    const days = Math.round(hours / 24);
    const months = Math.round(days / 30.44);
    const years = Math.round(days / 365.25);

    if (seconds < 60) return `${seconds}s ago`;
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 30) return `${days}d ago`;
    if (months < 12) return `${months}mo ago`;
    return `${years}y ago`;
};

const ProfileView: React.FC = () => {
    const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
    const [tempProfile, setTempProfile] = useState<UserProfile>(DEFAULT_PROFILE);
    const [profilePicture, setProfilePicture] = useState<string | null>(null);
    const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
    const [interestsInput, setInterestsInput] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const loadProfile = async () => {
            const user = auth.currentUser;
            if (!user) return;

            const cloudProfile = await firebaseService.getUserProfile(user.uid);
            let loadedProfile = { ...DEFAULT_PROFILE };
            
            if (cloudProfile) {
                loadedProfile = cloudProfile;
            } else {
                // Initial sync from local if exists
                const storedProfileStr = localStorage.getItem(PROFILE_KEY);
                if (storedProfileStr) {
                    loadedProfile = { ...DEFAULT_PROFILE, ...JSON.parse(storedProfileStr) };
                    await firebaseService.saveUserProfile(user.uid, loadedProfile, user.email || '');
                }
            }
            
            setProfile(loadedProfile);
            setTempProfile(loadedProfile);
            setInterestsInput(loadedProfile.interests.join(', '));

            const storedPicture = localStorage.getItem(PICTURE_KEY);
            setProfilePicture(storedPicture);

            const storedLogs = localStorage.getItem(ACTIVITY_LOG_KEY);
            setActivityLog(storedLogs ? JSON.parse(storedLogs) : []);
        };

        loadProfile();

        window.addEventListener('profileUpdated', loadProfile);
        return () => {
            window.removeEventListener('profileUpdated', loadProfile);
        };
    }, []);

    const handlePictureUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                const base64String = reader.result as string;
                setProfilePicture(base64String);
                localStorage.setItem(PICTURE_KEY, base64String);
                logActivity(AppView.PROFILE, 'Updated Profile Picture', '');
                setActivityLog(JSON.parse(localStorage.getItem(ACTIVITY_LOG_KEY) || '[]'));
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSaveProfile = async () => {
        const user = auth.currentUser;
        if (!user) return;

        const updatedProfile = {
            ...tempProfile,
            interests: interestsInput.split(',').map(i => i.trim()).filter(i => i)
        };
        setProfile(updatedProfile);
        await firebaseService.saveUserProfile(user.uid, updatedProfile, user.email || '');

        logActivity(AppView.PROFILE, 'Updated Profile', `Updated profile details`);
        setActivityLog(JSON.parse(localStorage.getItem(ACTIVITY_LOG_KEY) || '[]'));
        window.dispatchEvent(new Event('profileUpdated'));
    };

    const triggerFileSelect = () => {
        fileInputRef.current?.click();
    };

    const viewIcons: Record<AppView, string> = {
        [AppView.CHAT]: 'chat', [AppView.CODE_ASSISTANT]: 'code',
        [AppView.WEBSITE_BUILDER]: 'website', [AppView.DATA_VISUALIZER]: 'data',
        [AppView.AI_DASHBOARD_GENERATOR]: 'magic', [AppView.PRESENTATION_CREATOR]: 'presentation',
        [AppView.TRADING_PREDICTOR]: 'trading', [AppView.EDUCATIONAL_TOOLS]: 'education',
        [AppView.IMAGE_GENERATOR]: 'image', [AppView.VIDEO_GENERATOR]: 'video',
        [AppView.VIDEO_EDITOR]: 'video',
        [AppView.RECOMMENDATIONS]: 'recommendations', 
        [AppView.AI_SOFTWARE_ENGINEER]: 'code',
        [AppView.PROFILE]: 'user',
        [AppView.SETTINGS]: 'settings',
    };

    return (
        <div className="animate-fade-in max-w-6xl mx-auto space-y-6 pb-12">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1 space-y-8">
                    <div className="bg-white border border-slate-200 p-8 rounded-[32px] shadow-xl shadow-slate-100 flex flex-col items-center">
                        <div className="relative group">
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handlePictureUpload}
                                className="hidden"
                                accept="image/png, image/jpeg"
                            />
                            <button onClick={triggerFileSelect} className="w-32 h-32 rounded-full bg-slate-50 flex items-center justify-center overflow-hidden transition-all duration-300 ring-4 ring-slate-100 group-hover:ring-blue-600 shadow-inner">
                                {profilePicture ? (
                                    <img src={profilePicture} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <Icon name="user" className="w-16 h-16 text-slate-300" />
                                )}
                            </button>
                            <div className="absolute inset-0 rounded-full bg-white/40 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer border border-white/50" onClick={triggerFileSelect}>
                                <Icon name="upload" className="w-8 h-8 text-blue-600" />
                            </div>
                        </div>
                        <div className="w-full mt-8 text-center space-y-1">
                            <input
                                type="text"
                                value={tempProfile.username}
                                onChange={(e) => setTempProfile({...tempProfile, username: e.target.value})}
                                onBlur={handleSaveProfile}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleSaveProfile(); }}
                                className="w-full bg-transparent text-3xl font-black text-center text-slate-900 focus:outline-none focus:bg-slate-50 rounded-2xl py-2 tracking-tight italic uppercase"
                                placeholder="Your Name"
                            />
                            <p className="text-slate-500 font-medium">Personal Command Center</p>
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 p-8 rounded-[32px] shadow-xl shadow-slate-100 space-y-6">
                        <h3 className="text-xl font-black text-slate-900 border-b border-slate-100 pb-4 uppercase tracking-tighter italic">Identity Vector</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Location</label>
                                <input
                                    type="text"
                                    value={tempProfile.location}
                                    onChange={(e) => setTempProfile({...tempProfile, location: e.target.value})}
                                    onBlur={handleSaveProfile}
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-5 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all shadow-inner"
                                    placeholder="e.g. San Francisco, CA"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Interests</label>
                                <input
                                    type="text"
                                    value={interestsInput}
                                    onChange={(e) => setInterestsInput(e.target.value)}
                                    onBlur={handleSaveProfile}
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-5 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all shadow-inner"
                                    placeholder="e.g. Coding, AI, Hiking"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Biography</label>
                                <textarea
                                    value={tempProfile.bio}
                                    onChange={(e) => setTempProfile({...tempProfile, bio: e.target.value})}
                                    onBlur={handleSaveProfile}
                                    rows={4}
                                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 px-5 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all resize-none shadow-inner leading-relaxed"
                                    placeholder="A short bio about yourself..."
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-2 space-y-8">
                    {profile.savedContext && (
                        <div className="bg-blue-600 border border-blue-500 p-10 rounded-[48px] shadow-xl shadow-blue-200 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 group-hover:bg-white/20 transition-all" />
                            <div className="flex items-center gap-4 mb-6 relative z-10">
                                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                                    <Icon name="magic" className="w-5 h-5 text-white" />
                                </div>
                                <h3 className="text-2xl font-black text-white uppercase tracking-tight">AI Learned Insights</h3>
                            </div>
                            <p className="text-blue-50 text-xl leading-relaxed italic font-medium relative z-10">
                                "{profile.savedContext}"
                            </p>
                            <div className="flex items-center gap-2 mt-8 text-blue-100/60 font-bold text-xs uppercase tracking-widest relative z-10 bg-white/5 py-3 px-6 rounded-full w-fit">
                                <div className="w-1.5 h-1.5 rounded-full bg-blue-300 animate-pulse" />
                                Autonomous intelligence sync active
                            </div>
                        </div>
                    )}

                    <div className="bg-white border border-slate-200 p-8 rounded-[48px] shadow-xl shadow-slate-100">
                        <h2 className="text-3xl font-black mb-8 tracking-tighter text-slate-900 uppercase italic">Activity Stream</h2>
                        <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-4 custom-scrollbar">
                            {activityLog.length > 0 ? (
                                activityLog.map((log, index) => (
                                    <div key={index} className="flex items-start space-x-6 p-6 bg-slate-50 border border-slate-100 rounded-3xl hover:bg-white hover:border-slate-200 transition-all hover:shadow-lg shadow-sm group">
                                        <div className="flex-shrink-0 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm group-hover:bg-blue-600 group-hover:border-blue-600 transition-all">
                                            <Icon name={viewIcons[log.view] || 'chat'} className="w-6 h-6 text-slate-900 group-hover:text-white transition-all" />
                                        </div>
                                        <div className="flex-grow pt-1">
                                            <div className="flex justify-between items-baseline mb-1">
                                                <p className="text-xl font-bold text-slate-900 tracking-tight">{log.action}</p>
                                                <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{timeAgo(log.timestamp)}</p>
                                            </div>
                                            <p className="text-base text-slate-500 font-medium">{log.description}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-20 bg-slate-50 border border-dashed border-slate-200 rounded-[40px]">
                                    <Icon name="chat" className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                                    <p className="text-slate-400 font-bold uppercase tracking-widest text-sm">No neural activity detected</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProfileView;
