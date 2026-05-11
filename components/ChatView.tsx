import React, { useState, useRef, useEffect, useCallback } from 'react';
import { chatStream, chatSimple, getApiKey } from '../lib/api';
import { ChatMessage, ChatSession, AppView, logActivity, UserProfile, DEFAULT_PROFILE } from '../types';
import Icon from './Icon';
import { auth } from '../lib/firebase';
import { firebaseService } from '../services/firebaseService';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-Chat';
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

const renderMarkdown = (text: string) => {
    if (!text) return null;

    // Split by code blocks
    const parts = text.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
        if (part.startsWith('```') && part.endsWith('```')) {
            const langMatch = part.match(/^```(\w*)\n/);
            const language = langMatch ? langMatch[1] : '';
            const codeContent = part.substring((langMatch ? langMatch[0].length : 3), part.length - 3).trim();
            
            return (
                <div key={index} className="relative bg-slate-900 rounded-xl my-4 font-mono shadow-2xl border border-slate-800 overflow-hidden group">
                    <div className="text-[10px] text-slate-400 px-4 py-2 bg-slate-800/50 flex justify-between items-center border-b border-slate-800 uppercase tracking-widest font-black">
                        <span>{language || 'code'}</span>
                        <button 
                            onClick={() => navigator.clipboard.writeText(codeContent)}
                            className="text-slate-400 hover:text-white transition-colors flex items-center"
                        >
                            <Icon name="copy" className="w-3 h-3 mr-1" /> Copy
                        </button>
                    </div>
                    <pre className="p-4 overflow-x-auto text-sm text-blue-100">
                        <code>{codeContent}</code>
                    </pre>
                </div>
            );
        }

        // Handle bold and italic
        const textParts = part.split(/(\*\*.*?\*\*|\*.*?\*)/g);
        return textParts.map((textPart, textIndex) => {
            if (textPart.startsWith('**') && textPart.endsWith('**')) {
                return <strong key={`${index}-${textIndex}`} className="font-bold text-slate-900">{textPart.slice(2, -2)}</strong>;
            }
            if (textPart.startsWith('*') && textPart.endsWith('*')) {
                return <em key={`${index}-${textIndex}`} className="italic text-slate-700">{textPart.slice(1, -1)}</em>;
            }
            return textPart;
        });
    });
};

const ChatView: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<{role: 'user' | 'assistant', content: string}[]>([]);
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isCancellationRequestedRef = useRef(false);
  
  const loadProfile = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return DEFAULT_PROFILE;

    const profile = await firebaseService.getUserProfile(user.uid);
    if (profile) {
      setUserProfile(profile);
      return profile;
    }
    
    const storedProfileStr = localStorage.getItem('chat247-user-profile');
    let loadedProfile = { ...DEFAULT_PROFILE };
    if (storedProfileStr) {
      loadedProfile = { ...DEFAULT_PROFILE, ...JSON.parse(storedProfileStr) };
      await firebaseService.saveUserProfile(user.uid, loadedProfile, user.email || '');
    }
    setUserProfile(loadedProfile);
    return loadedProfile;
  }, []);

  const getSystemInstruction = useCallback((profile: UserProfile) => {
    return `You are Chat24/7, a sophisticated and highly intelligent AI companion. 
Format your responses using Markdown for clarity:
- Use **bold** for emphasis.
- Use \`inline code\` for technical terms.
- Use \`\`\`language\\n code \`\`\` blocks for code snippets.
- Use lists and headers to structure long responses.

Maintain a professional yet friendly and helpful tone.

User Profile:
- Name: ${profile.username}
- Interests: ${profile.interests.join(', ')}
- Context: ${profile.savedContext || 'None'}`;
  }, []);

  useEffect(() => {
    const storedPrompts = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (storedPrompts) {
      setRecentPrompts(JSON.parse(storedPrompts));
    }

    const user = auth.currentUser;
    if (!user) return;

    let unsubscribeSessions: () => void;

    const init = async () => {
      await loadProfile();
      
      unsubscribeSessions = firebaseService.subscribeToSessions(user.uid, (syncedSessions) => {
        setSessions(syncedSessions);
        
        if (!currentSessionId && syncedSessions.length > 0) {
          const lastSession = syncedSessions[0];
          setCurrentSessionId(lastSession.id);
          setMessages(lastSession.messages);
          
          const history = lastSession.messages.map(m => ({
            role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: m.text,
          }));
          setChatHistory(history);
        }
      });
    };

    init();

    window.addEventListener('profileUpdated', loadProfile);
    return () => {
      if (unsubscribeSessions) unsubscribeSessions();
      window.removeEventListener('profileUpdated', loadProfile);
    };
  }, [loadProfile]);

  const handleSwitchSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    
    setCurrentSessionId(session.id);
    setMessages(session.messages);
    
    const history = session.messages.map(m => ({
      role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.text,
    }));
    setChatHistory(history);
    setIsHistoryOpen(false);
  };

  const handleStartNewChat = () => {
    setMessages([]);
    setChatHistory([]);
    setCurrentSessionId(null);
    setIsHistoryOpen(false);
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const user = auth.currentUser;
    if (!user) return;

    try {
      await firebaseService.deleteChatSession(user.uid, sessionId);
      if (currentSessionId === sessionId) {
          handleStartNewChat();
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, attachments]);

  const handleCancelGeneration = () => {
    isCancellationRequestedRef.current = true;
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = error => reject(error);
    });
  };

  const handleSendMessage = async () => {
    if ((!input.trim() && attachments.length === 0) || isLoading) return;

    const apiKey = getApiKey();
    if (!apiKey) {
      setMessages(prev => [...prev, { sender: 'ai', text: 'Error: No API key configured. Please set your API key in Settings.' }]);
      return;
    }

    isCancellationRequestedRef.current = false;
    
    if (input.trim()) {
        const updatedPrompts = updateRecentPrompts(input, RECENT_PROMPTS_KEY);
        setRecentPrompts(updatedPrompts);
    }
    logActivity(AppView.CHAT, 'Sent Chat Message', input || 'Attached Files');

    let displayText = input;
    if (attachments.length > 0) {
        const fileNames = attachments.map(f => `[${f.name}]`).join(' ');
        displayText = `${fileNames} ${input}`;
    }

    const userMessage: ChatMessage = { sender: 'user', text: displayText };
    setMessages(prev => [...prev, userMessage]);
    
    const currentInput = input;
    const currentAttachments = [...attachments];
    
    setInput('');
    setAttachments([]);
    setIsLoading(true);

    let currentSessionIdForSync = currentSessionId;
    let displayResponse = '';

    try {
      const user = auth.currentUser;
      
      if (!currentSessionIdForSync && user) {
        const title = displayText.length > 30 ? displayText.substring(0, 27) + '...' : displayText;
        currentSessionIdForSync = await firebaseService.createChatSession(user.uid, title);
        setCurrentSessionId(currentSessionIdForSync);
      }

      if (user && currentSessionIdForSync) {
        await firebaseService.addMessage(user.uid, currentSessionIdForSync, userMessage);
      }

      // Build message content
      let messageContent = currentInput;
      if (currentAttachments.length > 0) {
        // Note: Groq doesn't support image attachments in the same way.
        // We'll append file info to the text message.
        const fileInfo = currentAttachments.map(f => `[Attached file: ${f.name} (${f.type})]`).join('\n');
        messageContent = `${fileInfo}\n\n${currentInput}`;
      }

      const systemInstruction = getSystemInstruction(userProfile);

      setMessages(prev => [...prev, { sender: 'ai', text: '' }]);

      // Use streaming chat
      const stream = chatStream(messageContent, chatHistory, systemInstruction);
      
      let aiResponse = '';
      for await (const chunk of stream) {
        if (isCancellationRequestedRef.current) {
          setMessages(prev => {
            const newMessages = [...prev];
            const lastMessage = newMessages[newMessages.length - 1];
            if (lastMessage && lastMessage.sender === 'ai') {
              if (lastMessage.text.trim()) {
                lastMessage.text += '... [Stopped by user]';
              } else {
                newMessages.pop();
              }
            }
            return newMessages;
          });
          break;
        }
        
        aiResponse += chunk;
        
        // Check for profile updates
        const updateMatch = aiResponse.match(/<PROFILE_UPDATE>([\s\S]*?)<\/PROFILE_UPDATE>/);
        if (updateMatch) {
            try {
                const updatedData = JSON.parse(updateMatch[1]);
                const newProfile = { ...userProfile, ...updatedData };
                setUserProfile(newProfile);
                
                const user = auth.currentUser;
                if (user) {
                  await firebaseService.saveUserProfile(user.uid, newProfile, user.email || '');
                }
                window.dispatchEvent(new Event('profileUpdated'));
            } catch (e) {
                console.error("Failed to parse profile update", e);
            }
        }
        
        displayResponse = aiResponse
          .replace(/<PROFILE_UPDATE>([\s\S]*?)<\/PROFILE_UPDATE>/g, '')
          .replace(/<PROFILE_UPDATE>[\s\S]*/g, '');

        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1] = { sender: 'ai', text: displayResponse };
          return newMessages;
        });
      }

      // Update chat history for context
      setChatHistory(prev => [
        ...prev,
        { role: 'user', content: messageContent },
        { role: 'assistant', content: displayResponse },
      ]);

    } catch (error) {
      if (!isCancellationRequestedRef.current) {
        console.error('Error sending message:', error);
        const errMsg = error instanceof Error ? error.message : 'Sorry, something went wrong.';
        setMessages(prev => [...prev, { sender: 'ai', text: errMsg }]);
      }
    } finally {
      setMessages(prev => {
        const newMessages = [...prev];
        const lastMessage = newMessages[newMessages.length - 1];
        if (lastMessage && lastMessage.sender === 'ai' && !lastMessage.text.trim() && !isCancellationRequestedRef.current) {
          newMessages.pop();
        }
        return newMessages;
      });

      const user = auth.currentUser;
      if (user && currentSessionIdForSync && displayResponse) {
        await firebaseService.addMessage(user.uid, currentSessionIdForSync, { sender: 'ai', text: displayResponse });
      }

      setIsLoading(false);
      isCancellationRequestedRef.current = false;
    }
  };

  const handleClearChat = useCallback(() => {
    setMessages([]);
    setChatHistory([]);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
        setAttachments(prev => [...prev, ...Array.from(e.target.files as FileList)]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
      setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        setAttachments(prev => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData.files && e.clipboardData.files.length > 0) {
        e.preventDefault();
        setAttachments(prev => [...prev, ...Array.from(e.clipboardData.files)]);
    }
  };

  return (
    <div className="flex h-full w-full bg-white relative overflow-hidden">
      {/* History Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-20 w-64 bg-slate-50 border-r border-slate-100 transform ${isHistoryOpen ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-300 md:relative md:translate-x-0`}>
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white/50 backdrop-blur-sm sticky top-0">
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">History</h2>
              <button 
                onClick={handleStartNewChat} 
                className="p-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 active:scale-90"
                title="New Chat"
              >
                  <Icon name="plus" className="w-4 h-4" />
              </button>
          </div>
          <div className="overflow-y-auto h-[calc(100%-60px)] p-2 space-y-1 custom-scrollbar">
              {sessions.length === 0 && (
                  <p className="text-[10px] text-slate-400 text-center py-8 font-bold uppercase tracking-widest leading-loose px-4">No neural trails recorded yet.</p>
              )}
              {sessions.map(session => (
                  <div 
                    key={session.id}
                    onClick={() => handleSwitchSession(session.id)}
                    className={`group p-3 rounded-2xl cursor-pointer transition-all border ${currentSessionId === session.id ? 'bg-white border-slate-200 shadow-xl shadow-slate-100 -translate-y-0.5' : 'hover:bg-white border-transparent hover:border-slate-100'}`}
                  >
                      <div className="flex items-center justify-between gap-2 overflow-hidden">
                          <span className={`text-[13px] font-bold truncate tracking-tight ${currentSessionId === session.id ? 'text-blue-600' : 'text-slate-600'}`}>
                              {session.title}
                          </span>
                          <button 
                            onClick={(e) => handleDeleteSession(session.id, e)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-50 text-slate-300 hover:text-red-500 rounded-lg transition-all"
                          >
                              <Icon name="trash" className="w-3.5 h-3.5" />
                          </button>
                      </div>
                      <p className="text-[10px] text-slate-300 font-black mt-1 uppercase tracking-widest">{new Date(session.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} // {new Date(session.timestamp).toLocaleDateString()}</p>
                  </div>
              ))}
          </div>
      </div>

      {/* Backdrop for mobile */}
      {isHistoryOpen && (
          <div 
            className="fixed inset-0 bg-slate-900/10 backdrop-blur-sm z-10 md:hidden" 
            onClick={() => setIsHistoryOpen(false)}
          />
      )}

      {/* Main Chat Area */}
      <div 
          className="flex-1 flex flex-col h-full bg-white relative min-w-0 overflow-hidden"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
      >
        <button 
           onClick={() => setIsHistoryOpen(!isHistoryOpen)}
           className="md:hidden absolute top-4 left-4 z-10 p-2 bg-white/80 backdrop-blur-md border border-slate-200 rounded-xl shadow-xl text-slate-600"
        >
            <Icon name="menu" className="w-5 h-5" />
        </button>

        {/* Drag Overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-50 bg-blue-600/5 backdrop-blur-sm border-4 border-blue-500 border-dashed m-4 rounded-[40px] flex items-center justify-center pointer-events-none">
              <div className="text-blue-600 text-2xl font-black flex flex-col items-center animate-pulse italic uppercase tracking-tighter">
                  <Icon name="upload" className="w-16 h-16 mb-4" />
                  Neural Input Syncing...
              </div>
          </div>
        )}

        <div ref={messagesEndRef} className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 custom-scrollbar pb-32">
          {messages.length === 0 && !isLoading ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 animate-fade-in-zoom py-20">
              <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-8 shadow-inner">
                <Icon name="chat" className="w-12 h-12 text-slate-200" />
              </div>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 uppercase italic tracking-tighter mb-4 shadow-2xl">Neural Nexus Online</h2>
              <p className="max-w-md text-slate-500 font-medium leading-relaxed">System ready for intelligence synchronization. Initiate command sequence via input vector or neural upload.</p>
            </div>
          ) : (
            messages.map((msg, index) => {
              const isLastAiMessage = msg.sender === 'ai' && index === messages.length - 1;
              return (
                <div key={index} className={`flex items-end gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in-up`}>
                  <div className={`max-w-[90%] md:max-w-2xl px-4 py-3 md:px-6 md:py-4 rounded-[24px] md:rounded-[32px] shadow-sm leading-relaxed ${msg.sender === 'user' ? 'bg-blue-600 text-white rounded-br-none shadow-xl shadow-blue-100 font-medium' : 'bg-slate-50 text-slate-800 rounded-bl-none border border-slate-100'}`}>
                    {msg.sender === 'ai' && msg.text === '' && isLoading ? (
                      <div className="flex items-center space-x-2 py-2">
                        <span className="h-2 w-2 bg-blue-600 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                        <span className="h-2 w-2 bg-blue-600 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                        <span className="h-2 w-2 bg-blue-600 rounded-full animate-bounce"></span>
                      </div>
                    ) : (
                      <>
                        {renderMarkdown(msg.text)}
                        {isLoading && isLastAiMessage && (
                          <span className="inline-block w-2 h-4 bg-blue-600 animate-pulse ml-1 align-bottom shadow-[0_0_10px_rgba(37,99,235,0.5)]" />
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      <div className="p-3 md:p-4 border-t border-slate-100 bg-slate-50/80 backdrop-blur-md">
        {recentPrompts.length > 0 && !input && !isLoading && attachments.length === 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-2 py-1">
                {recentPrompts.map((p, i) => (
                    <button
                        key={i}
                        onClick={() => setInput(p)}
                        className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 px-3 py-1.5 text-xs rounded-full transition-colors shadow-sm whitespace-nowrap"
                        title={p}
                    >
                        {p}
                    </button>
                ))}
            </div>
        )}
        
        {/* Attachment Previews */}
        {attachments.length > 0 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-2">
                {attachments.map((file, i) => (
                    <div key={i} className="relative group bg-white rounded-xl p-2 flex items-center gap-2 shrink-0 border border-slate-200 shadow-sm">
                         {file.type.startsWith('image/') ? (
                             <img src={URL.createObjectURL(file)} alt="preview" className="w-8 h-8 rounded-lg object-cover" />
                         ) : (
                             <Icon name="paperclip" className="w-5 h-5 text-slate-400" />
                         )}
                         <span className="text-[11px] text-slate-700 truncate max-w-[100px] font-bold">{file.name}</span>
                         <button 
                            onClick={() => removeAttachment(i)}
                            className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full p-1 hover:bg-red-600 shadow-md transition-transform active:scale-90"
                         >
                             <Icon name="close" className="w-2.5 h-2.5" />
                         </button>
                    </div>
                ))}
            </div>
        )}

        <div className="flex items-end space-x-1 md:space-x-2 bg-white border border-slate-200 rounded-[20px] md:rounded-2xl p-1 shadow-sm focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
          <input 
            type="file" 
            multiple 
            ref={fileInputRef} 
            onChange={handleFileSelect} 
            className="hidden" 
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 md:p-3 mb-0.5 rounded-xl hover:bg-slate-50 transition-colors text-slate-400 hover:text-blue-600"
            title="Attach files"
          >
            <Icon name="paperclip" className="w-5 h-5" />
          </button>
          
          <button
            onClick={handleClearChat}
            className="hidden sm:block p-3 mb-0.5 rounded-xl hover:bg-red-50 transition-colors group"
            title="Clear Chat History"
          >
            <Icon name="trash" className="w-5 h-5 text-slate-300 group-hover:text-red-500" />
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }
            }}
            onPaste={handlePaste}
            className="flex-1 bg-transparent p-2.5 md:p-3 outline-none resize-none text-slate-800 text-sm md:text-base min-h-[40px] max-h-[120px]"
            rows={1}
            placeholder="Message Chat24/7..."
          />
          {isLoading ? (
            <button onClick={handleCancelGeneration} className="p-2.5 md:p-3 mb-0.5 rounded-xl bg-red-50 hover:bg-red-100 transition-colors" title="Stop generating">
              <Icon name="stop" className="w-5 h-5 text-red-500" />
            </button>
          ) : (
            <button onClick={handleSendMessage} disabled={!input.trim() && attachments.length === 0} className="p-2.5 md:p-3 mb-0.5 rounded-xl bg-blue-600 hover:bg-blue-700 transition-all disabled:bg-slate-200 disabled:cursor-not-allowed active:scale-95" title="Send message">
              <Icon name="send" className="w-5 h-5 text-white" />
            </button>
          )}
        </div>
        
        {/* Voice chat notice */}
        <p className="text-[9px] md:text-[10px] text-slate-400 text-center mt-2 italic font-medium">🎤 Voice chat coming soon — powered by your custom API</p>
      </div>
      </div>
    </div>
  );
};

export default ChatView;
