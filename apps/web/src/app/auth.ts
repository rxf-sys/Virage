import { createContext, useContext } from 'react';

interface AuthContextValue {
  /** Whether the server has the login turned on. */
  loginEnabled: boolean;
  /** Shows the login page, e.g. after logging out. */
  requireLogin: () => void;
}

export const AuthContext = createContext<AuthContextValue>({ loginEnabled: false, requireLogin: () => {} });

export const useAuth = () => useContext(AuthContext);
