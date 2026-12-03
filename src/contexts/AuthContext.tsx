import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  signInWithGoogle,
  signOutUser,
  subscribeToAuthSession,
} from '../services/authService';
import { UserProfile } from '../types/models';

interface AuthContextValue {
  authUser: User | null;
  profile: UserProfile | null;
  isSystemAdmin: boolean;
  loading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    authUser: User | null;
    profile: UserProfile | null;
    isSystemAdmin: boolean;
    loading: boolean;
  }>({
    authUser: null,
    profile: null,
    isSystemAdmin: false,
    loading: true,
  });

  useEffect(() => {
    return subscribeToAuthSession(setState);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        signIn: signInWithGoogle,
        signOut: signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
