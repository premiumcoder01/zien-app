import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getSocialPosts, deleteSocialPost, getBatchSocialPostMetrics, SocialPost } from '@/services/socialService';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatWebDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'N/A';
  const day = d.getDate();
  const month = d.toLocaleDateString('en-US', { month: 'short' });
  const year = d.getFullYear();
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} ${month} ${year}, ${time}`;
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

// ─── Post Detail Modal (Web-Matching Post Preview Modal) ────────────
function PostDetailModal({
  post, metricsData, onClose, onEdit,
}: {
  post: SocialPost | null;
  metricsData?: any;
  onClose: () => void;
  onEdit: (post: SocialPost) => void;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  if (!post) return null;

  const mediaUrl = post.media?.[0]?.media_url;
  const createdAtStr = formatWebDateTime(post.created_at);
  const scheduledAtStr = formatWebDateTime(post.scheduled_at || post.published_at || post.created_at);

  const metrics = resolveMetrics(post, metricsData);

  return (
    <Modal visible={!!post} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable 
        style={{
          flex: 1, 
          backgroundColor: 'rgba(11, 35, 65, 0.55)',
          justifyContent: 'flex-end',
        }} 
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            width: '100%', 
            maxHeight: '92%',
            backgroundColor: colors.cardBackground,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            overflow: 'hidden',
            paddingBottom: Math.max(insets.bottom, 20),
            ...Platform.select({
              ios: { shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: -10 }, shadowRadius: 24 },
              android: { elevation: 24 },
            }),
          }}
        >
          {/* Header Bar matching Web Preview */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 22,
            paddingTop: 18,
            paddingBottom: 14,
            borderBottomWidth: 1,
            borderBottomColor: colors.cardBorder,
          }}>
            <Text style={{ fontSize: 20, fontWeight: '900', color: colors.textPrimary, letterSpacing: -0.3 }}>
              Post Preview
            </Text>
            <Pressable
              onPress={onClose}
              style={{
                width: 36, height: 36, borderRadius: 18,
                backgroundColor: colors.surfaceSoft,
                alignItems: 'center', justifyContent: 'center',
                borderWidth: 1, borderColor: colors.cardBorder,
              }}
            >
              <MaterialCommunityIcons name="close" size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 22, gap: 20 }}
          >
            {/* Image Preview Card */}
            {mediaUrl ? (
              <View style={{
                borderRadius: 20,
                overflow: 'hidden',
                backgroundColor: colors.surfaceSoft,
                borderWidth: 1,
                borderColor: colors.cardBorder,
              }}>
                <Image
                  source={{ uri: mediaUrl }}
                  style={{ width: '100%', height: 220 }}
                  contentFit="cover"
                  transition={300}
                />
              </View>
            ) : null}

            {/* Created / Scheduled Dates & Overall Metrics Card */}
            <View style={{
              backgroundColor: colors.surfaceSoft,
              borderRadius: 20,
              padding: 18,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              gap: 14,
            }}>
              {/* Created & Scheduled Row Details */}
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary }}>Created:</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary }}>{createdAtStr}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary }}>Scheduled:</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary }}>{scheduledAtStr}</Text>
                </View>
              </View>

              {/* Divider */}
              <View style={{ height: 1, backgroundColor: colors.cardBorder }} />

              {/* Overall Metrics */}
              <View style={{ gap: 12 }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>
                  Overall Metrics
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 24 }}>
                  {/* Likes */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons name="heart-outline" size={20} color={colors.textPrimary} />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.textPrimary }}>{metrics.likes}</Text>
                  </View>
                  {/* Comments */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons name="comment-outline" size={20} color={colors.textPrimary} />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.textPrimary }}>{metrics.comments}</Text>
                  </View>
                  {/* Views */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons name="eye-outline" size={20} color={colors.textPrimary} />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: colors.textPrimary }}>{metrics.views}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Platform Breakdown if available */}
            {metrics.platforms.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>
                  Platform Breakdown
                </Text>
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
            )}

            {/* Error Message if any */}
            {post.error_message && (
              <View style={{
                flexDirection: 'row', alignItems: 'flex-start', gap: 8,
                backgroundColor: 'rgba(239, 68, 68, 0.08)', borderColor: 'rgba(239, 68, 68, 0.2)', borderWidth: 1,
                padding: 12, borderRadius: 16,
              }}>
                <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#EF4444" style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#EF4444', marginBottom: 2 }}>Publish Error</Text>
                  <Text style={{ fontSize: 12, color: '#EF4444', fontWeight: '600' }}>{post.error_message}</Text>
                </View>
              </View>
            )}

            {/* Full Caption Text Body with formatting */}
            <View>
              <Text style={{
                fontSize: 14,
                color: colors.textPrimary,
                lineHeight: 22,
                fontWeight: '600',
              }}>
                {post.caption || 'No caption provided'}
              </Text>
            </View>
          </ScrollView>

          {/* Action Footer */}
          <View style={{
            paddingHorizontal: 22,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: colors.cardBorder,
            flexDirection: 'row',
            gap: 12,
          }}>
            {post.status !== 2 && (
              <Pressable
                onPress={() => { onClose(); onEdit(post); }}
                style={{
                  flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                  height: 50, borderRadius: 16, borderWidth: 1.5, borderColor: colors.cardBorder,
                  backgroundColor: colors.cardBackground,
                }}
              >
                <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.textPrimary} />
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textPrimary }}>Edit Post</Text>
              </Pressable>
            )}
            <Pressable
              onPress={onClose}
              style={{
                flex: 1, height: 50, borderRadius: 16,
                backgroundColor: colors.surfaceSoft,
                alignItems: 'center', justifyContent: 'center',
                borderWidth: 1, borderColor: colors.cardBorder,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>Close</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Main Screen ────────────────────────────────────────────────────
export default function PostHistoryScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { accessToken } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: posts = [], isLoading, refetch } = useQuery({
    queryKey: ['social-posts-all'],
    queryFn: () => getSocialPosts(accessToken || ''),
    enabled: !!accessToken,
    refetchOnMount: 'always',
    staleTime: 5_000,
  });

  const postIds = useMemo(() => {
    return posts.map(p => p.id).filter(Boolean);
  }, [posts]);

  // Fetch metrics per post from /solo/social/posts/{id}/metrics (matching Web)
  const { data: metricsMap = {}, refetch: refetchMetrics } = useQuery({
    queryKey: ['social-posts-metrics', postIds],
    queryFn: () => getBatchSocialPostMetrics(accessToken || '', postIds),
    enabled: !!accessToken && postIds.length > 0,
    staleTime: 30_000,
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([refetch(), refetchMetrics()]);
    setIsRefreshing(false);
  };

  const filteredPosts = useMemo(() => {
    const list = posts.filter(p => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (p.caption || '').toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      const dateA = new Date(a.published_at || a.scheduled_at || a.created_at || 0).getTime();
      const dateB = new Date(b.published_at || b.scheduled_at || b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [posts, searchQuery]);

  const isAllSelected = useMemo(() => {
    if (filteredPosts.length === 0) return false;
    return filteredPosts.every(p => selectedIds.includes(p.id));
  }, [filteredPosts, selectedIds]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(prev => prev.filter(id => !filteredPosts.some(p => p.id === id)));
    } else {
      setSelectedIds(prev => {
        const otherSelected = prev.filter(id => !filteredPosts.some(p => p.id === id));
        return [...otherSelected, ...filteredPosts.map(p => p.id)];
      });
    }
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(x => x !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map(id => deleteSocialPost(accessToken || '', id)));
      setSelectedIds([]);
      setDeleteModalVisible(false);
      refetch();
    } catch (error: any) {
      console.error('Failed to delete posts:', error);
      Alert.alert('Error', error?.message || 'Failed to delete selected posts. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEdit = (post: SocialPost) => {
    router.push({
      pathname: '/(main)/social-hub/create-post',
      params: {
        postId: String(post.id),
        propertyId: post.property_id ? String(post.property_id) : '',
        editCaption: post.caption || '',
        editMedia: JSON.stringify(post.media || []),
        editScheduledAt: post.scheduled_at || '',
      },
    });
  };

  const renderPostCard = ({ item }: { item: SocialPost }) => {
    const mediaUrl = item.media?.[0]?.media_url;
    const postDateStr = item.published_at || item.scheduled_at || item.created_at;
    const dateFormatted = formatWebDateTime(postDateStr);
    const captionSnippet = (item.caption || '').split('\n')[0].trim() || 'Untitled Post';

    const platforms = item.post_platforms?.map(p => p.account?.platform?.toLowerCase()).filter(Boolean) || [];

    const isPublished = item.status === 2 || !!item.published_at || (item.status === 1 && !!item.scheduled_at && new Date(item.scheduled_at).getTime() <= Date.now() + 60000);
    const isFailed = item.status === 3;
    const statusLabel = isPublished ? 'Published' : isFailed ? 'Failed' : 'Scheduled';
    const statusColor = isPublished ? '#10B981' : isFailed ? '#EF4444' : colors.accentTeal;
    const statusBg = isPublished ? 'rgba(16, 185, 129, 0.08)' : isFailed ? 'rgba(239, 68, 68, 0.08)' : `${colors.accentTeal}12`;

    const isSelected = selectedIds.includes(item.id);
    const metrics = resolveMetrics(item, metricsMap[item.id]);

    return (
      <Pressable
        onPress={() => setSelectedPost(item)}
        style={{
          backgroundColor: colors.cardBackground,
          borderRadius: 22,
          padding: 16,
          marginBottom: 14,
          borderWidth: 1.5,
          borderColor: colors.cardBorder,
          flexDirection: 'row',
          alignItems: 'center',
          ...Platform.select({
            ios: { shadowColor: '#000', shadowOpacity: 0.04, shadowOffset: { width: 0, height: 4 }, shadowRadius: 10 },
            android: { elevation: 2 },
          }),
        }}
      >
        {/* Checkbox on the left */}
        <Pressable
          onPress={() => handleToggleSelect(item.id)}
          style={{
            paddingRight: 14,
            paddingVertical: 10,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <View style={{
            width: 20,
            height: 20,
            borderRadius: 5,
            borderWidth: 1.5,
            borderColor: isSelected ? colors.accentTeal : colors.textMuted,
            backgroundColor: isSelected ? colors.accentTeal : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            {isSelected && (
              <MaterialCommunityIcons name="check" size={13} color="#FFF" />
            )}
          </View>
        </Pressable>

        {/* Content on the right */}
        <View style={{ flex: 1 }}>
        {/* Top Date & Status Row */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="calendar-outline" size={14} color={colors.textMuted} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>{dateFormatted}</Text>
          </View>

          <View style={{ 
            flexDirection: 'row', alignItems: 'center', gap: 4, 
            backgroundColor: statusBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 
          }}>
            <MaterialCommunityIcons 
              name={item.status === 2 ? 'check-circle' : item.status === 3 ? 'alert-circle' : 'clock-outline'} 
              size={11} 
              color={statusColor} 
            />
            <Text style={{ fontSize: 9, fontWeight: '900', color: statusColor, letterSpacing: 0.3 }}>{statusLabel}</Text>
          </View>
        </View>

        {/* Content Section */}
        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
          {mediaUrl ? (
            <Image source={{ uri: mediaUrl }} style={{ width: 64, height: 64, borderRadius: 14 }} contentFit="cover" />
          ) : (
            <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder }}>
              <MaterialCommunityIcons name="image-outline" size={24} color={colors.textMuted} />
            </View>
          )}
          
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary, marginBottom: 6, lineHeight: 18 }} numberOfLines={2}>{captionSnippet}</Text>
            
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MaterialCommunityIcons name="map-marker-outline" size={12} color={colors.textMuted} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>General Content</Text>
            </View>
          </View>
        </View>

        {/* Footer Platforms & Metrics Section */}
        <View style={{ 
          borderTopWidth: 1, borderTopColor: colors.cardBorder, paddingTop: 10, marginTop: 4,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 
        }}>
          {/* Platforms List */}
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: colors.textMuted, marginRight: 2 }}>Platforms:</Text>
            {platforms.length > 0 ? (
              platforms.map((plat, idx) => {
                const iconName = plat === 'instagram' ? 'instagram' :
                                 plat === 'facebook' ? 'facebook' :
                                 plat === 'linkedin' ? 'linkedin' :
                                 plat === 'tiktok' ? 'music-note' :
                                 plat === 'twitter' ? 'twitter' : 'layers-outline';
                const platColor = plat === 'facebook' ? '#1877F2' :
                                  plat === 'instagram' ? '#E1306C' :
                                  plat === 'tiktok' ? '#000000' :
                                  plat === 'linkedin' ? '#0A66C2' : colors.textPrimary;
                return (
                  <View key={plat + idx} style={{ 
                    flexDirection: 'row', alignItems: 'center', gap: 4, 
                    backgroundColor: colors.surfaceSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 
                  }}>
                    <MaterialCommunityIcons name={iconName} size={11} color={platColor} />
                    <Text style={{ fontSize: 9.5, fontWeight: '800', color: platColor, textTransform: 'capitalize' }}>{plat}</Text>
                  </View>
                );
              })
            ) : (
              <View style={{ 
                flexDirection: 'row', alignItems: 'center', gap: 4, 
                backgroundColor: colors.surfaceSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 
              }}>
                <MaterialCommunityIcons name="share-variant-outline" size={11} color={colors.textMuted} />
                <Text style={{ fontSize: 9.5, fontWeight: '800', color: colors.textMuted }}>Direct</Text>
              </View>
            )}
          </View>

          {/* Metrics (Likes, Comments, Views) matching Web UI */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {/* Likes */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MaterialCommunityIcons name="heart-outline" size={14} color={colors.textMuted} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textPrimary }}>{metrics.likes}</Text>
            </View>
            {/* Comments */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MaterialCommunityIcons name="comment-outline" size={14} color={colors.textMuted} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textPrimary }}>{metrics.comments}</Text>
            </View>
            {/* Views */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MaterialCommunityIcons name="eye-outline" size={14} color={colors.textMuted} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textPrimary }}>{metrics.views}</Text>
            </View>
          </View>
        </View>

        {item.error_message && (
          <View style={{ 
            borderTopWidth: 1, borderTopColor: colors.cardBorder, paddingTop: 10, marginTop: 4,
            flexDirection: 'row', alignItems: 'center', gap: 6
          }}>
            <MaterialCommunityIcons name="alert-circle-outline" size={12} color="#EF4444" />
            <Text style={{ fontSize: 10, color: '#EF4444', fontWeight: '600', flex: 1 }} numberOfLines={1}>
              {item.error_message}
            </Text>
          </View>
        )}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={colors.backgroundGradient as any} style={{ flex: 1, paddingTop: insets.top }}>
        <PageHeader
          title="Post History"
          subtitle="View your history of direct social media publications."
          onBack={() => router.back()}
        />

        {/* Search Bar */}
        <Animated.View entering={FadeInDown.delay(50).duration(400)} style={{ paddingHorizontal: 16, marginBottom: 16 }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center',
            backgroundColor: colors.cardBackground, borderRadius: 16,
            paddingHorizontal: 16, height: 48, borderWidth: 1, borderColor: colors.cardBorder,
          }}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} style={{ marginRight: 10 }} />
            <TextInput
              style={{ flex: 1, height: '100%', fontSize: 13, fontWeight: '700', color: colors.textPrimary }}
              placeholder="Search by address or caption..."
              placeholderTextColor={colors.textMuted || '#8DA4B5'}
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
              autoCorrect={false}
            />
          </View>
        </Animated.View>

        {/* Selection / Action Row */}
        {filteredPosts.length > 0 && (
          <Animated.View 
            entering={FadeInDown.delay(75).duration(400)} 
            style={{ 
              flexDirection: 'row', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              paddingHorizontal: 20, 
              marginBottom: 14 
            }}
          >
            <Pressable 
              onPress={handleToggleSelectAll}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <View style={{
                width: 20,
                height: 20,
                borderRadius: 5,
                borderWidth: 1.5,
                borderColor: isAllSelected ? colors.accentTeal : colors.textMuted,
                backgroundColor: isAllSelected ? colors.accentTeal : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                {isAllSelected && (
                  <MaterialCommunityIcons name="check" size={13} color="#FFF" />
                )}
              </View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary }}>
                Select All ({filteredPosts.length})
              </Text>
            </Pressable>

            {selectedIds.length > 0 && (
              <Pressable
                onPress={() => setDeleteModalVisible(true)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  borderColor: 'rgba(239, 68, 68, 0.2)',
                  borderWidth: 1.2,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 12,
                }}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={14} color="#EF4444" />
                <Text style={{ fontSize: 12, fontWeight: '800', color: "#EF4444" }}>
                  Delete Selected ({selectedIds.length})
                </Text>
              </Pressable>
            )}
          </Animated.View>
        )}

        {/* List of Publications */}
        {isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color={colors.accentTeal} />
            <Text style={{ marginTop: 12, fontSize: 13, fontWeight: '700', color: colors.textMuted }}>Loading publications...</Text>
          </View>
        ) : filteredPosts.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="history" size={32} color={colors.textMuted} />
            </View>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 16, fontWeight: '900', color: colors.textPrimary }}>No publications found</Text>
              <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textMuted, textAlign: 'center', maxWidth: 260 }}>
                {searchQuery ? "Try searching for a different keyword or caption." : "Your direct social media publication logs will show up here."}
              </Text>
            </View>
          </View>
        ) : (
          <Animated.View entering={FadeInDown.delay(100).duration(500)} style={{ flex: 1 }}>
            <FlatList
              data={filteredPosts}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderPostCard}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 20 }}
              showsVerticalScrollIndicator={false}
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
            />
          </Animated.View>
        )}

        {/* Detail Bottom Sheet Modal */}
        <PostDetailModal
          post={selectedPost}
          metricsData={selectedPost ? metricsMap[selectedPost.id] : undefined}
          onClose={() => setSelectedPost(null)}
          onEdit={handleEdit}
        />

        {/* Batch Delete Confirmation Modal */}
        <Modal
          visible={deleteModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!isDeleting) setDeleteModalVisible(false);
          }}
        >
          <View style={{
            flex: 1,
            backgroundColor: 'rgba(11, 35, 65, 0.55)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}>
            <Animated.View
              entering={FadeIn.duration(200)}
              style={{
                width: '100%',
                maxWidth: 340,
                backgroundColor: colors.cardBackground,
                borderRadius: 24,
                padding: 24,
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: colors.cardBorder,
                ...Platform.select({
                  ios: { shadowColor: '#000', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 10 }, shadowRadius: 20 },
                  android: { elevation: 10 },
                }),
              }}
            >
              {/* Warning Triangle Icon */}
              <View style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 20,
              }}>
                <MaterialCommunityIcons name="alert-outline" size={28} color="#EF4444" />
              </View>

              {/* Title */}
              <Text style={{
                fontSize: 18,
                fontWeight: '900',
                color: colors.textPrimary,
                textAlign: 'center',
                marginBottom: 10,
              }}>
                Delete Selected Posts?
              </Text>

              {/* Description */}
              <Text style={{
                fontSize: 13,
                fontWeight: '600',
                color: colors.textMuted || '#8DA4B5',
                textAlign: 'center',
                lineHeight: 18,
                marginBottom: 24,
              }}>
                Are you sure you want to delete these {selectedIds.length} posts? This action cannot be undone and it will be permanently removed from your history.
              </Text>

              {/* Actions */}
              <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
                <Pressable
                  disabled={isDeleting}
                  onPress={() => setDeleteModalVisible(false)}
                  style={{
                    flex: 1,
                    height: 48,
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: colors.cardBorder,
                    backgroundColor: colors.cardBackground,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textPrimary }}>
                    Cancel
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isDeleting}
                  onPress={handleBatchDelete}
                  style={{
                    flex: 1,
                    height: 48,
                    borderRadius: 16,
                    backgroundColor: '#EF4444',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFF' }}>
                      Delete
                    </Text>
                  )}
                </Pressable>
              </View>
            </Animated.View>
          </View>
        </Modal>
      </LinearGradient>
    </View>
  );
}
