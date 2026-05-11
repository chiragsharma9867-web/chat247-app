/**
 * Chat24/7 API Client
 * 
 * Replaces direct Gemini SDK calls with requests to YOUR backend server.
 * All AI calls go through your server → your API keys are never exposed to users.
 */

const API_KEY_STORAGE = 'chat247-api-key';
const API_BASE_STORAGE = 'chat247-api-base';

// ─── Configuration ────────────────────────────────────────────

export function getApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE) || 'chat247-master-secret-change-me';
}

export function setApiKey(key: string): void {
  localStorage.setItem(API_KEY_STORAGE, key);
}

export function getApiBase(): string {
  return localStorage.getItem(API_BASE_STORAGE) || import.meta.env.VITE_API_BASE_URL || 'https://chat247-backend.vercel.app';
}

export function setApiBase(url: string): void {
  localStorage.setItem(API_BASE_STORAGE, url);
}

// ─── Helpers ──────────────────────────────────────────────────

function getHeaders(): Record<string, string> {
  const key = getApiKey();
  return {
    'Content-Type': 'application/json',
    ...(key ? { 'X-API-Key': key } : {}),
  };
}

async function handleResponse(response: Response) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(data.error || data.message || `API Error: ${response.status}`);
  }
  return response.json();
}

// ─── Chat API ─────────────────────────────────────────────────

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * Streaming chat using Server-Sent Events.
 * Returns an async generator that yields text chunks.
 */
export async function* chatStream(
  message: string,
  history: ChatMessage[] = [],
  systemInstruction?: string,
  model?: string
): AsyncGenerator<string, string, unknown> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/chat`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ message, history, systemInstruction, model }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(data.error || `API Error: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let fullText = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.error) throw new Error(data.error);
          if (data.done) {
            return data.fullText || fullText;
          }
          if (data.text) {
            fullText += data.text;
            yield data.text;
          }
        } catch (e) {
          if (e instanceof SyntaxError) continue;
          throw e;
        }
      }
    }
  }

  return fullText;
}

/**
 * Non-streaming chat — returns the full response at once.
 */
export async function chatSimple(
  message: string,
  history: ChatMessage[] = [],
  systemInstruction?: string,
  model?: string
): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/chat/simple`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ message, history, systemInstruction, model }),
  });

  const data = await handleResponse(response);
  return data.text;
}

// ─── Text Generation API ─────────────────────────────────────

interface GenerateOptions {
  model?: string;
  systemInstruction?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

/**
 * Generate text (non-streaming). Supports JSON mode for structured output.
 */
export async function generateText(
  prompt: string,
  options: GenerateOptions = {}
): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/generate/text`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ prompt, ...options }),
  });

  const data = await handleResponse(response);
  return data.text;
}

/**
 * Streaming text generation. Returns an async generator of text chunks.
 */
export async function* generateTextStream(
  prompt: string,
  options: GenerateOptions = {}
): AsyncGenerator<string, string, unknown> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/generate/text-stream`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ prompt, ...options }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(data.error || `API Error: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('No response body');

  const decoder = new TextDecoder();
  let fullText = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));
          if (data.error) throw new Error(data.error);
          if (data.done) return data.fullText || fullText;
          if (data.text) {
            fullText += data.text;
            yield data.text;
          }
        } catch (e) {
          if (e instanceof SyntaxError) continue;
          throw e;
        }
      }
    }
  }

  return fullText;
}

// ─── Image Generation API ─────────────────────────────────────

interface ImageGenerateOptions {
  width?: number;
  height?: number;
  steps?: number;
  model?: string;
}

/**
 * Generate an image from text prompt.
 * Returns base64 image data.
 */
export async function generateImage(
  prompt: string,
  options: ImageGenerateOptions = {}
): Promise<{ imageData: string; mimeType: string }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/image/generate`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ prompt, ...options }),
  });

  const data = await handleResponse(response);
  return {
    imageData: data.imageData,
    mimeType: data.mimeType || 'image/png',
  };
}

/**
 * Edit an image with text instructions.
 */
export async function editImage(
  prompt: string,
  imageData: string,
  imageMimeType: string
): Promise<{ imageData: string; mimeType: string }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No API key configured. Please set your API key in Settings.');
  }

  const response = await fetch(`${getApiBase()}/api/image/edit`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ prompt, imageData, imageMimeType }),
  });

  const data = await handleResponse(response);
  return {
    imageData: data.imageData,
    mimeType: data.mimeType || 'image/png',
  };
}

// ─── Admin API ────────────────────────────────────────────────

/**
 * Get usage statistics (requires admin key or valid API key).
 */
export async function getUsageStats(days = 30): Promise<any> {
  const response = await fetch(`${getApiBase()}/api/admin/usage?days=${days}`, {
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  return data.data;
}

// ─── Health Check ─────────────────────────────────────────────

export async function healthCheck(): Promise<any> {
  const response = await fetch(`${getApiBase()}/api/health`);
  return response.json();
}

// ─── Convenience: Combined API Object ─────────────────────────

export const apiClient = {
  // Config
  getApiKey,
  setApiKey,
  getApiBase,
  setApiBase,

  // Chat
  chatStream,
  chatSimple,

  // Text generation
  generateText,
  generateTextStream,

  // Image
  generateImage,
  editImage,

  // Admin
  getUsageStats,
  healthCheck,
};
