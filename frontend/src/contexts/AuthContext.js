import React, { createContext, useState, useEffect, useContext } from 'react';
import { useLocation } from 'react-router-dom';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize user based on current route only (prevent cross-role leak on refresh)
  useEffect(() => {
    const initForPath = () => {
      try {
        const path = location.pathname || '';
        if (path.startsWith('/recruiter')) {
          const raw = localStorage.getItem('recruiterAuth');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.user && parsed.user.role === 'recruiter') {
              setUser(parsed.user);
              setToken(parsed.token);
            } else {
              setUser(null);
              setToken(null);
            }
          } else {
            setUser(null);
            setToken(null);
          }
        } else if (path.startsWith('/candidate')) {
          const raw = localStorage.getItem('candidateAuth');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.user && parsed.user.role === 'candidate') {
              setUser(parsed.user);
              setToken(parsed.token);
            } else {
              setUser(null);
              setToken(null);
            }
          } else {
            setUser(null);
            setToken(null);
          }
        } else {
          // on public pages do not expose any stored auth to avoid cross-role display
          setUser(null);
          setToken(null);
        }
      } catch (e) {
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    };

    initForPath();
    // re-run when location changes to keep navbar consistent with route
  }, [location]);

  // role-aware login: store under role-specific key and remove the other
  const login = (tokenValue, userData) => {
    if (!userData || !userData.role) return;
    if (userData.role === 'recruiter') {
      localStorage.setItem('recruiterAuth', JSON.stringify({ token: tokenValue, user: userData }));
      localStorage.removeItem('candidateAuth');
    } else if (userData.role === 'candidate') {
      localStorage.setItem('candidateAuth', JSON.stringify({ token: tokenValue, user: userData }));
      localStorage.removeItem('recruiterAuth');
    }
    setToken(tokenValue);
    setUser(userData);
  };

  // logout removes only the active role entry to avoid clobbering other role
  const logout = () => {
    try {
      if (user?.role === 'recruiter') {
        localStorage.removeItem('recruiterAuth');
      } else if (user?.role === 'candidate') {
        localStorage.removeItem('candidateAuth');
      } else {
        // fallback: remove both
        localStorage.removeItem('recruiterAuth');
        localStorage.removeItem('candidateAuth');
      }
    } catch (e) {
      // ignore
    }
    setToken(null);
    setUser(null);
  };

  const value = {
    user,
    token,
    login,
    logout,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

