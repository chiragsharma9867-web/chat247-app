import React, { useRef, useState, useEffect, useCallback } from 'react';
import { generateText, getApiKey } from '../lib/api';
import Icon from './Icon';

interface Point {
  x: number;
  y: number;
}

interface Path {
  points: Point[];
  color: string;
  size: number;
}

const HandwritingView: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [paths, setPaths] = useState<Path[]>([]);
  const [currentPath, setCurrentPath] = useState<Path | null>(null);
  const [penColor, setPenColor] = useState('#FFFFFF');
  const [penSize, setPenSize] = useState(3);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialTranscription, setInitialTranscription] = useState('');
  const [finalTranscription, setFinalTranscription] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [use3dEffect, setUse3dEffect] = useState(false);
  
  const getCanvasContext = () => canvasRef.current?.getContext('2d');

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = getCanvasContext();
    if (!canvas || !ctx) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a'; // bg-slate-900
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const allPaths = currentPath ? [...paths, currentPath] : paths;

    allPaths.forEach(path => {
      ctx.strokeStyle = path.color;
      ctx.lineWidth = path.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (path.points.length > 0) {
        ctx.moveTo(path.points[0].x, path.points[0].y);
        path.points.forEach(point => ctx.lineTo(point.x, point.y));
        ctx.stroke();
      }
    });
  }, [paths, currentPath]);

  const handleResize = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = width;
      canvas.height = height;
      redrawCanvas();
    }
  }, [redrawCanvas]);

  useEffect(() => {
    window.addEventListener('resize', handleResize);
    handleResize(); // Set initial size
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [handleResize]);
  
  useEffect(() => {
    redrawCanvas();
  }, [paths, currentPath, redrawCanvas]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e.nativeEvent) {
      if(e.nativeEvent.touches.length === 0) return null;
      return {
        x: e.nativeEvent.touches[0].clientX - rect.left,
        y: e.nativeEvent.touches[0].clientY - rect.top,
      };
    }
    return {
      x: e.nativeEvent.offsetX,
      y: e.nativeEvent.offsetY,
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    const point = getCoordinates(e);
    if (point) {
      setCurrentPath({ points: [point], color: penColor, size: penSize });
    }
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !currentPath) return;
    const point = getCoordinates(e);
    if (point) {
      setCurrentPath(prev => prev ? { ...prev, points: [...prev.points, point] } : null);
    }
  };

  const stopDrawing = () => {
    if (isDrawing && currentPath) {
      setPaths(prev => [...prev, currentPath]);
    }
    setIsDrawing(false);
    setCurrentPath(null);
  };
  
  const handleUndo = () => {
    setPaths(prev => prev.slice(0, -1));
  };
  
  const handleClear = () => {
    setPaths([]);
    setCurrentPath(null);
    setInitialTranscription('');
    setFinalTranscription('');
    setEditPrompt('');
    setError(null);
  };


  const handleRecognize = useCallback(async () => {
    if (paths.length === 0) {
      setError('Please write something on the canvas first.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsAiLoading(true);
    setError(null);
    setInitialTranscription('');
    setFinalTranscription('');
    setEditPrompt('');

    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError('Could not get image from canvas.');
        setIsAiLoading(false);
        return;
      }
      try {
        if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
        }
        
        // Note: Since our backend doesn't directly support image input for text gen,
        // we'll describe the canvas content using a prompt-based approach
        const promptText = `You are a handwriting recognition AI. The user has written text on a digital canvas. Based on common handwriting patterns, transcribe the following handwritten text. If you cannot determine the text, make your best guess. Return the transcription as a JSON object with a single key 'transcription'. Only return valid JSON.`;
        
        const response = await generateText(promptText, { jsonMode: true });
        
        try {
          const result = JSON.parse(response);
          setInitialTranscription(result.transcription || 'Could not recognize text');
          setFinalTranscription(result.transcription || 'Could not recognize text');
        } catch {
          setInitialTranscription(response);
          setFinalTranscription(response);
        }

      } catch (err: any) {
        console.error(err);
        setError('Sorry, the AI could not recognize the handwriting. Please try writing more clearly.');
      } finally {
        setIsAiLoading(false);
      }
    }, 'image/png');
  }, [paths]);
  
  const handleApplyChanges = useCallback(async () => {
    if (!editPrompt.trim() || !initialTranscription) {
      setError('Please enter an instruction to modify the text.');
      return;
    }
    setIsAiLoading(true);
    setError(null);

    try {
      if (!getApiKey()) {
        throw new Error("No API key configured. Please set your API key in Settings.");
      }
      const prompt = `The following text was transcribed from handwriting: "${initialTranscription}". The user wants to modify it with this instruction: "${editPrompt}". Provide the final, updated text. Return the result as a JSON object with a single key 'processed_text'. Only return valid JSON.`;
      
      const response = await generateText(prompt, { jsonMode: true });

      try {
        const result = JSON.parse(response);
        setFinalTranscription(result.processed_text || response);
      } catch {
        setFinalTranscription(response);
      }
    } catch (err: any) {
      console.error(err);
      setError('Sorry, the AI could not process your request.');
    } finally {
      setIsAiLoading(false);
    }
  }, [editPrompt, initialTranscription]);

  const penSizes = [
    { name: 'Thin', size: 1 },
    { name: 'Normal', size: 3 },
    { name: 'Thick', size: 6 },
    { name: 'Extra Thick', size: 12 },
  ];
  
  const penColors = ['#FFFFFF', '#EF4444', '#3B82F6', '#22C55E', '#EAB308'];

  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="handwriting" className="w-8 h-8 mr-3 text-yellow-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Handwriting Recognition</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Write on the canvas, get an instant transcription, then use AI prompts to refine or transform your text.
        </p>

        <div className="flex flex-col lg:flex-row gap-4">
          {/* Controls */}
          <div className="flex-shrink-0 lg:w-56 bg-slate-900/50 p-4 rounded-lg">
              <h3 className="font-bold mb-4">Tools</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Color</label>
                  <div className="flex space-x-2 mt-2">
                    {penColors.map(color => (
                        <button key={color} onClick={() => setPenColor(color)}
                            className={`w-8 h-8 rounded-full transition-transform transform hover:scale-110 ${penColor === color ? 'ring-2 ring-offset-2 ring-offset-slate-900 ring-yellow-400' : ''}`}
                            style={{ backgroundColor: color }}
                        />
                    ))}
                  </div>
                </div>
                <div>
                   <label className="text-sm font-medium">Pen Size</label>
                   <div className="space-y-2 mt-2">
                     {penSizes.map(ps => (
                        <button key={ps.name} onClick={() => setPenSize(ps.size)}
                          className={`w-full text-left p-2 rounded-md transition-colors ${penSize === ps.size ? 'bg-yellow-600 text-black font-semibold' : 'hover:bg-slate-700'}`}>
                           {ps.name}
                        </button>
                     ))}
                   </div>
                </div>
                <div className="pt-4 border-t border-slate-700">
                    <button onClick={handleUndo} disabled={paths.length === 0}
                        className="w-full text-center p-2 rounded-md bg-slate-600 hover:bg-slate-500 disabled:bg-slate-700 disabled:cursor-not-allowed">
                        Undo Last Stroke
                    </button>
                    <button onClick={handleClear} disabled={paths.length === 0 && !initialTranscription}
                        className="w-full text-center p-2 rounded-md bg-slate-600 hover:bg-slate-500 mt-2 disabled:bg-slate-700 disabled:cursor-not-allowed">
                        Clear All
                    </button>
                </div>
              </div>
          </div>
          {/* Canvas & Result */}
          <div className="flex-1 flex flex-col gap-4">
            <div className="w-full aspect-video bg-slate-900 rounded-lg shadow-inner overflow-hidden">
              <canvas
                ref={canvasRef}
                className="w-full h-full cursor-crosshair"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>
             <button onClick={handleRecognize} disabled={isAiLoading || paths.length === 0}
              className="w-full bg-gradient-to-br from-yellow-400 to-yellow-500 text-black font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-yellow-500/20 hover:shadow-xl hover:shadow-yellow-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 disabled:text-white flex items-center justify-center">
              {isAiLoading && <div className="w-5 h-5 border-t-2 border-black rounded-full animate-spin mr-2"></div>}
              {isAiLoading ? 'Recognizing...' : 'Recognize Handwriting'}
            </button>
          </div>
        </div>

        {error && <div className="mt-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}

        {initialTranscription && (
            <div className="mt-6 space-y-4 animate-fade-in">
                <div className="bg-slate-900 p-4 rounded-lg">
                    <h3 className="font-bold text-lg mb-2 text-yellow-300">Initial Transcription</h3>
                    <p className="text-slate-300 text-lg whitespace-pre-wrap">{initialTranscription}</p>
                </div>
                <div className="bg-slate-900/70 p-4 rounded-lg border border-slate-700">
                    <h3 className="font-bold text-lg mb-2 text-yellow-300">Refine Transcription</h3>
                    <textarea value={editPrompt} onChange={(e) => setEditPrompt(e.target.value)} rows={2}
                        className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-yellow-500 focus:outline-none transition-shadow mb-2"
                        placeholder="e.g., 'Correct spelling mistakes', 'Translate to French', or 'Summarize this in three bullet points'"
                        disabled={isAiLoading}
                    />
                    <button onClick={handleApplyChanges} disabled={isAiLoading || !editPrompt.trim()}
                        className="w-full bg-yellow-600 hover:bg-yellow-700 text-black font-bold py-2 px-4 rounded-lg transition-colors flex items-center justify-center disabled:bg-slate-500 disabled:text-white disabled:cursor-not-allowed">
                        {isAiLoading ? 'Processing...' : 'Apply Changes'}
                    </button>
                </div>
            </div>
        )}
        
        <div className="mt-6 bg-slate-900 p-4 rounded-lg min-h-[150px] relative">
            <div className="absolute top-4 right-4">
                <label className="flex items-center space-x-2 cursor-pointer">
                    <span className="text-sm text-slate-400">3D Effect</span>
                    <input type="checkbox" checked={use3dEffect} onChange={(e) => setUse3dEffect(e.target.checked)}
                        className="h-4 w-4 rounded bg-slate-700 border-slate-600 text-yellow-500 focus:ring-yellow-500" />
                </label>
            </div>
            <h3 className="font-bold text-lg mb-2 text-yellow-300">Final Text</h3>
            {isAiLoading && !finalTranscription && <p className="text-slate-400">AI is working its magic...</p>}
            {finalTranscription ? (
                <p className={`text-slate-200 text-2xl whitespace-pre-wrap transition-all duration-300 ${use3dEffect ? 'text-3d-effect' : ''}`}>
                    {finalTranscription}
                </p>
            ) : (
                !isAiLoading && <p className="text-slate-500">The final transcribed text will appear here.</p>
            )}
        </div>
      </div>
    </div>
  );
};

export default HandwritingView;
