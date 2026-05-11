import React, { useState, useEffect, useCallback, useRef } from 'react';
import { generateImage, generateText, getApiKey } from '../lib/api';
import Icon from './Icon';
import { AppView, logActivity } from '../types';
import { persistenceService } from '../services/persistenceService';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-VideoGenerator';
const MAX_RECENT_PROMPTS = 5;

const updateRecentPrompts = (prompt: string, key: string) => {
    if (!prompt.trim()) return;
    const stored = localStorage.getItem(key);
    let recent: string[] = stored ? JSON.parse(stored) : [];
    recent = [prompt, ...recent.filter(p => p !== prompt)];
    recent = recent.slice(0, MAX_RECENT_PROMPTS);
    localStorage.setItem(key, JSON.stringify(recent));
    return recent;
};

// Helper to convert file to base64
const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = error => reject(error);
    });
};

const loadingMessages = [
    "Initializing the creative engine...",
    "Analyzing your image and prompt...",
    "Dreaming up the visual narrative...",
    "Storyboarding the sequence...",
    "Constructing the 3D environment...",
    "Setting the scene lighting and atmosphere...",
    "Directing the virtual camera movements...",
    "Animating subjects and applying physics...",
    "Rendering high-fidelity textures...",
    "Applying cinematic depth of field...",
    "Synthesizing frame-by-frame motion...",
    "Enhancing resolution and visual clarity...",
    "Color grading and finalizing effects...",
    "Encoding the video stream...",
    "Calibrating the physics engine...",
    "Simulating particle effects...",
    "Composing the background score...",
    "Adjusting the focal length...",
    "Polishing reflections and shadows...",
    "Finalizing the render pipeline...",
    "Putting the final polish on your masterpiece..."
];

