import React, { useState, useCallback, useEffect, useRef, useReducer } from 'react';
import { generateText, getApiKey } from '../lib/api';
import Icon from './Icon';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { AppView, logActivity } from '../types';

// --- TYPES & INTERFACES ---

type BlockType = 'text' | 'image' | 'shape';
type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'star';

interface BlockStyle {
  backgroundColor?: string;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string | number;
  textAlign?: 'left' | 'center' | 'right';
  border?: string;
  borderRadius?: string;
  opacity?: number;
  zIndex: number;
  boxShadow?: string;
  padding?: string;
}

interface SlideBlock {
  id: string;
  type: BlockType;
  shapeType?: ShapeType;
  content: string; // Text content or Image URL (base64)
  x: number; // Percent 0-100
  y: number; // Percent 0-100
  w: number; // Percent 0-100
  h: number; // Percent 0-100
  rotation: number; // Degrees
  style: BlockStyle;
}

interface Slide {
  id: string;
  background: string; // Hex or CSS gradient
  blocks: SlideBlock[];
  notes?: string;
}

interface UploadedFile {
  name: string;
  type: string;
  content: string; // Text content or Base64 for images
}

// --- CONSTANTS ---

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-PresentationCreator';
const AUTO_SAVE_KEY = 'chat247-presentation-autosave';

const COLORS = [
  '#FCA5A5', '#FDBA74', '#FDE047', '#86EFAC', '#67E8F9', '#93C5FD', '#C4B5FD', '#F0ABFC',
  '#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#D946EF',
  '#FFFFFF', '#94A3B8', '#475569', '#1E293B', '#000000', 'transparent'
];

const PREDEFINED_LAYOUTS: { name: string, blocks: Partial<SlideBlock>[] }[] = [
    {
        name: 'Title Slide',
        blocks: [
            { type: 'text', content: 'Presentation Title', x: 10, y: 35, w: 80, h: 20, style: { fontSize: 48, fontWeight: 'bold', textAlign: 'center', color: '#ffffff', zIndex: 1 } },
            { type: 'text', content: 'Subtitle goes here', x: 20, y: 60, w: 60, h: 10, style: { fontSize: 24, textAlign: 'center', color: '#cbd5e1', zIndex: 1 } }
        ]
    },
    {
        name: 'Title & Body',
        blocks: [
            { type: 'text', content: 'Slide Title', x: 5, y: 5, w: 90, h: 15, style: { fontSize: 36, fontWeight: 'bold', textAlign: 'left', color: '#ffffff', zIndex: 1 } },
            { type: 'text', content: '• Point 1\n• Point 2\n• Point 3', x: 5, y: 25, w: 90, h: 65, style: { fontSize: 20, textAlign: 'left', color: '#cbd5e1', zIndex: 1 } }
        ]
    },
    {
        name: 'Two Columns',
        blocks: [
            { type: 'text', content: 'Comparison Title', x: 5, y: 5, w: 90, h: 15, style: { fontSize: 36, fontWeight: 'bold', textAlign: 'center', color: '#ffffff', zIndex: 1 } },
            { type: 'text', content: 'Left Content', x: 5, y: 25, w: 42, h: 65, style: { fontSize: 18, textAlign: 'left', color: '#cbd5e1', zIndex: 1 } },
            { type: 'text', content: 'Right Content', x: 53, y: 25, w: 42, h: 65, style: { fontSize: 18, textAlign: 'left', color: '#cbd5e1', zIndex: 1 } }
        ]
    },
    {
        name: 'Image Left',
        blocks: [
            { type: 'text', content: 'Topic Title', x: 55, y: 10, w: 40, h: 15, style: { fontSize: 32, fontWeight: 'bold', textAlign: 'left', color: '#ffffff', zIndex: 1 } },
            { type: 'text', content: 'Descriptive text goes here.', x: 55, y: 30, w: 40, h: 60, style: { fontSize: 18, textAlign: 'left', color: '#cbd5e1', zIndex: 1 } },
            { type: 'shape', shapeType: 'rectangle', content: '', x: 5, y: 10, w: 45, h: 80, style: { backgroundColor: '#334155', zIndex: 0 } } // Placeholder for image
        ]
    },
     {
        name: 'Big Number',
        blocks: [
            { type: 'text', content: '50%', x: 10, y: 20, w: 80, h: 40, style: { fontSize: 120, fontWeight: 'bold', textAlign: 'center', color: '#3B82F6', zIndex: 1 } },
            { type: 'text', content: 'Growth Year over Year', x: 20, y: 65, w: 60, h: 10, style: { fontSize: 24, textAlign: 'center', color: '#ffffff', zIndex: 1 } }
        ]
    }
];

// --- HELPERS ---

const generateId = () => Math.random().toString(36).substr(2, 9);

const createDefaultSlide = (): Slide => ({
  id: generateId(),
  background: '#1E293B',
  blocks: [
    {
      id: generateId(),
      type: 'text',
      x: 10, y: 40, w: 80, h: 20, rotation: 0,
      content: 'Double Click to Edit Title',
      style: { color: '#FCA5A5', fontSize: 42, fontWeight: 'bold', textAlign: 'center', zIndex: 1 }
    }
  ]
});

// --- STATE MANAGEMENT (REDUCER) ---

interface State {
  slides: Slide[];
  currentSlideIndex: number;
  selectedBlockIds: string[];
  past: State[];
  future: State[];
}

