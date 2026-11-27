import { useAppTheme } from '@/context/ThemeContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface PremiumFeatureGateProps {
  /**
   * Display name of the premium feature, e.g. "Property Intelligence", "Lead Verification", "AI Virtual Staging"
   */
  featureName: string;
  /**
   * Optional custom description. If omitted, uses the exact text matching Zien Web.
   */
  description?: string;
  /**
   * Optional custom slug or action. Defaults to navigating to /(main)/billing-usage.
   */
  addonSlug?: string;
  onExplore?: () => void;
  style?: ViewStyle;
}

export const PremiumFeatureGate: React.FC<PremiumFeatureGateProps> = ({
  featureName,
  description,
  addonSlug,
  onExplore,
  style,
}) => {
  const { colors, theme } = useAppTheme();
  const isDark = theme === 'dark';
  const router = useRouter();

  const handleExplore = () => {
    if (onExplore) {
      onExplore();
      return;
    }
    // Navigate to Billing & Usage where Available Add-ons can be purchased / managed
    router.push('/(main)/billing-usage');
  };

  return (
    <View style={[styles.wrapper, style]}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
            shadowColor: isDark ? '#000000' : '#0F172A',
          },
        ]}
      >
        {/* Teal Rounded Lock Badge */}
        <View style={styles.iconContainer}>
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons name="lock-outline" size={32} color="#FFFFFF" />
          </View>
        </View>

        {/* Title */}
        <Text
          style={[
            styles.title,
            { color: isDark ? '#F8FAFC' : '#0F172A' },
          ]}
        >
          Premium Feature
        </Text>

        {/* Subtitle / Description matching Zien Web */}
        <Text
          style={[
            styles.description,
            { color: isDark ? '#94A3B8' : '#64748B' },
          ]}
        >
          {description ? (
            description
          ) : (
            <>
              It looks like this feature is not currently active on your account.
              To unlock this capability and streamline your workflow, please
              consider adding the{' '}
              <Text
                style={[
                  styles.boldHighlight,
                  { color: isDark ? '#E2E8F0' : '#0F172A' },
                ]}
              >
                {featureName} add-on
              </Text>
              .
            </>
          )}
        </Text>

        {/* Action Button */}
        <TouchableOpacity
          style={styles.exploreBtn}
          activeOpacity={0.85}
          onPress={handleExplore}
        >
          <Text style={styles.exploreBtnText}>Explore Add-ons</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 28,
    paddingTop: 36,
    paddingBottom: 32,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 6,
  },
  iconContainer: {
    marginBottom: 20,
  },
  iconBadge: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#00A896', // Zien Brand Teal matching web screenshot
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00A896',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 12,
    textAlign: 'center',
  },
  description: {
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 28,
    paddingHorizontal: 6,
  },
  boldHighlight: {
    fontWeight: '700',
  },
  exploreBtn: {
    backgroundColor: '#00A896',
    paddingVertical: 13,
    paddingHorizontal: 32,
    borderRadius: 12,
    shadowColor: '#00A896',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  exploreBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});

