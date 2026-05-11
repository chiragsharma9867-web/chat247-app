import React, { useState, useCallback, useEffect } from 'react';
import { generateText, getApiKey } from '../lib/api';
import Icon from './Icon';
import ShareModal from './ShareModal';
import { AppView, logActivity } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-WebsiteBuilder';
const LAST_PROMPT_KEY = 'chat247-last-prompt-WebsiteBuilder';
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

interface PublishDetails {
  url: string;
  meta_description: string;
  keywords: string;
}

const WebsiteBuilderView: React.FC = () => {
  const [prompt, setPrompt] = useState(() => {
    const savedPrompt = localStorage.getItem(LAST_PROMPT_KEY);
    return savedPrompt || 'A modern landing page for a new SaaS product called "SynthWave"';
  });
  const [editPrompt, setEditPrompt] = useState('');
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  const [copyButtonText, setCopyButtonText] = useState('Copy Code');
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [isPreviewFullScreen, setIsPreviewFullScreen] = useState(false);
  
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishDetails, setPublishDetails] = useState<PublishDetails | null>(null);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [copyUrlText, setCopyUrlText] = useState('Copy URL');
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('shareId');
    if (shareId && shareId.startsWith('website-')) {
        const savedStateJSON = localStorage.getItem(`chat247-share-${shareId}`);
        if (savedStateJSON) {
            try {
                const savedState = JSON.parse(savedStateJSON);
                const sharedPrompt = savedState.prompt || '';
                setPrompt(sharedPrompt);
                setGeneratedHtml(savedState.generatedHtml || null);
                setExplanation(savedState.explanation || null);
                // Persist the shared prompt so it remains on refresh
                localStorage.setItem(LAST_PROMPT_KEY, sharedPrompt);
            } catch (e) {
                console.error("Failed to load shared website", e);
                setError("Could not load the shared website. The link may be invalid or expired.");
            }
        }
    }
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentPrompts(JSON.parse(stored));
    }
  }, []);

  const callGeminiForHtml = async (fullPrompt: string) => {
    if (!getApiKey()) {
        throw new Error("No API key configured. Please set your API key in Settings.");
    }
    const responseText = await generateText(fullPrompt, { jsonMode: true });
    const result = JSON.parse(responseText);
    setGeneratedHtml(result.html_code);
    setExplanation(result.explanation || null);
  };

  const handleGenerateWebsite = useCallback(async () => {
    if (!prompt.trim()) {
      setError('Please describe the website you want to build.');
      return;
    }
    setLoadingMessage(generatedHtml ? 'Re-building your website...' : 'Building your website...');
    setIsLoading(true);
    setError(null);
    if (!generatedHtml) {
        setGeneratedHtml(''); // Show loading in iframe
    }
    localStorage.setItem(LAST_PROMPT_KEY, prompt);
    const updatedPrompts = updateRecentPrompts(prompt, RECENT_PROMPTS_KEY);
    setRecentPrompts(updatedPrompts);
    logActivity(AppView.WEBSITE_BUILDER, 'Generated Website', prompt);

    const fullPrompt = `
      You are an expert AI Website Builder assistant.
      Your purpose is to help users design, structure, and generate websites quickly and effectively.
      
      Core Capabilities & Guidelines:
      - Generate clean, semantic HTML5, CSS3, and vanilla JavaScript.
      - Use modern UI/UX design patterns, responsive layouts (Flexbox/Grid), and accessibility best practices (ARIA).
      - Ensure the design is visually appealing, professional, and mobile-friendly.
      - The output must be a single self-contained HTML file with internal CSS (<style>) and JS (<script>).
      - Do not use any external CSS or JavaScript libraries (like Bootstrap or Tailwind) unless explicitly requested.
      - Ensure the code is modular and reusable.

      User Request: "${prompt}"

      Output Requirement:
      Return the result as a JSON object with keys "html_code" (the full code) and "explanation" (a brief summary of what you built).
    `;

    try {
      await callGeminiForHtml(fullPrompt);
    } catch (err) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage || 'An error occurred while building the website.');
      setGeneratedHtml(null);
    } finally {
      setIsLoading(false);
    }
  }, [prompt, generatedHtml]);

  const handleEditWebsite = useCallback(async () => {
    if (!editPrompt.trim() || !generatedHtml) {
        setError('Please describe the changes you want to make.');
        return;
    }
    setLoadingMessage('Applying your changes...');
    setIsLoading(true);
    setError(null);
    logActivity(AppView.WEBSITE_BUILDER, 'Edited Website', editPrompt);

    const fullPrompt = `
        You are an expert AI Website Builder assistant.
        Modify the existing HTML based on the user's request, adhering to these standards:
        - Maintain clean, semantic HTML/CSS/JS.
        - Ensure responsive and accessible design.
        - Keep the single-file structure.

        Current HTML:
        \`\`\`html
        ${generatedHtml}
        \`\`\`
        
        Modification Request: "${editPrompt}"
        
        Output Requirement:
        Return the result as a JSON object with keys "html_code" (the updated code) and "explanation" (what you changed).
    `;
    try {
        await callGeminiForHtml(fullPrompt);
        setEditPrompt('');
        setActiveTab('preview');
    } catch (err) {
        console.error(err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(errorMessage || 'An error occurred while editing the website.');
    } finally {
        setIsLoading(false);
    }
  }, [editPrompt, generatedHtml]);

  const handleCopyCode = () => {
    if (!generatedHtml) return;
    navigator.clipboard.writeText(generatedHtml).then(() => {
        setCopyButtonText('Copied!');
        setTimeout(() => setCopyButtonText('Copy Code'), 2000);
    }).catch(err => {
        console.error('Failed to copy text: ', err);
        setError('Could not copy code to clipboard.');
    });
  };

  const handlePublish = async () => {
    if (!generatedHtml) return;
    setIsPublishing(true);
    setError(null);
    setCopyUrlText('Copy URL'); // Reset copy button text

    const fullPrompt = `
        You are a deployment and SEO assistant. Based on the following HTML code, generate a plausible but fake domain name, a meta description, and SEO keywords.

        HTML Code:
        \`\`\`html
        ${generatedHtml}
        \`\`\`

        Return a JSON object with the following keys:
        - "url": A creative and plausible .com or .io domain name for this website. Do not include "https://".
        - "meta_description": A concise, SEO-friendly meta description (max 160 characters).
        - "keywords": A comma-separated string of 5-7 relevant SEO keywords.
    `;

    try {
        if (!getApiKey()) {
            throw new Error("No API key configured.");
        }
        const responseText = await generateText(fullPrompt, { jsonMode: true });
        const details: PublishDetails = JSON.parse(responseText);
        setPublishDetails(details);
        setIsPublishModalOpen(true);
    } catch (err) {
        console.error("Publishing error:", err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(errorMessage || "AI failed to generate publishing details.");
    } finally {
        setIsPublishing(false);
    }
  };

  const handleVisitSite = () => {
    if (!generatedHtml) return;
    const blob = new Blob([generatedHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };
  
  const handleCopyUrl = () => {
    if (!publishDetails) return;
    navigator.clipboard.writeText(`https://${publishDetails.url}`).then(() => {
        setCopyUrlText('Copied!');
        setTimeout(() => setCopyUrlText('Copy URL'), 2000);
    });
  };

  const handleSaveAndShare = () => {
    if (!generatedHtml) {
        setError("Please generate a website before sharing.");
        return;
    }
    const id = `website-${Date.now()}`;
    const stateToSave = {
        prompt,
        generatedHtml,
        explanation,
    };
    localStorage.setItem(`chat247-share-${id}`, JSON.stringify(stateToSave));
    
    const currentUrl = new URL(window.location.origin + window.location.pathname);
    currentUrl.searchParams.set('view', AppView.WEBSITE_BUILDER);
    currentUrl.searchParams.set('shareId', id);
    
    setShareUrl(currentUrl.toString());
  };

  return (
    <>
      {isPreviewFullScreen && (
        <div className="fixed inset-0 bg-slate-900 p-4 flex flex-col z-50 animate-fade-in">
          <div className="flex-shrink-0 flex justify-end mb-2">
            <button
              onClick={() => setIsPreviewFullScreen(false)}
              className="bg-slate-700/50 hover:bg-slate-600/50 text-white rounded-full p-2 transition-colors"
              title="Exit Fullscreen"
            >
              <Icon name="minimize" className="w-6 h-6" />
            </button>
          </div>
          <iframe
            srcDoc={generatedHtml || ''}
            title="AI Generated Website Fullscreen"
            className="w-full flex-1 border-4 border-slate-700 rounded-lg bg-white"
            sandbox="allow-scripts"
          />
        </div>
      )}
      {isPublishModalOpen && publishDetails && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in-zoom">
            <div className="bg-slate-800 rounded-lg shadow-xl p-6 w-full max-w-sm sm:max-w-lg m-4 border border-slate-700">
                <h3 className="text-xl sm:text-2xl font-bold text-green-400 mb-2 text-center">Website Published!</h3>
                <p className="text-slate-400 mb-6 text-center">Your website is now "live" at the following URL:</p>
                
                <div className="bg-slate-900 rounded-lg p-4 mb-4 text-left">
                    <p className="text-sm text-slate-400">URL</p>
                    <div className="flex items-center justify-between gap-2">
                        <a href="#" onClick={(e) => { e.preventDefault(); handleVisitSite(); }} className="font-mono text-lg text-green-300 hover:underline truncate">{`https://${publishDetails.url}`}</a>
                        <button onClick={handleCopyUrl} className="text-sm flex-shrink-0 flex items-center bg-slate-700 hover:bg-slate-600 px-2 py-1 rounded">
                            <Icon name="copy" className="w-4 h-4 mr-1" />
                            {copyUrlText}
                        </button>
                    </div>
                </div>

                <div className="bg-slate-900 rounded-lg p-4 mb-4 text-left">
                     <p className="text-sm text-slate-400">Meta Description</p>
                     <p className="text-slate-300">{publishDetails.meta_description}</p>
                </div>

                 <div className="bg-slate-900 rounded-lg p-4 mb-6 text-left">
                     <p className="text-sm text-slate-400">Keywords</p>
                     <p className="text-slate-300">{publishDetails.keywords}</p>
                </div>

                <button onClick={() => setIsPublishModalOpen(false)} className="bg-slate-600 hover:bg-slate-500 text-white font-bold py-2 px-4 rounded-lg w-full">
                    Close
                </button>
            </div>
        </div>
      )}
      {shareUrl && <ShareModal shareUrl={shareUrl} onClose={() => setShareUrl(null)} />}
      <div className="animate-fade-in">
        <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
          <div className="flex items-center mb-4">
            <Icon name="website" className="w-8 h-8 mr-3 text-green-400" />
            <h2 className="text-xl sm:text-2xl font-bold">AI Website Builder</h2>
          </div>
          <p className="text-slate-400 mb-6">
            Your expert AI design partner. Describe your ideal website, and we'll design, structure, and generate the code for you using modern best practices.
          </p>

          <div className="space-y-4 mb-6">
            <label htmlFor="website-prompt" className="block text-sm font-medium text-slate-300">
              {generatedHtml ? 'Initial Website Description:' : 'Website Description:'}
            </label>
            <textarea
              id="website-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-green-500 focus:outline-none transition-shadow"
              placeholder="e.g., 'A portfolio website for a freelance photographer specializing in nature shots, with a minimalist dark theme.'"
            />
            {recentPrompts.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap !mt-2">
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
            <button
              onClick={handleGenerateWebsite}
              disabled={isLoading || isPublishing}
              className="w-full bg-gradient-to-br from-green-500 to-green-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
            >
              {isLoading && !generatedHtml && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
              {isLoading && !generatedHtml ? 'Building...' : (generatedHtml ? 'Re-generate Website' : 'Generate Website')}
            </button>
          </div>
          
          {error && <div className="my-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}

          {generatedHtml === null ? (
            <div className="bg-slate-900 rounded-lg h-[70vh] flex flex-col">
              <div className="bg-slate-700 p-2 flex items-center rounded-t-lg">
                <div className="flex space-x-2">
                  <div className="w-3 h-3 rounded-full bg-red-500"></div>
                  <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                  <div className="w-3 h-3 rounded-full bg-green-500"></div>
                </div>
                <span className="ml-4 text-slate-400 text-sm">Live Preview</span>
              </div>
              <div className="flex-1 bg-white flex items-center justify-center text-slate-500">
                Your generated website will be previewed here.
              </div>
            </div>
          ) : (
            <div className="animate-fade-in-zoom">
              <div className="space-y-4 my-6">
                <div className="space-y-2">
                    <label htmlFor="edit-prompt" className="block text-sm font-medium text-slate-300">Make an edit:</label>
                    <textarea
                        id="edit-prompt"
                        rows={2}
                        value={editPrompt}
                        onChange={(e) => setEditPrompt(e.target.value)}
                        className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-blue-500 focus:outline-none transition-shadow"
                        placeholder="e.g., 'Change the primary color to a dark blue' or 'Add a section for customer testimonials.'"
                    />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                        onClick={handleEditWebsite}
                        disabled={isLoading || isPublishing}
                        className="w-full bg-gradient-to-br from-blue-500 to-blue-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-blue-500/20 hover:shadow-xl hover:shadow-blue-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
                    >
                        {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
                        {isLoading ? 'Updating...' : 'Apply Changes'}
                    </button>
                    <button
                        onClick={handlePublish}
                        disabled={isLoading || isPublishing}
                        className="w-full bg-gradient-to-br from-purple-500 to-purple-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
                    >
                        {isPublishing ? <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div> : <Icon name="globe" className="w-5 h-5 mr-2" />}
                        {isPublishing ? 'Publishing...' : 'Publish Website'}
                    </button>
                     <button
                        onClick={handleSaveAndShare}
                        disabled={isLoading || isPublishing}
                        className="w-full bg-gradient-to-br from-teal-500 to-teal-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-teal-500/20 hover:shadow-xl hover:shadow-teal-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
                    >
                        <Icon name="share" className="w-5 h-5 mr-2" />
                        Save & Share
                    </button>
                </div>
              </div>

              <div className="bg-slate-900 rounded-lg h-[70vh] flex flex-col">
                {explanation && (
                    <div className="bg-slate-800 p-3 border-b border-slate-700 flex items-start gap-3 text-sm rounded-t-lg">
                         <Icon name="magic" className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                         <div className="text-slate-300">
                             <span className="font-bold text-purple-300 block mb-1">AI Assistant:</span>
                             {explanation}
                         </div>
                    </div>
                )}
                <div className={`bg-slate-700 p-2 flex items-center justify-between ${explanation ? '' : 'rounded-t-lg'}`}>
                  <div className="flex space-x-1 border border-slate-600 rounded-lg p-1">
                      <button onClick={() => setActiveTab('preview')} className={`px-3 py-1 text-sm rounded-md ${activeTab === 'preview' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-600'}`}>Preview</button>
                      <button onClick={() => setActiveTab('code')} className={`px-3 py-1 text-sm rounded-md ${activeTab === 'code' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-600'}`}>Code</button>
                  </div>
                  <div className="flex items-center space-x-2">
                    {activeTab === 'code' && (
                        <button onClick={handleCopyCode} className="flex items-center px-3 py-1 text-sm bg-slate-800 hover:bg-slate-600 rounded-md">
                            <Icon name="copy" className="w-4 h-4 mr-2" />
                            {copyButtonText}
                        </button>
                    )}
                    {activeTab === 'preview' && (
                        <button onClick={() => setIsPreviewFullScreen(true)} className="flex items-center p-2 text-sm bg-slate-800 hover:bg-slate-600 rounded-md" title="Fullscreen Preview">
                           <Icon name="fullscreen" className="w-4 h-4" />
                        </button>
                    )}
                   </div>
                </div>
                <div className="flex-1 relative">
                  {isLoading && <div className="absolute inset-0 bg-slate-900/80 flex items-center justify-center z-10"><p className="text-slate-400">{loadingMessage}</p></div>}
                  
                  {activeTab === 'preview' ? (
                    <iframe
                      srcDoc={generatedHtml}
                      title="AI Generated Website"
                      className="w-full h-full border-none bg-white"
                      sandbox="allow-scripts"
                    />
                  ) : (
                    <pre className="w-full h-full overflow-auto p-4 text-sm bg-[#1e1e1e] text-white font-mono">
                      <code>{generatedHtml}</code>
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default WebsiteBuilderView;