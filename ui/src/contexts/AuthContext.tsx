import React, { createContext, useContext, useEffect, useState } from "react";
import { getLocalApiHeaders, type AuthStatusResponse } from "@/lib/localApi";

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  setupComplete: boolean;
  isEnabled: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [setupComplete, setSetupComplete] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const statusResponse = await fetch("/api/auth/status");
      if (statusResponse.ok) {
        const status: AuthStatusResponse = await statusResponse.json();
        setSetupComplete(status.setupComplete);
        setIsEnabled(status.isEnabled);

        if (status.setupComplete && status.isEnabled) {
          const token = localStorage.getItem("auth_token");
          if (token) {
            const authResponse = await fetch("/api/auth/me", {
              headers: getLocalApiHeaders(),
            });
            setIsAuthenticated(authResponse.ok);
            if (!authResponse.ok) {
              localStorage.removeItem("auth_token");
            }
          } else {
            setIsAuthenticated(false);
          }
        } else {
          setIsAuthenticated(true);
        }
      }
    } catch (error) {
      console.error("Failed to check auth status:", error);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (
    username: string,
    password: string,
  ): Promise<boolean> => {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: getLocalApiHeaders({ auth: false }),
        body: JSON.stringify({ username, password }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.token) {
          localStorage.setItem("auth_token", data.token);
        }
        setIsAuthenticated(true);
        return true;
      }
      return false;
    } catch (error) {
      console.error("Login failed:", error);
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem("auth_token");
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        login,
        logout,
        setupComplete,
        isEnabled,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
