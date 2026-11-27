import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useSegments } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  setupNotificationListeners,
  syncDeviceTokenWithBackend,
} from '@/services/notificationService';
import { getProfile, isAgencyRole } from '@/services/authService';

type AuthContextType = {
  accessToken: string | null;
  userRole: string | null;
  isAgency: boolean;
  isCompleteProfile: boolean;
  isLoading: boolean;
  login: (token: string, role?: string, isComplete?: boolean, redirectTo?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isCompleteProfile, setIsCompleteProfile] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const segments = useSegments();
  // Track tokens we've already synced to avoid duplicate requests
  const syncedTokenRef = useRef<string | null>(null);

  const isAgency = useMemo(() => isAgencyRole(userRole), [userRole]);

  // Setup notification deep-link listeners once on mount
  useEffect(() => {
    const cleanup = setupNotificationListeners();
    return cleanup;
  }, []);

  useEffect(() => {
    loadStorageData();
  }, []);

  // Whenever we get a valid accessToken (login or session restore),
  // request notification permission and sync device token with backend.
  useEffect(() => {
    if (accessToken && accessToken !== syncedTokenRef.current) {
      syncedTokenRef.current = accessToken;
      syncDeviceTokenWithBackend(accessToken).catch(() => {});
    }
  }, [accessToken]);

  const refreshProfile = useCallback(async () => {
    if (!accessToken) return;
    try {
      const p = await getProfile(accessToken);
      if (p) {
        const agencyDetected = isAgencyRole(userRole, p);
        if (agencyDetected && userRole !== 'agency_user') {
          setUserRole('agency_user');
          await AsyncStorage.setItem('user_role', 'agency_user');
        }
        if (p.complete_profile !== undefined) {
          setIsCompleteProfile(Boolean(p.complete_profile));
          await AsyncStorage.setItem('is_complete_profile', p.complete_profile ? 'true' : 'false');
        }
      }
    } catch (err) {
      console.log('[AuthContext] Background profile sync error:', err);
    }
  }, [accessToken, userRole]);

  useEffect(() => {
    if (accessToken) {
      refreshProfile();
    }
  }, [accessToken, refreshProfile]);

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[1] === 'solo-onboarding' || segments[1] === 'team-onboarding';
    const atRoot = !segments[0];

    // If at root, app/index.tsx declarative <Redirect /> handles the initial route
    if (atRoot) return;

    try {
      if (accessToken) {
        if (inAuthGroup && !inOnboarding) {
          const isAgencyUser = isAgencyRole(userRole);
          let dashboardPath = isAgencyUser ? '/(main)/agency' : '/(main)/dashboard';

          if (!isCompleteProfile) {
            dashboardPath = isAgencyUser
              ? '/(auth)/team-onboarding?isCompleting=true'
              : '/(auth)/solo-onboarding?isCompleting=true';
          }

          router.replace(dashboardPath as any);
        }
      } else {
        if (!inAuthGroup) {
          router.replace('/(auth)/login' as any);
        }
      }
    } catch (err) {
      console.log('[AuthContext] Navigation error:', err);
    }
  }, [accessToken, userRole, isCompleteProfile, segments, isLoading]);

  const loadStorageData = async () => {
    try {
      const storedToken = await AsyncStorage.getItem('access_token');
      const storedRole = await AsyncStorage.getItem('user_role');
      const storedComplete = await AsyncStorage.getItem('is_complete_profile');

      if (storedToken) {
        setAccessToken(storedToken);
      }
      if (storedRole) {
        setUserRole(storedRole);
      }
      if (storedComplete !== null) {
        setIsCompleteProfile(storedComplete === 'true');
      }
    } catch (e) {
      console.error('Failed to load auth data', e);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (token: string, role?: string, isComplete?: boolean, redirectTo?: string) => {
    let finalRole = role;
    if (redirectTo?.toLowerCase().includes('agency') || isAgencyRole(role)) {
      finalRole = 'agency_user';
    }

    setAccessToken(token);
    if (finalRole) setUserRole(finalRole);
    if (isComplete !== undefined) setIsCompleteProfile(isComplete);

    await AsyncStorage.setItem('access_token', token);
    if (finalRole) await AsyncStorage.setItem('user_role', finalRole);
    if (isComplete !== undefined) {
      await AsyncStorage.setItem('is_complete_profile', isComplete ? 'true' : 'false');
    }

    // Immediately trigger background profile verification to catch company_id / owner roles
    getProfile(token).then((p) => {
      if (p && isAgencyRole(finalRole, p)) {
        setUserRole('agency_user');
        AsyncStorage.setItem('user_role', 'agency_user');
      }
    }).catch(() => {});
  };

  const logout = async () => {
    syncedTokenRef.current = null;
    setAccessToken(null);
    setUserRole(null);
    setIsCompleteProfile(false);
    await AsyncStorage.removeItem('access_token');
    await AsyncStorage.removeItem('user_role');
    await AsyncStorage.removeItem('is_complete_profile');
    // Note: Redirection will be handled automatically by the protector effect 
    // when it notices accessToken is null and user is in a protected route
  };

  return (
    <AuthContext.Provider value={{ accessToken, userRole, isAgency, isCompleteProfile, isLoading, login, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
