import React, { useState, useCallback, useEffect } from 'react';
import { generateTextStream, getApiKey } from '../lib/api';
import Icon from './Icon';
import { AppView, logActivity } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-EducationalTools';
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

const renderWithBold = (text: string) => {
    if (!text) return null;
    return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        return part;
    });
};

const EducationalToolsView: React.FC = () => {
  const [topic, setTopic] = useState('');
  const [explanation, setExplanation] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentTopics, setRecentTopics] = useState<string[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentTopics(JSON.parse(stored));
    }
  }, []);

  const handleExplain = useCallback(async () => {
    if (!topic.trim()) {
      setError('Please enter a topic to explain.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setExplanation('');

    const updatedTopics = updateRecentPrompts(topic, RECENT_PROMPTS_KEY);
    setRecentTopics(updatedTopics);
    logActivity(AppView.EDUCATIONAL_TOOLS, 'Explained Topic', topic);

    try {
      if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
      }
      const stream = generateTextStream(
        `Explain the following topic in a clear and easy-to-understand way, as if you were a helpful tutor. **Bold the most important concepts and keywords** using Markdown (**keyword**).: "${topic}"`
      );
      
      let fullText = '';
      for await (const chunk of stream) {
          fullText += chunk;
          setExplanation(fullText);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred while fetching the explanation.');
    } finally {
      setIsLoading(false);
    }
  }, [topic]);

  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="education" className="w-8 h-8 mr-3 text-orange-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Educational Tools</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Your personal AI tutor. Generate quizzes, create flashcards, get step-by-step explanations for complex topics, and prepare for exams.
        </p>

        <div className="mb-6 space-y-2">
          <label htmlFor="topic" className="block text-sm font-medium text-slate-300">What would you like to learn about today?</label>
          <input
            id="topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-orange-500 focus:outline-none transition-shadow"
            placeholder="e.g., 'Quantum Physics', 'JavaScript Promises', 'The French Revolution'"
          />
          {recentTopics.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap !pt-1">
                  <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
                  {recentTopics.map((t, i) => (
                  <button
                      key={i}
                      onClick={() => setTopic(t)}
                      className="bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors truncate max-w-xs"
                      title={t}
                  >
                      {t}
                  </button>
                  ))}
              </div>
            )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button className="bg-orange-600/50 hover:bg-orange-600/70 text-white font-bold py-4 px-4 rounded-lg transition-all transform hover:scale-105 cursor-not-allowed" disabled>
            Generate Quiz (Soon)
          </button>
          <button className="bg-orange-600/50 hover:bg-orange-600/70 text-white font-bold py-4 px-4 rounded-lg transition-all transform hover:scale-105 cursor-not-allowed" disabled>
            Create Flashcards (Soon)
          </button>
          <button 
            onClick={handleExplain}
            disabled={isLoading}
            className="bg-gradient-to-br from-orange-500 to-orange-600 text-white font-bold py-4 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-orange-500/20 hover:shadow-xl hover:shadow-orange-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center">
             {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
            {isLoading ? 'Explaining...' : 'Explain It To Me'}
          </button>
        </div>

        {error && <div className="mt-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}

        <div className="mt-8 bg-slate-900 p-4 rounded-lg min-h-[200px]">
            <h3 className="font-bold text-lg mb-2 text-orange-300">Explanation</h3>
            {isLoading && !explanation && <p className="text-slate-400">Generating your explanation...</p>}
            {explanation ? (
                <p className="text-slate-300 whitespace-pre-wrap">{renderWithBold(explanation)}</p>
            ) : (
                !isLoading && <p className="text-slate-500">The explanation for your topic will appear here.</p>
            )}
        </div>
      </div>
    </div>
  );
};

export default EducationalToolsView;
