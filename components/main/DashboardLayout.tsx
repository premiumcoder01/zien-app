import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { useMyMenus, AGENCY_MENU_ITEMS, STATIC_MENU_ITEMS } from '@/hooks/useMyMenus';
import { useProfile } from '@/hooks/useProfile';
import { isAgencyRole } from '@/services/authService';
import { getTeamBrandingSettings } from '@/services/dashboardService';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import type { Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainHeader } from './MainHeader';
import type { NavMenuItem } from './NavDrawer';
import { NavDrawer } from './NavDrawer';
import { StatusBar } from 'expo-status-bar';

const DRAWER_WIDTH = 265;

type DashboardLayoutProps = {
  children: React.ReactNode;
  menuItems: NavMenuItem[];
  userInitials?: string;
  userName?: string;
  userEmail?: string;
  profileRoute?: string;
  customLogo?: React.ReactNode;
  customBackground?: string;
  customHeaderBackground?: string;
  backToMainRoute?: Href;
  isAgency?: boolean;
};

export function DashboardLayout({
  children,
  menuItems,
  userInitials,
  userName,
  userEmail,
  profileRoute,
  customLogo,
  customBackground,
  customHeaderBackground,
  backToMainRoute,
  isAgency: propIsAgency,
}: DashboardLayoutProps) {
  const { accessToken, userRole, isAgency: authIsAgency } = useAuth();
  const { data: profile } = useProfile();
  const isAgency = propIsAgency !== undefined ? propIsAgency : (authIsAgency || isAgencyRole(userRole, profile));
  const { colors, theme, setBranding } = useAppTheme();
  const styles = getStyles(colors);
  const insets = useSafeAreaInsets();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const drawerTranslateX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;

  // Fetch dynamic menu items from the API hook
  const { data: dynamicMenuItems, isLoading: isMenusLoading } = useMyMenus();

  const isAgencyMenu = Array.isArray(menuItems) && menuItems.length > 0 && String(menuItems[0]?.route || '').includes('agency');
  const finalMenuItems = isAgency
    ? (menuItems && menuItems.length > 0 && menuItems !== STATIC_MENU_ITEMS && isAgencyMenu ? menuItems : AGENCY_MENU_ITEMS)
    : (dynamicMenuItems && dynamicMenuItems.length > 0 ? dynamicMenuItems : menuItems);

  const { data: brandingData } = useQuery({
    queryKey: ['teamBrandingSettings'],
    queryFn: () => getTeamBrandingSettings(accessToken!),
    enabled: !!accessToken && isAgency,
  });

  useEffect(() => {
    if (isAgency && brandingData) {
      setBranding({
        theme_color: brandingData.theme_color,
        text_color: brandingData.text_color,
      });
    } else if (!isAgency) {
      setBranding(null);
    }
    return () => {
      setBranding(null);
    };
  }, [isAgency, brandingData, setBranding]);

  const customLogoNode = useMemo(() => {
    if (!isAgency) return customLogo;
    const txtColor = '#0F172A';
    if (brandingData?.logo_url) {
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image
            source={{ uri: brandingData.logo_url }}
            style={{ width: 32, height: 32, borderRadius: 6 }}
            resizeMode="contain"
          />
          <View style={{ flexShrink: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: txtColor }}>
              {brandingData.legal_name || 'Agency'}
            </Text>
            <Text style={{ fontSize: 9, fontWeight: '700', color: '#64748B', letterSpacing: 0.5 }}>
              AGENCY CONTROL
            </Text>
          </View>
        </View>
      );
    }
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Image
          source={require('@/assets/appImages/nlogo.png')}
          style={{ width: 32, height: 32 }}
          resizeMode="contain"
        />
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '800', color: txtColor }}>
            {brandingData?.legal_name || 'Isynbus Team'}
          </Text>
          <Text style={{ fontSize: 9, fontWeight: '700', color: '#64748B', letterSpacing: 0.5 }}>
            AGENCY CONTROL
          </Text>
        </View>
      </View>
    );
  }, [isAgency, brandingData, customLogo]);

  const drawerBg = isAgency ? '#FFFFFF' : customBackground;
  const drawerTextColor = isAgency ? '#0F172A' : undefined;

  const openMenu = useMemo(
    () => () => {
      setIsMenuOpen(true);
      Animated.timing(drawerTranslateX, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start();
    },
    [drawerTranslateX]
  );

  const closeMenu = useMemo(
    () => () => {
      Animated.timing(drawerTranslateX, {
        toValue: -DRAWER_WIDTH,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setIsMenuOpen(false);
      });
    },
    [drawerTranslateX]
  );

  const handleMenuPress = useMemo(
    () => (route?: import('expo-router').Href) => {
      closeMenu();
    },
    [closeMenu]
  );

  const finalProfileRoute = profileRoute || (isAgency ? '/(main)/agency/settings' : '/(main)/profile');

  return (
    <View style={styles.wrapper}>
      <StatusBar key={theme} style={theme === 'dark' ? 'light' : 'dark'} />
      <LinearGradient
        colors={colors.backgroundGradient as any}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[styles.background, { paddingTop: insets.top }]}
      >
        <MainHeader
          onMenuPress={openMenu}
          userInitials={userInitials}
          userName={userName}
          userEmail={userEmail}
          profileRoute={finalProfileRoute as any}
          backgroundColor={customHeaderBackground}
          isAgency={isAgency}
        />
        {children}
      </LinearGradient>
      <NavDrawer
        visible={isMenuOpen}
        translateX={drawerTranslateX}
        width={DRAWER_WIDTH}
        paddingTop={insets.top + 18}
        paddingBottom={insets.bottom}
        menuItems={finalMenuItems}
        onClose={closeMenu}
        onItemPress={handleMenuPress}
        customLogo={customLogoNode}
        customBackground={drawerBg}
        customTextColor={drawerTextColor}
        backToMainRoute={backToMainRoute}
        isLoading={!isAgency && isMenusLoading}
        isAgency={isAgency}
      />
    </View>
  );
}

function getStyles(colors: any) {
  return StyleSheet.create({
    wrapper: {
      flex: 1,
    },
    background: {
      flex: 1,
    },
  });
}
