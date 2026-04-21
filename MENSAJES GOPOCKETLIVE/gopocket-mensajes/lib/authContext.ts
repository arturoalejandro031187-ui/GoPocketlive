import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthContextValue {
    session: Session | null;
    user: User | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<{ error: string | null }>;
    signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue>({
    session: null,
    user: null,
    loading: true,
    signIn: async () => ({ error: null }),
    signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);
