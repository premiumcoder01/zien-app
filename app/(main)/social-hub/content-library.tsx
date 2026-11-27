import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getSocialPosts, deleteSocialPost, SocialPost, getBatchSocialPostMetrics } from '@/services/socialService';
import { getAllPropertyImages, getProperties } from '@/services/propertyService';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  Image as RNImage,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  View
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TABS = [
  { id: 'all', label: 'All', icon: 'view-grid-outline' as const },
  { id: 'property', label: 'Property', icon: 'home-outline' as const },
  { id: 'open-house', label: 'Open House', icon: 'door-open' as const },
  { id: 'campaign', label: 'Campaign', icon: 'flag-outline' as const },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isPropertyPost(item: SocialPost, propertiesList: any[] = []): boolean {
  if (item.property_id) return true;
  if ((item as any).property) return true;
  if (item.caption && Array.isArray(propertiesList)) {
    const cap = item.caption.toLowerCase();
    for (const p of propertiesList) {
      if (p?.address) {
        const addrPart = p.address.toLowerCase().split(',')[0].trim();
        if (addrPart && cap.includes(addrPart)) {
          return true;
        }
      }
    }
  }
  return false;
}

function getPostTag(item: SocialPost): { label: string; color: string; bgColor: string } {
  if (item.property_id) return { label: 'PROPERTY', color: '#0a2341', bgColor: 'rgba(11, 160, 178, 0.12)' };
  if (item.campaign_id) return { label: 'CAMPAIGN', color: '#8B5CF6', bgColor: 'rgba(139, 92, 246, 0.12)' };
  if (item.caption?.toLowerCase().includes('open house')) return { label: 'OPEN HOUSE', color: '#F59E0B', bgColor: 'rgba(245, 158, 11, 0.12)' };
  return { label: 'CUSTOM', color: '#64748B', bgColor: 'rgba(100, 116, 139, 0.12)' };
}

function getStatusInfo(item: SocialPost): { label: string; color: string; icon: string } {
  if (item.published_at || item.status === 2 || (item as any).status === 'published') {
    return { label: 'Published', color: '#10B981', icon: 'check-circle-outline' };
  }
  if (item.status === 3 || (item as any).status === 'failed') {
    return { label: 'Failed', color: '#EF4444', icon: 'alert-circle-outline' };
  }
  if (item.status === 1 || (item as any).status === 'scheduled') {
    if (item.scheduled_at && new Date(item.scheduled_at).getTime() <= Date.now() + 60000) {
      return { label: 'Published', color: '#10B981', icon: 'check-circle-outline' };
    }
    return { label: 'Scheduled', color: '#0a2341', icon: 'clock-outline' };
  }
  return { label: 'Draft', color: '#F59E0B', icon: 'file-document-edit-outline' };
}

function getPostPlatforms(item: SocialPost): Array<{ id: string; icon: string }> {
  const result: Array<{ id: string; icon: string }> = [];
  const added = new Set<string>();

  const addPlatform = (raw: string) => {
    if (!raw) return;
    const pName = raw.toLowerCase().trim();
    if (!pName || added.has(pName)) return;
    added.add(pName);

    if (pName.includes('facebook')) {
      result.push({ id: 'facebook', icon: 'facebook' });
    } else if (pName.includes('instagram')) {
      result.push({ id: 'instagram', icon: 'instagram' });
    } else if (pName.includes('tiktok')) {
      result.push({ id: 'tiktok', icon: 'music-note' });
    } else if (pName.includes('linkedin')) {
      result.push({ id: 'linkedin', icon: 'linkedin' });
    } else if (pName.includes('twitter') || pName.includes('x')) {
      result.push({ id: 'twitter', icon: 'twitter' });
    } else {
      result.push({ id: pName, icon: 'share-variant' });
    }
  };

  // 1. Check item.post_platforms array
  if (Array.isArray(item.post_platforms) && item.post_platforms.length > 0) {
    item.post_platforms.forEach((pp: any) => {
      const pName = pp.account?.platform || pp.platform || pp.platform_name || '';
      addPlatform(pName);
    });
  }

  // 2. Check direct platforms array if present
  if (Array.isArray((item as any).platforms)) {
    (item as any).platforms.forEach((p: any) => {
      addPlatform(String(p));
    });
  }

  // 3. Check direct item.platform string if present (could be "facebook, instagram" or "facebook")
  if ((item as any).platform) {
    const rawPlat = String((item as any).platform);
    rawPlat.split(/[,&|\s]+/).forEach(p => addPlatform(p));
  }

  // Fallback to Instagram if none found
  if (result.length === 0) {
    result.push({ id: 'instagram', icon: 'instagram' });
  }

  return result;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'No date';
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = d.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 0 && diffDays <= 7) return `In ${diffDays} days`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

const CATEGORIES = ['AI Generated', 'Property', 'Open House', 'Custom'];
const PLATFORMS_LIST = ['Instagram', 'Facebook', 'TikTok', 'Multi'];
const FALLBACK_PROPERTY_IMAGE = 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800';

function getSocialPostImage(item: SocialPost | null, propertiesList: any[] = []): string {
  if (!item) return FALLBACK_PROPERTY_IMAGE;

  // 1. Check item.media array or JSON string
  if (item.media) {
    let mediaArr = item.media;
    if (typeof mediaArr === 'string') {
      try {
        mediaArr = JSON.parse(mediaArr);
      } catch (_) {}
    }
    if (Array.isArray(mediaArr) && mediaArr.length > 0) {
      for (const m of (mediaArr as any[])) {
        if (typeof m === 'string' && (m.startsWith('http://') || m.startsWith('https://') || m.startsWith('file://'))) {
          return m;
        }
        if (m && typeof m === 'object') {
          const url = m.media_url || (m as any).url || (m as any).MediaURL || (m as any).uri || (m as any).MediaUrl;
          if (typeof url === 'string' && url.trim() !== '') {
            return url.startsWith('/') ? `https://api.zien.ai${url}` : url;
          }
        }
      }
    }
  }

  // 2. Direct property image attributes on item
  const directPropUrl = (item as any).image || (item as any).image_url || (item as any).cover_image || (item as any).property_image || (item as any).media_url;
  if (typeof directPropUrl === 'string' && directPropUrl.trim() !== '') {
    return directPropUrl.startsWith('/') ? `https://api.zien.ai${directPropUrl}` : directPropUrl;
  }

  // 3. Check attached item.property object
  if ((item as any).property) {
    const propImages = getAllPropertyImages((item as any).property);
    if (propImages.length > 0) return propImages[0];
  }

  // 4. Fallback lookup via property_id from properties list
  if (item.property_id && Array.isArray(propertiesList) && propertiesList.length > 0) {
    const foundProp = propertiesList.find((p: any) => String(p.id) === String(item.property_id));
    if (foundProp) {
      const propImages = getAllPropertyImages(foundProp);
      if (propImages.length > 0) return propImages[0];
    }
  }

  // 5. Fallback lookup via caption address match
  if (Array.isArray(propertiesList) && propertiesList.length > 0 && item.caption) {
    const captionLower = item.caption.toLowerCase();
    const matchedProp = propertiesList.find((p: any) => p.address && captionLower.includes(p.address.toLowerCase().split(',')[0].trim()));
    if (matchedProp) {
      const propImages = getAllPropertyImages(matchedProp);
      if (propImages.length > 0) return propImages[0];
    }
  }

  // 6. Default fallback image if post is property-tagged
  return FALLBACK_PROPERTY_IMAGE;
}

function getSocialPostShareUrl(item: SocialPost | null): string | null {
  if (!item) return null;

  // 1. Direct post URL properties on post item
  const directUrl = (item as any).post_url || (item as any).published_url || (item as any).url || (item as any).share_url || (item as any).link || (item as any).external_url;
  if (typeof directUrl === 'string' && directUrl.startsWith('http')) {
    return directUrl;
  }

  // 2. Check post_platforms for platform-specific URLs (e.g. Instagram post link, Facebook post link, etc.)
  if (Array.isArray(item.post_platforms)) {
    for (const p of item.post_platforms) {
      if (!p) continue;
      const pUrl = p.post_url || p.platform_post_url || p.url || p.permalink || p.link || p.external_url;
      if (typeof pUrl === 'string' && pUrl.startsWith('http')) {
        return pUrl;
      }
    }
  }

  // 3. Check property URL if attached
  if ((item as any).property?.url && typeof (item as any).property.url === 'string' && (item as any).property.url.startsWith('http')) {
    return (item as any).property.url;
  }

  // 4. Default direct published post / asset link using Zien app domain
  if (item.id) {
    return `https://app.zien.ai/post/${item.id}`;
  }

  if (item.property_id) {
    return `https://app.zien.ai/property/${item.property_id}`;
  }

  return null;
}

export interface PostPlatformMetrics {
  platform: string;
  likes: number;
  comments: number;
  views: number;
}

export interface PostMetricsSummary {
  likes: number;
  comments: number;
  views: number;
  platforms: PostPlatformMetrics[];
}

function parseJsonDeep(val: any): any {
  if (!val) return null;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    let curr = val.trim();
    for (let i = 0; i < 3; i++) {
      if ((curr.startsWith('{') && curr.endsWith('}')) || (curr.startsWith('[') && curr.endsWith(']'))) {
        try {
          const parsed = JSON.parse(curr);
          if (typeof parsed === 'object') return parsed;
          if (typeof parsed === 'string') {
            curr = parsed.trim();
          } else {
            return null;
          }
        } catch {
          break;
        }
      } else {
        break;
      }
    }
  }
  return null;
}

