import { Platform } from 'react-native';
import {
  fetchAppleSubscriptions,
  getAddonSku,
  getCachedAppleSubscriptions,
  getPlanSku,
} from './appleIapService';

const API_BASE_URL = 'https://api.zien.ai/api';
const CHECKOUT_API_URL = 'https://api.zien.ai/api';
const REQUEST_TIMEOUT_MS = 15000;

export interface Price {
  id: number;
  billing_interval: 'monthly' | 'annually' | 'yearly';
  interval_count: number;
  price: string;
  currency: string;
  localizedPrice?: string;
  apple_product_id?: string;
}

export const getCurrencySymbol = (currencyCode?: string, localizedPrice?: string): string => {
  if (!currencyCode && !localizedPrice) return '$';
  const code = (currencyCode || '').toUpperCase();
  if (code === 'USD') return '$';
  if (code === 'EUR') return '€';
  if (code === 'GBP') return '£';
  if (code === 'INR') return '₹';
  if (code === 'CAD') return 'CA$';
  if (code === 'AUD') return 'AU$';
  if (code === 'JPY') return '¥';

  if (localizedPrice) {
    const symbolMatch = localizedPrice.replace(/[\d\s.,]/g, '');
    if (symbolMatch) return symbolMatch;
  }
  return '$';
};

export interface Addon {
  id: number;
  name: string;
  slug: string;
  description: string;
  addon_type: string;
  prices: Price[];
}

export interface Plan {
  id: number;
  roleId: number;
  name: string;
  slug: string;
  description: string | null;
  features: string[];
  prices: Price[];
  addons: Addon[];
}

export interface CheckoutPayload {
  addon_ids: number[];
  billing: string;
  country_code: string;
  email: string;
  first_name: string;
  last_name: string;
  license_number: string;
  password: string;
  phone: string;
  plan_id: number;
  primary_market: string;
}

export interface TeamCheckoutPayload {
  addon_ids: number[];
  billing: string;
  country_code: string;
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  phone: string;
  plan_id: number;
  primary_market: string;
  team_name: string;
  team_logo?: string;
}

export interface PlansResponse {
  plans: Plan[];
  soloRoleId: number;
  teamRoleId: number;
}

export interface UploadLogoResponse {
  ok: boolean;
  url: string;
  key: string;
}

export const fetchSoloPlans = async (): Promise<Plan[]> => {
  const result = await fetchAllPlans();
  return result.plans.filter(p => p.roleId === result.soloRoleId);
};

export const fetchTeamPlans = async (): Promise<Plan[]> => {
  const result = await fetchAllPlans();
  return result.plans.filter(p => p.roleId === result.teamRoleId);
};

const fetchAllPlans = async (): Promise<PlansResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/website/register/plans`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status} ${response.statusText}`);
    }

    const data: PlansResponse = await response.json();

    if (Platform.OS === 'ios' && data?.plans) {
      let appleSubs: Record<string, any> = getCachedAppleSubscriptions();
      if (!appleSubs || Object.keys(appleSubs).length === 0) {
        try {
          appleSubs = await fetchAppleSubscriptions();
        } catch (e) {
          console.warn('[Plans] Could not fetch Apple IAP subscriptions:', e);
        }
      }

      return {
        ...data,
        plans: data.plans.map(plan => {
          const isTeam = (plan.slug || '').toLowerCase().includes('team');
          const updatedPrices = plan.prices.map(price => {
            const isAnnually = price.billing_interval === 'annually' || price.billing_interval === 'yearly';
            const sku = price.apple_product_id || getPlanSku(plan.slug, isAnnually ? 'annually' : 'monthly');
            const appleProduct = appleSubs?.[sku];

            // Default fallback if Apple StoreKit hasn't returned live price yet (or offline / simulator)
            const fallbackPrice = isTeam 
              ? (isAnnually ? '2999.99' : '299.99')
              : (isAnnually ? '599.99' : '59.99');

            const dynamicPrice = appleProduct?.price ? String(appleProduct.price) : fallbackPrice;
            const currency = appleProduct?.currency || price.currency || 'usd';
            const localizedPrice = appleProduct?.localizedPrice;

            return {
              ...price,
              price: dynamicPrice,
              total_price: dynamicPrice,
              currency,
              localizedPrice,
              apple_product_id: price.apple_product_id || sku,
            };
          });

          const updatedAddons = (plan.addons || []).map(addon => {
            const newAddonPrices = addon.prices.map(ap => {
              const isAnnually = ap.billing_interval === 'annually' || ap.billing_interval === 'yearly';
              const addonSku = (ap as any).apple_product_id || getAddonSku(addon.slug, isAnnually ? 'annually' : 'monthly');
              const appleProduct = addonSku ? appleSubs?.[addonSku] : null;

              const fallbackPrice = isAnnually ? '179.99' : '14.99';
              const dynamicPrice = appleProduct?.price ? String(appleProduct.price) : fallbackPrice;
              const currency = appleProduct?.currency || ap.currency || 'usd';
              const localizedPrice = appleProduct?.localizedPrice;

              return {
                ...ap,
                price: dynamicPrice,
                total_price: dynamicPrice,
                currency,
                localizedPrice,
                apple_product_id: (ap as any).apple_product_id || addonSku || undefined,
              };
            });
            return {
              ...addon,
              prices: newAddonPrices,
            };
          });

          return {
            ...plan,
            prices: updatedPrices,
            addons: updatedAddons,
          };
        }),
      };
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

export const registerSoloCheckout = async (payload: CheckoutPayload): Promise<any> => {
  return registerCheckout(payload, 'solo');
};

export const registerTeamCheckout = async (payload: TeamCheckoutPayload): Promise<any> => {
  return registerCheckout(payload, 'team');
};

const registerCheckout = async (payload: any, flow: 'solo' | 'team'): Promise<any> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  const url = `${CHECKOUT_API_URL}/website/register/${flow}/checkout`;

  console.log('=== REGISTER CHECKOUT REQUEST ===');
  console.log('URL:', url);
  console.log('Headers:', JSON.stringify(headers, null, 2));
  console.log('Body:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.log('=== REGISTER CHECKOUT ERROR RESPONSE ===');
      console.log('Status:', response.status, response.statusText);
      console.log('Error Data:', JSON.stringify(errorData, null, 2));
      throw new Error(errorData.message || `Server error: ${response.status} ${response.statusText}`);
    }

    const responseData = await response.json();
    console.log('=== REGISTER CHECKOUT SUCCESS RESPONSE ===');
    console.log('Response Data:', JSON.stringify(responseData, null, 2));
    
    return responseData;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.log('=== REGISTER CHECKOUT TIMEOUT ===');
      throw new Error('Registration timed out. Please check your connection and try again.');
    }
    console.log('=== REGISTER CHECKOUT EXCEPTION ===', error);
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const completeCheckout = async (sessionId: string): Promise<any> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${CHECKOUT_API_URL}/website/register/checkout/complete`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ session_id: sessionId }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Server error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Completion check timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};



export const uploadTeamLogo = async (fileUri: string): Promise<UploadLogoResponse> => {
  const formData = new FormData();

  const filename = fileUri.split('/').pop() || 'logo.png';
  const match = /\.(\w+)$/.exec(filename);
  const type = match ? `image/${match[1]}` : `image/png`;

  formData.append('file', {
    uri: fileUri,
    name: filename,
    type,
  } as any);

  const response = await fetch(`${API_BASE_URL}/website/register/team/logo`, {
    method: 'POST',
    body: formData,
    headers: {
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to upload logo');
  }

  return response.json();
};
