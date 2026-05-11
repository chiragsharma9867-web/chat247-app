import React, { useState, useCallback, useEffect } from 'react';
import { generateImage, editImage, getApiKey, generateText } from '../lib/api';
import Icon from './Icon';
import { AppView, logActivity } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-ImageGenerator';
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

const ImageGeneratorView: React.FC = () => {
  const [mode, setMode] = useState<'generate' | 'edit'>('generate');
  const [prompt, setPrompt] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);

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

  useEffect(() => {
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentPrompts(JSON.parse(stored));
    }
  }, []);

  useEffect(() => {
    if (mode === 'generate') {
      setImageFile(null);
      setImagePreview(null);
    }
    setGeneratedImage(null);
    setError(null);
  }, [mode]);

  const fileToBase64 = async (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
      reader.readAsDataURL(file);
    });
  };
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setGeneratedImage(null);
    }
  };

  const handleSubmit = useCallback(async (retryLevel = 0) => {
    if (mode === 'generate' && !prompt.trim()) {
      setError('Please provide a prompt to generate an image.');
      return;
    }
    if (mode === 'edit' && !imageFile) {
      setError('Please upload an image to edit.');
      return;
    }
     if (mode === 'edit' && !prompt.trim()) {
      setError('Please provide instructions on how to edit the image.');
      return;
    }

    setIsLoading(true);
    setError(null);
    if (retryLevel === 0) setGeneratedImage(null);

    if (prompt.trim() && retryLevel === 0) {
        const updatedPrompts = updateRecentPrompts(prompt, RECENT_PROMPTS_KEY);
        setRecentPrompts(updatedPrompts);
    }
    
    if (retryLevel === 0) {
      logActivity(AppView.IMAGE_GENERATOR, `${mode === 'generate' ? 'Generated' : 'Edited'} Image`, prompt);
    }

    try {
      if (!getApiKey()) {
          throw new Error("No API key configured. Please set your API key in Settings.");
      }
      
      let activePrompt = prompt;
      if (retryLevel === 1) {
          activePrompt = await simplifyPrompt(prompt);
          console.log("Retry Level 1 - Simplified prompt:", activePrompt);
      }

      if (mode === 'edit' && imageFile) {
        const imageData = await fileToBase64(imageFile);
        const result = await editImage(activePrompt, imageData, imageFile.type);
        const imageUrl = `data:${result.mimeType};base64,${result.imageData}`;
        setGeneratedImage(imageUrl);
      } else {
        const result = await generateImage(activePrompt);
        const imageUrl = `data:${result.mimeType};base64,${result.imageData}`;
        setGeneratedImage(imageUrl);
      }
      
    } catch (err: any) {
      console.error(err);
      const errorMessage = err.message || String(err);
      
      if (errorMessage.includes("429") || errorMessage.includes("quota")) {
        setError("Quota Exceeded (429). You have reached the daily limit. Limits reset every 24 hours.");
      } else if (errorMessage.includes("403")) {
        setError("Permission Denied (403). Please check your API key permissions.");
      } else {
        // Retry with simplified prompt
        if (retryLevel < 1 && prompt.length > 5) {
          console.warn("Generation failed, retrying with simplified prompt...");
          handleSubmit(retryLevel + 1);
          return;
        }
        setError(errorMessage || 'An error occurred while generating the image.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [prompt, imageFile, mode]);

  return (
    <div className="animate-fade-in">
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="image" className="w-8 h-8 mr-3 text-cyan-400" />
          <h2 className="text-xl sm:text-2xl font-bold">Image Generation & Editing</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Create stunning AI art from text prompts, or upload your own image to edit, enhance, or transform it with instructions.
        </p>

        <div className="flex space-x-1 border border-slate-700 rounded-lg p-1 mb-6 max-w-sm">
            <button onClick={() => setMode('generate')} className={`flex-1 font-bold py-2 px-4 rounded-md transition-colors ${mode === 'generate' ? 'bg-cyan-600 text-white' : 'hover:bg-slate-700'}`}>
                Generate
            </button>
            <button onClick={() => setMode('edit')} className={`flex-1 font-bold py-2 px-4 rounded-md transition-colors ${mode === 'edit' ? 'bg-cyan-600 text-white' : 'hover:bg-slate-700'}`}>
                Edit
            </button>
        </div>

        <div className="space-y-4">
           {mode === 'edit' && (
            <div className="w-full h-48 bg-slate-900 rounded-lg flex items-center justify-center border-2 border-dashed border-slate-600 animate-fade-in-zoom">
              {imagePreview ? (
                  <img src={imagePreview} alt="Upload preview" className="max-h-full max-w-full object-contain rounded-md" />
              ) : (
                  <label htmlFor="image-upload" className="cursor-pointer text-center text-slate-400 hover:text-cyan-400 p-4">
                    <Icon name="upload" className="w-12 h-12 mx-auto mb-2" />
                    Upload an image to edit
                    <input id="image-upload" type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                  </label>
              )}
            </div>
           )}
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-cyan-500 focus:outline-none transition-shadow"
            placeholder={
              mode === 'edit' 
                ? "Describe how you want to edit the image... e.g., 'Add a retro filter' or 'Remove the person in the background'" 
                : "Describe the image you want to create... e.g., 'a photorealistic image of a cat wearing a spacesuit on Mars'"
            }
          />
          {recentPrompts.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap !-mt-1 pb-2">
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
            onClick={() => handleSubmit()}
            disabled={isLoading}
            className="w-full bg-gradient-to-br from-cyan-500 to-cyan-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-cyan-500/20 hover:shadow-xl hover:shadow-cyan-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
          >
            {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>}
            {isLoading ? 'Generating...' : (mode === 'edit' ? 'Apply Edits' : 'Generate Image')}
          </button>
        </div>

        {error && <div className="mt-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}
        
        <div className="mt-6">
            <h3 className="font-bold text-lg mb-2">Result</h3>
            <div className="w-full aspect-square bg-slate-900 rounded-lg flex items-center justify-center">
                {generatedImage ? (
                    <img src={generatedImage} alt="Generated art" className="max-h-full max-w-full object-contain rounded-md" />
                ) : (
                    <p className="text-slate-500">{isLoading ? 'Your image is being created...' : 'Generated image will appear here'}</p>
                )}
            </div>
        </div>

      </div>
    </div>
  );
};

export default ImageGeneratorView;
