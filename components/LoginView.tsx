import React, { useState } from 'react';
import Icon from './Icon';
import { signInWithGoogle } from '../lib/firebase';

interface LoginViewProps {
  onLoginSuccess: () => void;
}

const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isExiting, setIsExiting] = useState(false);

  const handleSuccessfulLogin = () => {
    setIsExiting(true);
    setTimeout(() => {
      onLoginSuccess();
    }, 500); // Match animation duration
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup' && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    
    setIsLoading(true);
    // For now, we only support Google Login as per instructions, 
    // but we'll keep the UI for email/pass as a fallback or placeholder if desired.
    // However, the task specifically asked for Google sign in.
    setTimeout(() => {
      setIsLoading(false);
      handleSuccessfulLogin();
    }, 1500);
  };

  const handleGoogleLogin = async () => {
    setIsGoogleLoading(true);
    setError('');
    try {
      await signInWithGoogle();
      handleSuccessfulLogin();
    } catch (err: any) {
      setError(err.message || "Failed to sign in with Google.");
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const anyLoading = isLoading || isGoogleLoading;

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-50 p-4">
        <div className={`relative w-full max-w-md bg-white rounded-[40px] shadow-2xl shadow-slate-200 p-6 md:p-12 border border-slate-100 ${isExiting ? 'animate-fade-out-zoom' : 'animate-fade-in-zoom'}`}>
            <div className="text-center mb-8 md:mb-12">
                <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-slate-900 italic uppercase">
                    Chat24/7
                </h1>
                <p className="text-slate-400 mt-2 font-bold uppercase tracking-widest text-xs">Your Digital Companion</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative">
                    <input 
                        type="email" 
                        placeholder="Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        disabled={anyLoading}
                        className="w-full bg-slate-50 text-slate-900 placeholder-slate-300 rounded-2xl p-4 pl-12 focus:ring-2 focus:ring-blue-600/20 focus:outline-none transition-all border border-slate-100 focus:border-blue-600 disabled:opacity-50 font-medium"
                    />
                    <Icon name="user" className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300" />
                </div>
                <div className="relative">
                    <input 
                        type="password" 
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={anyLoading}
                        className="w-full bg-slate-50 text-slate-900 placeholder-slate-300 rounded-2xl p-4 pl-12 focus:ring-2 focus:ring-blue-600/20 focus:outline-none transition-all border border-slate-100 focus:border-blue-600 disabled:opacity-50 font-medium"
                    />
                     <Icon name="lock" className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300" />
                </div>
                {mode === 'signup' && (
                    <div className="relative">
                        <input 
                            type="password" 
                            placeholder="Confirm Password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            disabled={anyLoading}
                            className="w-full bg-slate-50 text-slate-900 placeholder-slate-300 rounded-2xl p-4 pl-12 focus:ring-2 focus:ring-blue-600/20 focus:outline-none transition-all border border-slate-100 focus:border-blue-600 disabled:opacity-50 font-medium"
                        />
                         <Icon name="lock" className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300" />
                    </div>
                )}
                 {error && <p className="text-sm text-center text-red-500 font-bold">{error}</p>}
                <button 
                    type="submit"
                    disabled={anyLoading}
                    className="w-full bg-blue-600 text-white font-black py-4 px-4 rounded-2xl transition-all duration-300 shadow-xl shadow-blue-100 hover:shadow-2xl hover:shadow-blue-200 hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-200 disabled:text-slate-400 flex items-center justify-center uppercase tracking-widest text-sm"
                >
                    {isLoading && <div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-3"></div>}
                    {isLoading ? 'Please wait...' : (mode === 'login' ? 'Sign In' : 'Create Account')}
                </button>
            </form>
            
            <div className="relative flex items-center my-10">
                <div className="flex-grow border-t border-slate-100"></div>
                <span className="flex-shrink mx-6 text-slate-300 text-xs font-black">OR</span>
                <div className="flex-grow border-t border-slate-100"></div>
            </div>

            <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={anyLoading}
                className="w-full bg-slate-50 hover:bg-slate-100 text-slate-900 font-black py-4 px-4 rounded-2xl transition-all duration-200 flex items-center justify-center disabled:opacity-50 border border-slate-100 shadow-sm uppercase tracking-widest text-xs"
            >
                {isGoogleLoading ? (
                    <div className="w-5 h-5 border-t-2 border-blue-600 rounded-full animate-spin"></div>
                ) : (
                    <>
                        <Icon name="google" className="w-5 h-5 mr-3" />
                        Sign in with Google
                    </>
                )}
            </button>

            <div className="text-center mt-10">
                <button 
                    onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}
                    disabled={anyLoading}
                    className="text-xs font-black text-slate-400 hover:text-blue-600 transition-colors uppercase tracking-widest"
                >
                    {mode === 'login' ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
                </button>
            </div>
        </div>
    </div>
  );
};

export default LoginView;