function toNumberSafe(val: any): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return null;
  if (typeof val === 'number') {
    return isNaN(val) ? null : val;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim().replace(/,/g, '');
    if (!trimmed) return null;
    const n = Number(trimmed);
    return isNaN(n) ? null : n;
  }
  return null;
}

function isLikelyLikeKey(key: string): boolean {
  const k = key.toLowerCase();
  if (
    k === 'likes' || k === 'like_count' || k === 'likes_count' || k === 'likecount' ||
    k === 'likescount' || k === 'like' || k === 'total_likes' || k === 'digg_count' ||
    k === 'diggcount' || k === 'diggs' || k === 'reactions' || k === 'reaction_count' ||
    k === 'favorites' || k === 'favorite_count' || k === 'hearts' || k === 'heart_count'
  ) {
    return true;
  }
  if (
    (k.includes('like') || k.includes('digg') || k.includes('heart') || k.includes('reaction') || k.includes('favorite')) &&
    !k.includes('status') && !k.includes('is_') && !k.includes('has_') && !k.includes('can_') &&
    !k.includes('user_') && !k.includes('dislike') && !k.includes('unlike')
  ) {
    return true;
  }
  return false;
}

function isLikelyCommentKey(key: string): boolean {
  const k = key.toLowerCase();
  if (
    k === 'comments' || k === 'comment_count' || k === 'comments_count' || k === 'commentcount' ||
    k === 'commentscount' || k === 'comment' || k === 'total_comments' || k === 'replies' ||
    k === 'reply_count' || k === 'replies_count'
  ) {
    return true;
  }
  if (
    (k.includes('comment') || k.includes('reply') || k.includes('replies')) &&
    !k.includes('status') && !k.includes('is_') && !k.includes('has_') && !k.includes('can_') &&
    !k.includes('user_')
  ) {
    return true;
  }
  return false;
}

