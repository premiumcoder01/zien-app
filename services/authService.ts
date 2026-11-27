const API_BASE_URL = 'https://api.zien.ai/api';
const REQUEST_TIMEOUT_MS = 15000;

export interface LoginRequest {
  email: string;
  password: string;
  platform?: 'ios' | 'android';
  device_token?: string;
}

export interface LoginResponse {
  access_token: string;
  role: string;
  complete_profile: boolean;
  redirect_to: string;
  message?: string;
  activation_email_sent?: boolean;
  is_subscription?: boolean;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponse {
  otp_required: true;
  expires_at: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  new_password: string;
}

export interface ResetPasswordResponse {
  reset: boolean;
}

export interface UserCredits {
  plan_credits?: number;
  topup_credits?: number;
  total_purchased?: number;
  total_used?: number;
  balance?: number;
}

export interface UserProfile {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role_id: number;
  image: string | null;
  company_id: number | null;
  company_role_id: number | null;
  is_owner: boolean;
  description?: string;
  website?: string;
  country_code?: string;
  complete_profile?: boolean;
  address?: string;
  license_number?: string;
  credits?: UserCredits | number;
  activeAddons?: string[];
  logo_url?: string | null;
  signature_url?: string | null;
  signature_image?: string | null;
  logo?: string | null;
  signature?: string | null;
}

export function isAgencyRole(role?: string | null, profile?: any): boolean {
  if (role) {
    const r = String(role).toLowerCase().trim();
    if (
      r === 'agency' ||
      r === 'agency_user' ||
      r === 'agency_owner' ||
      r === 'agency_admin' ||
      r === 'agency-owner' ||
      r === 'agency-admin' ||
      r === 'company_owner' ||
      r === 'company_admin' ||
      r === 'team' ||
      r === 'team_leader' ||
      r === 'team_owner' ||
      r.includes('agency') ||
      r.includes('company_owner')
    ) {
      return true;
    }
  }

  if (profile) {
    if (profile.is_agency === true || profile.is_agency === 1 || profile.is_agency === 'true') {
      return true;
    }
    if (profile.is_owner === true && (profile.company_id || profile.role_id === 2)) {
      return true;
    }
    if (profile.company_id && Number(profile.company_id) > 0) {
      return true;
    }
    if (profile.user_type === 'agency' || profile.user_type === 'agency_user') {
      return true;
    }
    const pRole = String(profile.role || profile.role_name || profile.company_role || '').toLowerCase();
    if (pRole.includes('agency') || pRole.includes('company_owner') || pRole.includes('team_leader')) {
      return true;
    }
  }

  return false;
}

export const loginAgent = async (payload: LoginRequest): Promise<LoginResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${API_BASE_URL}/website/auth/login`;
    console.log('[AuthService] Sending POST to:', url);
    console.log('[AuthService] Request Body Payload:', JSON.stringify(payload, null, 2));

    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.message || data?.error?.message || data?.data?.message || `Server error: ${response.status} ${response.statusText}`;
      throw new Error(errorMessage);
    }

    if (data.activation_email_sent) {
      console.log('[AuthService] Login response has activation_email_sent=true');
      return {
        access_token: data.access_token || '',
        role: data.role || '',
        complete_profile: data.complete_profile ?? false,
        redirect_to: data.redirect_to || '',
        activation_email_sent: true,
        message: data.message || 'Subscription is not active. A fresh activation link has been sent to your email!',
        is_subscription: data.is_subscription ?? false,
      };
    }

    // Staging API returns token in Set-Cookie header as 'website_access_token'
    // Extract it from the cookie if not present in response body
    let accessToken = data?.access_token || data?.data?.access_token;

    if (!accessToken) {
      const setCookie = response.headers.get('set-cookie') || '';
      const tokenMatch = setCookie.match(/website_access_token=([^;]+)/);
      if (tokenMatch) {
        accessToken = tokenMatch[1];
        console.log('[AuthService] Token extracted from Set-Cookie header');
      }
    }

    if (!accessToken) {
      console.error('[AuthService] No access_token found in response body or headers');
      throw new Error('Login failed: No access token received from server.');
    }

    let detectedRole = data.role || data.user?.role || data.data?.role || '';
    const redirectTo = data.redirect_to || data.data?.redirect_to || '';
    const hasCompany = Boolean(data.company_id || data.user?.company_id || data.user?.is_owner || data.is_owner);

    if (
      redirectTo.toLowerCase().includes('agency') ||
      isAgencyRole(detectedRole, data.user) ||
      hasCompany
    ) {
      detectedRole = 'agency_user';
    }

    return {
      access_token: accessToken,
      role: detectedRole || data.role || '',
      complete_profile: data.complete_profile ?? false,
      redirect_to: redirectTo,
      is_subscription: data.is_subscription ?? true,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Login request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const forgotPassword = async (payload: ForgotPasswordRequest): Promise<ForgotPasswordResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/auth/forgot-password`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || `Server error: ${response.status} ${response.statusText}`);
    }

    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const resetPassword = async (payload: ResetPasswordRequest): Promise<ResetPasswordResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/auth/reset-password`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || `Server error: ${response.status} ${response.statusText}`);
    }

    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const getProfile = async (accessToken: string): Promise<UserProfile> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const url = `https://zien.ai/api/website/auth/me`;

  console.log('🚀 [API REQ] GET Profile URL:', url);
  console.log('🔑 [API REQ] Token:', accessToken ? `${accessToken.substring(0, 10)}...` : 'NONE');

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
      'Cookie': `website_access_token=${accessToken}; access_token=${accessToken}`,
    };

    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers,
    });

    const data = await response.json().catch(() => ({}));
    console.log(`📥 [API RES] GET staging /website/auth/me [Status ${response.status}]:`, JSON.stringify(data, null, 2));

    if (!response.ok) {
      const errorMsg = data.message || `Server error fetching profile (${response.status})`;
      console.error('❌ [API ERROR] Failed to fetch profile:', errorMsg);
      throw new Error(errorMsg);
    }

    // Also fetch /teams/settings/profile to get complete branding and profile settings (logo_url, signature_url, etc.)
    const profileUrls = [
      'https://zien.ai/api/teams/settings/profile',
      `${API_BASE_URL}/teams/settings/profile`,
    ];
    for (const pUrl of profileUrls) {
      try {
        const settingsRes = await fetch(pUrl, {
          method: 'GET',
          headers,
        });
        if (settingsRes.ok) {
          const settingsData = await settingsRes.json();
          if (settingsData && typeof settingsData === 'object') {
            const actualData = settingsData.data && typeof settingsData.data === 'object' ? settingsData.data : settingsData;
            Object.assign(data, actualData);
            if (actualData.logo_url) data.logo_url = actualData.logo_url;
            if (actualData.signature_url) data.signature_url = actualData.signature_url;
            if (actualData.signature_image) {
              data.signature_image = actualData.signature_image;
              data.signature_url = data.signature_url || actualData.signature_image;
            }
            console.log(`✅ [getProfile] Successfully merged settings from ${pUrl}, logo_url:`, data.logo_url, 'signature_image:', data.signature_image);
            break;
          }
        }
      } catch (e) {
        console.warn(`Optional teams/settings/profile fetch failed for ${pUrl}:`, e);
      }
    }

    console.log('✅ [API PROFILE DATA]:', JSON.stringify(data, null, 2));
    return data as UserProfile;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('❌ [API TIMEOUT] Profile request timed out');
      throw new Error('Profile request timed out. Please check your connection and try again.');
    }
    console.error('❌ [API ERROR] getProfile error:', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface UpdateProfileRequest {
  first_name?: string;
  last_name?: string;
  phone?: string;
  website?: string;
  description?: string;
  image?: string | null;
  license_number?: string;
  address?: string;
  country_code?: string;
  logo_url?: string | null;
  logo?: string | null;
  signature_url?: string | null;
  signature_image?: string | null;
  signature?: string | null;
}

export const updateProfile = async (
  accessToken: string,
  payload: UpdateProfileRequest
): Promise<UserProfile> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const url = `${API_BASE_URL}/teams/settings/profile`;

  console.log('🚀 [API REQ] PATCH updateProfile URL:', url);
  console.log('📦 [API REQ] Payload:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: 'PATCH',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    console.log(`📥 [API RES] PATCH updateProfile [Status ${response.status}]:`, JSON.stringify(data, null, 2));

    if (!response.ok) {
      const errMsg = data.message || `Server error: ${response.status} ${response.statusText}`;
      console.error('❌ [API ERROR] updateProfile failed:', errMsg);
      throw new Error(errMsg);
    }

    console.log('✅ [API SUCCESS] updateProfile response data:', JSON.stringify(data, null, 2));
    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('❌ [API TIMEOUT] Update profile request timed out');
      throw new Error('Update profile request timed out. Please check your connection and try again.');
    }
    console.error('❌ [API ERROR] updateProfile catch error:', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface GoogleLoginRequest {
  token: string;
}

export const loginWithGoogle = async (payload: GoogleLoginRequest): Promise<LoginResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/auth/google-login`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.message || data?.error?.message || data?.data?.message || `Server error: ${response.status} ${response.statusText}`;
      throw new Error(errorMessage);
    }

    let accessToken = data?.access_token || data?.data?.access_token;

    if (!accessToken) {
      const setCookie = response.headers.get('set-cookie') || '';
      const tokenMatch = setCookie.match(/website_access_token=([^;]+)/);
      if (tokenMatch) {
        accessToken = tokenMatch[1];
      }
    }

    if (!accessToken) {
      throw new Error('Google login failed: No access token received from server.');
    }

    let detectedRole = data.role || data.user?.role || data.data?.role || '';
    const redirectTo = data.redirect_to || data.data?.redirect_to || '';
    const hasCompany = Boolean(data.company_id || data.user?.company_id || data.user?.is_owner || data.is_owner);

    if (
      redirectTo.toLowerCase().includes('agency') ||
      isAgencyRole(detectedRole, data.user) ||
      hasCompany
    ) {
      detectedRole = 'agency_user';
    }

    return {
      access_token: accessToken,
      role: detectedRole || data.role || '',
      complete_profile: data.complete_profile ?? false,
      redirect_to: redirectTo,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Google Sign-in request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface MicrosoftLoginRequest {
  token: string;
}

export const loginWithMicrosoft = async (payload: MicrosoftLoginRequest): Promise<LoginResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/auth/microsoft-login`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.message || data?.error?.message || data?.data?.message || `Server error: ${response.status} ${response.statusText}`;
      throw new Error(errorMessage);
    }

    let accessToken = data?.access_token || data?.data?.access_token;

    if (!accessToken) {
      const setCookie = response.headers.get('set-cookie') || '';
      const tokenMatch = setCookie.match(/website_access_token=([^;]+)/);
      if (tokenMatch) {
        accessToken = tokenMatch[1];
      }
    }

    if (!accessToken) {
      throw new Error('Microsoft login failed: No access token received from server.');
    }

    let detectedRole = data.role || data.user?.role || data.data?.role || '';
    const redirectTo = data.redirect_to || data.data?.redirect_to || '';
    const hasCompany = Boolean(data.company_id || data.user?.company_id || data.user?.is_owner || data.is_owner);

    if (
      redirectTo.toLowerCase().includes('agency') ||
      isAgencyRole(detectedRole, data.user) ||
      hasCompany
    ) {
      detectedRole = 'agency_user';
    }

    return {
      access_token: accessToken,
      role: detectedRole || data.role || '',
      complete_profile: data.complete_profile ?? false,
      redirect_to: redirectTo,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Microsoft Sign-in request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface AppleLoginRequest {
  identity_token: string;
  apple_id: string;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  platform: 'ios' | 'android';
}

export const loginWithApple = async (payload: AppleLoginRequest): Promise<LoginResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/auth/apple-login`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMessage = data?.message || data?.error?.message || data?.data?.message || `Server error: ${response.status} ${response.statusText}`;
      throw new Error(errorMessage);
    }

    let accessToken = data?.access_token || data?.data?.access_token;

    if (!accessToken) {
      const setCookie = response.headers.get('set-cookie') || '';
      const tokenMatch = setCookie.match(/website_access_token=([^;]+)/);
      if (tokenMatch) {
        accessToken = tokenMatch[1];
      }
    }

    if (!accessToken) {
      throw new Error('Apple login failed: No access token received from server.');
    }

    let detectedRole = data.role || data.user?.role || data.data?.role || '';
    const redirectTo = data.redirect_to || data.data?.redirect_to || '';
    const hasCompany = Boolean(data.company_id || data.user?.company_id || data.user?.is_owner || data.is_owner);

    if (
      redirectTo.toLowerCase().includes('agency') ||
      isAgencyRole(detectedRole, data.user) ||
      hasCompany
    ) {
      detectedRole = 'agency_user';
    }

    return {
      access_token: accessToken,
      role: detectedRole || data.role || '',
      complete_profile: data.complete_profile ?? false,
      redirect_to: redirectTo,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Apple Sign-in request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface CheckExistsRequest {
  email?: string;
  country_code?: string;
  phone?: string;
}

export interface CheckExistsResponse {
  email?: { exists: boolean; message: string };
  phone?: { exists: boolean; message: string };
}

export const checkUserExists = async (payload: CheckExistsRequest): Promise<CheckExistsResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const urls = [
      `https://api.zien.ai/api/website/register/check-exists`,
      `${API_BASE_URL}/website/register/check-exists`,
      `https://zien.ai/api/website/register/check-exists`,
    ];

    let lastError: any = null;
    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (response.ok) {
          const data = await response.json();
          return data;
        }
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error('Failed to verify user existence');
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Check exists request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface SendOtpRequest {
  type: 'email' | 'phone';
  target: string;
}

export interface VerifyOtpRequest {
  type: 'email' | 'phone';
  otp: string;
  target: string;
}

export const sendOtp = async (accessToken: string, payload: SendOtpRequest): Promise<any> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const url = `${API_BASE_URL}/teams/settings/send-otp`;

  console.log('🚀 [API REQ] POST sendOtp URL:', url);
  console.log('📦 [API REQ] Payload:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    console.log(`📥 [API RES] POST sendOtp [Status ${response.status}]:`, JSON.stringify(data, null, 2));

    if (!response.ok) {
      const errMsg = data.message || 'Failed to send OTP';
      console.error('❌ [API ERROR] sendOtp failed:', errMsg);
      throw new Error(errMsg);
    }

    console.log('✅ [API SUCCESS] sendOtp response data:', JSON.stringify(data, null, 2));
    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('❌ [API TIMEOUT] Send OTP request timed out');
      throw new Error('Send OTP request timed out. Please check your connection and try again.');
    }
    console.error('❌ [API ERROR] sendOtp catch error:', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const verifyOtp = async (accessToken: string, payload: VerifyOtpRequest): Promise<any> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const url = `${API_BASE_URL}/teams/settings/verify-otp`;

  console.log('🚀 [API REQ] POST verifyOtp URL:', url);
  console.log('📦 [API REQ] Payload:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    console.log(`📥 [API RES] POST verifyOtp [Status ${response.status}]:`, JSON.stringify(data, null, 2));

    if (!response.ok) {
      const errMsg = data.message || 'Incorrect OTP.';
      console.error('❌ [API ERROR] verifyOtp failed:', errMsg);
      throw new Error(errMsg);
    }

    console.log('✅ [API SUCCESS] verifyOtp response data:', JSON.stringify(data, null, 2));
    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.error('❌ [API TIMEOUT] Verify OTP request timed out');
      throw new Error('Verify OTP request timed out. Please check your connection and try again.');
    }
    console.error('❌ [API ERROR] verifyOtp catch error:', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface RegisterMobileIosRequest {
  flow: 'solo' | 'team';
  first_name: string;
  last_name: string;
  email: string;
  country_code: string;
  phone: string;
  password: string;
  license_number?: string;
  primary_market?: string;
  team_name?: string;
  team_logo_url?: string;
  device_token?: string;
  apple_purchase?: {
    productId: string;
    transactionId: string;
    originalTransactionId?: string;
    transactionReceipt?: string;
    transactionDate?: number;
  };
}

export const registerMobileIos = async (payload: RegisterMobileIosRequest): Promise<LoginResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const url = `${API_BASE_URL}/website/register/mobile/ios`;
  console.log('=== iOS REGISTER REQUEST ===');
  console.log('URL:', url);
  console.log('Payload:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    console.log('=== iOS REGISTER RESPONSE ===');
    console.log('Status:', response.status, response.statusText);
    console.log('Data:', JSON.stringify(data, null, 2));

    if (!response.ok) {
      const errorMessage = data?.message || data?.error?.message || data?.data?.message || `Server error: ${response.status} ${response.statusText}`;
      console.log('=== iOS REGISTER ERROR ===', errorMessage);
      throw new Error(errorMessage);
    }

    let accessToken = data?.access_token || data?.data?.access_token;

    if (!accessToken) {
      const setCookie = response.headers.get('set-cookie') || '';
      const tokenMatch = setCookie.match(/website_access_token=([^;]+)/);
      if (tokenMatch) {
        accessToken = tokenMatch[1];
        console.log('=== iOS REGISTER: Token found in Set-Cookie ===');
      }
    }

    if (!accessToken) {
      console.log('=== iOS REGISTER: No access_token — showing server message ===');
      // Server returned 201 OK with a message (e.g., email verification needed)
      return {
        access_token: '',
        role: data.role || '',
        complete_profile: false,
        redirect_to: '',
        message: data.message || 'Registration successful. Please check your email.',
      };
    }

    console.log('=== iOS REGISTER SUCCESS === role:', data.role);
    let detectedRole = data.role || data.user?.role || data.data?.role || '';
    const redirectTo = data.redirect_to || data.data?.redirect_to || '';
    const hasCompany = Boolean(data.company_id || data.user?.company_id || data.user?.is_owner || data.is_owner);

    if (
      redirectTo.toLowerCase().includes('agency') ||
      isAgencyRole(detectedRole, data.user) ||
      hasCompany
    ) {
      detectedRole = 'agency_user';
    }

    return {
      access_token: accessToken,
      role: detectedRole || data.role || '',
      complete_profile: data.complete_profile ?? false,
      redirect_to: redirectTo,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Registration request timed out. Please check your connection and try again.');
    }
    console.log('=== iOS REGISTER EXCEPTION ===', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export interface RegisterDeviceTokenRequest {
  device_token: string;
  platform?: 'ios' | 'android';
}

export const registerDeviceToken = async (
  accessToken: string,
  payload: RegisterDeviceTokenRequest
): Promise<any> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/teams/settings/device-token`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.log('[AuthService] Register device token status:', response.status, data?.message);
    }

    return data;
  } catch (error: unknown) {
    console.log('[AuthService] Register device token catch error:', error);
  } finally {
    clearTimeout(timeoutId);
  }
};