type Action = 
  | { type: 'SET_STATE'; payload: Partial<State> }
  | { type: 'ADD_SLIDE' }
  | { type: 'DELETE_SLIDE'; payload: number }
  | { type: 'UPDATE_BLOCK'; payload: { slideIndex: number; blockId: string; updates: Partial<SlideBlock> } }
  | { type: 'ADD_BLOCK'; payload: { slideIndex: number; block: SlideBlock } }
  | { type: 'DELETE_BLOCK'; payload: { slideIndex: number; blockId: string } }
  | { type: 'APPLY_LAYOUT'; payload: { slideIndex: number; layoutName: string } }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'LOAD_PROJECT'; payload: { slides: Slide[] } };

const initialState: State = {
  slides: [createDefaultSlide()],
  currentSlideIndex: 0,
  selectedBlockIds: [],
  past: [],
  future: []
};

const reducer = (state: State, action: Action): State => {
  const withHistory = (newState: Partial<State>): State => ({
    ...state,
    ...newState,
    past: [...state.past, { slides: state.slides, currentSlideIndex: state.currentSlideIndex, selectedBlockIds: state.selectedBlockIds, past: [], future: [] }].slice(-20),
    future: []
  });

  switch (action.type) {
    case 'SET_STATE':
      return { ...state, ...action.payload };
    
    case 'ADD_SLIDE':
      return withHistory({
        slides: [...state.slides, createDefaultSlide()],
        currentSlideIndex: state.slides.length
      });
    
    case 'DELETE_SLIDE':
      if (state.slides.length <= 1) return state; 
      const newSlidesDel = state.slides.filter((_, i) => i !== action.payload);
      return withHistory({
        slides: newSlidesDel,
        currentSlideIndex: Math.min(state.currentSlideIndex, newSlidesDel.length - 1)
      });

    case 'UPDATE_BLOCK':
      const updatedSlides = [...state.slides];
      const slide = { ...updatedSlides[action.payload.slideIndex] };
      slide.blocks = slide.blocks.map(b => b.id === action.payload.blockId ? { ...b, ...action.payload.updates } : b);
      updatedSlides[action.payload.slideIndex] = slide;
      return withHistory({ slides: updatedSlides });

    case 'ADD_BLOCK':
      const slidesAddBlock = [...state.slides];
      slidesAddBlock[action.payload.slideIndex] = {
        ...slidesAddBlock[action.payload.slideIndex],
        blocks: [...slidesAddBlock[action.payload.slideIndex].blocks, action.payload.block]
      };
      return withHistory({ slides: slidesAddBlock, selectedBlockIds: [action.payload.block.id] });

    case 'DELETE_BLOCK':
       const slidesDelBlock = [...state.slides];
       slidesDelBlock[action.payload.slideIndex] = {
           ...slidesDelBlock[action.payload.slideIndex],
           blocks: slidesDelBlock[action.payload.slideIndex].blocks.filter(b => b.id !== action.payload.blockId)
       };
       return withHistory({ slides: slidesDelBlock, selectedBlockIds: [] });

    case 'APPLY_LAYOUT':
        const layout = PREDEFINED_LAYOUTS.find(l => l.name === action.payload.layoutName);
        if (!layout) return state;
        
        const slidesLayout = [...state.slides];
        const targetSlide = slidesLayout[action.payload.slideIndex];
        
        const newBlocks: SlideBlock[] = layout.blocks.map(b => ({
            id: generateId(),
            type: b.type || 'text',
            shapeType: b.shapeType,
            content: b.content || '',
            x: b.x || 0,
            y: b.y || 0,
            w: b.w || 10,
            h: b.h || 10,
            rotation: 0,
            style: { zIndex: 1, ...b.style }
        }));

        slidesLayout[action.payload.slideIndex] = {
            ...targetSlide,
            blocks: newBlocks
        };
        return withHistory({ slides: slidesLayout, selectedBlockIds: [] });

    case 'UNDO':
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const newPast = state.past.slice(0, -1);
      return {
        ...previous,
        past: newPast,
        future: [state, ...state.future]
      };

    case 'REDO':
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const newFuture = state.future.slice(1);
      return {
        ...next,
        past: [...state.past, state],
        future: newFuture
      };

    case 'LOAD_PROJECT':
        return { ...initialState, slides: action.payload.slides };

    default:
      return state;
  }
};

// --- COMPONENT ---

