import React, { useState, useCallback, useEffect } from 'react';
import { generateTextStream, getApiKey } from '../lib/api';
import Icon from './Icon';
import { AppView, logActivity } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-CodeAssistant';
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

// Renders AI response, handling markdown for code blocks and bold text.
const renderAIResponse = (text: string) => {
    if (!text) return null;

    const parts = text.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
        if (part.startsWith('```') && part.endsWith('```')) {
            const langMatch = part.match(/^```(\w*)\n/);
            const language = langMatch ? langMatch[1] : '';
            const codeContent = part.substring((langMatch ? langMatch[0].length : 3), part.length - 3).trim();
            
            return (
                <div key={index} className="relative bg-slate-950 rounded-md my-2 font-mono">
                    <div className="text-xs text-slate-400 px-3 py-1 bg-slate-800 rounded-t-md flex justify-between items-center">
                        <span>{language || 'code'}</span>
                        <button 
                            onClick={() => navigator.clipboard.writeText(codeContent)}
                            className="text-slate-400 hover:text-white transition-colors text-xs flex items-center"
                        >
                            <Icon name="copy" className="w-3 h-3 mr-1" /> Copy
                        </button>
                    </div>
                    <pre className="p-3 overflow-x-auto">
                        <code>{codeContent}</code>
                    </pre>
                </div>
            );
        }

        const textParts = part.split(/(\*\*.*?\*\*)/g);
        return textParts.map((textPart, textIndex) => {
            if (textPart.startsWith('**') && textPart.endsWith('**')) {
                return <strong key={`${index}-${textIndex}`} className="font-bold text-slate-100">{textPart.slice(2, -2)}</strong>;
            }
            return textPart;
        });
    });
};

const CodeAssistantView: React.FC = () => {
  const [prompt, setPrompt] = useState(
`# Example: Generate a Python function to fetch weather data
# Your prompt could be: "Write a Python function to get weather data for a city"`
  );
  const [generatedCode, setGeneratedCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'generate' | 'explain' | 'debug'>('generate');
  const [copyStatus, setCopyStatus] = useState('Copy Code');
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentPrompts(JSON.parse(stored));
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt or some code to proceed.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setGeneratedCode('');

    const updatedPrompts = updateRecentPrompts(prompt, RECENT_PROMPTS_KEY);
    setRecentPrompts(updatedPrompts);
    logActivity(AppView.CODE_ASSISTANT, `Used Code Assistant: ${activeTab}`, prompt);

    try {
      if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
      }
      
      let fullPrompt = '';
      switch(activeTab) {
        case 'generate':
          fullPrompt = `Generate a code snippet for the following request. Only return the raw code, with no explanation or markdown formatting.\n\nRequest: "${prompt}"`;
          break;
        case 'explain':
          fullPrompt = `Explain the following code snippet in a clear and concise way. Use Markdown for formatting: **bold key terms** and wrap code in \`\`\`language\n...\`\`\` blocks.\n\nCode:\n\`\`\`\n${prompt}\n\`\`\``;
          break;
        case 'debug':
           fullPrompt = `Debug the following code snippet and provide a corrected version. Explain the error and the fix. Use Markdown for formatting: **bold key terms** and wrap code in \`\`\`language\n...\`\`\` blocks.\n\nCode:\n\`\`\`\n${prompt}\n\`\`\``;
           break;
      }

      const stream = generateTextStream(fullPrompt);

      let responseText = '';
      for await (const chunk of stream) {
        responseText += chunk;
        setGeneratedCode(responseText);
      }
      
      if (activeTab === 'generate') {
          const codeBlockRegex = /^\s*```(?:\w*\n)?([\s\S]*?)```\s*$/;
          const match = responseText.match(codeBlockRegex);
          if (match && match[1]) {
              setGeneratedCode(match[1].trim());
          }
      }
    } catch (err) {
      console.error("Code Assistant Error:", err);
      let friendlyMessage = 'An unexpected error occurred while processing your request.';
      if (err instanceof Error) {
        friendlyMessage = err.message.substring(0, 200);
      }
      setError(friendlyMessage);
    } finally {
      setIsLoading(false);
    }
  }, [prompt, activeTab]);

  const handleCopyGeneratedCode = () => {
      if (!generatedCode) return;
      navigator.clipboard.writeText(generatedCode).then(() => {
          setCopyStatus('Copied!');
          setTimeout(() => setCopyStatus('Copy Code'), 2000);
      });
  };

  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="code" className="w-8 h-8 mr-3 text-blue-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Code Assistant</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Generate, debug, and explain code in any language. Your smart coding partner.
        </p>

        <div className="bg-slate-900 rounded-lg font-mono text-sm shadow-inner">
          <div className="bg-slate-700 p-2 flex items-center justify-between rounded-t-lg">
             <div className="flex items-center">
                <div className="flex space-x-2">
                  <div className="w-3 h-3 rounded-full bg-red-500"></div>
                  <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                  <div className="w-3 h-3 rounded-full bg-green-500"></div>
                </div>
                <span className="ml-4 text-slate-300">editor.js</span>
             </div>
          </div>
          <textarea
            className="w-full h-80 bg-transparent p-4 text-green-400 focus:outline-none resize-y"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter your code or prompt here..."
          />
        </div>
        
        {recentPrompts.length > 0 && (
          <div className="mt-4 flex items-center gap-2 flex-wrap">
            <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
            {recentPrompts.map((p, i) => (
              <button
                key={i}
                onClick={() => setPrompt(p)}
                className="bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors truncate max-w-xs"
                title={p}
              >
                {p}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2 border border-slate-700 rounded-lg p-1">
          <button onClick={() => setActiveTab('generate')} className={`flex-1 font-bold py-2 px-4 rounded-md transition-colors ${activeTab === 'generate' ? 'bg-blue-600 text-white' : 'hover:bg-slate-700'}`}>
            Generate Code
          </button>
          <button onClick={() => setActiveTab('explain')} className={`flex-1 font-bold py-2 px-4 rounded-md transition-colors ${activeTab === 'explain' ? 'bg-green-600 text-white' : 'hover:bg-slate-700'}`}>
            Explain Code
          </button>
          <button onClick={() => setActiveTab('debug')} className={`flex-1 font-bold py-2 px-4 rounded-md transition-colors ${activeTab === 'debug' ? 'bg-yellow-600 text-white' : 'hover:bg-slate-700'}`}>
            Debug Code
          </button>
        </div>

        <button 
          onClick={handleGenerate} 
          disabled={isLoading}
          className="w-full mt-4 bg-gradient-to-br from-purple-500 to-purple-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center">
           {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
           {isLoading ? 'Processing...' : 'Run Assistant'}
        </button>

        {error && (
            <div className="mt-4 p-4 bg-red-900/30 text-red-200 border border-red-800/50 rounded-lg flex items-start animate-fade-in">
                <div className="flex-shrink-0 mt-0.5 mr-3">
                     <svg className="w-5 h-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                </div>
                <div>
                    <h4 className="font-bold text-sm mb-1">Generation Failed</h4>
                    <p className="text-sm opacity-90">{error}</p>
                </div>
            </div>
        )}

        {generatedCode && (
          <div className="mt-6">
            <h3 className="text-lg font-bold mb-2">AI Response:</h3>
            <div className="bg-slate-900 rounded-lg p-4 text-white text-sm">
              {activeTab === 'generate' ? (
                <div className="relative font-mono">
                  <button 
                    onClick={handleCopyGeneratedCode}
                    className="absolute top-2 right-2 text-slate-400 hover:text-white transition-colors text-xs flex items-center bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-md z-10"
                  >
                    <Icon name="copy" className="w-3 h-3 mr-1" /> {copyStatus}
                  </button>
                  <pre className="whitespace-pre-wrap overflow-x-auto pt-8">
                    <code>
                      {generatedCode}
                      {isLoading && <span className="inline-block w-2 h-4 bg-slate-400 animate-pulse ml-1 align-bottom" />}
                    </code>
                  </pre>
                </div>
              ) : (
                <div className="whitespace-pre-wrap font-sans text-slate-300">
                  {renderAIResponse(generatedCode)}
                  {isLoading && <span className="inline-block w-2 h-4 bg-slate-400 animate-pulse ml-1 align-bottom" />}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CodeAssistantView;