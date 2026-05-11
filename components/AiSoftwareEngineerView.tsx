import React, { useState, useCallback, useRef, useEffect } from 'react';
import { generateText, getApiKey } from '../lib/api';
import { AppView, logActivity } from '../types';
import Icon from './Icon';
import Editor from '@monaco-editor/react';
import { motion } from 'motion/react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface ProjectFile {
    name: string;
    path: string;
    content: string;
    language: string;
}

interface ProjectMetadata {
    title: string;
    description: string;
    features: string[];
    techStack: string[];
    folderStructure: string;
    setupGuide: string;
    deploymentGuide: string;
}

enum EngineMode {
    NEW_PROJECT = 'New Project',
    MODIFY_EXISTING = 'Modify Existing'
}

interface ModificationResult {
    summary: string;
    modifiedFiles: { name: string; oldCode: string; newCode: string }[];
    newFiles: { name: string; content: string }[];
    setupSteps: string;
}

interface ProjectHistoryEntry {
    id: string;
    date: number;
    prompt: string;
    metadata: ProjectMetadata;
    files: ProjectFile[];
}

const AiSoftwareEngineerView: React.FC = () => {
    const [mode, setMode] = useState<EngineMode>(EngineMode.NEW_PROJECT);
    const [prompt, setPrompt] = useState('');
    const [existingFiles, setExistingFiles] = useState<{ name: string; content: string }[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [statusText, setStatusText] = useState('');
    const [error, setError] = useState<string | null>(null);
    
    // Results for NEW_PROJECT
    const [metadata, setMetadata] = useState<ProjectMetadata | null>(null);
    const [files, setFiles] = useState<ProjectFile[]>([]);
    
    // Results for MODIFY_EXISTING
    const [modResult, setModResult] = useState<ModificationResult | null>(null);

    const [selectedFileIndex, setSelectedFileIndex] = useState<number>(0);
    const [activeTab, setActiveTab] = useState<'preview' | 'code' | 'docs' | 'modifications' | 'terminal'>('preview');
    const [isIdeMode, setIsIdeMode] = useState(false);
    const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [terminalLogs, setTerminalLogs] = useState<string[]>(['[System] AI IDE Engine Initialized.', '[System] Ready for code generation.']);
    const [history, setHistory] = useState<ProjectHistoryEntry[]>([]);
    const [showHistory, setShowHistory] = useState(false);
    const terminalRef = useRef<HTMLDivElement>(null);

    // Load History on Init
    useEffect(() => {
        const savedHistory = localStorage.getItem('elite-ide-history');
        if (savedHistory) {
            try {
                setHistory(JSON.parse(savedHistory));
            } catch (e) {
                console.error("Failed to parse history", e);
            }
        }
    }, []);

    // Save History when it changes
    useEffect(() => {
        localStorage.setItem('elite-ide-history', JSON.stringify(history));
    }, [history]);

    useEffect(() => {
        if (metadata || modResult) {
            setIsIdeMode(true);
        }
    }, [metadata, modResult]);

    useEffect(() => {
        if (terminalRef.current) {
            terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
        }
    }, [terminalLogs, activeTab]);

    const abortControllerRef = useRef<AbortController | null>(null);

    const addLog = useCallback((msg: string) => {
        setTerminalLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    }, []);

    const validateTokenLimit = useCallback((files: { name: string; content: string }[], userPrompt: string) => {
        // Rough estimation: 1 token ≈ 4 characters for code/text
        // Limit is 1,048,576 tokens. We'll use a safer limit of 800k to leave room for system prompt and generation.
        const SAFE_TOKEN_LIMIT = 800000;
        const totalChars = files.reduce((acc, f) => acc + f.name.length + f.content.length, 0) + userPrompt.length;
        const estimatedTokens = Math.ceil(totalChars / 3); // Denser estimation for code

        if (estimatedTokens > SAFE_TOKEN_LIMIT) {
            throw new Error(`Workspace context is too large (${estimatedTokens.toLocaleString()} estimated tokens). Maximum allowed is approximately 1,000,000 tokens. Please remove large files or trim your inputs.`);
        }
    }, []);

    const generateProject = useCallback(async () => {
        if (!prompt.trim()) return;

        setIsLoading(true);
        setError(null);
        setMetadata(null);
        setFiles([]);
        setModResult(null);
        setStatusText('Initializing...');
        
        const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

        const callAiWithRetry = async (fn: () => Promise<any>, maxRetries = 3) => {
            let lastErr: any;
            for (let i = 0; i <= maxRetries; i++) {
                try {
                    return await fn();
                } catch (err: any) {
                    lastErr = err;
                    const isQuota = err.message?.includes('429') || err.status === 'RESOURCE_EXHAUSTED';
                    if (isQuota && i < maxRetries) {
                        const waitTime = Math.pow(2, i) * 1000; // 1s, 2s, 4s
                        setStatusText(`Rate limited. Retrying in ${waitTime/1000}s...`);
                        await delay(waitTime);
                        continue;
                    }
                    throw err;
                }
            }
            throw lastErr;
        };

        try {
            validateTokenLimit(existingFiles, prompt);
            
            if (!getApiKey()) throw new Error("API key not configured. Please set your API key in Settings.");

            addLog(`Starting ${mode} workflow...`);

            if (mode === EngineMode.NEW_PROJECT) {
                // Step 1: PLAN (includes UNDERSTAND)
                setStatusText('Planning architecture...');
                addLog('Analyzing request and planning architecture...');
                const referenceFiles = existingFiles.filter(f => f.content.trim() !== '').map(f => `Reference File: ${f.name}\n\`\`\`\n${f.content}\n\`\`\``).join('\n\n');
                const referenceContext = referenceFiles ? `\n\nREFERENCE FILES PROVIDED BY USER:\n${referenceFiles}` : '';

                const metaResponse = await callAiWithRetry(async () => {
                    const response = await generateText(`You are an elite software architect and senior full-stack AI engineer.
Your task is to build a complete, production-ready application based on the user's prompt${referenceContext ? ' and the provided reference files' : ''}.

🎯 OBJECTIVE:
Create a fully functional, scalable, and optimized application.

🔹 CORE ABILITIES:
1. FULL APP DEVELOPMENT: Build complete apps (Web, Android, iOS, Desktop), choose best tech stack automatically, create frontend, backend, database, APIs.
2. INTELLIGENT ARCHITECTURE: Design clean, modular, and scalable folder structures.
3. UI/UX DESIGN: Generate modern, responsive UI like VS Code; dark mode preferred.
4. DEPLOYMENT & BUILD: Provide clear steps for deployment (Vercel, Docker, Netlify, Firebase).

WORKFLOW (MANDATORY):
- STEP 1: UNDERSTAND (Analyze request and any provided reference files)
- STEP 2: PLAN (Define features, tech stack, architecture)
- STEP 3: EXECUTE (Generate code)
- STEP 4: VERIFY (Check for errors, consistency, logic)

TECH STACK PREFERENCE:
- Frontend: React or Next.js, Tailwind CSS.
- Backend: Node.js (Express).
- Database: Firebase or SQLite (if requested).

USER REQUEST: "${prompt}"${referenceContext}

Return ONLY a valid JSON object with these keys: title (string), description (string), features (string array), techStack (string array), folderStructure (string), setupGuide (string), deploymentGuide (string), requiredFiles (array of objects with name, path, purpose, language fields).`, { jsonMode: true, maxTokens: 8192 });
                    return response;
                });

                const projectMeta = JSON.parse(metaResponse);
                setMetadata(projectMeta);
                setActiveTab('preview');
                addLog(`Architecture planned for "${projectMeta.title}".`);

                // Step 3: EXECUTE (File Generation)
                setStatusText('Executing build...');
                const generatedFiles: ProjectFile[] = [];
                
                for (const fileReq of projectMeta.requiredFiles) {
                    setStatusText(`Building ${fileReq.name}...`);
                    addLog(`Generating file: ${fileReq.path}...`);
                    
                    // Add a small delay between requests
                    if (generatedFiles.length > 0) {
                        await delay(1200); // Increased delay
                    }

                    const fileResponse = await callAiWithRetry(async () => {
                        const response = await generateText(`You are an elite senior full-stack developer. Generate the full source code for the file "${fileReq.path}" in the project "${projectMeta.title}".
                        
    File Purpose: ${fileReq.purpose}
    Project Stack: ${projectMeta.techStack.join(', ')}
    
    STRICT RULES:
    1. Provide COMPLETE code. No placeholders.
    2. Include all necessary imports, robust error handling, and helpful comments.
    3. Follow best practices and clean architecture.
    4. Ensure code is runnable and production-ready.
    5. If UI, ensure it is modern and responsive.
    6. Return ONLY the raw source code, no markdown fences.`);
                        return response;
                    }, 5); // Increased max retries for files
                    
                    let content = fileResponse.trim();
                    content = content.replace(/^```[\w]*\n/, '').replace(/\n```$/, '');

                    generatedFiles.push({
                        name: fileReq.name,
                        path: fileReq.path,
                        content: content,
                        language: fileReq.language || 'typescript'
                    });
                    setFiles([...generatedFiles]);
                    addLog(`File built successfully: ${fileReq.name}`);
                }
                addLog('App scaffolded successfully.');
                
                // SAVE TO HISTORY
                const newEntry: ProjectHistoryEntry = {
                    id: Math.random().toString(36).substr(2, 9),
                    date: Date.now(),
                    prompt: prompt,
                    metadata: projectMeta,
                    files: generatedFiles
                };
                setHistory(prev => [newEntry, ...prev]);
            } else {
                // MODIFY_EXISTING Mode
                setStatusText('Analyzing workspace...');
                addLog('Analyzing existing files and planning modifications...');
                const filesContext = existingFiles.map(f => `File: ${f.name}\n\`\`\`\n${f.content}\n\`\`\``).join('\n\n');
                
                const modResponse = await callAiWithRetry(async () => {
                    const response = await generateText(`You are an elite software architect and senior full-stack AI engineer.
Your task is to read, understand, and modify the provided project files based on the user's request.

CORE ABILITIES:
1. CODEBASE UNDERSTANDING: Read and understand large multi-file projects, detect architecture, dependencies, and logic flow.
2. INTELLIGENT EDITING: Modify existing code safely without breaking functionality. Maintain consistency with current structure and style.
3. DEBUGGING & FIXES: Detect errors and fix bugs proactively. Handle edge cases.

FILES:
${filesContext}

USER REQUEST:
${prompt}

Return ONLY a valid JSON object with these keys: summary (string), modifiedFiles (array of {name, oldCode, newCode}), newFiles (array of {name, content}), setupSteps (string).`, { jsonMode: true, maxTokens: 8192 });
                    return response;
                });

                const result = JSON.parse(modResponse);
                setModResult(result);
                setActiveTab('modifications');
                addLog('Modifications applied successfully.');
                addLog(`Summary: ${result.summary}`);
            }

            setStatusText('Complete!');
            addLog('Operations completed successfully.');
            setIsIdeMode(true);
        } catch (err: any) {
            console.error(err);
            const errMsg = err.message || 'An error occurred.';
            addLog(`Error: ${errMsg}`);
            if (err.message?.includes('429') || err.status === 'RESOURCE_EXHAUSTED') {
                setError("AI Quota Exceeded. You have hit the rate limit for your current plan. Please wait a minute before trying again or upgrade your plan in Google AI Studio.");
            } else {
                setError(errMsg);
            }
        } finally {
            setIsLoading(false);
        }
    }, [prompt, mode, existingFiles]);

    const handleDownloadZip = async () => {
        if (files.length === 0) return;
        
        const zip = new JSZip();
        files.forEach(file => {
            zip.file(file.path.startsWith('/') ? file.path.slice(1) : file.path, file.content);
        });
        
        const content = await zip.generateAsync({ type: 'blob' });
        saveAs(content, `${metadata?.title || 'project'}.zip`);
    };

    const applyModifications = () => {
        if (!modResult) return;
        
        const nextWorkspace = [...existingFiles];
        
        // Update existing
        modResult.modifiedFiles.forEach(mod => {
            const index = nextWorkspace.findIndex(f => f.name === mod.name);
            if (index !== -1) {
                nextWorkspace[index].content = mod.newCode;
            }
        });
        
        // Add new
        modResult.newFiles.forEach(nf => {
            const exists = nextWorkspace.some(f => f.name === nf.name);
            if (!exists) {
                nextWorkspace.push({ name: nf.name, content: nf.content });
            }
        });
        
        setExistingFiles(nextWorkspace);
        setModResult(null);
        addLog('Modifications merged into workspace.');
        setIsHeaderCollapsed(false);
        setActiveTab('preview');
    };

    const normalizeLang = (lang: string) => {
        const l = lang.toLowerCase();
        if (l === 'react' || l === 'tsx') return 'typescript';
        if (l === 'jsx') return 'javascript';
        if (l === 'py') return 'python';
        return l;
    };

    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        Array.from(files).forEach((file: File) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const content = event.target?.result as string;
                setExistingFiles(prev => {
                    return [...prev, { name: file.name, content }];
                });
            };
            reader.readAsText(file);
        });
        
        // Reset input
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const addExistingFile = () => {
        setExistingFiles([...existingFiles, { name: `File${existingFiles.length + 1}.tsx`, content: '' }]);
    };

    const updateExistingFile = (index: number, field: 'name' | 'content', value: string) => {
        const next = [...existingFiles];
        next[index][field] = value;
        setExistingFiles(next);
    };

    const removeExistingFile = (index: number) => {
        setExistingFiles(existingFiles.filter((_, i) => i !== index));
    };

    const handleIterate = () => {
        if (files.length > 0 || existingFiles.length > 0) {
            const workspace = files.length > 0 ? files.map(f => ({ name: f.name, content: f.content })) : existingFiles;
            setExistingFiles(workspace);
            setMode(EngineMode.MODIFY_EXISTING);
            setModResult(null);
            // setMetadata(null); // Keep metadata to show context
            setPrompt('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            addLog('Switched to refinement mode.');
        }
    };

    const clearWorkspace = () => {
        if (confirm('Are you sure you want to clear all files in the workspace?')) {
            setExistingFiles([]);
        }
    };

    const totalEstimatedTokens = Math.ceil(existingFiles.reduce((acc, f) => acc + f.name.length + f.content.length, 0) / 3);
    const tokenLimit = 1000000;
    const tokenPercentage = Math.min((totalEstimatedTokens / tokenLimit) * 100, 100);

    const handleCopyCode = () => {
        const activeFile = files[selectedFileIndex] || existingFiles[selectedFileIndex];
        if (activeFile) {
            navigator.clipboard.writeText(activeFile.content);
        }
    };

    const loadFromHistory = (entry: ProjectHistoryEntry) => {
        setMetadata(entry.metadata);
        setFiles(entry.files);
        setPrompt('');
        setIsIdeMode(true);
        setActiveTab('preview');
        setShowHistory(false);
        addLog(`Loaded project "${entry.metadata.title}" from history.`);
    };

    const deleteHistoryEntry = (id: string) => {
        setHistory(prev => prev.filter(e => e.id !== id));
    };

    const clearHistory = () => {
        if (confirm('Permanently delete all project history?')) {
            setHistory([]);
        }
    };

    return (
        <div className="flex flex-col h-full bg-white text-slate-900 overflow-hidden rounded-xl border border-slate-200 shadow-xl animate-fade-in font-sans relative">
            {/* History Overlay */}
            {showHistory && (
                <motion.div 
                    initial={{ opacity: 0, x: 100 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="absolute inset-0 z-[100] bg-white/95 backdrop-blur-3xl p-10 overflow-y-auto custom-scrollbar"
                >
                    <div className="max-w-4xl mx-auto space-y-10">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <button onClick={() => setShowHistory(false)} className="p-3 bg-slate-100 rounded-2xl hover:bg-slate-200 transition-all">
                                    <Icon name="chevron-left" className="w-5 h-5 text-slate-600" />
                                </button>
                                <h1 className="text-4xl font-black text-slate-900 italic uppercase tracking-tighter">Architecture History</h1>
                            </div>
                            <button onClick={clearHistory} className="text-[10px] font-black text-red-500 hover:text-red-600 uppercase tracking-widest px-4 py-2 bg-red-50 rounded-lg">Purge All</button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {history.length === 0 && (
                                <div className="col-span-2 py-32 text-center space-y-4 opacity-30 text-slate-400">
                                    <Icon name="folder" className="w-20 h-20 mx-auto" />
                                    <p className="text-xl font-medium tracking-widest uppercase">History Buffer Empty</p>
                                </div>
                            )}
                            {history.map((entry) => (
                                <div key={entry.id} className="group p-8 bg-slate-50 border border-slate-200 rounded-[40px] hover:border-blue-300 transition-all relative overflow-hidden">
                                     <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-all">
                                        <button onClick={() => deleteHistoryEntry(entry.id)} className="p-2 bg-red-600 rounded-xl text-white shadow-lg">
                                            <Icon name="trash" className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <div className="space-y-4">
                                        <div className="text-[10px] font-mono text-slate-400">{new Date(entry.date).toLocaleString()}</div>
                                        <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight truncate">{entry.metadata.title}</h3>
                                        <p className="text-sm text-slate-500 line-clamp-2 italic">"{entry.prompt}"</p>
                                        <div className="pt-4 flex items-center justify-between">
                                            <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest underline decoration-2 underline-offset-4">{entry.files.length} Files Engineered</span>
                                            <button 
                                                onClick={() => loadFromHistory(entry)}
                                                className="px-6 py-3 bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-blue-200 active:scale-95 transition-all"
                                            >
                                                Launch Instance
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </motion.div>
            )}

            {!isIdeMode ? (
                <>
                    {/* Welcome Screen / Scaffold View */}
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 pr-6">
                        <div className="flex flex-1">
                            {Object.values(EngineMode).map((m) => (
                                <button
                                    key={m}
                                    onClick={() => {
                                        setMode(m);
                                        setError(null);
                                    }}
                                    className={`flex-1 py-3 text-[10px] font-black uppercase tracking-[0.2em] transition-all ${
                                        mode === m ? 'bg-white text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600'
                                    }`}
                                >
                                    {m === EngineMode.NEW_PROJECT ? 'Scaffold Engine' : 'Refinement Patch'}
                                </button>
                            ))}
                        </div>
                        <button onClick={() => setShowHistory(true)} className="flex items-center gap-2 px-4 py-2 bg-slate-200/50 hover:bg-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-900 transition-all">
                           <Icon name="folder" className="w-4 h-4" /> History
                        </button>
                    </div>

                    <div className="flex-1 flex flex-col p-10 bg-white overflow-y-auto custom-scrollbar">
                        <div className="max-w-4xl mx-auto w-full space-y-10">
                            <div className="text-center space-y-4">
                                <div className="inline-flex p-4 bg-blue-600 rounded-3xl shadow-[0_0_50px_rgba(37,99,235,0.15)] mb-4">
                                    <Icon name="magic" className="w-10 h-10 text-white" />
                                </div>
                                <h1 className="text-5xl font-black tracking-tighter text-slate-900 uppercase italic">Elite Architect IDE</h1>
                                <p className="text-slate-500 text-lg">The world's most advanced AI engine for rapid software engineering.</p>
                            </div>

                            {/* Inputs Card */}
                            <div className="bg-white p-8 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-100 space-y-8">
                                <section>
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Active Workspace</h3>
                                        <div className="flex items-center gap-4">
                                            <input type="file" multiple className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                                            <button onClick={() => fileInputRef.current?.click()} className="text-[10px] font-bold text-slate-400 hover:text-slate-900 flex items-center gap-2">
                                                <Icon name="copy" className="w-4 h-4" /> ATTACH
                                            </button>
                                            <button onClick={addExistingFile} className="text-[10px] font-bold text-slate-400 hover:text-slate-900 flex items-center gap-2">
                                                <Icon name="magic" className="w-4 h-4" /> ADD
                                            </button>
                                            <button onClick={clearWorkspace} className="text-[10px] font-bold text-red-300 hover:text-red-500 flex items-center gap-2">
                                                <Icon name="trash" className="w-4 h-4" /> PURGE
                                            </button>
                                        </div>
                                    </div>
                                    <div className="space-y-4 max-h-80 overflow-y-auto pr-2 custom-scrollbar">
                                        {existingFiles.map((file, i) => (
                                            <div key={i} className="group relative bg-slate-50 p-4 rounded-2xl border border-slate-100 focus-within:border-blue-300 transition-all">
                                                <input 
                                                    type="text" 
                                                    value={file.name}
                                                    onChange={(e) => updateExistingFile(i, 'name', e.target.value)}
                                                    className="w-full bg-transparent text-sm font-semibold text-blue-600 mb-2 focus:outline-none"
                                                    placeholder="filename.tsx"
                                                />
                                                <textarea 
                                                    value={file.content}
                                                    onChange={(e) => updateExistingFile(i, 'content', e.target.value)}
                                                    className="w-full h-32 bg-white rounded-xl p-3 text-xs font-mono text-slate-600 shadow-sm border border-slate-100 resize-none outline-none focus:ring-1 focus:ring-blue-100 transition-all"
                                                    placeholder="Paste codebase logic..."
                                                />
                                                <button onClick={() => removeExistingFile(i)} className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 p-2 bg-red-100 text-red-600 rounded-lg transition-all">
                                                    <Icon name="trash" className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                        {existingFiles.length === 0 && (
                                            <div className="h-32 flex flex-col items-center justify-center border-2 border-dashed border-slate-100 rounded-[32px] text-slate-300">
                                                <Icon name="folder" className="w-8 h-8 opacity-20 mb-2" />
                                                <span className="text-[10px] font-black uppercase tracking-widest opacity-40">Workspace Null</span>
                                            </div>
                                        )}
                                    </div>
                                </section>

                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Architectural Intent</h3>
                                    <div className="relative group">
                                        <textarea
                                            value={prompt}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            placeholder="Example: Build a SaaS dashboard with Stripe integration and user role management..."
                                            className="w-full h-40 bg-slate-50 border border-slate-100 rounded-3xl p-6 text-lg focus:ring-2 focus:ring-blue-600 outline-none transition-all resize-none shadow-inner text-slate-800"
                                            disabled={isLoading}
                                        />
                                        <button
                                            onClick={generateProject}
                                            disabled={isLoading || !prompt.trim()}
                                            className="absolute bottom-6 right-6 px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 text-white font-black rounded-2xl shadow-xl shadow-blue-200 active:scale-95 transition-all flex items-center gap-3"
                                        >
                                            {isLoading ? (
                                                <>
                                                    <div className="w-5 h-5 border-3 border-white/20 border-t-white rounded-full animate-spin" />
                                                    <span className="uppercase tracking-widest">Building...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Icon name="magic" className="w-6 h-6" />
                                                    <span className="uppercase tracking-widest">{mode === EngineMode.NEW_PROJECT ? 'Build App' : 'Apply Patch'}</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Loading State Overlay */}
                            {isLoading && (
                                <div className="mt-8 space-y-4 animate-pulse">
                                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full bg-blue-600 w-1/2 animate-[loading_1.5s_infinite]" />
                                    </div>
                                    <div className="flex justify-between items-center px-2">
                                        <span className="text-[10px] font-black text-blue-400 italic uppercase tracking-widest">{statusText}</span>
                                        <span className="text-[10px] font-mono text-slate-600">KERNEL ACCESS GRANTED</span>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="mt-8 p-6 bg-red-900/10 border border-red-500/20 rounded-3xl flex items-center gap-4 text-red-400 shadow-2xl">
                                    <div className="p-3 bg-red-600 rounded-2xl shadow-lg shadow-red-600/20 text-white">
                                        <Icon name="stop" className="w-6 h-6" />
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-black uppercase text-sm tracking-tight">System Interrupt</h4>
                                        <p className="text-sm opacity-80">{error}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            ) : (
                <div className="flex-1 flex min-h-0 bg-slate-50">
                    {/* IDE Visual Sidebar */}
                    <motion.div 
                        initial={false}
                        animate={{ width: isSidebarCollapsed ? 0 : 320, opacity: isSidebarCollapsed ? 0 : 1 }}
                        className="border-r border-slate-200 flex flex-col bg-white shadow-xl relative z-10 overflow-hidden"
                    >
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between min-w-[320px]">
                            <div className="flex items-center gap-3">
                                <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.3)] animate-pulse" />
                                <span className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-900">IDE Engine</span>
                            </div>
                            <button onClick={() => setIsIdeMode(false)} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-900 transition-all">
                                <Icon name="close" className="w-4 h-4" />
                            </button>
                        </div>
                        
                        {/* IDE Files Explorer */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-1 custom-scrollbar min-w-[320px]">
                            <div className="px-2 py-2 mb-2 flex items-center justify-between">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Project Meta</span>
                            </div>
                            {(files.length > 0 ? files : existingFiles).map((file, i) => (
                                <button
                                    key={i}
                                    onClick={() => { setSelectedFileIndex(i); setActiveTab('code'); }}
                                    className={`w-full text-left px-4 py-3 rounded-2xl text-[12px] flex items-center gap-4 group transition-all duration-300 border ${
                                        selectedFileIndex === i && activeTab === 'code'
                                            ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-200 -translate-y-0.5' 
                                            : 'text-slate-500 hover:bg-slate-50 border-transparent hover:border-slate-100 hover:text-slate-900'
                                    }`}
                                >
                                    <Icon name={file.name.includes('.') ? 'code' : 'folder'} className={`w-4 h-4 transition-transform group-hover:scale-110 ${selectedFileIndex === i && activeTab === 'code' ? 'text-white' : 'text-slate-300'}`} />
                                    <span className="truncate font-semibold tracking-tight">{file.name}</span>
                                </button>
                            ))}
                        </div>

                        {/* Persistent Prompt Section */}
                        <div className="p-6 border-t border-slate-100 bg-slate-50 min-w-[320px]">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Refine Command</h3>
                                <Icon name="magic" className="w-4 h-4 text-blue-600 animate-pulse" />
                            </div>
                            <div className="relative">
                                <textarea
                                    value={prompt}
                                    onChange={(e) => setPrompt(e.target.value)}
                                    placeholder="Describe your edits..."
                                    className="w-full h-32 bg-white border border-slate-200 rounded-2xl p-4 text-xs font-medium focus:ring-2 focus:ring-blue-600 outline-none transition-all resize-none text-slate-700 placeholder:text-slate-300"
                                    disabled={isLoading}
                                />
                                <button
                                    onClick={generateProject}
                                    disabled={isLoading || !prompt.trim()}
                                    className="absolute bottom-3 right-3 p-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 text-white rounded-xl shadow-lg active:scale-90 transition-all border border-blue-500"
                                >
                                    {isLoading ? <div className="w-5 h-5 border-3 border-white/20 border-t-white rounded-full animate-spin" /> : <Icon name="magic" className="w-5 h-5" />}
                                </button>
                            </div>
                        </div>
                    </motion.div>

                    {/* IDE Visual Main Area */}
                    <div className="flex-1 flex flex-col min-w-0 bg-white relative">
                        {/* Collapse/Expand Sidebar Trigger (Hidden overlay tab) */}
                        <button 
                            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                            className="absolute left-0 top-1/2 -translate-y-1/2 z-20 w-6 h-20 bg-white hover:bg-blue-50 backdrop-blur-xl border border-slate-200 border-l-0 rounded-r-xl flex items-center justify-center transition-all group shadow-sm"
                        >
                            <Icon name={isSidebarCollapsed ? 'chevron-right' : 'chevron-left'} className="w-4 h-4 text-slate-300 group-hover:text-blue-500" />
                        </button>

                        {/* Visual Tabs Nav */}
                        <motion.div 
                            initial={false}
                            animate={{ height: isHeaderCollapsed ? 0 : 80, opacity: isHeaderCollapsed ? 0 : 1 }}
                            className="flex px-8 border-b border-slate-100 bg-white overflow-hidden"
                        >
                            <div className="flex gap-2 min-h-[80px]">
                                {['preview', 'code', 'docs', 'terminal', 'modifications'].map((tab) => {
                                    if (tab === 'modifications' && !modResult) return null;
                                    return (
                                        <button
                                            key={tab}
                                            onClick={() => setActiveTab(tab as any)}
                                            className={`px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] transition-all relative ${
                                                activeTab === tab ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600 hover:tracking-[0.3em]'
                                            }`}
                                        >
                                            <span className="relative z-10">{tab}</span>
                                            {activeTab === tab && (
                                                <motion.div 
                                                    layoutId="ide-tab"
                                                    className="absolute bottom-4 left-6 right-6 h-1 bg-blue-600 rounded-full shadow-[0_0_20px_rgba(37,99,235,0.3)]"
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="ml-auto flex items-center gap-4">
                                <button 
                                    onClick={() => setIsHeaderCollapsed(!isHeaderCollapsed)} 
                                    className={`p-3 rounded-xl transition-all ${isHeaderCollapsed ? 'bg-blue-600 text-white shadow-md shadow-blue-200' : 'hover:bg-slate-100 text-slate-400'}`}
                                    title="Toggle App Mode"
                                >
                                    <Icon name="maximize" className="w-4 h-4" />
                                </button>
                                <button onClick={handleDownloadZip} className="flex h-10 px-4 items-center gap-2 bg-slate-900 text-white text-[10px] font-black tracking-widest rounded-full hover:bg-black transition-all active:scale-95 shadow-lg shadow-slate-100">
                                    <Icon name="download" className="w-4 h-4" /> EXPORT ZIP
                                </button>
                                <button onClick={() => { setIsIdeMode(false); setMetadata(null); setFiles([]); setModResult(null); }} className="p-3 rounded-xl bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm" title="Close Project">
                                    <Icon name="close" className="w-4 h-4" />
                                </button>
                            </div>
                        </motion.div>

                        {/* If Header is collapsed, show a floating expand button in the top right */}
                        {isHeaderCollapsed && (
                            <button 
                                onClick={() => setIsHeaderCollapsed(false)}
                                className="absolute right-8 top-8 z-30 p-4 bg-slate-900/80 backdrop-blur-3xl border border-white/10 rounded-full text-white shadow-2xl hover:scale-110 transition-all"
                            >
                                <Icon name="minimize" className="w-5 h-5" />
                            </button>
                        )}

                        {/* Main Stage View */}
                        <div className="flex-1 overflow-hidden relative">
                            {activeTab === 'preview' && (
                                <div className="h-full overflow-y-auto p-12 bg-slate-50 custom-scrollbar">
                                    <div className="max-w-6xl mx-auto space-y-12">
                                        <div className="flex items-end justify-between border-b border-slate-200 pb-10">
                                            <div className="space-y-4">
                                                <div className="inline-flex px-4 py-1.5 bg-blue-600 text-white text-[10px] font-black uppercase tracking-[0.3em] rounded-full shadow-lg shadow-blue-200">Operational Module</div>
                                                <h1 className="text-[100px] font-black leading-none tracking-tighter text-slate-900 uppercase italic">{metadata?.title || 'System'}</h1>
                                            </div>
                                            <div className="pb-4">
                                                <p className="text-xl text-slate-500 font-medium max-w-xl text-right leading-relaxed">{metadata?.description}</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                            {metadata?.features.map((f, i) => (
                                                <div key={i} className="p-10 bg-white rounded-[48px] border border-slate-100 hover:border-blue-200 transition-all group overflow-hidden relative shadow-sm hover:shadow-xl">
                                                    <div className="absolute -top-12 -right-12 w-32 h-32 bg-blue-50 rounded-full blur-3xl group-hover:bg-blue-100 transition-all" />
                                                    <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-900 font-black mb-10 group-hover:bg-blue-600 group-hover:text-white transition-all relative z-10">{i+1}</div>
                                                    <h4 className="text-2xl font-bold text-slate-900 mb-4 relative z-10">{f}</h4>
                                                    <p className="text-base text-slate-500 relative z-10 leading-relaxed">Integrated core feature component of the {metadata?.title} architecture.</p>
                                                </div>
                                            ))}
                                            {/* Dummy CTA Card for consistency */}
                                            <div className="p-10 bg-blue-600 rounded-[48px] border border-blue-600 flex flex-col justify-center items-center text-center group cursor-pointer hover:scale-[1.02] transition-all shadow-xl shadow-blue-200">
                                                <Icon name="plus" className="w-12 h-12 text-white mb-6 animate-pulse" />
                                                <h4 className="text-2xl font-black text-white uppercase tracking-tight">Expand Core</h4>
                                                <p className="text-sm text-blue-100 mt-2">Trigger architectural expansion via Refine Command.</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'code' && (
                                <div className="h-full flex flex-col bg-white">
                                    {(files[selectedFileIndex] || existingFiles[selectedFileIndex]) ? (
                                        <>
                                            <div className="h-14 flex items-center justify-between px-8 bg-slate-50 border-b border-slate-100">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-8 h-8 rounded-lg bg-blue-600/10 flex items-center justify-center">
                                                        <Icon name="code" className="w-4 h-4 text-blue-500" />
                                                    </div>
                                                    <span className="text-[12px] font-mono font-bold text-slate-600">{(files[selectedFileIndex] || existingFiles[selectedFileIndex]).path || (files[selectedFileIndex] || existingFiles[selectedFileIndex]).name}</span>
                                                </div>
                                                <div className="flex gap-4 items-center">
                                                    <span className="text-[10px] font-black text-slate-400">PRODUCTION_LEVEL</span>
                                                    <button onClick={handleCopyCode} className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-900 transition-all">
                                                        <Icon name="copy" className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex-1">
                                                <Editor
                                                    height="100%"
                                                    theme="vs-light"
                                                    path={(files[selectedFileIndex] || existingFiles[selectedFileIndex]).path || (files[selectedFileIndex] || existingFiles[selectedFileIndex]).name}
                                                    language={normalizeLang((files[selectedFileIndex] || existingFiles[selectedFileIndex]).language || 'typescript')}
                                                    value={(files[selectedFileIndex] || existingFiles[selectedFileIndex]).content}
                                                    options={{
                                                        fontSize: 15,
                                                        minimap: { enabled: true },
                                                        readOnly: true,
                                                        scrollBeyondLastLine: false,
                                                        lineNumbers: 'on',
                                                        folding: true,
                                                        automaticLayout: true,
                                                        fontFamily: "'Inter', 'SF Mono', monospace",
                                                        padding: { top: 20 },
                                                        renderLineHighlight: 'all',
                                                        scrollbar: { vertical: 'hidden', horizontal: 'hidden' }
                                                    }}
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <div className="h-full flex flex-col items-center justify-center space-y-4">
                                            <Icon name="plus" className="w-12 h-12 text-slate-200 rotate-45" />
                                            <span className="text-[10px] font-black text-slate-300 uppercase tracking-[0.4em]">Buffer Empty</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'terminal' && (
                                <div ref={terminalRef} className="h-full bg-slate-50 p-12 font-mono text-[14px] overflow-y-auto custom-scrollbar">
                                    <div className="max-w-5xl mx-auto space-y-2">
                                        <div className="flex items-center gap-3 text-blue-600 font-black mb-8 border-b border-blue-100 pb-4">
                                            <Icon name="terminal" className="w-4 h-4" /> 
                                            <span>ENGINE_CORE_LOG_STREAM // OK</span>
                                        </div>
                                        {terminalLogs.map((log, i) => (
                                            <div key={i} className={`flex gap-6 ${log.includes('Error') ? 'text-red-500' : log.includes('[System]') ? 'text-blue-600 font-bold' : 'text-slate-400'}`}>
                                                <span className="opacity-40 font-black text-slate-300 font-mono">[{i.toString().padStart(3, '0')}]</span>
                                                <span className="flex-1 leading-relaxed tracking-tight">{log}</span>
                                            </div>
                                        ))}
                                        {isLoading && (
                                            <div className="flex items-center gap-4 text-blue-600 font-black animate-pulse py-4">
                                                <Icon name="magic" className="w-5 h-5 text-blue-500" />
                                                <span className="uppercase tracking-[0.2em]">{statusText}</span>
                                                <div className="w-2 h-4 bg-blue-600" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'modifications' && modResult && (
                                <div className="h-full p-12 overflow-y-auto bg-slate-50 custom-scrollbar">
                                    <div className="max-w-5xl mx-auto space-y-16">
                                        <div className="flex items-center justify-between p-12 bg-white rounded-[60px] border border-slate-100 shadow-xl shadow-slate-200/50">
                                            <div className="space-y-4">
                                                <h2 className="text-5xl font-black text-slate-900 italic uppercase tracking-tighter">Patch Summary</h2>
                                                <p className="text-xl text-slate-500 max-w-xl">{modResult.summary}</p>
                                            </div>
                                            <button 
                                                onClick={applyModifications}
                                                className="px-10 py-6 bg-blue-600 text-white font-black rounded-3xl shadow-xl shadow-blue-200 hover:bg-blue-700 transition-all active:scale-95 group"
                                            >
                                                <div className="flex items-center gap-4 uppercase tracking-[0.1em]">
                                                    <Icon name="magic" className="w-6 h-6 group-hover:rotate-12 transition-transform" />
                                                    Merge Patch
                                                </div>
                                            </button>
                                        </div>

                                        <div className="space-y-12">
                                            {modResult.modifiedFiles.map((file, i) => (
                                                <div key={i} className="bg-white border border-slate-100 rounded-[40px] overflow-hidden shadow-sm">
                                                    <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
                                                        <span className="text-[11px] font-black text-blue-600 uppercase tracking-widest">Diff Vector: {file.name}</span>
                                                    </div>
                                                    <div className="p-8 grid grid-cols-1 xl:grid-cols-2 gap-8">
                                                        <pre className="p-6 bg-red-50 rounded-3xl text-[13px] font-mono text-red-700 overflow-auto max-h-96 border border-red-100 shadow-inner">
                                                            {file.oldCode || '// N/A'}
                                                        </pre>
                                                        <pre className="p-6 bg-green-50 rounded-3xl text-[13px] font-mono text-green-700 overflow-auto max-h-96 border border-green-100 shadow-inner">
                                                            {file.newCode}
                                                        </pre>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'docs' && (
                                <div className="h-full p-12 overflow-y-auto bg-white custom-scrollbar">
                                    <div className="max-w-4xl mx-auto space-y-32 py-20">
                                        <section className="space-y-8">
                                            <h2 className="text-7xl font-black text-slate-900 uppercase italic tracking-tighter">Setup Phase</h2>
                                            <div className="text-xl text-slate-500 leading-relaxed font-medium whitespace-pre-wrap bg-slate-50 p-12 rounded-[60px] border border-slate-100 shadow-inner">
                                                {metadata?.setupGuide}
                                            </div>
                                        </section>
                                        <section className="space-y-8">
                                            <h2 className="text-7xl font-black text-slate-900 uppercase italic tracking-tighter">Deploy Phase</h2>
                                            <div className="text-xl text-slate-500 leading-relaxed font-medium whitespace-pre-wrap bg-slate-50 p-12 rounded-[60px] border border-slate-100 shadow-inner">
                                                {metadata?.deploymentGuide}
                                            </div>
                                        </section>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AiSoftwareEngineerView;
