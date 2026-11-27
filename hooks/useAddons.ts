import { useProfile } from '@/hooks/useProfile';
import { useMemo } from 'react';

/**
 * Normalizes an add-on identifier or title for fuzzy, case-insensitive comparison.
 * e.g., "Property Intelligence" -> "property-intelligence"
 *       "ai_virtual_staging"   -> "ai-virtual-staging"
 */
function normalizeAddonKey(key: string): string {
  return (key || '')
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-');
}

/**
 * Custom hook to check whether the current authenticated user has active access
 * to specific premium add-on modules based on `GET /website/auth/me` -> `activeAddons`.
 */
export function useAddons() {
  const { data: profile, isLoading, isFetching, refetch } = useProfile();

  const activeAddons: string[] = useMemo(() => {
    if (!profile) return [];
    if (Array.isArray(profile.activeAddons)) {
      return profile.activeAddons;
    }
    // Fallback if returned in another structure or wrapped object
    const raw = (profile as any)?.active_addons || (profile as any)?.activeAddons;
    if (Array.isArray(raw)) return raw;
    return [];
  }, [profile]);

  const hasAddon = useMemo(() => {
    return (target: string): boolean => {
      if (!target || activeAddons.length === 0) return false;
      const targetNorm = normalizeAddonKey(target);

      return activeAddons.some((addon) => {
        if (!addon) return false;
        const addonNorm = normalizeAddonKey(String(addon));
        return (
          addonNorm === targetNorm ||
          addonNorm.includes(targetNorm) ||
          targetNorm.includes(addonNorm)
        );
      });
    };
  }, [activeAddons]);

  const hasPropertyIntelligence = useMemo(() => {
    return (
      hasAddon('property-intelligence') ||
      hasAddon('property') ||
      activeAddons.some((a) => String(a).toLowerCase().includes('property'))
    );
  }, [hasAddon, activeAddons]);

  const hasLeadVerification = useMemo(() => {
    return (
      hasAddon('lead-verification') ||
      hasAddon('lead') ||
      activeAddons.some((a) => String(a).toLowerCase().includes('lead-verification'))
    );
  }, [hasAddon, activeAddons]);

  const hasVirtualStaging = useMemo(() => {
    return (
      hasAddon('ai-virtual-staging') ||
      hasAddon('virtual-staging') ||
      hasAddon('staging') ||
      activeAddons.some((a) => String(a).toLowerCase().includes('staging'))
    );
  }, [hasAddon, activeAddons]);

  return {
    activeAddons,
    hasAddon,
    hasPropertyIntelligence,
    hasLeadVerification,
    hasVirtualStaging,
    isLoading: isLoading || (isFetching && !profile),
    refetch,
  };
}