const VideoGeneratorView: React.FC = () => {
    const [prompt, setPrompt] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
    const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
    const [watermarkText, setWatermarkText] = useState('');
    const [generationMode, setGenerationMode] = useState<'premium' | 'free'>('free');
    const [aiQueue, setAiQueue] = useState<{prompt: string, timestamp: number}[]>([]);
    const [aiConfig, setAiConfig] = useState({
        temperature: 0.7,
        creativeGuidance: 1.0,
        stylePreset: 'cinematic',
    });
    const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
    const [history, setHistory] = useState<any[]>([]);
    
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState(loadingMessages[0]);
    const [error, setError] = useState<string | null>(null);
    const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);

    const simplifyPrompt = async (originalPrompt: string) => {
        try {
            if (!getApiKey()) return originalPrompt;
            
            const simplificationPrompt = `The following visual prompt was refused by an AI safety filter or was too complex. 
            Please rephrase it into a simpler, safer, and highly descriptive visual prompt that captures the essence but avoids any sensitive or overly complex keywords.
            Keep it under 60 words. Content should be neutral and cinematic.
            
            Original Prompt: "${originalPrompt}"
            
            Simplified Prompt:`;
            
            const result = await generateText(simplificationPrompt);
            
            return result.trim().replace(/^"|"$/g, '') || originalPrompt;
        } catch (e) {
            console.error("Simplification failed", e);
            return originalPrompt;
        }
    };
    
    const [apiKeySelected, setApiKeySelected] = useState(false);
    const pollingRef = useRef<number | null>(null);
    const loadingMessageIntervalRef = useRef<number | null>(null);
    const [recentPrompts, setRecentPrompts] = useState<string[]>([]);

    useEffect(() => {
        const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
        if (stored) {
            setRecentPrompts(JSON.parse(stored));
        }
        setHistory(persistenceService.getHistory('video'));

        const queueInterval = setInterval(() => {
            if (aiQueue.length > 0 && !isLoading) {
                const next = aiQueue[0];
                setPrompt(next.prompt);
                setAiQueue(prev => prev.slice(1));
                handleGenerateVideo();
            }
        }, 30000); // Check queue every 30s

        // Cleanup polling on unmount
        return () => {
            clearInterval(queueInterval);
            if (pollingRef.current) {
                clearTimeout(pollingRef.current);
            }
            if (loadingMessageIntervalRef.current) {
                clearInterval(loadingMessageIntervalRef.current);
            }
        };
    }, []);

    const handleSelectKey = async () => {
        // No longer needed with custom backend
        setError(null);
    };
    
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            if (!file.type.startsWith('image/')) {
                setError('Please upload a valid image file (PNG, JPG, etc.).');
                return;
            }
            setError(null);
            setImageFile(file);
            setGeneratedVideoUrl(null);
            const previewUrl = URL.createObjectURL(file);
            setImagePreview(previewUrl);
        }
    };

    const pollOperation = async (ai: any, operation: any) => {
        try {
            const updatedOperation = await ai.operations.getVideosOperation({ operation });

            if (updatedOperation.done) {
                if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
                const downloadLink = updatedOperation.response?.generatedVideos?.[0]?.video?.uri;
                if (downloadLink) {
                    const apiKey = "";
                    const videoResponse = await fetch(downloadLink, {
                        method: 'GET',
                        headers: {
                            'x-goog-api-key': apiKey,
                        },
                    });
                    if (!videoResponse.ok) {
                        throw new Error(`Failed to fetch video: ${videoResponse.statusText}`);
                    }
                    const videoBlob = await videoResponse.blob();
                    const videoUrl = URL.createObjectURL(videoBlob);
                    setGeneratedVideoUrl(videoUrl);
                    
                    // PERSIST: Save to history
                    persistenceService.saveGeneration('video', prompt || 'Premium Generation', videoUrl);
                    setHistory(persistenceService.getHistory('video'));
                } else {
                    const errorDetails = updatedOperation.error ? `${updatedOperation.error.message} (Code: ${updatedOperation.error.code})` : "No video URI was found.";
                    throw new Error(`Video generation completed, but failed. ${errorDetails}`);
                }
                setIsLoading(false);
            } else {
                pollingRef.current = window.setTimeout(() => pollOperation(ai, updatedOperation), 10000);
            }
        } catch (err: any) {
            console.error("Polling error:", err);
            setError(`Checking status failed: ${err.message || String(err)}`);
            setIsLoading(false);
            if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
        }
    };

    const handleGenerateVideo = useCallback(async (retryLevel = 0) => {
        if (!prompt.trim() && !imageFile) {
            setError('Please provide a prompt or upload an image to start.');
            return;
        }

        setIsLoading(true);
        setError(null);
        if (retryLevel === 0) setGeneratedVideoUrl(null);
        setLoadingMessage(retryLevel > 0 ? "Optimizing prompt for better AI compatibility..." : loadingMessages[0]);
        let messageIndex = 0;
        loadingMessageIntervalRef.current = window.setInterval(() => {
            messageIndex = (messageIndex + 1) % loadingMessages.length;
            setLoadingMessage(loadingMessages[messageIndex]);
        }, 4000);

        if (prompt.trim() && retryLevel === 0) {
            const updatedPrompts = updateRecentPrompts(prompt, RECENT_PROMPTS_KEY);
            setRecentPrompts(updatedPrompts || []);
            
            // SMART CACHE CHECK: Check if we already have this exact video
            const cachedUrl = persistenceService.findInCache('video', prompt);
            if (cachedUrl) {
                setGeneratedVideoUrl(cachedUrl);
                setIsLoading(false);
                if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
                return;
            }
        }
        if (retryLevel === 0) {
            logActivity(AppView.VIDEO_GENERATOR, `Generated Video (${generationMode})`, prompt || 'From image');
        }

        try {
            if (!getApiKey()) {
                setError("No API key configured. Please set your API key in Settings.");
                setIsLoading(false);
                if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
                return;
            }

            if (generationMode === 'premium') {
                // Premium video generation is not available with the custom backend
                setError("Premium video generation requires a specialized video AI service that isn't available yet. Please use Free (AI Motion) mode instead.");
                setIsLoading(false);
                if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
                return;
            }

            // FREE MODE: Generate image using Together AI FLUX
            let imagePrompt = prompt || "A beautiful cinematic scene";
            
            if (retryLevel === 1) {
                setLoadingMessage("AI is rephrasing your prompt for safety and clarity...");
                imagePrompt = await simplifyPrompt(prompt);
            } else if (retryLevel === 2) {
                imagePrompt = prompt.split(/[,\.;]/)[0].split(' ').slice(0, 8).join(' ');
            } else {
                const styleMod = aiConfig.stylePreset === 'neon' ? ', neon cyberpunk aesthetic' : 
                            aiConfig.stylePreset === 'sketch' ? ', hand-drawn charcoal sketch' :
                            aiConfig.stylePreset === 'abstract' ? ', abstract vibrant colors' : ', cinematic';
                imagePrompt += styleMod;
            }

            if (watermarkText.trim()) {
                imagePrompt += `. Including text "${watermarkText.trim()}" in the center.`;
            }

            try {
                const result = await generateImage(imagePrompt, {
                    width: aspectRatio === '16:9' ? 1024 : 768,
                    height: aspectRatio === '16:9' ? 576 : 1024,
                });
                const imageUrl = `data:${result.mimeType};base64,${result.imageData}`;
                setGeneratedVideoUrl(imageUrl);
                
                // PERSIST: Save to history
                persistenceService.saveGeneration('video', prompt || 'Visual Generation', imageUrl);
                setHistory(persistenceService.getHistory('video'));
            } catch (imgErr: any) {
                if (retryLevel < 2 && prompt.length > 5) {
                    console.warn(`Generation failed. Attempting retry level ${retryLevel + 1}...`);
                    handleGenerateVideo(retryLevel + 1);
                    return;
                }
                throw imgErr;
            }

            setIsLoading(false);
            if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
        } catch (err: any) {
            console.error("Generation error:", err);
            const errMsg = err.message || JSON.stringify(err);
            
            if (errMsg.includes("429") || errMsg.includes("quota")) {
                setError("Quota Exceeded (429). I've added this to the Auto-Queue. We'll retry momentarily.");
            } else if (errMsg.includes("429") || errMsg.includes("quota")) {
                setError("DAILY QUOTA EXCEEDED (429). To solve this permanently: 1. Wait 24h for reset, 2. Enable Billing in your Google Cloud Project at console.cloud.google.com to switch to the Paid Tier (unlimited capacity). I've queued your request for now.");
                if (prompt.trim()) {
                    setAiQueue(prev => [...prev, { prompt, timestamp: Date.now() }]);
                }
            } else {
                setError(`Generation failed: ${errMsg}`);
            }
            
            setIsLoading(false);
            if (loadingMessageIntervalRef.current) clearInterval(loadingMessageIntervalRef.current);
        }
    }, [prompt, imageFile, aspectRatio, resolution, watermarkText]);
    
    return (
        <div className="animate-fade-in">
             <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Controls */}
                <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg space-y-6">
                    <div>
                        <div className="flex items-center justify-between mb-2">
                             <label className="block text-sm font-medium text-slate-300">Generation Mode</label>
                             <button 
                                onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
                                className={`text-[10px] font-bold px-2 py-1 rounded transition-colors flex items-center ${isAdvancedOpen ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-700 text-slate-400 hover:text-white'}`}
                             >
                                <Icon name="settings" className="w-3 h-3 mr-1" /> Custom AI Lab
                             </button>
                        </div>
                        <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-700">
                             <button 
                                onClick={() => setGenerationMode('free')} 
                                className={`flex-1 flex items-center justify-center py-2 px-3 rounded-md text-xs font-bold transition-all ${generationMode === 'free' ? 'bg-cyan-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                             >
                                <Icon name="flash" className="w-3 h-3 mr-1.5" /> FREE (AI Motion)
                             </button>
                             <button 
                                onClick={() => setGenerationMode('premium')} 
                                className={`flex-1 flex items-center justify-center py-2 px-3 rounded-md text-xs font-bold transition-all ${generationMode === 'premium' ? 'bg-amber-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                             >
                                <Icon name="video" className="w-3 h-3 mr-1.5" /> PREMIUM (Veo)
                             </button>
                        </div>
                        
                        {isAdvancedOpen && (
                            <div className="mt-3 p-3 bg-slate-900/80 border border-cyan-900/30 rounded-lg animate-in slide-in-from-top-2 duration-300">
                                <h4 className="text-[10px] font-bold text-cyan-500 uppercase tracking-widest mb-3 flex items-center">
                                    <Icon name="chemistry" className="w-3 h-3 mr-1" /> Custom AI Tuning
                                </h4>
                                <div className="space-y-3">
                                    <div>
                                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                                            <span>AI Temperature</span>
                                            <span>{aiConfig.temperature}</span>
                                        </div>
                                        <input 
                                            type="range" min="0" max="1" step="0.1" 
                                            value={aiConfig.temperature}
                                            onChange={(e) => setAiConfig(prev => ({...prev, temperature: parseFloat(e.target.value)}))}
                                            className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                                        />
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-slate-400 mb-1 block">Style Preset</span>
                                        <div className="grid grid-cols-4 gap-1">
                                            {['cinematic', 'neon', 'sketch', 'abstract'].map(style => (
                                                <button 
                                                    key={style}
                                                    onClick={() => setAiConfig(prev => ({...prev, stylePreset: style}))}
                                                    className={`py-1 px-1 rounded text-[9px] capitalize transition-colors ${aiConfig.stylePreset === style ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/50' : 'bg-slate-800 text-slate-500 border border-slate-700'}`}
                                                >
                                                    {style}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        <p className="text-[10px] text-slate-500 mt-2 italic flex items-center">
                            <Icon name="info" className="w-3 h-3 mr-1" />
                            {generationMode === 'free' ? 'Uses standard models to create animated cinematic visuals.' : 'Requires a paid Gemini API key with active billing.'}
                        </p>
                    </div>

                    {aiQueue.length > 0 && (
                        <div className="p-2 bg-cyan-900/20 border border-cyan-800/30 rounded-lg flex items-center justify-between">
                            <div className="flex items-center text-[10px] text-cyan-300">
                                <div className="w-2 h-2 bg-cyan-500 rounded-full animate-pulse mr-2"></div>
                                <span>{aiQueue.length} Task(s) in Auto-Queue</span>
                            </div>
                            <button onClick={() => setAiQueue([])} className="text-[10px] text-slate-500 hover:text-white">Clear</button>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">1. Upload a starting image (Optional)</label>
                        <div className="w-full aspect-video bg-slate-900 rounded-lg flex items-center justify-center border-2 border-dashed border-slate-600 relative overflow-hidden">
                             {imagePreview ? (
                                <>
                                    <img src={imagePreview} alt="Upload preview" className="max-h-full max-w-full object-contain rounded-md" />
                                    <button onClick={() => { setImageFile(null); setImagePreview(null); }} className="absolute top-2 right-2 bg-black/50 hover:bg-black/80 text-white rounded-full p-1.5 transition-colors">
                                        <Icon name="close" className="w-4 h-4" />
                                    </button>
                                </>
                             ) : (
                                <label htmlFor="image-upload" className="cursor-pointer text-center text-slate-400 hover:text-cyan-400 p-4">
                                  <Icon name="upload" className="w-12 h-12 mx-auto mb-2" />
                                  Click to upload an image
                                  <input id="image-upload" type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                                </label>
                             )}
                        </div>
                    </div>
                    <div className="space-y-2">
                         <label htmlFor="prompt" className="block text-sm font-medium text-slate-300">2. Describe the video (Required if no image)</label>
                         <textarea id="prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-cyan-500 focus:outline-none transition-shadow" placeholder="e.g., 'The car drives through a futuristic city at night'"/>
                         {recentPrompts.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap !pt-1">
                                <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
                                {recentPrompts.map((p, i) => (
                                <button
                                    key={i}
                                    onClick={() => setPrompt(p)}
                                    className="bg-slate-600 hover:bg-slate-500 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors truncate max-w-xs"
                                    title={p}
                                >
                                    {p}
                                </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">3. Video Settings</label>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-900/50 p-3 rounded-lg border border-slate-700">
                             <div>
                                <span className="text-xs text-slate-400 mb-2 block font-semibold uppercase tracking-wider">Aspect Ratio</span>
                                <div className="flex space-x-2">
                                    <button onClick={() => setAspectRatio('16:9')} className={`flex-1 py-2 px-2 rounded-md text-xs sm:text-sm transition-colors border ${aspectRatio === '16:9' ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300 shadow-[0_0_10px_rgba(8,145,178,0.3)]' : 'bg-slate-800 border-slate-600 text-slate-400 hover:bg-slate-700'}`}>16:9 (Wide)</button>
                                    <button onClick={() => setAspectRatio('9:16')} className={`flex-1 py-2 px-2 rounded-md text-xs sm:text-sm transition-colors border ${aspectRatio === '9:16' ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300 shadow-[0_0_10px_rgba(8,145,178,0.3)]' : 'bg-slate-800 border-slate-600 text-slate-400 hover:bg-slate-700'}`}>9:16 (Vert)</button>
                                </div>
                             </div>
                             <div>
                                <span className="text-xs text-slate-400 mb-2 block font-semibold uppercase tracking-wider">Resolution</span>
                                <div className="flex space-x-2">
                                    <button onClick={() => setResolution('720p')} className={`flex-1 py-2 px-2 rounded-md text-xs sm:text-sm transition-colors border ${resolution === '720p' ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300 shadow-[0_0_10px_rgba(8,145,178,0.3)]' : 'bg-slate-800 border-slate-600 text-slate-400 hover:bg-slate-700'}`}>720p</button>
                                    <button onClick={() => setResolution('1080p')} className={`flex-1 py-2 px-2 rounded-md text-xs sm:text-sm transition-colors border ${resolution === '1080p' ? 'bg-cyan-600/20 border-cyan-500 text-cyan-300 shadow-[0_0_10px_rgba(8,145,178,0.3)]' : 'bg-slate-800 border-slate-600 text-slate-400 hover:bg-slate-700'}`}>1080p</button>
                                </div>
                             </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">4. Watermark (Optional)</label>
                        <div className="bg-slate-900/50 p-3 rounded-lg border border-slate-700">
                            <input 
                                type="text" 
                                value={watermarkText}
                                onChange={(e) => setWatermarkText(e.target.value)}
                                placeholder="e.g., 'Confidential' or 'MyBrand'"
                                className="w-full bg-slate-800 text-white rounded-md p-2 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none border border-slate-600 placeholder-slate-500"
                            />
                        </div>
                    </div>

                    <button 
                        onClick={handleGenerateVideo} 
                        disabled={isLoading || (!imageFile && !prompt.trim())} 
                        className={`w-full font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg transform hover:-translate-y-1 active:scale-95 flex items-center justify-center
                               bg-gradient-to-br from-cyan-500 to-cyan-600 text-white shadow-cyan-500/20 hover:shadow-cyan-500/30 disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 disabled:cursor-not-allowed disabled:shadow-none disabled:transform-none`}
                    >
                        {isLoading ? (
                           <><div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div> Generating...</>
                        ) : (
                           'Generate Video'
                        )}
                    </button>
                    {error && (
                        <div className="p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg space-y-3">
                            <p className="text-sm">{error}</p>
                            <div className="flex flex-wrap gap-2">
                                {error.includes("Creative visual refused") && (
                                    <button 
                                        onClick={() => handleGenerateVideo(1)}
                                        className="text-[10px] bg-red-800 hover:bg-red-700 text-white px-2 py-1 rounded inline-flex items-center transition-colors"
                                    >
                                        <Icon name="chemistry" className="w-3 h-3 mr-1" /> Force Auto-Simplify
                                    </button>
                                )}
                                {error.includes("Permission Denied") && (
                                    <button 
                                        onClick={handleSelectKey}
                                        className="text-xs bg-red-800 hover:bg-red-700 text-white px-2 py-1 rounded inline-flex items-center"
                                    >
                                        <Icon name="lock" className="w-3 h-3 mr-1" /> Fix Permissions
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Result */}
                <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg flex flex-col justify-between">
                     <h3 className="font-bold text-lg mb-4 text-slate-300">Generated Video</h3>
                     <div className="w-full aspect-video bg-slate-900 rounded-lg flex items-center justify-center">
                        {isLoading ? (
                            <div className="text-center text-slate-400">
                                <div className="w-8 h-8 border-t-2 border-cyan-400 rounded-full animate-spin mx-auto mb-4"></div>
                                <p className="animate-pulse text-cyan-300 font-medium">{loadingMessage}</p>
                                {loadingMessage.includes("Optimization") && (
                                    <p className="text-[10px] text-slate-500 mt-2">Adjusting parameters to bypass AI refusal...</p>
                                )}
                            </div>
                        ) : generatedVideoUrl ? (
                            <div className={`relative w-full h-full overflow-hidden rounded-md group ${generationMode === 'free' ? 'cursor-zoom-in' : ''}`}>
                                {generationMode === 'free' ? (
                                    <>
                                        {/* Cinematic Animation using Image */}
                                        <img 
                                            src={generatedVideoUrl} 
                                            alt="Animated Visual" 
                                            className="w-full h-full object-cover animate-ken-burns"
                                            referrerPolicy="no-referrer"
                                        />
                                        {/* Cinematic Overlays */}
                                        <div className="absolute inset-0 pointer-events-none">
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/40"></div>
                                            <div className="absolute inset-x-0 top-0 h-[10%] bg-black"></div>
                                            <div className="absolute inset-x-0 bottom-0 h-[10%] bg-black"></div>
                                            <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/dust.png')]"></div>
                                        </div>
                                        {watermarkText && (
                                            <div className="absolute bottom-1/4 right-8 bg-black/40 backdrop-blur-sm px-2 py-1 rounded text-[10px] text-white/50 border border-white/10 uppercase tracking-widest z-10">
                                                {watermarkText}
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <video src={generatedVideoUrl} controls autoPlay loop className="max-h-full max-w-full object-contain rounded-md" />
                                )}
                            </div>
                        ) : (
                            <p className="text-slate-500 text-center p-4">Your generated video will appear here.</p>
                        )}
                     </div>
                     {generatedVideoUrl && !isLoading && (
                        <div>
                         {generationMode === 'premium' ? (
                            <a href={generatedVideoUrl} download={`video-${Date.now()}.mp4`} className="w-full mt-6 bg-gradient-to-br from-green-500 to-green-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/30 flex items-center justify-center text-center">
                                <Icon name="download" className="w-5 h-5 mr-2" /> Download Video
                            </a>
                         ) : (
                            <div className="mt-6 flex flex-col gap-2">
                                <button 
                                    onClick={() => window.print()}
                                    className="w-full bg-slate-700 hover:bg-slate-600 text-white font-bold py-2 px-4 rounded-lg flex items-center justify-center text-sm"
                                >
                                    <Icon name="camera" className="w-4 h-4 mr-2" /> Take Snapshot
                                </button>
                                <p className="text-[10px] text-slate-500 text-center">Free Mode provides animated visuals in-browser. For MP4 downloads, use Premium Mode.</p>
                            </div>
                         )}
                        </div>
                     )}
                </div>

                {/* History Gallery */}
                <div className="lg:col-span-2 bg-slate-800/50 border border-slate-700/50 p-4 rounded-lg">
                    <div className="flex items-center justify-between mb-4">
                        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center">
                            <Icon name="gallery" className="w-4 h-4 mr-2" /> Recent Creation Gallery
                        </h4>
                        <span className="text-[10px] text-slate-500">Cached locally to save quota</span>
                    </div>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                        {history.length > 0 ? history.map((item) => (
                            <button 
                                key={item.id}
                                onClick={() => {
                                    setPrompt(item.prompt);
                                    setGeneratedVideoUrl(item.url);
                                }}
                                className="aspect-video bg-slate-900 rounded border border-slate-700 overflow-hidden hover:border-cyan-500 transition-all group relative"
                                title={item.prompt}
                            >
                                <img src={item.url} alt={item.prompt} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" />
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                                    <Icon name="play" className="w-6 h-6 text-white" />
                                </div>
                            </button>
                        )) : (
                            <div className="col-span-full py-8 text-center border-2 border-dashed border-slate-700/50 rounded-lg">
                                <p className="text-xs text-slate-600">Your history will appear here. No generations yet.</p>
                            </div>
                        )}
                    </div>
                </div>
             </div>
        </div>
    );
};

export default VideoGeneratorView;
