import { Redirect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { isAgencyRole } from '@/services/authService';
import { View, ActivityIndicator, StyleSheet } from 'react-native';

export default function Index() {
  const { accessToken, isLoading, userRole, isAgency: authIsAgency, isCompleteProfile } = useAuth();
  const isAgency = authIsAgency || isAgencyRole(userRole);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#0a2341" />
      </View>
    );
  }

  if (accessToken) {
    const dashboardPath = isAgency ? '/(main)/agency' : '/(main)/dashboard';

    if (!isCompleteProfile) {
      const onboardingPath = isAgency
        ? '/(auth)/team-onboarding?isCompleting=true'
        : '/(auth)/solo-onboarding?isCompleting=true';
      return <Redirect href={onboardingPath as any} />;
    }

    return <Redirect href={dashboardPath as any} />;
  }

  return <Redirect href="/(auth)/login" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
