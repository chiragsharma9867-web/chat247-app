import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  deleteDoc,
  getDocs,
  Timestamp,
  doc as firestoreDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { UserProfile, ChatSession, ChatMessage } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const firebaseService = {
  // User Profile
  async getUserProfile(userId: string): Promise<UserProfile | null> {
    const path = `users/${userId}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          username: data.username,
          location: data.location || '',
          interests: data.interests || [],
          bio: data.bio || '',
          savedContext: data.savedContext || ''
        };
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }
  },

  async saveUserProfile(userId: string, profile: UserProfile, email: string) {
    const path = `users/${userId}`;
    try {
      const docRef = doc(db, path);
      await setDoc(docRef, {
        ...profile,
        email,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  // Chat Sessions
  async createChatSession(userId: string, title: string): Promise<string> {
    const path = `users/${userId}/sessions`;
    try {
      const colRef = collection(db, path);
      const docRef = await addDoc(colRef, {
        title,
        userId,
        timestamp: serverTimestamp()
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      return '';
    }
  },

  async updateChatSession(userId: string, sessionId: string, updates: Partial<ChatSession>) {
    const path = `users/${userId}/sessions/${sessionId}`;
    try {
      const docRef = doc(db, path);
      await updateDoc(docRef, {
        ...updates,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteChatSession(userId: string, sessionId: string) {
    const path = `users/${userId}/sessions/${sessionId}`;
    try {
      // Also delete messages in subcollection? (Firestore doesn't do this automatically)
      // For simplicity in this demo we'll just delete the session doc.
      // In production you'd use a cloud function or batch delete.
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Messages
  async addMessage(userId: string, sessionId: string, message: ChatMessage) {
    const path = `users/${userId}/sessions/${sessionId}/messages`;
    try {
      const colRef = collection(db, path);
      await addDoc(colRef, {
        ...message,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  subscribeToSessions(userId: string, callback: (sessions: ChatSession[]) => void) {
    const path = `users/${userId}/sessions`;
    const q = query(collection(db, path), orderBy('timestamp', 'desc'));
    
    return onSnapshot(q, async (querySnapshot) => {
      const sessions: ChatSession[] = [];
      for (const d of querySnapshot.docs) {
        const data = d.data();
        
        // Fetch messages for this session
        const messagesPath = `users/${userId}/sessions/${d.id}/messages`;
        const messagesQuery = query(collection(db, messagesPath), orderBy('timestamp', 'asc'));
        const messagesSnap = await getDocs(messagesQuery);
        const messages = messagesSnap.docs.map(md => md.data() as ChatMessage);

        sessions.push({
          id: d.id,
          title: data.title,
          timestamp: data.timestamp?.toDate()?.toISOString() || new Date().toISOString(),
          messages: messages
        });
      }
      callback(sessions);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });
  }
};