function isLikelyViewKey(key: string): boolean {
  const k = key.toLowerCase();
  if (
    k === 'views' || k === 'view_count' || k === 'views_count' || k === 'viewcount' ||
    k === 'viewscount' || k === 'view' || k === 'total_views' || k === 'play_count' ||
    k === 'playcount' || k === 'plays' || k === 'video_views' || k === 'video_view_count' ||
    k === 'impressions' || k === 'impression_count' || k === 'reach' || k === 'reach_count' ||
    k === 'watch_count' || k === 'watches'
  ) {
    return true;
  }
  if (
    (k.includes('view') || k.includes('play') || k.includes('impression') || k.includes('reach') || k.includes('watch')) &&
    !k.includes('status') && !k.includes('is_') && !k.includes('has_') && !k.includes('can_') &&
    !k.includes('user_') && !k.includes('overview') && !k.includes('preview')
  ) {
    return true;
  }
  return false;
}

function scanObjectForMetric(raw: any, matcher: (key: string) => boolean, maxDepth: number = 4): number {
  if (maxDepth <= 0 || !raw) return 0;

  const obj = parseJsonDeep(raw);
  if (!obj || typeof obj !== 'object') return 0;

  // 1. Direct key match with priority
  for (const k of Object.keys(obj)) {
    if (matcher(k)) {
      const num = toNumberSafe(obj[k]);
      if (num !== null && num > 0) {
        return num;
      }
    }
  }

  // 2. Nested objects / arrays search
  for (const k of Object.keys(obj)) {
    if (k === 'property' || k === 'user' || k === 'client' || k === 'lead' || k === 'media') continue;
    const val = obj[k];
    if (val && (typeof val === 'object' || typeof val === 'string')) {
      const nested = scanObjectForMetric(val, matcher, maxDepth - 1);
      if (nested > 0) {
        return nested;
      }
    }
  }

  return 0;
}

export function extractPostMetrics(post: SocialPost | any): PostMetricsSummary {
  if (!post) {
    return { likes: 0, comments: 0, views: 0, platforms: [] };
  }

  let totalLikes = 0;
  let totalComments = 0;
  let totalViews = 0;
  const platformList: PostPlatformMetrics[] = [];

  // 1. Scan post_platforms array
  if (Array.isArray(post.post_platforms) && post.post_platforms.length > 0) {
    post.post_platforms.forEach((pp: any) => {
      const platName = (
        pp.account?.platform ||
        pp.platform ||
        pp.platform_name ||
        'TIKTOK'
      ).toUpperCase();

      const pLikes = scanObjectForMetric(pp, isLikelyLikeKey);
      const pComments = scanObjectForMetric(pp, isLikelyCommentKey);
      const pViews = scanObjectForMetric(pp, isLikelyViewKey);

      platformList.push({
        platform: platName,
        likes: pLikes,
        comments: pComments,
        views: pViews,
      });

      totalLikes += pLikes;
      totalComments += pComments;
      totalViews += pViews;
    });
  }

  // 2. Direct post properties fallback or supplement
  const directLikes = scanObjectForMetric(post, isLikelyLikeKey);
  const directComments = scanObjectForMetric(post, isLikelyCommentKey);
  const directViews = scanObjectForMetric(post, isLikelyViewKey);

  if (totalLikes === 0 && directLikes > 0) totalLikes = directLikes;
  if (totalComments === 0 && directComments > 0) totalComments = directComments;
  if (totalViews === 0 && directViews > 0) totalViews = directViews;

  // If platform list had 0 for individual platforms but direct had values, sync them back
  if (platformList.length > 0) {
    platformList.forEach(p => {
      if (p.likes === 0 && totalLikes > 0) p.likes = totalLikes;
      if (p.comments === 0 && totalComments > 0) p.comments = totalComments;
      if (p.views === 0 && totalViews > 0) p.views = totalViews;
    });
  } else {
    const rawPlat = (post.platform || 'DIRECT').toUpperCase();
    platformList.push({
      platform: rawPlat,
      likes: totalLikes,
      comments: totalComments,
      views: totalViews,
    });
  }

  return {
    likes: totalLikes,
    comments: totalComments,
    views: totalViews,
    platforms: platformList,
  };
}

export function resolveMetrics(post: SocialPost, metricsData?: any): PostMetricsSummary {
  const fallback = extractPostMetrics(post);

  if (!metricsData) {
    return fallback;
  }

  // Direct numbers from /solo/social/posts/{id}/metrics (likes, comments, reach/views)
  const likes = Number(metricsData.likes ?? fallback.likes ?? 0);
  const comments = Number(metricsData.comments ?? fallback.comments ?? 0);
  const views = Number(
    metricsData.views ??
    metricsData.reach ??
    metricsData.impressions ??
    metricsData.shares ??
    fallback.views ??
    0
  );

  // Platform breakdown if present
  let platformList: PostPlatformMetrics[] = fallback.platforms;
  if (metricsData.platformBreakdown && typeof metricsData.platformBreakdown === 'object') {
    const pb = metricsData.platformBreakdown;
    const pbKeys = Object.keys(pb);
    if (pbKeys.length > 0) {
      platformList = pbKeys.map(platKey => {
        const platData = pb[platKey] || {};
        return {
          platform: platKey.toUpperCase(),
          likes: Number(platData.likes ?? platData.like_count ?? platData.digg_count ?? likes),
          comments: Number(platData.comments ?? platData.comment_count ?? comments),
          views: Number(platData.views ?? platData.view_count ?? platData.play_count ?? platData.reach ?? views),
        };
      });
    }
  }

  return {
    likes,
    comments,
    views,
    platforms: platformList,
  };
}