const PresentationCreatorView: React.FC = () => {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [activeTab, setActiveTab] = useState<'ai' | 'layouts' | 'text' | 'shapes' | 'images'>('ai');
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [dragInfo, setDragInfo] = useState<{ isDragging: boolean, type: 'move' | 'resize', handle?: string, startX: number, startY: number, startBlock?: SlideBlock } | null>(null);
  
  // Context File States
  const [attachedFiles, setAttachedFiles] = useState<UploadedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Autosave Logic
  useEffect(() => {
    const saved = localStorage.getItem(AUTO_SAVE_KEY);
    if (saved) {
      try {
        const slides = JSON.parse(saved);
        dispatch({ type: 'LOAD_PROJECT', payload: { slides } });
      } catch (e) { console.error("Failed to load autosave", e); }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
        localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(state.slides));
    }, 2000);
    return () => clearTimeout(timer);
  }, [state.slides]);

  // Auto-Zoom / Fit to Screen Logic
  useEffect(() => {
    const handleResize = () => {
        if (!containerRef.current) return;
        const { width, height } = containerRef.current.getBoundingClientRect();
        const slideWidth = 960;
        const slideHeight = 540;
        
        // Add padding
        const availableWidth = width - 40; 
        const availableHeight = height - 40;

        const scaleX = availableWidth / slideWidth;
        const scaleY = availableHeight / slideHeight;
        
        // Fit within container maintaining aspect ratio
        const scale = Math.min(scaleX, scaleY, 1.5); // Cap at 1.5x zoom
        setZoom(scale);
    };

    // Initial calc
    handleResize();

    // Observer
    const resizeObserver = new ResizeObserver(() => {
        handleResize();
    });

    if (containerRef.current) {
        resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, []);

  // --- HANDLERS: FILE UPLOAD ---

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
        const content = e.target?.result as string;
        const newFile: UploadedFile = {
            name: file.name,
            type: file.type,
            content: content
        };
        setAttachedFiles(prev => [...prev, newFile]);
    };
    if (file.type.startsWith('image/')) {
        reader.readAsDataURL(file);
    } else {
        reader.readAsText(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
          Array.from(e.target.files).forEach(processFile);
      }
  };

  // --- HANDLERS: AI GENERATION ---

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim() && attachedFiles.length === 0) return;
    setIsGenerating(true);
    
    try {
        if (!getApiKey()) {
            throw new Error("No API key configured. Please set your API key in Settings.");
        }
        
        let contextText = "";
        attachedFiles.forEach(file => {
            if (!file.type.startsWith('image/')) {
                contextText += `\n--- File: ${file.name} ---\n${file.content.substring(0, 5000)}\n`; 
            }
        });

        const systemPrompt = `
        You are a professional presentation designer. 
        Create a presentation based on the user's request and the provided context material.
        
        USER REQUEST: "${aiPrompt}"

        CONTEXT MATERIAL:
        ${contextText}

        INSTRUCTIONS:
        1. Create 4-8 high-quality slides.
        2. Use a cohesive color theme.
        3. Structure the output as a JSON array of Slide objects.
        4. Each slide must have: "background" (hex color string), "blocks" (array of block objects).
        5. Each block must have: "type" ("text" or "shape"), "content" (string), "x" (number 0-100), "y" (number 0-100), "w" (number 0-100), "h" (number 0-100), "style" (object with color, backgroundColor, fontSize, fontWeight, textAlign).
        6. Return ONLY a valid JSON array. No markdown, no extra text.
        `;

        const responseText = await generateText(systemPrompt, { jsonMode: true, maxTokens: 8192 });

        let generatedSlides;
        try {
          generatedSlides = JSON.parse(responseText);
          // Handle if the response is wrapped in an object
          if (!Array.isArray(generatedSlides) && generatedSlides.slides) {
            generatedSlides = generatedSlides.slides;
          }
        } catch {
          // Try extracting JSON array from the response
          const match = responseText.match(/\[\s*\{[\s\S]*\}\s*\]/);
          if (match) {
            generatedSlides = JSON.parse(match[0]);
          } else {
            throw new Error('Could not parse AI response as slides');
          }
        }
        const mappedSlides = generatedSlides.map((s: any) => ({
            id: generateId(),
            background: s.background || '#1E293B',
            blocks: s.blocks.map((b: any, idx: number) => ({
                id: generateId(),
                type: b.type,
                content: b.content || '',
                x: b.x, y: b.y, w: b.w, h: b.h,
                rotation: 0,
                style: { zIndex: idx + 1, ...b.style }
            }))
        }));

        dispatch({ type: 'LOAD_PROJECT', payload: { slides: mappedSlides } });
        logActivity(AppView.PRESENTATION_CREATOR, 'Generated Presentation', `Generated ${mappedSlides.length} slides`);

    } catch (e) {
        console.error("AI Generation failed", e);
        alert("Failed to generate presentation. Please try again.");
    } finally {
        setIsGenerating(false);
    }
  };

  // --- HANDLERS: EXPORT ---

  const handleExportPDF = async () => {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1920, 1080] });
      const originalTransform = canvasRef.current?.style.transform;
      if (canvasRef.current) canvasRef.current.style.transform = 'scale(1)'; // Reset scale for capture
      
      const canvas = await html2canvas(canvasRef.current as HTMLElement, { 
          scale: 2, 
          backgroundColor: state.slides[state.currentSlideIndex].background,
          useCORS: true
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.9);
      pdf.addImage(imgData, 'JPEG', 0, 0, 1920, 1080);
      
      if (canvasRef.current && originalTransform) canvasRef.current.style.transform = originalTransform;
      
      pdf.save('presentation.pdf');
  };

  // --- HANDLERS: DRAG & DROP (MOUSE + TOUCH) ---

  const startDrag = (clientX: number, clientY: number, blockId: string, handle?: string) => {
      const slide = state.slides[state.currentSlideIndex];
      const block = slide.blocks.find(b => b.id === blockId);
      if (!block) return;

      dispatch({ type: 'SET_STATE', payload: { selectedBlockIds: [blockId] } });
      setDragInfo({
          isDragging: true,
          type: handle ? 'resize' : 'move',
          handle,
          startX: clientX,
          startY: clientY,
          startBlock: { ...block }
      });
  };

  const handleMouseDown = (e: React.MouseEvent, blockId: string, handle?: string) => {
      e.stopPropagation();
      startDrag(e.clientX, e.clientY, blockId, handle);
  };

  const handleTouchStart = (e: React.TouchEvent, blockId: string, handle?: string) => {
      e.stopPropagation();
      const touch = e.touches[0];
      startDrag(touch.clientX, touch.clientY, blockId, handle);
  };

  const moveDrag = useCallback((clientX: number, clientY: number) => {
      if (!dragInfo || !dragInfo.isDragging || !dragInfo.startBlock || !canvasRef.current) return;

      const canvasRect = canvasRef.current.getBoundingClientRect();
      const scaleX = 960 / canvasRect.width; // Adjustment for current zoom
      const scaleY = 540 / canvasRect.height;

      // Delta relative to canvas unscaled dimension
      const deltaX = (clientX - dragInfo.startX) * scaleX / 960 * 100;
      const deltaY = (clientY - dragInfo.startY) * scaleY / 540 * 100;

      const updates: Partial<SlideBlock> = {};

      if (dragInfo.type === 'move') {
          updates.x = dragInfo.startBlock.x + deltaX;
          updates.y = dragInfo.startBlock.y + deltaY;
      } else if (dragInfo.type === 'resize' && dragInfo.handle) {
          const { handle, startBlock } = dragInfo;
          if (handle.includes('e')) updates.w = Math.max(1, startBlock.w + deltaX);
          if (handle.includes('s')) updates.h = Math.max(1, startBlock.h + deltaY);
          if (handle.includes('w')) {
              updates.x = startBlock.x + deltaX;
              updates.w = Math.max(1, startBlock.w - deltaX);
          }
          if (handle.includes('n')) {
              updates.y = startBlock.y + deltaY;
              updates.h = Math.max(1, startBlock.h - deltaY);
          }
      }

      dispatch({
          type: 'UPDATE_BLOCK',
          payload: { slideIndex: state.currentSlideIndex, blockId: dragInfo.startBlock.id, updates }
      });
  }, [dragInfo, state.currentSlideIndex]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
      moveDrag(e.clientX, e.clientY);
  }, [moveDrag]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
      if(dragInfo?.isDragging) e.preventDefault(); // Prevent scrolling while dragging
      const touch = e.touches[0];
      moveDrag(touch.clientX, touch.clientY);
  }, [moveDrag, dragInfo]);

  const endDrag = useCallback(() => {
      setDragInfo(null);
  }, []);

  useEffect(() => {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', endDrag);
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', endDrag);
      return () => {
          window.removeEventListener('mousemove', handleMouseMove);
          window.removeEventListener('mouseup', endDrag);
          window.removeEventListener('touchmove', handleTouchMove);
          window.removeEventListener('touchend', endDrag);
      };
  }, [handleMouseMove, handleTouchMove, endDrag]);

  // --- ACTIONS ---

  const addBlock = (type: BlockType, content = '') => {
      const newBlock: SlideBlock = {
          id: generateId(),
          type,
          content,
          x: 35, y: 35, w: 30, h: type === 'text' ? 10 : 30,
          rotation: 0,
          style: { zIndex: 10, color: '#FFFFFF', fontSize: 24, textAlign: 'center' }
      };
      if (type === 'shape') {
          newBlock.shapeType = 'rectangle';
          newBlock.style.backgroundColor = '#3B82F6';
      }
      dispatch({ type: 'ADD_BLOCK', payload: { slideIndex: state.currentSlideIndex, block: newBlock } });
  };

  const updateStyle = (key: keyof BlockStyle, val: any) => {
      const selectedBlock = state.slides[state.currentSlideIndex]?.blocks.find(b => state.selectedBlockIds.includes(b.id));
      if (!selectedBlock) return;
      dispatch({ type: 'UPDATE_BLOCK', payload: { slideIndex: state.currentSlideIndex, blockId: selectedBlock.id, updates: { style: { ...selectedBlock.style, [key]: val } } } });
  };

  const updateContent = (content: string) => {
      const selectedBlock = state.slides[state.currentSlideIndex]?.blocks.find(b => state.selectedBlockIds.includes(b.id));
      if (!selectedBlock) return;
      dispatch({ type: 'UPDATE_BLOCK', payload: { slideIndex: state.currentSlideIndex, blockId: selectedBlock.id, updates: { content } } });
  };
  
  const deleteSelected = () => {
       state.selectedBlockIds.forEach(id => {
           dispatch({ type: 'DELETE_BLOCK', payload: { slideIndex: state.currentSlideIndex, blockId: id } });
       });
  };


  // --- CONTEXT TOOLBAR COMPONENT ---
  const ContextToolbar = () => {
    const selectedBlock = state.slides[state.currentSlideIndex]?.blocks.find(b => state.selectedBlockIds.includes(b.id));
    
    // Position toolbar above the canvas area
    return (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-800/90 backdrop-blur-md border border-slate-600 shadow-2xl rounded-xl p-2 flex items-center gap-3 z-50 animate-fade-in-zoom">
            {!selectedBlock ? (
                // GLOBAL SLIDE PROPERTIES
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase mr-2">Slide Background</span>
                    {COLORS.slice(0, 8).map(c => (
                        <button 
                            key={c} 
                            onClick={() => {
                                const slides = [...state.slides];
                                slides[state.currentSlideIndex].background = c;
                                dispatch({ type: 'SET_STATE', payload: { slides } });
                            }}
                            className="w-6 h-6 rounded-full border border-slate-600 hover:scale-110 transition-transform" 
                            style={{ backgroundColor: c }} 
                        />
                    ))}
                    <div className="w-px h-6 bg-slate-600 mx-2"></div>
                    <label className="text-xs text-slate-300 cursor-pointer hover:text-white flex items-center gap-1">
                        <Icon name="image" className="w-4 h-4"/>
                        Custom
                        <input type="color" className="w-0 h-0 opacity-0" onChange={(e) => {
                             const slides = [...state.slides];
                             slides[state.currentSlideIndex].background = e.target.value;
                             dispatch({ type: 'SET_STATE', payload: { slides } });
                        }} />
                    </label>
                </div>
            ) : (
                // SELECTED ELEMENT PROPERTIES
                <>
                    {selectedBlock.type === 'text' && (
                        <>
                            <input 
                                value={selectedBlock.content} 
                                onChange={e => updateContent(e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-sm w-32 sm:w-60 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-white placeholder-slate-500"
                                placeholder="Edit text..."
                            />
                            <div className="w-px h-6 bg-slate-600 mx-1"></div>
                            
                            <div className="flex items-center gap-1">
                                <label className="w-8 h-8 rounded cursor-pointer bg-slate-700 border border-slate-600 flex items-center justify-center hover:bg-slate-600 overflow-hidden relative">
                                    <div className="w-6 h-6 rounded-full border border-slate-500" style={{backgroundColor: selectedBlock.style.color || '#fff'}}></div>
                                    <input 
                                        type="color" 
                                        value={selectedBlock.style.color || '#ffffff'} 
                                        onChange={e => updateStyle('color', e.target.value)}
                                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                                    />
                                </label>
                            </div>

                            <div className="flex items-center bg-slate-900 rounded border border-slate-700">
                                <button onClick={() => updateStyle('fontSize', Math.max(8, (selectedBlock.style.fontSize || 16) - 2))} className="px-2 hover:bg-slate-700 text-slate-300">-</button>
                                <span className="text-xs px-1 w-8 text-center text-slate-300">{selectedBlock.style.fontSize}</span>
                                <button onClick={() => updateStyle('fontSize', (selectedBlock.style.fontSize || 16) + 2)} className="px-2 hover:bg-slate-700 text-slate-300">+</button>
                            </div>
                            
                            <button 
                                onClick={() => updateStyle('fontWeight', selectedBlock.style.fontWeight === 'bold' ? 'normal' : 'bold')}
                                className={`p-1.5 rounded hover:bg-slate-700 ${selectedBlock.style.fontWeight === 'bold' ? 'bg-slate-700 text-blue-400' : 'text-slate-400'}`}
                                title="Bold"
                            >
                                <Icon name="bold" className="w-4 h-4" />
                            </button>

                            <div className="flex bg-slate-900 rounded border border-slate-700">
                                {['left', 'center', 'right'].map(align => (
                                    <button 
                                        key={align}
                                        onClick={() => updateStyle('textAlign', align)} 
                                        className={`p-1.5 hover:bg-slate-700 ${selectedBlock.style.textAlign === align ? 'bg-slate-700 text-blue-400' : 'text-slate-400'}`}
                                        title={`Align ${align}`}
                                    >
                                        <Icon name={`align-${align}`} className="w-4 h-4" />
                                    </button>
                                ))}
                            </div>
                        </>
                    )}

                    {selectedBlock.type === 'shape' && (
                        <>
                             <label className="flex items-center gap-2 cursor-pointer bg-slate-900 px-2 py-1 rounded border border-slate-700 hover:bg-slate-700">
                                <span className="text-xs text-slate-300">Fill</span>
                                <div className="w-5 h-5 rounded border border-slate-500" style={{backgroundColor: selectedBlock.style.backgroundColor || '#3B82F6'}}></div>
                                <input 
                                    type="color" 
                                    value={selectedBlock.style.backgroundColor || '#3B82F6'} 
                                    onChange={e => updateStyle('backgroundColor', e.target.value)}
                                    className="hidden"
                                />
                             </label>
                        </>
                    )}
                    
                    <div className="w-px h-6 bg-slate-600 mx-1"></div>
                    
                    <div className="flex bg-slate-900 rounded border border-slate-700">
                        <button onClick={() => updateStyle('zIndex', (selectedBlock.style.zIndex || 0) + 1)} className="p-1.5 hover:bg-slate-700 text-slate-400" title="Bring Forward">
                            <Icon name="layer-up" className="w-4 h-4" />
                        </button>
                        <div className="w-px bg-slate-700 h-full"></div>
                        <button onClick={() => updateStyle('zIndex', Math.max(0, (selectedBlock.style.zIndex || 0) - 1))} className="p-1.5 hover:bg-slate-700 text-slate-400" title="Send Backward">
                            <Icon name="layer-down" className="w-4 h-4" />
                        </button>
                    </div>
                    
                    <button onClick={deleteSelected} className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded border border-red-500/20 ml-1" title="Delete">
                        <Icon name="trash" className="w-4 h-4" />
                    </button>
                </>
            )}
        </div>
    );
  };

  // --- RENDERERS ---

  const renderBlock = (block: SlideBlock, isSelected: boolean, isPreview: boolean = false) => {
      const style: React.CSSProperties = {
          position: 'absolute',
          left: `${block.x}%`,
          top: `${block.y}%`,
          width: `${block.w}%`,
          height: `${block.h}%`,
          transform: `rotate(${block.rotation}deg)`,
          zIndex: block.style.zIndex,
          color: block.style.color,
          fontSize: isPreview ? `${(block.style.fontSize || 16) / 5}px` : `${block.style.fontSize}px`,
          fontFamily: block.style.fontFamily,
          fontWeight: block.style.fontWeight,
          textAlign: block.style.textAlign,
          backgroundColor: block.style.backgroundColor,
          border: block.style.border,
          borderRadius: block.style.borderRadius,
          padding: isPreview ? '1px' : (block.style.padding || '0'),
          display: 'flex',
          alignItems: block.type === 'text' ? 'flex-start' : 'center',
          justifyContent: block.style.textAlign === 'center' ? 'center' : (block.style.textAlign === 'right' ? 'flex-end' : 'flex-start'),
          cursor: isPreview ? 'default' : 'move',
          overflow: 'hidden',
          whiteSpace: 'pre-wrap',
          boxShadow: block.style.boxShadow,
      };

      return (
          <div
              key={block.id}
              style={style}
              className={`${isSelected ? 'ring-2 ring-blue-500 z-50' : ''} group touch-none`}
              onMouseDown={(e) => !isPreview && handleMouseDown(e, block.id)}
              onTouchStart={(e) => !isPreview && handleTouchStart(e, block.id)}
          >
              {block.type === 'text' && <span>{block.content}</span>}
              {block.type === 'image' && <img src={block.content} alt="img" className="w-full h-full object-cover pointer-events-none" />}
              {block.type === 'shape' && (
                  <div className={`w-full h-full ${block.shapeType === 'circle' ? 'rounded-full' : ''}`} style={{ backgroundColor: block.style.backgroundColor || block.style.color }} />
              )}
              
              {isSelected && !isPreview && (
                  <>
                      {/* Resize Handles - Larger for touch */}
                      <div className="absolute -top-2 -left-2 w-6 h-6 bg-white border border-blue-500 rounded-full z-50 cursor-nw-resize" 
                           onMouseDown={(e) => handleMouseDown(e, block.id, 'nw')} 
                           onTouchStart={(e) => handleTouchStart(e, block.id, 'nw')} />
                      <div className="absolute -top-2 -right-2 w-6 h-6 bg-white border border-blue-500 rounded-full z-50 cursor-ne-resize" 
                           onMouseDown={(e) => handleMouseDown(e, block.id, 'ne')} 
                           onTouchStart={(e) => handleTouchStart(e, block.id, 'ne')} />
                      <div className="absolute -bottom-2 -left-2 w-6 h-6 bg-white border border-blue-500 rounded-full z-50 cursor-sw-resize" 
                           onMouseDown={(e) => handleMouseDown(e, block.id, 'sw')} 
                           onTouchStart={(e) => handleTouchStart(e, block.id, 'sw')} />
                      <div className="absolute -bottom-2 -right-2 w-6 h-6 bg-white border border-blue-500 rounded-full z-50 cursor-se-resize" 
                           onMouseDown={(e) => handleMouseDown(e, block.id, 'se')} 
                           onTouchStart={(e) => handleTouchStart(e, block.id, 'se')} />
                  </>
              )}
          </div>
      );
  };

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] bg-slate-950 text-slate-200 overflow-hidden rounded-xl border border-slate-800 shadow-2xl relative">
      
      {/* TOP TOOLBAR */}
      <div className="h-14 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-2 sm:px-4 shrink-0 z-20">
          <div className="flex items-center space-x-1 sm:space-x-2">
              <span className="font-bold text-sm sm:text-lg text-purple-400 mr-2 sm:mr-4 hidden sm:inline">Presenter</span>
              <button onClick={() => dispatch({type: 'UNDO'})} disabled={state.past.length === 0} className="p-2 hover:bg-slate-800 rounded disabled:opacity-30"><Icon name="stop" className="w-4 h-4 rotate-180" /></button>
              <button onClick={() => dispatch({type: 'REDO'})} disabled={state.future.length === 0} className="p-2 hover:bg-slate-800 rounded disabled:opacity-30"><Icon name="stop" className="w-4 h-4" /></button>
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3">
              <span className="text-[10px] sm:text-xs text-slate-500 hidden sm:inline">Auto-saved</span>
              <button onClick={handleExportPDF} className="bg-purple-600 hover:bg-purple-500 text-white px-2 sm:px-3 py-1.5 rounded text-xs sm:text-sm font-bold flex items-center shadow-lg shadow-purple-900/20">
                  <Icon name="download" className="w-4 h-4 mr-1 sm:mr-2" /> Export
              </button>
          </div>
      </div>

      <div className="flex flex-1 overflow-hidden relative">
        
        {/* RESPONSIVE LEFT SIDEBAR / BOTTOM BAR */}
        <div className="absolute bottom-0 left-0 right-0 h-16 bg-slate-900 border-t border-slate-800 flex items-center justify-around z-20 lg:static lg:h-auto lg:w-16 lg:flex-col lg:justify-start lg:py-4 lg:space-y-4 lg:border-r lg:border-t-0">
            {[
                { id: 'ai', icon: 'magic', label: 'AI' },
                { id: 'layouts', icon: 'website', label: 'Layouts' },
                { id: 'text', icon: 'edit', label: 'Text' },
                { id: 'shapes', icon: 'presentation', label: 'Shape' },
                { id: 'images', icon: 'image', label: 'Media' },
            ].map((item) => (
                <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id as any)}
                    className={`flex flex-col items-center justify-center p-1 sm:p-2 rounded lg:w-12 lg:h-12 transition-all ${activeTab === item.id ? 'bg-slate-800 text-purple-400 shadow-inner' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
                >
                    <Icon name={item.icon} className="w-5 h-5 sm:w-6 sm:h-6 mb-0.5 sm:mb-1" />
                    <span className="text-[9px] uppercase font-bold">{item.label}</span>
                </button>
            ))}
        </div>

        {/* TOOL DRAWER (Appears next to sidebar on desktop, overlays on mobile) */}
        <div className={`absolute left-0 bottom-16 right-0 bg-slate-800 border-t border-slate-700 p-4 z-30 lg:static lg:w-72 lg:border-r lg:border-t-0 lg:h-full overflow-y-auto transition-transform duration-300 ${activeTab ? 'translate-y-0' : 'translate-y-full lg:translate-y-0'}`}>
            {activeTab === 'ai' && (
                <div className="space-y-6">
                    <div>
                        <h3 className="font-bold text-purple-300 text-lg mb-1">AI Assistant</h3>
                        <p className="text-xs text-slate-400">Generate slides from your prompt and files.</p>
                    </div>

                    <div className="bg-slate-900/50 p-3 rounded-lg border border-slate-700 border-dashed">
                        <label className="block text-xs font-bold text-slate-400 mb-2 uppercase">Source Material</label>
                        <div className="space-y-2">
                             <input type="file" multiple ref={fileInputRef} className="hidden" onChange={handleFileSelect}/>
                             <div className="flex gap-2">
                                <button onClick={() => fileInputRef.current?.click()} className="flex-1 bg-slate-700 hover:bg-slate-600 py-2 rounded text-xs flex items-center justify-center"><Icon name="upload" className="w-3 h-3 mr-1"/> Files</button>
                             </div>
                             {attachedFiles.length > 0 && (
                                 <div className="mt-2 space-y-1">
                                     {attachedFiles.map((f, i) => (
                                         <div key={i} className="flex justify-between items-center text-xs bg-slate-800 p-1 rounded px-2">
                                             <span className="truncate max-w-[150px]">{f.name}</span>
                                             <button onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))} className="text-red-400 hover:text-red-300">×</button>
                                         </div>
                                     ))}
                                 </div>
                             )}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-400 uppercase">Instruction</label>
                        <textarea 
                            value={aiPrompt}
                            onChange={(e) => setAiPrompt(e.target.value)}
                            className="w-full bg-slate-900 p-3 rounded text-sm border border-slate-700 focus:border-purple-500 outline-none resize-none h-24 lg:h-32" 
                            placeholder="Describe your presentation..." 
                        />
                        <button 
                            onClick={handleAiGenerate}
                            disabled={isGenerating || (!aiPrompt && attachedFiles.length === 0)}
                            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-2.5 rounded shadow-lg shadow-purple-900/30 font-bold text-sm hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                        >
                            {isGenerating ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"/> : <Icon name="magic" className="w-4 h-4 mr-2"/>}
                            Generate
                        </button>
                    </div>
                </div>
            )}
            
            {activeTab === 'layouts' && (
                <div className="space-y-4">
                     <h3 className="font-bold text-white mb-2">Slide Layouts</h3>
                     <div className="grid grid-cols-2 gap-3">
                         {PREDEFINED_LAYOUTS.map(layout => (
                             <button 
                                key={layout.name}
                                onClick={() => dispatch({ type: 'APPLY_LAYOUT', payload: { slideIndex: state.currentSlideIndex, layoutName: layout.name } })}
                                className="aspect-video bg-slate-700 hover:bg-slate-600 rounded border border-slate-600 flex flex-col items-center justify-center p-2 group"
                             >
                                 <div className="w-full h-full bg-slate-800 rounded relative overflow-hidden opacity-70 group-hover:opacity-100">
                                     {layout.name.includes('Title') && <div className="absolute top-2 left-2 right-2 h-2 bg-slate-500 rounded"/>}
                                     {layout.name.includes('Two') && <div className="absolute top-6 left-1 w-1/2 bottom-1 bg-slate-600/50 rounded"/>}
                                 </div>
                                 <span className="text-[10px] mt-1 text-slate-300">{layout.name}</span>
                             </button>
                         ))}
                     </div>
                </div>
            )}

            {activeTab === 'text' && (
                <div className="space-y-4">
                     <h3 className="font-bold text-white mb-2">Typography</h3>
                     <button onClick={() => addBlock('text', 'Heading')} className="w-full text-left p-4 bg-slate-700 rounded hover:bg-slate-600 border border-slate-600"><span className="text-2xl font-bold text-white">Heading</span></button>
                     <button onClick={() => addBlock('text', 'Subheading')} className="w-full text-left p-4 bg-slate-700 rounded hover:bg-slate-600 border border-slate-600"><span className="text-lg font-semibold text-slate-200">Subheading</span></button>
                     <button onClick={() => addBlock('text', 'Body Text')} className="w-full text-left p-4 bg-slate-700 rounded hover:bg-slate-600 border border-slate-600"><span className="text-sm text-slate-300">Body text...</span></button>
                </div>
            )}

            {activeTab === 'shapes' && (
                 <div className="space-y-4">
                    <h3 className="font-bold text-white mb-2">Shapes</h3>
                    <div className="grid grid-cols-3 gap-3">
                        {['rectangle', 'circle'].map(s => (
                            <button key={s} onClick={() => {
                                const b: SlideBlock = {
                                    id: generateId(), type: 'shape', shapeType: s as any, content: '', x: 40, y: 40, w: 20, h: 20, rotation: 0,
                                    style: { backgroundColor: '#3B82F6', zIndex: 5 }
                                };
                                dispatch({type: 'ADD_BLOCK', payload: { slideIndex: state.currentSlideIndex, block: b }});
                            }} className="aspect-square bg-slate-700 hover:bg-slate-600 rounded flex items-center justify-center">
                                <div className={`w-8 h-8 bg-blue-500 ${s === 'circle' ? 'rounded-full' : ''}`} />
                            </button>
                        ))}
                    </div>
                </div>
            )}

             {activeTab === 'images' && (
                <div className="space-y-4">
                     <h3 className="font-bold text-white mb-2">Media</h3>
                     <label className="block w-full cursor-pointer bg-slate-700 hover:bg-slate-600 border border-dashed border-slate-500 rounded-lg p-6 text-center transition-colors">
                         <Icon name="image" className="w-8 h-8 mx-auto text-slate-400 mb-2"/>
                         <span className="text-xs text-slate-300">Upload Image</span>
                         <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                             if(e.target.files?.[0]) {
                                 const reader = new FileReader();
                                 reader.onload = (ev) => {
                                     const b: SlideBlock = {
                                         id: generateId(), type: 'image', content: ev.target?.result as string, x: 25, y: 25, w: 50, h: 50, rotation: 0,
                                         style: { zIndex: 5 }
                                     };
                                     dispatch({type: 'ADD_BLOCK', payload: { slideIndex: state.currentSlideIndex, block: b }});
                                 }
                                 reader.readAsDataURL(e.target.files[0]);
                             }
                         }} />
                     </label>
                </div>
             )}
        </div>

        {/* CENTER CANVAS CONTAINER */}
        <div ref={containerRef} className="flex-1 bg-slate-950 relative overflow-hidden flex flex-col mb-16 lg:mb-0">
            
            <ContextToolbar />

            {/* Scrollable Canvas Area */}
            <div className="flex-1 overflow-hidden flex items-center justify-center relative touch-none">
                <div 
                    ref={canvasRef}
                    className="relative bg-white shadow-2xl origin-center slide-render-target"
                    style={{
                        width: '960px',
                        height: '540px',
                        transform: `scale(${zoom})`,
                        background: state.slides[state.currentSlideIndex]?.background
                    }}
                    onMouseDown={() => { dispatch({type: 'SET_STATE', payload: { selectedBlockIds: [] }}); }}
                    onTouchStart={() => { dispatch({type: 'SET_STATE', payload: { selectedBlockIds: [] }}); }}
                >
                    {state.slides[state.currentSlideIndex]?.blocks.map(block => 
                        renderBlock(block, state.selectedBlockIds.includes(block.id))
                    )}
                </div>
            </div>

            {/* BOTTOM TIMELINE (Scrollable) */}
            <div className="h-20 lg:h-28 bg-slate-900 border-t border-slate-800 flex items-center px-4 space-x-3 overflow-x-auto shrink-0 z-10">
                 {state.slides.map((slide, idx) => (
                    <div 
                        key={slide.id}
                        onClick={() => dispatch({ type: 'SET_STATE', payload: { currentSlideIndex: idx } })}
                        className={`relative w-24 lg:w-36 aspect-video bg-slate-800 rounded-md cursor-pointer border-2 group shrink-0 transition-all ${idx === state.currentSlideIndex ? 'border-purple-500 ring-2 ring-purple-500/20' : 'border-slate-700 hover:border-slate-500'}`}
                    >
                         <div className="absolute top-1 right-1 z-20 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button onClick={(e) => { e.stopPropagation(); dispatch({ type: 'DELETE_SLIDE', payload: idx }) }} className="bg-red-500 hover:bg-red-600 text-white rounded-full p-0.5 shadow-sm"><Icon name="close" className="w-3 h-3"/></button>
                         </div>
                         <div className="w-full h-full overflow-hidden scale-[0.1] lg:scale-[0.14] origin-top-left pointer-events-none bg-white select-none">
                             <div style={{ width: '960px', height: '540px', background: slide.background }}>
                                {slide.blocks.map(b => renderBlock(b, false, true))}
                             </div>
                         </div>
                         <div className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1.5 rounded font-mono">{idx + 1}</div>
                    </div>
                ))}
                 <button onClick={() => dispatch({ type: 'ADD_SLIDE' })} className="w-8 h-16 lg:w-10 lg:h-20 bg-slate-800 hover:bg-slate-700 border border-slate-700 border-dashed rounded flex items-center justify-center shrink-0">
                     <Icon name="magic" className="w-5 h-5 text-slate-400" />
                 </button>
            </div>
        </div>
      </div>
    </div>
  );
};

export default PresentationCreatorView;