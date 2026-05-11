import React, { useState, useEffect, useCallback } from 'react';
import { generateTextStream, getApiKey } from '../lib/api';
import { GroundingSource, AppView, logActivity } from '../types';
import Icon from './Icon';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-Recommendations';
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

interface Location {
  latitude: number;
  longitude: number;
}

const renderWithBold = (text: string | null) => {
    if (!text) return null;
    return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        return part;
    });
};

const RecommendationsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState<string | null>(null);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [location, setLocation] = useState<Location | null>(null);
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  
  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setError(null); // Clear previous location errors
      },
      (err) => {
        console.warn(`Geolocation error: ${err.message}`);
        let errorMessage = "Could not get your location. Place-based recommendations may be less accurate.";
        // Check for specific error code for permission denied
        if (err.code === 1) { // PERMISSION_DENIED
          errorMessage = "You've denied location access. To get local recommendations, please enable location permissions for this site in your browser settings.";
        }
        setError(errorMessage);
      }
    );
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentQueries(JSON.parse(stored));
    }
  }, []);

  const getRecommendations = useCallback(async () => {
    if (!query.trim()) {
      setError("Please enter a query.");
      return;
    }
    setIsLoading(true);
    // Keep location error if it exists, but clear API errors
    setError(prev => (prev && prev.includes("location")) ? prev : null);
    setResponse(null);
    setSources([]);

    const updatedQueries = updateRecentPrompts(query, RECENT_PROMPTS_KEY);
    setRecentQueries(updatedQueries);
    logActivity(AppView.RECOMMENDATIONS, 'Fetched Recommendations', query);

    try {
      if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
      }
      const isPlaceQuery = /nearby|restaurants|attractions|services|places/i.test(query);
      
      let fullQuery = `${query}. In your response, please **bold the most important information** using Markdown (**text**).`;
      if (isPlaceQuery && location) {
        fullQuery += ` The user's approximate location is latitude ${location.latitude}, longitude ${location.longitude}. Consider nearby options.`;
      }

      const stream = generateTextStream(fullQuery);

      let fullResponse = '';
      for await (const chunk of stream) {
          fullResponse += chunk;
          setResponse(fullResponse);
      }

      // Note: Grounding/search sources are not available with the custom backend
      setSources([]);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred while fetching recommendations.");
    } finally {
      setIsLoading(false);
    }
  }, [query, location]);
  
  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="recommendations" className="w-8 h-8 mr-3 text-pink-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Product & Place Recommendations</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Your smart assistant for shopping and local discovery. Get real-time recommendations grounded in Google Search and Maps.
        </p>

        <div className="space-y-2 mb-6">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., 'best noise-cancelling headphones' or 'good italian restaurants nearby'"
              className="flex-1 bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-pink-500 focus:outline-none transition-shadow"
            />
            <button
              onClick={getRecommendations}
              disabled={isLoading}
              className="bg-gradient-to-br from-pink-500 to-pink-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-pink-500/20 hover:shadow-xl hover:shadow-pink-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
            >
              {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
              {isLoading ? 'Searching...' : 'Get Recommendations'}
            </button>
          </div>
          {recentQueries.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap !pt-1">
                  <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
                  {recentQueries.map((q, i) => (
                  <button
                      key={i}
                      onClick={() => setQuery(q)}
                      className="bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors truncate max-w-xs"
                      title={q}
                  >
                      {q}
                  </button>
                  ))}
              </div>
            )}
        </div>

        {error && <div className="mb-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}

        <div className="bg-slate-900 p-4 rounded-lg">
          {isLoading && !response && <p className="text-slate-400">Fetching the latest information for you...</p>}
          {response && (
            <div>
              <h3 className="font-bold text-lg mb-2">AI Response</h3>
              <p className="text-slate-300 whitespace-pre-wrap">{renderWithBold(response)}</p>
            </div>
          )}
          {sources.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-700">
              <h4 className="font-bold text-md mb-2">Sources:</h4>
              <ul className="space-y-2">
                {sources.map((source, index) => (
                  <li key={index}>
                    <a href={source.uri} target="_blank" rel="noopener noreferrer" className="flex items-center text-blue-400 hover:text-blue-300 hover:underline">
                      <Icon name="link" className="w-4 h-4 mr-2 flex-shrink-0" />
                      <span className="truncate">{source.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!isLoading && !response && <p className="text-slate-500">Your recommendations will appear here.</p>}
        </div>

      </div>
    </div>
  );
};

export default RecommendationsView;