// ─── View Library Asset Modal (Web-Matching Preview Modal) ───────────
function ViewPostModal({
  visible,
  item,
  onClose,
  propertiesList = [],
  metricsData,
}: {
  visible: boolean;
  item: SocialPost | null;
  onClose: () => void;
  propertiesList?: any[];
  metricsData?: any;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState('');
  const [assetName, setAssetName] = useState('');
  const [category, setCategory] = useState('Property');
  const [platformVal, setPlatformVal] = useState('Multi');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);

  const metrics = useMemo(() => resolveMetrics(item as any, metricsData), [item, metricsData]);
  const status = useMemo(() => item ? getStatusInfo(item) : null, [item]);

  useEffect(() => {
    if (item && visible) {
      const firstLine = (item.caption || '').split('\n')[0].trim();
      setAssetName(firstLine || 'Library Asset');
      setCaption(item.caption || '');
      setMediaUrl(getSocialPostImage(item, propertiesList));
      setCategory(item.property_id ? 'Property' : 'AI Generated');

      const platforms = item.post_platforms?.map((p: any) => p.account?.platform || p.platform).filter(Boolean);
      if (platforms && platforms.length === 1) {
        setPlatformVal(platforms[0].charAt(0).toUpperCase() + platforms[0].slice(1));
      } else if (platforms && platforms.length > 1) {
        setPlatformVal(platforms.map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(', '));
      } else {
        setPlatformVal('Multi');
      }
    }
  }, [item, visible, propertiesList]);

  if (!visible || !item) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.cardBackground }}>
        {/* Header */}
        <View style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingTop: insets.top + 12, paddingHorizontal: 24, paddingBottom: 16,
          borderBottomWidth: 1, borderBottomColor: colors.cardBorder,
        }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: '900', color: colors.textPrimary, letterSpacing: -0.5 }}>Preview Asset</Text>
            <Text style={{ fontSize: 13, color: colors.textMuted, fontWeight: '600', marginTop: 2 }}>View your library asset details</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={{
              width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceSoft,
              alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder,
            }}
          >
            <MaterialCommunityIcons name="close" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Image Preview with Status Badge */}
          {mediaUrl ? (
            <View style={{
              borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surfaceSoft,
              marginBottom: 24, borderWidth: 1, borderColor: colors.cardBorder,
              position: 'relative',
            }}>
              <RNImage source={{ uri: mediaUrl }} style={{ width: '100%', height: 220 }} resizeMode="cover" />
              {status && (
                <View style={{
                  position: 'absolute', top: 14, left: 14,
                  backgroundColor: status.label === 'Published' ? '#10B981' : '#0a2341',
                  paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8,
                }}>
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.5 }}>
                    {status.label.toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {/* Overall Metrics Card */}
          <View style={{
            backgroundColor: colors.surfaceSoft,
            borderRadius: 20,
            padding: 18,
            marginBottom: 20,
            borderWidth: 1.5,
            borderColor: colors.cardBorder,
          }}>
            <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary, marginBottom: 14 }}>
              Overall Metrics
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 28 }}>
              {/* Likes */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialCommunityIcons name="heart-outline" size={22} color={colors.textPrimary} />
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary }}>{metrics.likes}</Text>
              </View>
              {/* Comments */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialCommunityIcons name="comment-outline" size={22} color={colors.textPrimary} />
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary }}>{metrics.comments}</Text>
              </View>
              {/* Views */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialCommunityIcons name="eye-outline" size={22} color={colors.textPrimary} />
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary }}>{metrics.views}</Text>
              </View>
            </View>
          </View>

          {/* Platform Breakdown */}
          {metrics.platforms.length > 0 && (
            <View style={{ marginBottom: 24 }}>
              <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary, marginBottom: 12 }}>
                Platform Breakdown
              </Text>
              <View style={{ gap: 10 }}>
                {metrics.platforms.map((plat, idx) => (
                  <View
                    key={`${plat.platform}-${idx}`}
                    style={{
                      backgroundColor: colors.surfaceSoft,
                      borderRadius: 16,
                      padding: 16,
                      borderWidth: 1.5,
                      borderColor: colors.cardBorder,
                      borderLeftWidth: 4,
                      borderLeftColor: '#2563EB',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '900', color: '#2563EB', marginBottom: 10, letterSpacing: 0.5 }}>
                      {plat.platform}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 24 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialCommunityIcons name="heart-outline" size={18} color={colors.textPrimary} />
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>{plat.likes}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialCommunityIcons name="comment-outline" size={18} color={colors.textPrimary} />
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>{plat.comments}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <MaterialCommunityIcons name="eye-outline" size={18} color={colors.textPrimary} />
                        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>{plat.views}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Asset Identity */}
          <View style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: colors.textPrimary, marginBottom: 10, letterSpacing: -0.2 }}>Asset Identity</Text>
            <TextInput
              style={{
                height: 54, backgroundColor: colors.surfaceSoft, borderRadius: 16,
                borderWidth: 1.5, borderColor: colors.cardBorder, paddingHorizontal: 18,
                fontSize: 14, fontWeight: '600', color: colors.textPrimary,
              }}
              value={assetName}
              editable={false}
            />
          </View>

          {/* Creative Description */}
          <View style={{ marginBottom: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <Text style={{ fontSize: 13, fontWeight: '900', color: colors.textPrimary, letterSpacing: -0.2 }}>Creative Description</Text>
              <MaterialCommunityIcons name="information-outline" size={16} color={colors.textMuted} />
            </View>
            <TextInput
              style={{
                minHeight: 120, backgroundColor: colors.surfaceSoft, borderRadius: 16,
                borderWidth: 1.5, borderColor: colors.cardBorder, padding: 18,
                fontSize: 14, fontWeight: '600', color: colors.textPrimary,
                textAlignVertical: 'top', lineHeight: 22,
              }}
              value={caption}
              editable={false}
              multiline
            />
          </View>

          {/* Category Type */}
          <View style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: colors.textPrimary, marginBottom: 10, letterSpacing: -0.2 }}>Category Type</Text>
            <View style={{
              height: 54, backgroundColor: colors.surfaceSoft, borderRadius: 16,
              borderWidth: 1.5, borderColor: colors.cardBorder, paddingHorizontal: 18,
              justifyContent: 'center',
            }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textPrimary }}>{category}</Text>
            </View>
          </View>

          {/* Primary Platform */}
          <View style={{ marginBottom: 24 }}>
            <Text style={{ fontSize: 13, fontWeight: '900', color: colors.textPrimary, marginBottom: 10, letterSpacing: -0.2 }}>Primary Platform</Text>
            <View style={{
              height: 54, backgroundColor: colors.surfaceSoft, borderRadius: 16,
              borderWidth: 1.5, borderColor: colors.cardBorder, paddingHorizontal: 18,
              justifyContent: 'center',
            }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textPrimary }}>{platformVal}</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function formatCardDate(dateStr: string | null): string {
  if (!dateStr) return 'No date';
  const d = new Date(dateStr);
  const dateFormatted = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timeFormatted = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${dateFormatted}, ${timeFormatted}`;
}

// ─── Premium Content Card ───────────────────────────────────────────
function ContentCardItem({
  item,
  index,
  onDelete,
  onEdit,
  propertiesList = [],
  metricsData,
}: {
  item: SocialPost;
  index: number;
  onDelete: (id: number) => void;
  onEdit: (item: SocialPost) => void;
  propertiesList?: any[];
  metricsData?: any;
}) {
  const { colors } = useAppTheme();
  const tag = getPostTag(item);
  const status = getStatusInfo(item);
  const mediaUrl = getSocialPostImage(item, propertiesList);
  const captionPreview = (item.caption || 'Untitled Content').split('\n')[0].trim();
  const fullCaption = item.caption || '';
  const dateStr = formatCardDate(item.scheduled_at || item.created_at);
  const mediaCount = item.media?.length || 0;
  const metrics = resolveMetrics(item, metricsData);
  const platforms = getPostPlatforms(item);

  return (
    <Animated.View entering={FadeInDown.delay(index * 80).duration(400)} style={{
      backgroundColor: colors.cardBackground, borderRadius: 24, overflow: 'hidden',
      borderWidth: 1.5, borderColor: colors.cardBorder, marginBottom: 16,
      ...Platform.select({
        ios: { shadowColor: '#000', shadowOpacity: 0.04, shadowOffset: { width: 0, height: 6 }, shadowRadius: 12 },
        android: { elevation: 3 },
      }),
    }}>
      {/* Media Top Section */}
      <Pressable onPress={() => onEdit(item)} style={{ position: 'relative', height: 180, backgroundColor: colors.surfaceSoft }}>
        {mediaUrl ? (
          <Image source={{ uri: mediaUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={300} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialCommunityIcons name="image-outline" size={48} color={colors.textMuted} />
          </View>
        )}

        {/* Status Badge - top left matching Web UI */}
        <View style={{
          position: 'absolute', top: 12, left: 12,
          backgroundColor: status.label.toUpperCase() === 'PUBLISHED' ? '#10B981' : status.color,
          paddingVertical: 4, paddingHorizontal: 9,
          borderRadius: 8,
          shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4,
          elevation: 2,
        }}>
          <Text style={{ fontSize: 9.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.6 }}>
            {status.label.toUpperCase()}
          </Text>
        </View>

        {/* Top right badges: Platform Icons + Tag (CUSTOM/PROPERTY) matching Web UI */}
        <View style={{
          position: 'absolute', top: 12, right: 12,
          flexDirection: 'row', alignItems: 'center', gap: 6,
        }}>
          {platforms.length > 0 && (
            <View style={{
              flexDirection: 'row', alignItems: 'center', gap: 5,
              backgroundColor: 'rgba(11, 35, 65, 0.75)',
              paddingVertical: 4.5, paddingHorizontal: 7,
              borderRadius: 8,
              borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.2)',
              shadowColor: '#000', shadowOpacity: 0.2, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4,
              elevation: 2,
            }}>
              {platforms.map((p, pIdx) => (
                <MaterialCommunityIcons key={`${p.id}-${pIdx}`} name={p.icon as any} size={12} color="#FFFFFF" />
              ))}
            </View>
          )}

          <View style={{
            backgroundColor: '#0a2341',
            paddingVertical: 4, paddingHorizontal: 9,
            borderRadius: 8,
            shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4,
            elevation: 2,
          }}>
            <Text style={{ fontSize: 9.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.6 }}>
              {tag.label}
            </Text>
          </View>
        </View>

        {/* Media count badge */}
        {mediaCount > 1 && (
          <View style={{
            position: 'absolute', bottom: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 3,
            backgroundColor: 'rgba(0,0,0,0.6)', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 8,
          }}>
            <MaterialCommunityIcons name="image-multiple" size={10} color="#FFF" />
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#FFF' }}>{mediaCount}</Text>
          </View>
        )}
      </Pressable>

      {/* Info details */}
      <Pressable onPress={() => onEdit(item)} style={{ padding: 16 }}>
        {/* Title */}
        <Text style={{
          fontSize: 15, fontWeight: '900', color: colors.textPrimary, marginBottom: 6, lineHeight: 20
        }} numberOfLines={1}>
          {captionPreview}
        </Text>

        {/* Date */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <MaterialCommunityIcons name="calendar-outline" size={12} color={colors.textMuted} />
          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>{dateStr}</Text>
        </View>

        {/* Caption snippet */}
        {fullCaption.length > captionPreview.length && (
          <Text style={{
            fontSize: 12, color: colors.textSecondary, lineHeight: 18, fontWeight: '600'
          }} numberOfLines={2}>
            {fullCaption.replace(captionPreview, '').trim() || fullCaption}
          </Text>
        )}
      </Pressable>

      {/* Action Footer Bar */}
      <View style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderTopWidth: 1, borderTopColor: colors.cardBorder,
        backgroundColor: colors.surfaceSoft,
      }}>
        {/* Metrics Row (Likes, Comments, Views) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {/* Likes */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MaterialCommunityIcons name="heart-outline" size={15} color={colors.textMuted} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{metrics.likes}</Text>
          </View>
          {/* Comments */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MaterialCommunityIcons name="comment-outline" size={15} color={colors.textMuted} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{metrics.comments}</Text>
          </View>
          {/* Views */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MaterialCommunityIcons name="eye-outline" size={15} color={colors.textMuted} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{metrics.views}</Text>
          </View>
        </View>

        {/* Action Icons */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {/* Eye Icon (View / Preview) */}
          <Pressable
            onPress={() => onEdit(item)}
            style={{
              width: 34, height: 34, borderRadius: 10, backgroundColor: colors.cardBackground,
              alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder,
            }}
          >
            <MaterialCommunityIcons name="eye-outline" size={16} color={colors.textMuted} />
          </Pressable>

          {/* Share Icon */}
          <Pressable
            onPress={async () => {
              try {
                const postUrl = getSocialPostShareUrl(item);
                const captionText = item.caption || 'Library Asset';
                const message = postUrl
                  ? `${captionText}\n\n🔗 View Published Post:\n${postUrl}`
                  : captionText;

                await Share.share({
                  message,
                  url: postUrl || undefined,
                  title: captionText.split('\n')[0].trim() || 'Library Asset',
                });
              } catch (error) {
                console.log('Error sharing post:', error);
              }
            }}
            style={{
              width: 34, height: 34, borderRadius: 10, backgroundColor: colors.cardBackground,
              alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder,
            }}
          >
            <MaterialCommunityIcons name="share-variant-outline" size={16} color={colors.textMuted} />
          </Pressable>

          {/* Delete Icon */}
          <Pressable
            onPress={() => onDelete(item.id)}
            style={{
              width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(239,68,68,0.05)',
              alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(239,68,68,0.15)',
            }}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={16} color="#EF4444" />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Delete Confirmation Modal ──────────────────────────────────────
function DeleteConfirmationModal({
  visible, onClose, onConfirm, isDeleting,
}: { visible: boolean; onClose: () => void; onConfirm: () => void; isDeleting: boolean; }) {
  const { colors } = useAppTheme();

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{
        flex: 1, backgroundColor: 'rgba(11, 35, 65, 0.5)', justifyContent: 'center',
        alignItems: 'center', padding: 24,
      }}>
        <Animated.View entering={FadeIn.duration(200)} style={{
          backgroundColor: colors.cardBackground, width: '100%', maxWidth: 340,
          borderRadius: 28, padding: 28, alignItems: 'center',
          ...Platform.select({ ios: { shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 12 }, shadowRadius: 24 }, android: { elevation: 12 } }),
        }}>
          <View style={{
            width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(239,68,68,0.1)',
            alignItems: 'center', justifyContent: 'center', marginBottom: 20,
          }}>
            <MaterialCommunityIcons name="trash-can-outline" size={32} color="#EF4444" />
          </View>

          <Text style={{ fontSize: 20, fontWeight: '900', color: colors.textPrimary, marginBottom: 10 }}>Delete Asset?</Text>
          <Text style={{ fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 28 }}>
            This action cannot be undone. This asset will be permanently removed from your content library.
          </Text>

          <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
            <Pressable disabled={isDeleting} onPress={onClose} style={{
              flex: 1, height: 50, borderRadius: 16, borderWidth: 1.5, borderColor: colors.cardBorder,
              backgroundColor: colors.cardBackground, alignItems: 'center', justifyContent: 'center',
            }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>Cancel</Text>
            </Pressable>
            <Pressable disabled={isDeleting} onPress={onConfirm} style={{
              flex: 1, height: 50, borderRadius: 16, backgroundColor: '#EF4444',
              alignItems: 'center', justifyContent: 'center',
            }}>
              {isDeleting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={{ fontSize: 15, fontWeight: '900', color: '#FFF' }}>Delete</Text>
              )}
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ─── Dropdown Options Configuration ────────────────────────────────
const DROPDOWN_OPTIONS = {
  type: [
    { id: 'all', label: 'Type: All' },
    { id: 'custom', label: 'Type: Custom' },
  ],
  status: [
    { id: 'all', label: 'Status: All' },
    { id: 'draft', label: 'Drafts' },
    { id: 'scheduled', label: 'Scheduled' },
    { id: 'published', label: 'Published' },
  ],
  date: [
    { id: 'newest', label: 'Date: Newest First' },
    { id: 'oldest', label: 'Date: Oldest First' },
  ],
} as const;

// ─── Main Screen ────────────────────────────────────────────────────
export default function ContentLibraryScreen() {
  const { colors } = useAppTheme();
  const { accessToken } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeType, setActiveType] = useState<'all' | 'custom'>('all');
  const [activeStatus, setActiveStatus] = useState<'all' | 'draft' | 'scheduled' | 'published'>('all');
  const [activeSort, setActiveSort] = useState<'newest' | 'oldest'>('newest');
  const [activeDropdown, setActiveDropdown] = useState<'type' | 'status' | 'date' | null>(null);

  const [itemToDelete, setItemToDelete] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingItem, setEditingItem] = useState<SocialPost | null>(null);
  const queryClient = useQueryClient();

  const { data: contentList = [], isLoading, refetch } = useQuery({
    queryKey: ['social-posts'],
    queryFn: () => getSocialPosts(accessToken || ''),
    enabled: !!accessToken,
    refetchOnMount: 'always',
    staleTime: 5_000,
  });

  const postIds = useMemo(() => {
    return Array.isArray(contentList) ? contentList.map(p => p.id).filter(Boolean) : [];
  }, [contentList]);

  const { data: metricsMap = {}, refetch: refetchMetrics } = useQuery({
    queryKey: ['social-posts-metrics', postIds],
    queryFn: () => getBatchSocialPostMetrics(accessToken || '', postIds),
    enabled: !!accessToken && postIds.length > 0,
    staleTime: 10_000,
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refetch(), refetchMetrics()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const { data: propertiesData } = useQuery({
    queryKey: ['properties'],
    queryFn: () => getProperties(accessToken || ''),
    enabled: !!accessToken,
  });

  const propertiesList = propertiesData?.properties || [];

  const filteredCards = useMemo(() => {
    let list = [...contentList];

    // Filter by Type
    if (activeType === 'custom') {
      list = list.filter(c => {
        const postType = (c as any).type || (c as any).post_type;
        if (postType) return String(postType).toLowerCase() === 'custom';
        const tag = getPostTag(c);
        if (tag.label === 'CUSTOM') return true;
        return !c.property_id;
      });
    }

    // Filter by Status
    if (activeStatus !== 'all') {
      list = list.filter(c => getStatusInfo(c).label.toLowerCase() === activeStatus);
    }

    // Sort by Date
    list.sort((a, b) => {
      const dateA = new Date(a.scheduled_at || a.created_at).getTime();
      const dateB = new Date(b.scheduled_at || b.created_at).getTime();
      return activeSort === 'newest' ? dateB - dateA : dateA - dateB;
    });

    return list;
  }, [contentList, activeType, activeStatus, activeSort]);

  const handleDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSocialPost(accessToken || '', itemToDelete);
      setItemToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['social-posts'] });
    } catch (error: any) {
      console.error('Failed to delete asset:', error);
      Alert.alert('Error', error?.message || 'Failed to delete asset. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEdit = (item: SocialPost) => {
    setEditingItem(item);
  };

  const handleEditClose = (updated?: boolean) => {
    setEditingItem(null);
    if (updated) {
      queryClient.invalidateQueries({ queryKey: ['social-posts'] });
    }
  };

  const activeTypeLabel = DROPDOWN_OPTIONS.type.find(o => o.id === activeType)?.label || 'Type: All';
  const activeStatusLabel = DROPDOWN_OPTIONS.status.find(o => o.id === activeStatus)?.label || 'Status: All';
  const activeDateLabel = DROPDOWN_OPTIONS.date.find(o => o.id === activeSort)?.label || 'Date: Newest First';

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient
        colors={colors.backgroundGradient as any}
        style={{ flex: 1, paddingTop: insets.top }}
      >
        <PageHeader
          title="Content Library"
          subtitle="Manage and reuse your high-performing social assets."
          onBack={() => router.back()}
        />

        <DeleteConfirmationModal
          visible={!!itemToDelete}
          onClose={() => setItemToDelete(null)}
          onConfirm={handleDelete}
          isDeleting={isDeleting}
        />

        <ViewPostModal
          visible={!!editingItem}
          item={editingItem}
          onClose={handleEditClose}
          propertiesList={propertiesList}
          metricsData={editingItem ? metricsMap[editingItem.id] : undefined}
        />

        {/* Filter Dropdowns Bar */}
        <Animated.View entering={FadeInDown.delay(50).duration(400)} style={{ marginTop: 6, marginBottom: 12 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
          >
            {/* Type Dropdown */}
            <Pressable
              onPress={() => setActiveDropdown('type')}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 6,
                paddingVertical: 10, paddingHorizontal: 14,
                borderRadius: 12,
                backgroundColor: colors.cardBackground,
                borderWidth: 1.5, borderColor: colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textPrimary }}>
                {activeTypeLabel}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>

            {/* Status Dropdown */}
            <Pressable
              onPress={() => setActiveDropdown('status')}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 6,
                paddingVertical: 10, paddingHorizontal: 14,
                borderRadius: 12,
                backgroundColor: colors.cardBackground,
                borderWidth: 1.5, borderColor: colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textPrimary }}>
                {activeStatusLabel}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>

            {/* Date/Sort Dropdown */}
            <Pressable
              onPress={() => setActiveDropdown('date')}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 6,
                paddingVertical: 10, paddingHorizontal: 14,
                borderRadius: 12,
                backgroundColor: colors.cardBackground,
                borderWidth: 1.5, borderColor: colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.textPrimary }}>
                {activeDateLabel}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>
          </ScrollView>
        </Animated.View>

        {/* Main Content */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accentTeal}
              colors={[colors.accentTeal]}
            />
          }
        >
          {isLoading ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 120 }}>
              <ActivityIndicator size="large" color={colors.accentTeal} />
              <Text style={{ marginTop: 16, fontSize: 14, fontWeight: '700', color: colors.textMuted }}>Loading your library...</Text>
            </View>
          ) : filteredCards.length === 0 ? (
            <Animated.View entering={FadeIn.duration(500)} style={{
              alignItems: 'center', justifyContent: 'center', paddingTop: 80, paddingHorizontal: 40,
            }}>
              <View style={{
                width: 100, height: 100, borderRadius: 50, backgroundColor: colors.cardBackground,
                alignItems: 'center', justifyContent: 'center', marginBottom: 24,
                borderWidth: 1, borderColor: colors.cardBorder,
                ...Platform.select({
                  ios: { shadowColor: colors.cardShadowColor, shadowOpacity: 0.1, shadowOffset: { width: 0, height: 8 }, shadowRadius: 20 },
                  android: { elevation: 6 },
                }),
              }}>
                <MaterialCommunityIcons name="folder-open-outline" size={44} color={colors.textMuted} />
              </View>
              <Text style={{ fontSize: 20, fontWeight: '900', color: colors.textPrimary, marginBottom: 8 }}>No content yet</Text>
              <Text style={{
                fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 22, fontWeight: '600',
              }}>Start building your library by creating posts or generating content with AI.</Text>
              <Pressable
                onPress={() => router.push('/(main)/social-hub/create-post')}
                style={{ marginTop: 28, overflow: 'hidden', borderRadius: 16 }}
              >
                <LinearGradient colors={['#0a2341', '#0D9488']} style={{
                  flexDirection: 'row', alignItems: 'center', gap: 8,
                  paddingVertical: 14, paddingHorizontal: 24,
                }}>
                  <MaterialCommunityIcons name="plus-circle-outline" size={18} color="#FFF" />
                  <Text style={{ fontSize: 14, fontWeight: '900', color: '#FFF' }}>Create First Post</Text>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          ) : (
            <View style={{ paddingHorizontal: 20 }}>
              {filteredCards.map((item, index) => (
                <ContentCardItem
                  key={item.id}
                  item={item}
                  index={index}
                  onDelete={(id) => setItemToDelete(id)}
                  onEdit={handleEdit}
                  propertiesList={propertiesList}
                  metricsData={metricsMap[item.id]}
                />
              ))}
            </View>
          )}
        </ScrollView>

      </LinearGradient>

      {/* Dropdown Options Bottom Sheet Modal */}
      <Modal
        visible={!!activeDropdown}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveDropdown(null)}
      >
        <Pressable 
          style={{
            flex: 1,
            backgroundColor: 'rgba(11, 35, 65, 0.55)',
            justifyContent: 'flex-end',
          }}
          onPress={() => setActiveDropdown(null)}
        >
          <View style={{
            backgroundColor: colors.cardBackground,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingBottom: Math.max(insets.bottom, 24),
            paddingHorizontal: 24,
            paddingTop: 16,
          }}>
            {/* Grab Handle */}
            <View style={{
              width: 36,
              height: 4,
              backgroundColor: colors.cardBorder,
              borderRadius: 2,
              alignSelf: 'center',
              marginBottom: 20,
            }} />

            {/* Title */}
            <Text style={{
              fontSize: 16,
              fontWeight: '900',
              color: colors.textPrimary,
              marginBottom: 16,
              letterSpacing: -0.2,
            }}>
              Select {activeDropdown === 'type' ? 'Content Type' : activeDropdown === 'status' ? 'Publication Status' : 'Sort Order'}
            </Text>

            {/* Options List */}
            {activeDropdown && DROPDOWN_OPTIONS[activeDropdown].map((opt) => {
              const isSelected = 
                activeDropdown === 'type' ? activeType === opt.id :
                activeDropdown === 'status' ? activeStatus === opt.id :
                activeSort === opt.id;

              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    if (activeDropdown === 'type') setActiveType(opt.id as any);
                    else if (activeDropdown === 'status') setActiveStatus(opt.id as any);
                    else setActiveSort(opt.id as any);
                    setActiveDropdown(null);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 14,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.cardBorder,
                  }}
                >
                  <Text style={{
                    fontSize: 14,
                    fontWeight: isSelected ? '800' : '600',
                    color: isSelected ? colors.accentTeal : colors.textPrimary,
                  }}>
                    {opt.label}
                  </Text>
                  {isSelected && (
                    <MaterialCommunityIcons name="check" size={18} color={colors.accentTeal} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
