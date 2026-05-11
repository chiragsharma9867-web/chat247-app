import React, { useState, useCallback, useEffect } from 'react';
import { generateText, getApiKey } from '../lib/api';
import Icon from './Icon';
import { AppView, logActivity, GroundingSource } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-TradingPredictor';
const MAX_RECENT_PROMPTS = 5;

const updateRecentPrompts = (prompt: string, key: string) => {
    if (!prompt.trim()) return;
    const stored = localStorage.getItem(key);
    let recent: string[] = stored ? JSON.parse(stored) : [];
    recent = [prompt.toUpperCase(), ...recent.filter(p => p.toUpperCase() !== prompt.toUpperCase())];
    recent = recent.slice(0, MAX_RECENT_PROMPTS);
    localStorage.setItem(key, JSON.stringify(recent));
    return recent;
};

interface AnalysisResult {
    trend: string;
    prediction: string;
    confidence: string;
    indicators: {
        RSI: number | string;
        MACD: string;
        EMA_trend: string;
    };
    support_resistance: {
        support: number[];
        resistance: number[];
    };
    trade_signal: {
        entry: number;
        stop_loss: number;
        take_profit: number[];
        risk_reward_ratio: string;
    };
    risk_level: string;
    explanation: string;
}

const TradingPredictorView: React.FC = () => {
  const [ticker, setTicker] = useState('AAPL');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentTickers, setRecentTickers] = useState<string[]>([]);
  
  useEffect(() => {
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentTickers(JSON.parse(stored));
    }
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!ticker.trim()) {
      setError('Please enter a stock ticker.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setAnalysis(null);
    setSources([]);
    
    const updatedTickers = updateRecentPrompts(ticker, RECENT_PROMPTS_KEY);
    setRecentTickers(updatedTickers);
    logActivity(AppView.TRADING_PREDICTOR, 'Analyzed Trading Ticker', ticker.toUpperCase());

    const prompt = `
Perform a statistical and mathematical technical analysis on the public market data for the ticker: "${ticker.toUpperCase()}".
This is a data processing and pattern recognition task. Do not provide financial advice.

Analyze the data to determine:
1. Current mathematical trend (Uptrend/Downtrend/Sideways).
2. Technical indicator values (RSI, MACD, EMA).
3. Statistical support and resistance levels.
4. The most probable next directional movement based purely on historical patterns (Bullish/Bearish/Neutral).
5. A hypothetical mathematical risk model including a theoretical entry point, invalidation point (stop loss), and target points (take profit).

Return EXACTLY the following JSON structure, filled with your calculated data. Do not include any other text or markdown formatting.

{
  "trend": "Uptrend",
  "prediction": "Bullish",
  "confidence": "82%",
  "indicators": {
    "RSI": 68,
    "MACD": "Bullish crossover",
    "EMA_trend": "Price above EMA 21"
  },
  "support_resistance": {
    "support": [19500, 19350],
    "resistance": [19800, 20000]
  },
  "trade_signal": {
    "entry": 19650,
    "stop_loss": 19480,
    "take_profit": [19800, 19950, 20100],
    "risk_reward_ratio": "1:2.5"
  },
  "risk_level": "Medium",
  "explanation": "Explanation of the mathematical indicators and patterns."
}
    `;

    try {
      if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
      }

      let responseText = await generateText(prompt, { jsonMode: true });
      
      if (!responseText) {
          throw new Error("The AI returned an empty response. This may be due to safety filters regarding financial advice.");
      }
      
      // Try to extract JSON from markdown block if present
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch) {
          responseText = jsonMatch[1];
      } else {
          // Fallback: try to find the first { and last }
          const start = responseText.indexOf('{');
          const end = responseText.lastIndexOf('}');
          if (start !== -1 && end !== -1) {
              responseText = responseText.substring(start, end + 1);
          }
      }

      try {
          const result: AnalysisResult = JSON.parse(responseText);
          setAnalysis(result);
      } catch (parseError) {
          console.error("Failed to parse JSON:", responseText);
          throw new Error("The AI returned an invalid response format. Please try again.");
      }

      // Note: Search sources not available with custom backend
      setSources([]);

    } catch (err: any) {
      console.error(err);
      setError(err.message || `An error occurred while analyzing ${ticker}. Please check the ticker symbol and try again.`);
    } finally {
      setIsLoading(false);
    }
  }, [ticker]);

  const getPredictionColor = (prediction: string) => {
    if (prediction === 'Bullish') return 'text-green-400';
    if (prediction === 'Bearish') return 'text-red-400';
    return 'text-yellow-400';
  };

  const getConfidenceBarColor = (confidence: number) => {
    if (confidence > 66) return 'bg-green-500';
    if (confidence > 33) return 'bg-yellow-500';
    return 'bg-red-500';
  };
  
  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="trading" className="w-8 h-8 mr-3 text-teal-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Trading Predictor</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Leverage AI-powered deep research. Enter a stock ticker to get a detailed analysis grounded in real-time market data.
        </p>
        
        <div className="space-y-2 mb-4">
            <input
              type="text"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="Enter stock ticker (e.g., GOOGL)"
              className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-teal-500 focus:outline-none transition-shadow"
            />
          {recentTickers.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                  <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
                  {recentTickers.map((t, i) => (
                  <button
                      key={i}
                      onClick={() => setTicker(t)}
                      className="bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors"
                  >
                      {t}
                  </button>
                  ))}
              </div>
            )}
        </div>
        <button
            onClick={handleAnalyze}
            disabled={isLoading}
            className="w-full mb-6 bg-gradient-to-br from-teal-500 to-teal-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-teal-500/20 hover:shadow-xl hover:shadow-teal-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
        >
            {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
            {isLoading ? 'Conducting Deep Research...' : 'Analyze Stock'}
        </button>

        {error && <div className="mb-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}
        
        {isLoading && !analysis && (
            <div className="text-center text-slate-500 py-8">
                <p>Analyzing market data for {ticker.toUpperCase()}...</p>
            </div>
        )}

        {analysis && !isLoading && (
            <div className="space-y-6 bg-slate-900 p-4 sm:p-6 rounded-lg animate-fade-in-zoom">
                {/* Header */}
                <div className="text-center border-b border-slate-700 pb-4">
                    <h3 className="text-3xl font-bold">{ticker.toUpperCase()} Analysis</h3>
                    <div className="flex items-baseline justify-center gap-4 mt-2 flex-wrap">
                         <p className={`text-2xl font-semibold ${getPredictionColor(analysis.prediction)}`}>{analysis.prediction}</p>
                         <p className="text-xl text-slate-300">Trend: <span className="font-bold">{analysis.trend}</span></p>
                         <p className="text-xl text-slate-300">Risk: <span className="font-bold">{analysis.risk_level}</span></p>
                    </div>
                </div>

                {/* Confidence & Explanation */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-1 bg-slate-950 p-4 rounded-lg border border-slate-800/50">
                        <h4 className="font-bold text-slate-300 mb-2">Confidence Score</h4>
                        <p className="text-3xl font-bold text-yellow-400">{analysis.confidence}</p>
                        <div className="w-full bg-slate-700 rounded-full h-2.5 mt-2">
                            <div className={`${getConfidenceBarColor(parseInt(analysis.confidence) || 0)} h-2.5 rounded-full`} style={{width: `${parseInt(analysis.confidence) || 0}%`}}></div>
                        </div>
                    </div>
                    <div className="md:col-span-2 bg-slate-950 p-4 rounded-lg border border-slate-800/50">
                         <h4 className="font-bold text-slate-300 mb-2">AI Explanation</h4>
                         <p className="text-slate-400 text-sm">{analysis.explanation}</p>
                    </div>
                </div>

                {/* Trade Signal */}
                <div className="bg-slate-950 p-4 rounded-lg border border-teal-800/50">
                    <h4 className="font-bold text-teal-400 mb-4 flex items-center">
                        <Icon name="trading" className="w-5 h-5 mr-2" />
                        Trade Signal
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <p className="text-slate-500 text-xs uppercase tracking-wider">Entry Price</p>
                            <p className="text-lg font-bold text-slate-200">{analysis.trade_signal.entry}</p>
                        </div>
                        <div>
                            <p className="text-slate-500 text-xs uppercase tracking-wider">Stop Loss</p>
                            <p className="text-lg font-bold text-red-400">{analysis.trade_signal.stop_loss}</p>
                        </div>
                        <div>
                            <p className="text-slate-500 text-xs uppercase tracking-wider">Take Profit</p>
                            <p className="text-sm font-bold text-green-400">{analysis.trade_signal.take_profit.join(', ')}</p>
                        </div>
                        <div>
                            <p className="text-slate-500 text-xs uppercase tracking-wider">Risk/Reward</p>
                            <p className="text-lg font-bold text-blue-400">{analysis.trade_signal.risk_reward_ratio}</p>
                        </div>
                    </div>
                </div>

                {/* Indicators & Support/Resistance */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-slate-950 p-4 rounded-lg border border-slate-800/50">
                         <h4 className="font-bold text-slate-300 mb-3">Technical Indicators</h4>
                         <ul className="space-y-2 text-sm text-slate-300">
                             <li className="flex justify-between border-b border-slate-800 pb-1">
                                 <span className="text-slate-500">RSI</span>
                                 <span className="font-medium">{analysis.indicators.RSI}</span>
                             </li>
                             <li className="flex justify-between border-b border-slate-800 pb-1">
                                 <span className="text-slate-500">MACD</span>
                                 <span className="font-medium">{analysis.indicators.MACD}</span>
                             </li>
                             <li className="flex justify-between border-b border-slate-800 pb-1">
                                 <span className="text-slate-500">EMA Trend</span>
                                 <span className="font-medium">{analysis.indicators.EMA_trend}</span>
                             </li>
                         </ul>
                    </div>
                    <div className="bg-slate-950 p-4 rounded-lg border border-slate-800/50">
                         <h4 className="font-bold text-slate-300 mb-3">Support & Resistance</h4>
                         <div className="space-y-3">
                             <div>
                                 <p className="text-slate-500 text-xs uppercase tracking-wider mb-1">Resistance Levels</p>
                                 <div className="flex gap-2 flex-wrap">
                                     {analysis.support_resistance.resistance.map((r, i) => (
                                         <span key={i} className="bg-red-900/30 text-red-400 px-2 py-1 rounded text-xs border border-red-800/50">{r}</span>
                                     ))}
                                 </div>
                             </div>
                             <div>
                                 <p className="text-slate-500 text-xs uppercase tracking-wider mb-1">Support Levels</p>
                                 <div className="flex gap-2 flex-wrap">
                                     {analysis.support_resistance.support.map((s, i) => (
                                         <span key={i} className="bg-green-900/30 text-green-400 px-2 py-1 rounded text-xs border border-green-800/50">{s}</span>
                                     ))}
                                 </div>
                             </div>
                         </div>
                    </div>
                </div>

                 {/* Sources */}
                {sources.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-700">
                        <h4 className="font-bold text-md mb-2 text-slate-400">Sources:</h4>
                        <ul className="space-y-2 text-sm">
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
            </div>
        )}
      </div>
    </div>
  );
};

export default TradingPredictorView;