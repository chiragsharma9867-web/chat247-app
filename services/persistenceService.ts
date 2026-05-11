
interface CachedItem {
    id: string;
    type: 'video' | 'image';
    prompt: string;
    url: string;
    timestamp: number;
    metadata?: any;
}

const STORAGE_KEY = 'chat247-visual-cache';

export const persistenceService = {
    saveGeneration: (type: 'video' | 'image', prompt: string, url: string, metadata?: any) => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            let cache: CachedItem[] = stored ? JSON.parse(stored) : [];
            
            const newItem: CachedItem = {
                id: Math.random().toString(36).substr(2, 9),
                type,
                prompt,
                url, // Note: In a real prod app, you might want to store this in Cloud Storage, but for this demo URL is enough
                timestamp: Date.now(),
                metadata
            };
            
            cache = [newItem, ...cache].slice(0, 50); // Keep last 50
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
            return newItem;
        } catch (e) {
            console.error("Failed to save to persistence:", e);
            return null;
        }
    },

    getHistory: (type?: 'video' | 'image'): CachedItem[] => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (!stored) return [];
            const cache: CachedItem[] = JSON.parse(stored);
            if (type) {
                return cache.filter(item => item.type === type);
            }
            return cache;
        } catch (e) {
            console.error("Failed to read history:", e);
            return [];
        }
    },

    findInCache: (type: 'video' | 'image', prompt: string): string | null => {
        try {
            const history = persistenceService.getHistory(type);
            const match = history.find(item => item.prompt.toLowerCase().trim() === prompt.toLowerCase().trim());
            return match ? match.url : null;
        } catch (e) {
            return null;
        }
    },

    clearHistory: () => {
        localStorage.removeItem(STORAGE_KEY);
    }
};
