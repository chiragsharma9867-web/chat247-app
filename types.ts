export enum AppView {
  CHAT = 'Chat',
  CODE_ASSISTANT = 'Code Assistant',
  WEBSITE_BUILDER = 'Website Builder',
  DATA_VISUALIZER = 'Data Visualizer',
  AI_DASHBOARD_GENERATOR = 'AI Dashboard Generator',
  PRESENTATION_CREATOR = 'Presentation Creator',
  TRADING_PREDICTOR = 'Trading Predictor',
  EDUCATIONAL_TOOLS = 'Educational Tools',
  IMAGE_GENERATOR = 'Image Generation & Editing',
  VIDEO_GENERATOR = 'Video Generation',
  VIDEO_EDITOR = 'Video Editing',
  RECOMMENDATIONS = 'Recommendations',
  AI_SOFTWARE_ENGINEER = 'AI Software Engineer',
  PROFILE = 'My Profile',
  SETTINGS = 'Settings'
}

export interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  timestamp: string;
}

export const CHAT_SESSIONS_KEY = 'chat247-sessions';

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface UserProfile {
  username: string;
  location: string;
  interests: string[];
  bio: string;
  savedContext: string;
}

export const DEFAULT_PROFILE: UserProfile = {
  username: 'Guest User',
  location: '',
  interests: [],
  bio: '',
  savedContext: ''
};

export const PROFILE_KEY = 'chat247-user-profile';

export const MAX_ACTIVITY_LOGS = 50;

export interface ActivityLog {
  action: string;
  description: string;
  timestamp: string; // ISO string
  view: AppView;
}

export const logActivity = (view: AppView, action: string, description: string) => {
  try {
    const logEntry: ActivityLog = {
      action,
      description: description && description.length > 100 ? `${description.substring(0, 97)}...` : description,
      timestamp: new Date().toISOString(),
      view,
    };

    const stored = localStorage.getItem('chat247-activity-log');
    let logs: ActivityLog[] = stored ? JSON.parse(stored) : [];
    logs.unshift(logEntry); // Add to the beginning
    logs = logs.slice(0, MAX_ACTIVITY_LOGS); // Keep it trimmed
    localStorage.setItem('chat247-activity-log', JSON.stringify(logs));
  } catch (error) {
    console.error("Failed to log activity:", error);
  }
};
