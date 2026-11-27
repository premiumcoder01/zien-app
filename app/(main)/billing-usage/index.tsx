import { BillingCard, BillingScreenHeader, PlanModal, type BillingTabKey } from '@/components/billing';
import { ExternalLink } from '@/components/external-link';
import { Theme } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { useAppTheme } from '@/context/ThemeContext';
import { 
  getSoloInvoices, 
  getSoloSubscription, 
  cancelSoloSubscription, 
  toggleSoloAddon,
  changeSoloPlan,
  getSoloCreditFlow, 
  getSoloCreditTimeline, 
  type SoloAddon, 
  type SoloInvoice, 
  type SoloSubscriptionResponse,
  type CreditFlowData,
  type CreditTimelineItem
} from '@/services/billingService';
import { openAppleSubscriptionSettings, restoreApplePurchases, getAddonSku, getPlanSku, purchaseAppleSubscription } from '@/services/appleIapService';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';


import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';



export default function BillingUsageScreen() {
  const { colors, theme } = useAppTheme();
  const isDark = theme === 'dark';
  const styles = getStyles(colors, isDark);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { accessToken } = useAuth();
  const { data: profile } = useProfile();

  const [activeTab, setActiveTab] = useState<BillingTabKey>('overview');
  const scrollRef = useRef<ScrollView>(null);

  // Dynamic API states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [subscriptionData, setSubscriptionData] = useState<SoloSubscriptionResponse | null>(null);
  const [invoicesData, setInvoicesData] = useState<SoloInvoice[]>([]);
  const [creditFlowData, setCreditFlowData] = useState<CreditFlowData | null>(null);
  const [timelineData, setTimelineData] = useState<CreditTimelineItem[]>([]);

  // Compute effective credit stats from profile or creditFlowData
  const effectiveCreditData = useMemo(() => {
    const cObj = (profile?.credits || (profile as any)?.data?.credits || (profile as any)?.user?.credits) as any;
    let balance: number | null = null;
    let used: number | null = null;

    if (typeof cObj === 'number') {
      balance = cObj;
    } else if (cObj && typeof cObj === 'object') {
      if (typeof cObj.balance === 'number') {
        balance = cObj.balance;
      } else if (typeof cObj.remaining === 'number') {
        balance = cObj.remaining;
      } else if (typeof cObj.plan_credits === 'number' || typeof cObj.topup_credits === 'number') {
        balance = (cObj.plan_credits || 0) + (cObj.topup_credits || 0);
      }
      if (typeof cObj.total_used === 'number') {
        used = cObj.total_used;
      }
    }

    const remainingCredits = balance ?? creditFlowData?.remainingCredits ?? 0;
    const usedCredits = used ?? creditFlowData?.usedCredits ?? 0;
    const totalSpent = used ?? creditFlowData?.totalSpent ?? 0;

    return {
      remainingCredits,
      usedCredits,
      totalSpent,
    };
  }, [profile, creditFlowData]);

  // Extract active add-on slugs directly from the user profile
  const userActiveAddons = useMemo(() => {
    const raw =
      (profile as any)?.activeAddons ||
      (profile as any)?.data?.activeAddons ||
      (profile as any)?.user?.activeAddons ||
      (profile as any)?.active_addons;
    if (Array.isArray(raw)) {
      return raw.map((s: any) => String(s).toLowerCase().trim());
    }
    return [];
  }, [profile]);

  // Features lists show all / collapsible state
  const [showAllFeatures, setShowAllFeatures] = useState(false);

  // Memoized date descriptors for trial/billing cycles
  const dateText = useMemo(() => {
    if (!subscriptionData) return 'April 20, 2026';
    const { subscription } = subscriptionData;
    const isTrial = subscription.is_trial;
    return isTrial 
      ? new Date(subscription.trial_end).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
      : subscription.trial_end 
        ? new Date(subscription.trial_end).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
        : 'April 20, 2026';
  }, [subscriptionData]);

  const canceledDate = useMemo(() => {
    if (!subscriptionData || !subscriptionData.subscription.canceled_at) {
      return new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    }
    return new Date(subscriptionData.subscription.canceled_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }, [subscriptionData]);

  // Modals state
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<SoloInvoice | null>(null);
  const [isDownloadingInvoice, setIsDownloadingInvoice] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showCancelAddonModal, setShowCancelAddonModal] = useState<SoloAddon | null>(null);

  const MANAGE_BILLING_URL = 'https://zien.ai/dashboard/billing';
  const openManageOnWebsite = () => {
    Linking.openURL(MANAGE_BILLING_URL).catch(() => Linking.openURL('https://zien.ai'));
  };

  const handleDownloadInvoice = async (invoice: SoloInvoice | null) => {
    if (!invoice) return;
    setIsDownloadingInvoice(true);
    try {
      const invoiceRef = invoice.id ? `INV-${invoice.id}` : 'INV-Statement';
      const clientName = profile?.first_name 
        ? `${profile.first_name} ${profile.last_name || ''}`.trim()
        : 'Zien Agent';
      const clientEmail = profile?.email || 'billing@zien.ai';

      if (invoice.pdf && invoice.pdf.startsWith('http') && invoice.pdf.includes('.pdf')) {
        const targetPath = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${invoiceRef}.pdf`;
        const dl = await FileSystem.downloadAsync(invoice.pdf, targetPath);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(dl.uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Download ${invoiceRef}`,
            UTI: 'com.adobe.pdf',
          });
        } else {
          Alert.alert('Downloaded', `Receipt saved to: ${dl.uri}`);
        }
        return;
      }

      const receiptHtml = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Receipt - ${invoiceRef}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
        .receipt-card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px; }
        .logo { font-size: 24px; font-weight: 900; color: #00a7b5; }
        .status-badge { display: inline-block; background: #dcfce7; color: #15803d; font-weight: 800; font-size: 12px; padding: 4px 10px; border-radius: 9999px; }
        .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0; }
        .detail-item h4 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; }
        .detail-item p { margin: 0; font-size: 14px; font-weight: 700; color: #0f172a; }
        .table { width: 100%; border-collapse: collapse; margin: 24px 0; }
        .table th { text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b; padding: 10px 0; border-bottom: 1px solid #e2e8f0; }
        .table td { padding: 14px 0; font-size: 14px; border-bottom: 1px solid #f1f5f9; }
        .total-box { margin-top: 16px; border-top: 2px solid #0f172a; padding-top: 16px; display: flex; justify-content: space-between; align-items: center; }
        .total-label { font-size: 16px; font-weight: 800; }
        .total-val { font-size: 26px; font-weight: 900; color: #00a7b5; }
    </style>
</head>
<body>
    <div class="receipt-card">
        <div class="header">
            <div>
                <div class="logo">ZIEN</div>
                <div style="font-size: 12px; color: #64748b;">Workspace Statement</div>
            </div>
            <div style="text-align: right;">
                <div class="status-badge">PAID</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Ref: ${invoiceRef}</div>
            </div>
        </div>
        <div class="details-grid">
            <div class="detail-item">
                <h4>Billed To</h4>
                <p>${clientName}</p>
                <div style="font-size: 12px; color: #64748b;">${clientEmail}</div>
            </div>
            <div class="detail-item" style="text-align: right;">
                <h4>Payment Date</h4>
                <p>${invoice.date} ${invoice.time || ''}</p>
                <div style="font-size: 12px; color: #64748b;">${invoice.method}</div>
            </div>
        </div>
        <table class="table">
            <thead>
                <tr>
                    <th>Description</th>
                    <th style="text-align: right;">Amount</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td><strong>${invoice.desc}</strong></td>
                    <td style="text-align: right; font-weight: 700;">${invoice.amt}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Tax (0.00%)</td>
                    <td style="text-align: right; color: #64748b;">$0.00</td>
                </tr>
            </tbody>
        </table>
        <div class="total-box">
            <div class="total-label">Total Amount Paid</div>
            <div class="total-val">${invoice.amt}</div>
        </div>
    </div>
</body>
</html>`;

      const fileName = `Receipt-${invoiceRef}.html`;
      const fileUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${fileName}`;
      await FileSystem.writeAsStringAsync(fileUri, receiptHtml, { encoding: FileSystem.EncodingType.UTF8 });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'text/html',
          dialogTitle: `Download Receipt ${invoiceRef}`,
          UTI: 'public.html',
        });
      } else {
        Alert.alert('Downloaded', `Receipt saved to: ${fileUri}`);
      }
    } catch (err: any) {
      Alert.alert('Download Error', err?.message || 'Failed to download receipt');
    } finally {
      setIsDownloadingInvoice(false);
    }
  };

  // Fetch billing and invoice details
  const fetchBillingData = async (showPulse = false) => {
    if (showPulse) setRefreshing(true);
    else setLoading(true);

    try {
      const [subResult, invResult, flowResult, timelineResult] = await Promise.all([
        getSoloSubscription(accessToken),
        getSoloInvoices(accessToken),
        getSoloCreditFlow(accessToken),
        getSoloCreditTimeline(accessToken)
      ]);
      setSubscriptionData(subResult);
      setInvoicesData(invResult);
      setCreditFlowData(flowResult);
      setTimelineData(timelineResult);
    } catch (error) {
      console.error('[BillingUsageScreen] Error fetching billing details:', error);
      Alert.alert('Connection Alert', 'Using secure offline cache for billing details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBillingData();
  }, [accessToken]);

  const goToTab = (tab: BillingTabKey) => {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  const openSettlementModal = (inv: SoloInvoice) => setSelectedInvoice(inv);
  const closeSettlementModal = () => setSelectedInvoice(null);



  const openCancelModal = () => {
    if (Platform.OS === 'ios') {
      Alert.alert(
        'Manage Apple Subscription',
        'Your subscription is billed through Apple. You can manage, upgrade, or cancel your subscription anytime in your Apple ID settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Apple Settings', onPress: openAppleSubscriptionSettings }
        ]
      );
      return;
    }
    setShowCancelModal(true);
  };
  const closeCancelModal = () => setShowCancelModal(false);
  const handleConfirmCancelSub = async () => {
    closeCancelModal();

    try {
      setLoading(true);
      const res = await cancelSoloSubscription(accessToken);
      if (res.success) {
        Alert.alert('Renewal Canceled', 'Your plan has been scheduled for cancellation.');
        if (subscriptionData) {
          setSubscriptionData({
            ...subscriptionData,
            subscription: {
              ...subscriptionData.subscription,
              cancel_at_period_end: true,
              canceled_at: new Date().toISOString()
            }
          });
        }
        await fetchBillingData();
      } else {
        const title = res.message || 'Failed to cancel subscription';
        const description = res.error || 'Failed to request cancellation.';
        Alert.alert(title, description);
      }
    } catch (error) {
      console.error('[BillingUsageScreen] Error canceling subscription:', error);
      Alert.alert('Error', 'Unable to process cancellation at this time.');
    } finally {
      setLoading(false);
    }
  };

  const getFormattedAddonPrice = (addon: SoloAddon) => {
    if (Platform.OS === 'ios') {
      const isAnnually = subscriptionData?.price?.billing_interval === 'annually' || subscriptionData?.price?.billing_interval === 'yearly';
      const slug = (addon.slug || '').toLowerCase();
      if (slug.includes('team')) {
        return { price: '49.95', unit: '/mo' };
      }
      if (slug.includes('staging') || slug.includes('verification') || slug.includes('intelligence') || slug.includes('property')) {
        return isAnnually 
          ? { price: '179.99', unit: '/yr' }
          : { price: '14.99', unit: '/mo' };
      }
    }
    return { price: addon.price, unit: '/mo' };
  };

  const handleAddonAction = async (addon: SoloAddon) => {
    if (Platform.OS === 'ios') {
      const isAnnually = subscriptionData?.price?.billing_interval === 'annually' || subscriptionData?.price?.billing_interval === 'yearly';
      const sku = getAddonSku(addon.slug, isAnnually ? 'annually' : 'monthly');
      if (sku) {
        try {
          setLoading(true);
          const purchase = await purchaseAppleSubscription(sku);
          if (purchase) {
            Alert.alert('Add-on Activated', `${addon.name} has been successfully added to your Apple subscription.`);
            await fetchBillingData();
          }
        } catch (err: any) {
          Alert.alert('Subscription Notice', err?.message || 'Unable to complete Apple In-App Purchase.');
        } finally {
          setLoading(false);
        }
      } else {
        openAppleSubscriptionSettings();
      }
      return;
    }

    // Android / In-App Stripe flow
    const { price: formattedPrice, unit: formattedUnit } = getFormattedAddonPrice(addon);
    Alert.alert(
      `Activate ${addon.name}`,
      `Would you like to activate ${addon.name} for $${formattedPrice}${formattedUnit}? This will be seamlessly added to your subscription.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate Add-on',
          onPress: async () => {
            try {
              setLoading(true);
              const res = await toggleSoloAddon(accessToken, addon.id, 'activate', {
                slug: addon.slug,
                name: addon.name,
                price: addon.price,
              });
              if (res.success) {
                if (res.url) {
                  await WebBrowser.openBrowserAsync(res.url, {
                    presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
                    controlsColor: '#00a7b5',
                    toolbarColor: '#0B1E2F',
                  });
                  await fetchBillingData();
                } else {
                  Alert.alert('Add-on Activated', res.message || `${addon.name} has been successfully added to your subscription.`);
                  await fetchBillingData();
                }
              } else {
                Alert.alert(res.message || 'Failed to activate add-on', res.error || 'Please try again later.');
              }
            } catch (err: any) {
              console.error('[BillingUsageScreen] Error activating addon:', err);
              Alert.alert('Error', err?.message || 'Unable to activate add-on at this time.');
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const openCancelAddonModal = (addon: SoloAddon) => {
    if (Platform.OS === 'ios') {
      Alert.alert(
        'Manage Apple Add-on',
        `Your ${addon.name} add-on is billed through Apple. You can manage or cancel your add-on anytime in your Apple ID settings.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Apple Settings', onPress: openAppleSubscriptionSettings }
        ]
      );
      return;
    }
    setShowCancelAddonModal(addon);
  };
  const closeCancelAddonModal = () => setShowCancelAddonModal(null);
  const handleConfirmCancelAddon = async () => {
    if (!showCancelAddonModal) return;
    const addon = showCancelAddonModal;
    const name = addon.name;
    closeCancelAddonModal();

    if (Platform.OS === 'ios') {
      openAppleSubscriptionSettings();
      return;
    }

    try {
      setLoading(true);
      const res = await toggleSoloAddon(accessToken, addon.id, 'cancel', {
        slug: addon.slug,
        name: addon.name,
      });
      if (res.success) {
        if (res.url) {
          await WebBrowser.openBrowserAsync(res.url, {
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
            controlsColor: '#00a7b5',
            toolbarColor: '#0B1E2F',
          });
          await fetchBillingData();
        } else {
          Alert.alert('Add-on Canceled', res.message || `${name} has been removed from your subscription.`);
          await fetchBillingData();
        }
      } else {
        Alert.alert(res.message || 'Failed to cancel add-on', res.error || 'Please try again later.');
      }
    } catch (err: any) {
      console.error('[BillingUsageScreen] Error canceling addon:', err);
      Alert.alert('Error', err?.message || 'Unable to cancel add-on at this time.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPlan = async (planKey: string, planObj: any) => {
    if (Platform.OS === 'ios') {
      const isAnnually = subscriptionData?.price?.billing_interval === 'annually' || subscriptionData?.price?.billing_interval === 'yearly';
      const sku = getPlanSku(planKey, isAnnually ? 'annually' : 'monthly');
      if (sku) {
        try {
          setLoading(true);
          const purchase = await purchaseAppleSubscription(sku);
          if (purchase) {
            Alert.alert('Plan Updated', `You have successfully subscribed to ${planObj.label || planKey}.`);
            setShowPlanModal(false);
            await fetchBillingData();
          }
        } catch (err: any) {
          Alert.alert('Subscription Notice', err?.message || 'Unable to complete Apple In-App Purchase.');
        } finally {
          setLoading(false);
        }
      } else {
        openAppleSubscriptionSettings();
      }
      return;
    }

    // Android / Stripe flow
    try {
      setLoading(true);
      const isAnnually = subscriptionData?.price?.billing_interval === 'annually' || subscriptionData?.price?.billing_interval === 'yearly';
      const res = await changeSoloPlan(accessToken, planKey, isAnnually ? 'annually' : 'monthly');
      if (res.success) {
        if (res.url) {
          await WebBrowser.openBrowserAsync(res.url, {
            presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
            controlsColor: '#00a7b5',
            toolbarColor: '#0B1E2F',
          });
          await fetchBillingData();
          setShowPlanModal(false);
        } else {
          Alert.alert('Plan Updated', res.message || `Your plan has been updated to ${planObj.label || planKey}.`);
          setShowPlanModal(false);
          await fetchBillingData();
        }
      } else {
        Alert.alert(res.message || 'Plan Update Failed', res.error || 'Please try again later.');
      }
    } catch (err: any) {
      console.error('[BillingUsageScreen] Error updating plan:', err);
      Alert.alert('Error', err?.message || 'Unable to update plan at this time.');
    } finally {
      setLoading(false);
    }
  };


  // ─────────────────────────────────────────────────────
  // RENDER TABS
  // ─────────────────────────────────────────────────────

  // Overview Tab
  const renderOverview = () => {
    if (!subscriptionData) return null;

    const { subscription, plan, price, addons } = subscriptionData;
    const isTrial = subscription.is_trial;
    const formattedPrice = `$${price.amount}`;

    // Get features lists
    const benefitsList = plan.benefits || [];
    const visibleBenefits = showAllFeatures ? benefitsList : benefitsList.slice(0, 5);

    return (
      <View style={styles.tabContainer}>
        {/* Scheduled for Cancellation Banner Alert */}
        {subscription.cancel_at_period_end && (
          <View style={styles.cancellationBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#EF4444" style={{ marginTop: 2 }} />
            <View style={styles.bannerContent}>
              <Text style={styles.bannerTitle}>Plan Scheduled for Cancellation</Text>
              <Text style={styles.bannerDesc}>
                This plan was canceled on <Text style={{ fontWeight: '800' }}>{canceledDate}</Text>. You will retain full access to premium features until <Text style={{ fontWeight: '800' }}>{dateText}</Text>, after which your account will automatically downgrade to the free tier.
              </Text>
            </View>
          </View>
        )}

        {/* PRO AGENT Plan Card */}
        <View style={styles.premiumPlanCard}>
          <View style={styles.planHeaderRow}>
            <View style={styles.tierIconContainer}>
              <MaterialCommunityIcons name="diamond-stone" size={24} color="#FFFFFF" />
            </View>
            <View style={styles.planInfoMain}>
              <View style={styles.planTitleRow}>
                <Text style={styles.planTierTitle}>{plan.name}</Text>
                {subscription.cancel_at_period_end ? (
                  <View style={styles.pendingCancelPillInline}>
                    <Text style={styles.pendingCancelPillTextInline}>Canceled</Text>
                  </View>
                ) : (subscription.status_text.toLowerCase() === 'trialing' || subscription.is_trial) ? (
                  <View style={styles.trialPillContainerInline}>
                    <Text style={styles.trialPillTextInline}>Trial Mode</Text>
                  </View>
                ) : (
                  <View style={styles.activePillContainerInline}>
                    <Text style={styles.activePillTextInline}>Active</Text>
                  </View>
                )}
              </View>
              <Text style={styles.planTierSubtitle}>
                {subscription.cancel_at_period_end ? `Access ends on ${dateText}` : 'Your premium subscription plan'}
              </Text>
            </View>
          </View>

          <View style={styles.planPriceRow}>
            <Text style={styles.planPriceValue}>{formattedPrice}</Text>
            <Text style={styles.planPricePeriod}>/ {price.billing_interval}</Text>
          </View>

          <View style={styles.planDivider} />

          <View style={styles.planBulletList}>
            {visibleBenefits.map((benefit, i) => (
              <View key={i} style={styles.planBulletRow}>
                <MaterialCommunityIcons name="check-circle" size={20} color="#00a7b5" />
                <Text style={styles.planBulletText}>{benefit}</Text>
              </View>
            ))}

            {benefitsList.length > 5 && (
              <Pressable
                onPress={() => setShowAllFeatures(!showAllFeatures)}
                style={styles.showMoreToggle}
              >
                <Text style={styles.showMoreToggleText}>
                  {showAllFeatures ? 'Show Less' : `Show More (${benefitsList.length - 5} items)`}
                </Text>
                <MaterialCommunityIcons
                  name={showAllFeatures ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#00a7b5"
                />
              </Pressable>
            )}
          </View>

          <View style={styles.planDivider} />

          <View style={styles.planRenewalContainer}>
            <View style={styles.renewalAlertBox}>
              <MaterialCommunityIcons name="calendar-month-outline" size={20} color={colors.textSecondary} />
              <View>
                <Text style={styles.renewalAlertTitle}>NEXT BILLING DEDUCTION</Text>
                <Text style={styles.renewalAlertDate}>{dateText}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <Pressable
                style={[styles.cancelRenewalButton, { backgroundColor: '#00a7b5', borderColor: '#00a7b5', flex: 1 }]}
                onPress={() => setShowPlanModal(true)}
              >
                <Text style={[styles.cancelRenewalButtonText, { color: '#FFFFFF', fontWeight: '800' }]}>
                  {Platform.OS === 'ios' ? 'Change Tier' : 'Upgrade Plan'}
                </Text>
              </Pressable>

              {subscription.cancel_at_period_end ? (
                <View style={[styles.planCanceledBadge, { flex: 1, height: 42, justifyContent: 'center' }]}>
                  <Text style={styles.planCanceledBadgeText}>Plan Canceled</Text>
                </View>
              ) : (
                <Pressable style={[styles.cancelRenewalButton, { flex: 1 }]} onPress={openCancelModal}>
                  <Text style={styles.cancelRenewalButtonText}>
                    {Platform.OS === 'ios' ? 'Manage in Apple' : 'Cancel Renewal'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {Platform.OS === 'ios' && (
            <Pressable
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 12,
                marginTop: 8,
              }}
              onPress={async () => {
                try {
                  setLoading(true);
                  const purchases = await restoreApplePurchases();
                  if (purchases && purchases.length > 0) {
                    Alert.alert('Purchases Restored', 'Your active Apple subscriptions have been restored.');
                  } else {
                    Alert.alert('No Purchases Found', 'No active subscriptions found for this Apple ID.');
                  }
                  await fetchBillingData();
                } catch (err: any) {
                  Alert.alert('Restore Failed', err?.message || 'Unable to restore purchases at this time.');
                } finally {
                  setLoading(false);
                }
              }}
            >
              <MaterialCommunityIcons name="restore" size={16} color="#00a7b5" />
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#00a7b5' }}>
                Restore Apple Purchases
              </Text>
            </Pressable>
          )}
        </View>

        {/* Plan Add-ons Section */}
        <View style={styles.addonsSection}>
          <View style={styles.sectionHeaderWrap}>
            <Text style={styles.addonsSectionTitle}>Plan Add-ons</Text>
            <Text style={styles.addonsSectionSubtitle}>
              Customize your plan. Active add-ons renew automatically with your base plan.
            </Text>
          </View>

          <View style={styles.addonsList}>
            {addons.map((addon, index) => {
              // Map slugs to standard icons
              let iconName = 'view-grid-plus-outline';
              const slugLower = (addon.slug || '').toLowerCase();
              if (slugLower.includes('staging')) iconName = 'home-city-outline';
              else if (slugLower.includes('verification')) iconName = 'shield-check-outline';
              else if (slugLower.includes('intelligence')) iconName = 'chart-timeline-variant-shimmer';
              else if (slugLower.includes('credit')) iconName = 'lightning-bolt';

              const isActive = addon.status === 'active' || userActiveAddons.includes(slugLower);
              const uniqueKey = addon.slug ? `addon-${addon.slug}` : `addon-${addon.id}-${index}`;

              return (
                <View key={uniqueKey} style={styles.addonCard}>
                  <View style={styles.addonCardLeft}>
                    <View style={styles.addonIconContainer}>
                      <MaterialCommunityIcons name={iconName as any} size={24} color="#00a7b5" />
                    </View>
                    <View style={styles.addonDetails}>
                      <Text style={styles.addonName}>{addon.name}</Text>
                      <Text style={styles.addonDesc} numberOfLines={2}>{addon.description}</Text>
                      {isActive && (
                        <View style={styles.addonStatusBadge}>
                          <Text style={styles.addonStatusText}>Active ({subscription.cancel_at_period_end ? 'Expires' : 'Renews'} {dateText})</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={styles.addonCardRight}>
                    {(() => {
                      const { price: formattedPrice, unit: formattedUnit } = getFormattedAddonPrice(addon);
                      return (
                        <Text style={styles.addonPrice}>${formattedPrice}<Text style={styles.addonPriceUnit}>{formattedUnit}</Text></Text>
                      );
                    })()}
                    {isActive ? (
                      subscription.cancel_at_period_end ? (
                        <View style={styles.addonCanceledPill}>
                          <Text style={styles.addonCanceledPillText}>Plan Canceled</Text>
                        </View>
                      ) : (
                        <Pressable style={styles.cancelAddonBtn} onPress={() => openCancelAddonModal(addon)}>
                          <Text style={styles.cancelAddonBtnText}>
                            {Platform.OS === 'ios' ? 'Manage in Apple' : 'Cancel Add-on'}
                          </Text>
                        </Pressable>
                      )
                    ) : (
                      !subscription.cancel_at_period_end ? (
                        <Pressable style={styles.activateAddonBtn} onPress={() => handleAddonAction(addon)}>
                          <Text style={styles.activateAddonBtnText}>
                            {Platform.OS === 'ios' ? 'Subscribe with Apple' : 'Activate Add-on'}
                          </Text>
                        </Pressable>
                      ) : null
                    )}
                  </View>
                </View>
              );
            })}
        </View>
      </View>
    </View>
  );
};

  // Subscription & Credit Timeline Component
  const renderSubscriptionTimeline = () => (
    <View style={styles.premiumPlanCard}>
      <View style={styles.sectionHeaderWrap}>
        <Text style={styles.addonsSectionTitle}>Subscription & Credit Timeline</Text>
        <Text style={styles.addonsSectionSubtitle}>
          A unified chronological record of all your plan renewals, addon purchases, and credit transactions.
        </Text>
      </View>

      <View style={styles.timelineList}>
        {timelineData.map((item, index) => {
          const isFirst = index === 0;
          const isLast = index === timelineData.length - 1;

          let iconName = 'credit-card-outline';
          let iconBg = isDark ? 'rgba(59, 130, 246, 0.15)' : '#EFF6FF';
          let iconColor = '#3B82F6';
          let amountColor = colors.textPrimary;

          if (item.amountType === 'positive' || item.tagType === 'plan_renewal' || item.tagType === 'signup_bonus') {
            iconName = item.tagType === 'signup_bonus' ? 'seal' : 'refresh';
            iconBg = isDark ? 'rgba(34, 197, 94, 0.15)' : '#F0FDF4';
            iconColor = '#22C55E';
            amountColor = '#22C55E';
          } else if (item.amountType === 'negative' || item.tagType === 'data_fetch' || item.tagType === 'ai_usage') {
            iconName = 'trending-up';
            iconBg = isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2';
            iconColor = '#EF4444';
            amountColor = '#EF4444';
          } else {
            iconName = 'credit-card-outline';
            iconBg = isDark ? 'rgba(59, 130, 246, 0.15)' : '#EFF6FF';
            iconColor = '#3B82F6';
            amountColor = colors.textPrimary;
          }

          return (
            <View key={item.id || index} style={styles.timelineRow}>
              {/* Left Column: Vertical Line & Node */}
              <View style={styles.timelineNodeCol}>
                {!isFirst && <View style={styles.timelineLineTop} />}
                {!isLast && <View style={styles.timelineLineBottom} />}
                <View style={[styles.timelineNodeCircle, { backgroundColor: iconBg }]}>
                  <MaterialCommunityIcons name={iconName as any} size={18} color={iconColor} />
                </View>
              </View>

              {/* Right Column: Transaction Card */}
              <View style={styles.timelineCardBody}>
                <View style={styles.timelineCardTopRow}>
                  <Text style={styles.timelineTitleText} numberOfLines={1}>{item.title}</Text>
                  <Text style={[styles.timelineAmountText, { color: amountColor }]}>{item.amount}</Text>
                </View>
                <View style={styles.timelineCardMetaRow}>
                  <MaterialCommunityIcons name="clock-outline" size={13} color={isDark ? '#94A3B8' : '#64748B'} />
                  <Text style={styles.timelineMetaDate}>{item.date}</Text>
                  <Text style={styles.timelineMetaDot}>•</Text>
                  <Text style={styles.timelineMetaTag}>{item.tag}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );

  // History / Invoices Tab
  const renderHistory = () => (
    <View style={styles.tabContainer}>
      {/* Payment Ledger Section */}
      <BillingCard>
        <View style={styles.ledgerHeaderWrap}>
          <Text style={styles.ledgerTitle}>Payment Ledger</Text>
          <Text style={styles.ledgerSubtitle}>Records synced directly from Stripe.</Text>
        </View>

        <View style={styles.invoicesList}>
          {invoicesData.map((invoice) => (
            <Pressable
              key={invoice.id}
              style={styles.invoiceCard}
              onPress={() => openSettlementModal(invoice)}
            >
              <View style={styles.invoiceCardTop}>
                <View>
                  <Text style={styles.invoiceDate}>{invoice.date}</Text>
                  <Text style={styles.invoiceTime}>{invoice.time}</Text>
                </View>
                <View style={styles.invoiceStatusBadge}>
                  <View style={styles.statusDot} />
                  <Text style={styles.invoiceStatusText}>{invoice.status.toUpperCase()}</Text>
                </View>
              </View>

              <View style={styles.invoiceDivider} />

              <View style={styles.invoiceCardBody}>
                <Text style={styles.invoiceDesc}>{invoice.desc}</Text>
                <Text style={styles.invoiceMethod}>{invoice.method}</Text>
              </View>

              <View style={styles.invoiceCardFooter}>
                <View>
                  <Text style={styles.invoiceAmountLabel}>TOTAL AMOUNT</Text>
                  <Text style={styles.invoiceAmountValue}>{invoice.amt}</Text>
                </View>
                <TouchableOpacity
                  style={styles.invoiceDownloadBtn}
                  onPress={() => setSelectedInvoice(invoice)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="file-document-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.invoiceDownloadBtnText}>Receipt</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          ))}
        </View>
      </BillingCard>
    </View>
  );

  // Analytics Tab (Plan Usage & Spend + Addon Engagement)
  const renderAnalytics = () => {
    // 1. Compute 6 months spend data strictly from invoicesData (History)
    const monthlySpendData = (() => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const result = [];

      // Helper function to parse dates like "7/15/2026", "07/15/2026", "2026-07-15"
      const parseDate = (dStr: string) => {
        if (!dStr) return null;
        const parts = dStr.trim().split('/');
        if (parts.length === 3) {
          const m = parseInt(parts[0], 10) - 1; // 0-indexed month
          const y = parseInt(parts[2], 10);
          if (!isNaN(m) && !isNaN(y)) return { month: m, year: y };
        }
        const dObj = new Date(dStr);
        if (!isNaN(dObj.getTime())) {
          return { month: dObj.getMonth(), year: dObj.getFullYear() };
        }
        return null;
      };

      // Determine starting reference month (either current date or newest invoice date)
      let refDate = new Date();
      if (invoicesData && invoicesData.length > 0) {
        for (const inv of invoicesData) {
          const parsed = parseDate(inv.date);
          if (parsed && (parsed.year > refDate.getFullYear() || (parsed.year === refDate.getFullYear() && parsed.month > refDate.getMonth()))) {
            refDate = new Date(parsed.year, parsed.month, 1);
          }
        }
      }

      for (let i = 5; i >= 0; i--) {
        const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
        const monthLabel = months[d.getMonth()];
        const targetMonth = d.getMonth();
        const targetYear = d.getFullYear();

        let monthTotal = 0;

        invoicesData.forEach(inv => {
          const parsed = parseDate(inv.date);
          if (parsed && parsed.month === targetMonth && parsed.year === targetYear) {
            const amtNum = parseFloat(inv.amt.replace(/[^0-9.]/g, '')) || 0;
            monthTotal += amtNum;
          }
        });

        result.push({
          label: monthLabel,
          spend: Math.round(monthTotal),
          rawSpend: monthTotal,
          monthIndex: targetMonth,
          year: targetYear
        });
      }
      return result;
    })();

    const maxSpend = Math.max(...monthlySpendData.map(m => m.spend), 100);

    // 2. Addon Engagement metrics
    const addonsList = subscriptionData?.addons || [];
    const activeAddons = addonsList.filter(a => a.status === 'active').length;
    const cancelingAddons = addonsList.filter(a => a.status === 'canceling').length;
    const inactiveAddons = Math.max(3, 6 - activeAddons - cancelingAddons);
    const totalAddons = activeAddons + cancelingAddons + inactiveAddons;

    // SVG donut dimensions
    const donutRadius = 46;
    const donutStroke = 16;
    const donutCenter = 65;
    const donutCircumference = 2 * Math.PI * donutRadius;

    const activeStroke = (activeAddons / totalAddons) * donutCircumference;
    const cancelingStroke = (cancelingAddons / totalAddons) * donutCircumference;

    return (
      <View style={styles.tabContainer}>
        {/* Card 1: Plan Usage & Spend */}
        <View style={styles.premiumPlanCard}>
          <View style={styles.analyticsHeaderWrap}>
            <Text style={styles.analyticsTitle}>Plan Usage & Spend</Text>
            <Text style={styles.analyticsSubtitle}>Monthly expenditure over the last 6 months.</Text>
          </View>

          <View style={styles.dashedChartContainer}>
            <View style={styles.barChartRow}>
              {monthlySpendData.map((item, index) => {
                const heightPercent = item.spend > 0 ? Math.max(25, Math.min(100, (item.spend / maxSpend) * 100)) : 6;
                const isCurrentMonth = index === monthlySpendData.length - 1;

                return (
                  <View key={index} style={styles.barItemWrap}>
                    <Text style={styles.barValueText}>
                      {item.spend > 0 ? `$${item.spend}` : ''}
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: `${heightPercent}%`,
                            backgroundColor: isCurrentMonth
                              ? '#00a7b5'
                              : item.spend > 0
                              ? isDark ? '#00a7b5' : '#0B1E2F'
                              : isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                          }
                        ]}
                      />
                    </View>
                    <Text style={styles.barMonthLabel}>{item.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Card 2: Addon Engagement */}
        <View style={styles.premiumPlanCard}>
          <View style={styles.analyticsHeaderWrap}>
            <Text style={styles.analyticsTitle}>Addon Engagement</Text>
            <Text style={styles.analyticsSubtitle}>Distribution of your active add-on investments.</Text>
          </View>

          <View style={styles.dashedChartContainer}>
            <View style={styles.donutRow}>
              {/* Left Donut Ring */}
              <View style={styles.donutSvgWrap}>
                <Svg width={130} height={130} viewBox="0 0 130 130">
                  <G transform="rotate(-90 65 65)">
                    {/* Base Circle (Inactive) */}
                    <Circle
                      cx={donutCenter}
                      cy={donutCenter}
                      r={donutRadius}
                      stroke={isDark ? '#334155' : '#E2E8F0'}
                      strokeWidth={donutStroke}
                      fill="transparent"
                    />

                    {/* Canceling Arc */}
                    {cancelingAddons > 0 && (
                      <Circle
                        cx={donutCenter}
                        cy={donutCenter}
                        r={donutRadius}
                        stroke={isDark ? '#1E293B' : '#0B1E2F'}
                        strokeWidth={donutStroke}
                        strokeDasharray={`${cancelingStroke} ${donutCircumference}`}
                        strokeDashoffset={-activeStroke}
                        fill="transparent"
                      />
                    )}

                    {/* Active Arc */}
                    {activeAddons > 0 && (
                      <Circle
                        cx={donutCenter}
                        cy={donutCenter}
                        r={donutRadius}
                        stroke="#00a7b5"
                        strokeWidth={donutStroke}
                        strokeDasharray={`${activeStroke} ${donutCircumference}`}
                        strokeDashoffset={0}
                        fill="transparent"
                      />
                    )}
                  </G>
                </Svg>

                <View style={styles.donutCenterLabel}>
                  <Text style={styles.donutCenterText}>{activeAddons} Active</Text>
                </View>
              </View>

              {/* Right Legend List (Web style layout with right aligned counts) */}
              <View style={styles.addonLegendListWrap}>
                <View style={styles.addonLegendRow}>
                  <View style={styles.addonLegendLeft}>
                    <View style={[styles.legendBadgeSquare, { backgroundColor: '#00a7b5' }]} />
                    <Text style={styles.legendLabelText}>Active</Text>
                  </View>
                  <Text style={styles.addonLegendValueText}>{activeAddons}</Text>
                </View>

                <View style={styles.addonLegendRow}>
                  <View style={styles.addonLegendLeft}>
                    <View style={[styles.legendBadgeSquare, { backgroundColor: isDark ? '#475569' : '#0B1E2F' }]} />
                    <Text style={styles.legendLabelText}>Canceling</Text>
                  </View>
                  <Text style={styles.addonLegendValueText}>{cancelingAddons}</Text>
                </View>

                <View style={styles.addonLegendRow}>
                  <View style={styles.addonLegendLeft}>
                    <View style={[styles.legendBadgeSquare, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]} />
                    <Text style={styles.legendLabelText}>Inactive</Text>
                  </View>
                  <Text style={styles.addonLegendValueText}>{inactiveAddons}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Card 3: Credit Flow & Usage Distribution */}
        <View style={styles.premiumPlanCard}>
          <View style={styles.analyticsHeaderWrap}>
            <Text style={styles.analyticsTitle}>Credit Flow & Usage Distribution</Text>
            <Text style={styles.analyticsSubtitle}>A complete breakdown of where your credits are being consumed.</Text>
          </View>

          <View style={styles.dashedChartContainer}>
            <View style={styles.creditFlowContainer}>
              {(() => {
                const totalSpent = effectiveCreditData.totalSpent;
                const remaining = effectiveCreditData.remainingCredits;
                const used = effectiveCreditData.usedCredits;
                const sum = remaining + used;

                const cfRadius = 48;
                const cfStroke = 14;
                const cfCenter = 65;
                const cfCircumference = 2 * Math.PI * cfRadius;

                const usedStroke = (used / Math.max(1, sum)) * cfCircumference;

                return (
                  <>
                    {/* Centered Donut Ring */}
                    <View style={styles.creditFlowDonutCenterWrap}>
                      <View style={styles.donutSvgWrap}>
                        <Svg width={130} height={130} viewBox="0 0 130 130">
                          <G transform="rotate(-90 65 65)">
                            {/* Base Circle (Remaining Credits - Cyan) */}
                            <Circle
                              cx={cfCenter}
                              cy={cfCenter}
                              r={cfRadius}
                              stroke="#00a7b5"
                              strokeWidth={cfStroke}
                              fill="transparent"
                            />

                            {/* Used Credits Arc (Navy / Dark) */}
                            {used > 0 && (
                              <Circle
                                cx={cfCenter}
                                cy={cfCenter}
                                r={cfRadius}
                                stroke={isDark ? '#475569' : '#0B1E2F'}
                                strokeWidth={cfStroke}
                                strokeDasharray={`${usedStroke} ${cfCircumference}`}
                                strokeDashoffset={0}
                                fill="transparent"
                              />
                            )}
                          </G>
                        </Svg>

                        <View style={styles.donutCenterLabel}>
                          <Text style={styles.creditFlowNumberText}>{totalSpent}</Text>
                          <Text style={styles.creditFlowSubText}>Total Spent</Text>
                        </View>
                      </View>
                    </View>

                    {/* Centered Bottom Legend */}
                    <View style={styles.creditFlowBottomLegendRow}>
                      <View style={styles.legendRow}>
                        <View style={[styles.legendBadgeSquare, { backgroundColor: '#00a7b5' }]} />
                        <Text style={styles.legendLabelText}>Remaining Credits ({remaining})</Text>
                      </View>

                      <View style={styles.legendRow}>
                        <View style={[styles.legendBadgeSquare, { backgroundColor: isDark ? '#475569' : '#0B1E2F' }]} />
                        <Text style={styles.legendLabelText}>Used Credits ({used})</Text>
                      </View>
                    </View>
                  </>
                );
              })()}
            </View>
          </View>
        </View>

        {/* Subscription & Credit Timeline Section (Below Credit Flow) */}
        {renderSubscriptionTimeline()}
      </View>
    );
  };

  const tabContent = useMemo(() => {
    switch (activeTab) {
      case 'history':
        return renderHistory();
      case 'analytics':
        return renderAnalytics();
      default:
        return renderOverview();
    }
  }, [activeTab, subscriptionData, invoicesData, creditFlowData, timelineData, effectiveCreditData, showAllFeatures, colors, isDark]);

  return (
    <>
      <LinearGradient
        colors={(isDark ? ['#0B101E', '#101B28'] : [...Theme.backgroundGradient]) as any}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[styles.background, { paddingTop: insets.top }]}>

        <BillingScreenHeader 
          activeTab={activeTab} 
          onTabChange={goToTab} 
          credits={effectiveCreditData.remainingCredits}
        />

        {loading ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color="#00a7b5" />
            <Text style={styles.loaderText}>Syncing billing details with Stripe...</Text>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.scrollView}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchBillingData(true)}
                tintColor="#00a7b5"
                colors={['#00a7b5']}
              />
            }
          >
            {tabContent}
          </ScrollView>
        )}
      </LinearGradient>

      {/* Plan selection/manage modal */}
      <PlanModal
        visible={showPlanModal}
        onClose={() => setShowPlanModal(false)}
        currentPlanName={subscriptionData?.plan?.name}
        isProcessing={loading}
        onSelectPlan={handleSelectPlan}
      />

      {/* Official Settlement Invoice Details Modal */}
      <Modal visible={selectedInvoice !== null} transparent animationType="fade">
        <Pressable style={styles.settlementModalOverlay} onPress={closeSettlementModal}>
          <Pressable style={styles.settlementModalCard} onPress={(e) => e.stopPropagation()}>
            {selectedInvoice && (
              <>
                <View style={styles.settlementModalHeader}>
                  <View>
                    <Text style={styles.settlementModalTitle}>Official Settlement</Text>
                    <Text style={styles.settlementModalRef}>Ref: {selectedInvoice.id}</Text>
                  </View>
                  <Pressable onPress={closeSettlementModal} style={styles.settlementModalClose} hitSlop={12}>
                    <MaterialCommunityIcons name="close" size={18} color="#FFFFFF" />
                  </Pressable>
                </View>
                <View style={styles.settlementModalBody}>
                  <View style={styles.settlementBillRow}>
                    <View>
                      <Text style={styles.settlementLabel}>BILL TO</Text>
                      <Text style={styles.settlementValue}>
                        {profile?.first_name ? `${profile.first_name} ${profile.last_name || ''}`.trim() : 'Zien Agent'}
                      </Text>
                      <Text style={styles.settlementSubValue}>{profile?.email || 'Zien Agent Premium'}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.settlementLabel}>ISSUE DATE</Text>
                      <Text style={styles.settlementValue}>{selectedInvoice.date}</Text>
                      <Text style={styles.settlementSubValue}>{selectedInvoice.time}</Text>
                    </View>
                  </View>

                  <View style={styles.settlementInvoiceBox}>
                    <View style={styles.settlementLineRow}>
                      <Text style={styles.settlementLineDesc}>{selectedInvoice.desc}</Text>
                      <Text style={styles.settlementLineAmount}>{selectedInvoice.amt}</Text>
                    </View>
                    <View style={styles.settlementInvoiceDivider} />
                    <View style={[styles.settlementLineRow, { marginBottom: 12 }]}>
                      <Text style={styles.settlementLineDescMuted}>Tax (0.00%)</Text>
                      <Text style={styles.settlementLineAmount}>$0.00</Text>
                    </View>
                    <View style={styles.settlementLineRow}>
                      <Text style={styles.settlementTotalLabel}>Total Amount Paid</Text>
                      <Text style={styles.settlementTotalAmount}>{selectedInvoice.amt}</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.settlementModalFooter}>
                  <TouchableOpacity
                    style={styles.settlementDownloadBtn}
                    onPress={() => handleDownloadInvoice(selectedInvoice)}
                    disabled={isDownloadingInvoice}
                    activeOpacity={0.85}
                  >
                    {isDownloadingInvoice ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.settlementDownloadBtnText}>Download Receipt</Text>
                        <MaterialCommunityIcons name="download" size={16} color="#FFFFFF" />
                      </>
                    )}
                  </TouchableOpacity>
                  <Pressable style={styles.settlementCloseBtn} onPress={closeSettlementModal}>
                    <Text style={styles.settlementCloseBtnText}>Close</Text>
                  </Pressable>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Subscription Downgrade/Cancel Confirmation Modal */}
      <Modal visible={showCancelModal} transparent animationType="fade">
        <View style={styles.cancelModalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeCancelModal} />
          <View style={styles.cancelModalCard}>
            <View style={styles.cancelModalHeader}>
              <Text style={styles.cancelModalTitle}>Cancel Plan Renewal?</Text>
              <Pressable onPress={closeCancelModal} style={styles.cancelModalClose} hitSlop={12}>
                <MaterialCommunityIcons name="close" size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.cancelModalDesc}>
              If you cancel, your access and active add-ons will remain functional until the end of your billing cycle on <Text style={{ fontWeight: '800', color: colors.textPrimary }}>{dateText}</Text>. Your Stripe subscription will then be terminated.
            </Text>

            <View style={styles.rulesCard}>
              <Text style={styles.rulesCardTitleRed}>Cancellation Rules:</Text>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>
                  Your account remains <Text style={{ fontWeight: '800', color: colors.textPrimary }}>fully active</Text> until your current cycle ends.
                </Text>
              </View>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>You will not be billed on the next cycle.</Text>
              </View>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>All active add-ons will automatically be canceled alongside your base plan.</Text>
              </View>
            </View>

            <View style={styles.cancelModalFooter}>
              <Pressable style={styles.keepSubBtn} onPress={closeCancelModal}>
                <Text style={styles.keepSubBtnText}>Keep Active</Text>
              </Pressable>
              <Pressable style={styles.confirmCancelBtn} onPress={handleConfirmCancelSub}>
                <Text style={styles.confirmCancelBtnText}>Confirm Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add-on Cancel Confirmation Modal */}
      <Modal visible={showCancelAddonModal !== null} transparent animationType="fade">
        <View style={styles.cancelModalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeCancelAddonModal} />
          <View style={styles.cancelModalCard}>
            <View style={styles.cancelModalHeader}>
              <Text style={styles.cancelModalTitle}>Cancel Add-on?</Text>
              <Pressable onPress={closeCancelAddonModal} style={styles.cancelModalClose} hitSlop={12}>
                <MaterialCommunityIcons name="close" size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.cancelModalDesc}>
              Are you sure you want to cancel your <Text style={{ fontWeight: '800', color: colors.textPrimary }}>{showCancelAddonModal?.name}</Text> add-on? It will be removed from your subscription and you will not be billed for it on your next cycle.
            </Text>

            <View style={styles.rulesCard}>
              <Text style={styles.rulesCardTitle}>Cancellation Rules:</Text>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>Add-on features remain active until your next billing date.</Text>
              </View>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>No further charges will be made for this specific add-on.</Text>
              </View>
              <View style={styles.rulesBulletRow}>
                <Text style={styles.rulesBulletDot}>•</Text>
                <Text style={styles.rulesBulletText}>Your base Zien CRM plan remains completely unaffected.</Text>
              </View>
            </View>

            <View style={styles.cancelModalFooter}>
              <Pressable style={styles.keepSubBtn} onPress={closeCancelAddonModal}>
                <Text style={styles.keepSubBtnText}>Keep Add-on</Text>
              </Pressable>
              <Pressable style={styles.confirmCancelBtn} onPress={handleConfirmCancelAddon}>
                <Text style={styles.confirmCancelBtnText}>Confirm Cancel</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add-on activation is handled on the website (Apple App Store compliant) */}
    </>
  );
}


const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
  background: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
  },
  loaderText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 20,
  },
  tabContainer: {
    gap: 20,
  },

  // Premium Plan Card
  premiumPlanCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    shadowColor: '#0B2D3E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
  },
  planBadgeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  activePillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 163, 74, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.15)',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  activePillText: {
    fontSize: 10,
    fontWeight: '900',
    color: isDark ? '#22C55E' : '#166534',
    letterSpacing: 0.5,
  },
  tierIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  planInfoMain: {
    flex: 1,
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  activePillContainerInline: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.15)',
  },
  activePillTextInline: {
    fontSize: 11,
    fontWeight: '800',
    color: isDark ? '#22C55E' : '#16A34A',
  },
  trialPillContainerInline: {
    backgroundColor: isDark ? 'rgba(59, 130, 246, 0.1)' : '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#DBEAFE',
  },
  trialPillTextInline: {
    fontSize: 11,
    fontWeight: '800',
    color: isDark ? '#60A5FA' : '#1D4ED8',
  },
  pendingCancelPillInline: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pendingCancelPillTextInline: {
    fontSize: 11,
    fontWeight: '800',
    color: '#EF4444',
  },
  planTierTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  planTierSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 10,
    gap: 4,
  },
  planPriceValue: {
    fontSize: 32,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  planPricePeriod: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  planDivider: {
    height: 1,
    backgroundColor: colors.cardBorder,
    marginVertical: 16,
  },
  planBulletList: {
    gap: 12,
  },
  planBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  planBulletText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textPrimary,
    lineHeight: 18,
  },
  showMoreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4,
  },
  showMoreToggleText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#00a7b5',
  },
  planRenewalContainer: {
    gap: 12,
  },
  renewalAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  renewalAlertTitle: {
    fontSize: 9.5,
    fontWeight: '900',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  renewalAlertDate: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
    marginTop: 1,
  },
  cancelRenewalButton: {
    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#FEF2F2',
    borderColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelRenewalButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EF4444',
  },

  // Plan Add-ons
  addonsSection: {
    gap: 12,
  },
  sectionHeaderWrap: {
    paddingHorizontal: 4,
  },
  addonsSectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  addonsSectionSubtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 18,
  },
  addonsList: {
    gap: 12,
  },
  addonCard: {
    flexDirection: 'column',
    backgroundColor: colors.cardBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 16,
  },
  addonCardLeft: {
    flexDirection: 'row',
    gap: 12,
  },
  addonIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: isDark ? 'rgba(0, 167, 181, 0.1)' : '#E6F6F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addonDetails: {
    flex: 1,
    gap: 4,
  },
  addonName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  addonDesc: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
    lineHeight: 17,
  },
  addonStatusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: isDark ? 'rgba(34, 197, 94, 0.1)' : '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
  addonStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: isDark ? '#22C55E' : '#15803D',
  },
  addonCardRight: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingTop: 12,
  },
  addonPrice: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  addonPriceUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  cancelAddonBtn: {
    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  cancelAddonBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#EF4444',
  },
  activateAddonBtn: {
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activateAddonBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Payment ledger
  ledgerHeaderWrap: {
    marginBottom: 8,
  },
  ledgerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  ledgerSubtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 4,
  },
  invoicesList: {
    gap: 12,
    marginTop: 12,
  },
  invoiceCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 12,
  },
  invoiceCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invoiceDate: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  invoiceTime: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  invoiceStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? 'rgba(34, 197, 94, 0.15)' : '#E8F5E9',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: isDark ? 'rgba(34, 197, 94, 0.2)' : 'rgba(34, 197, 94, 0.3)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4CAF50',
  },
  invoiceStatusText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: isDark ? '#4CAF50' : '#2E7D32',
    letterSpacing: 0.5,
  },
  invoiceDivider: {
    height: 1,
    backgroundColor: colors.cardBorder,
  },
  invoiceCardBody: {
    gap: 4,
  },
  invoiceDesc: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 18,
  },
  invoiceMethod: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  invoiceCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  invoiceAmountLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  invoiceAmountValue: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
    marginTop: 1,
  },
  invoiceDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 6,
  },
  invoiceDownloadBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },


  // Settlement Detailed Modal
  settlementModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  settlementModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.cardBackground,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  settlementModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  settlementModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  settlementModalRef: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 4,
  },
  settlementModalClose: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settlementModalBody: {
    padding: 20,
    gap: 16,
  },
  settlementBillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  settlementLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  settlementValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  settlementSubValue: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  settlementInvoiceBox: {
    backgroundColor: isDark ? 'rgba(0, 167, 181, 0.05)' : '#F0F9FA',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  settlementInvoiceDivider: {
    height: 1,
    backgroundColor: colors.cardBorder,
    marginVertical: 12,
  },
  settlementLineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  settlementLineDesc: {
    fontSize: 13.5,
    fontWeight: '900',
    color: colors.textPrimary,
    flex: 1,
  },
  settlementLineAmount: {
    fontSize: 13.5,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  settlementLineDescMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    flex: 1,
  },
  settlementTotalLabel: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  settlementTotalAmount: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  settlementModalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  settlementDownloadBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    paddingVertical: 14,
    borderRadius: 14,
  },
  settlementDownloadBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  settlementCloseBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settlementCloseBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: colors.textPrimary,
  },

  // Cancellation Modal General
  cancelModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 45, 62, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  cancelModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.cardBackground,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    shadowColor: '#0B2D3E',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  cancelModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cancelModalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  cancelModalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelModalDesc: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 20,
  },
  cancelModalFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  keepSubBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepSubBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#EF4444',
  },
  rulesCard: {
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    padding: 16,
    marginVertical: 14,
    gap: 8,
  },
  rulesCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  rulesBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  rulesBulletDot: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '800',
    lineHeight: 18,
  },
  rulesBulletText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
    lineHeight: 18,
  },
  rulesCardTitleRed: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EF4444',
    marginBottom: 4,
  },
  cancellationBanner: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    alignItems: 'flex-start',
    marginHorizontal: 18,
    marginTop: 8,
    marginBottom: 12,
  },
  bannerContent: {
    flex: 1,
    gap: 4,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#991B1B',
  },
  bannerDesc: {
    fontSize: 12.5,
    color: '#991B1B',
    fontWeight: '600',
    lineHeight: 18,
  },
  pendingCancelPill: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pendingCancelPillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#EF4444',
    letterSpacing: 0.5,
  },
  planCanceledBadge: {
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
    borderColor: colors.cardBorder,
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCanceledBadgeText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textSecondary,
  },
  addonCanceledPill: {
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  addonCanceledPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textSecondary,
  },
  activationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.02)' : '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 16,
  },
  activationCardLeft: {
    flex: 1,
    gap: 4,
  },
  activationAddonName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  activationAddonSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#22C55E',
  },
  activationAddonPrice: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  activationSubmitBtn: {
    backgroundColor: isDark ? '#00a7b5' : '#0B2D3E',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  activationSubmitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  activationSubmitCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },

  // Analytics tab styles
  analyticsHeaderWrap: {
    marginBottom: 4,
  },
  analyticsTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  analyticsSubtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 18,
  },
  dashedChartContainer: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#CBD5E1',
    borderRadius: 20,
    padding: 16,
    marginTop: 16,
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.3)' : 'rgba(248, 250, 252, 0.6)',
  },
  barChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 165,
    paddingTop: 24,
    paddingBottom: 4,
  },
  barItemWrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    flex: 1,
    maxWidth: 48,
  },
  barValueText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  barTrack: {
    width: 26,
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '100%',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  barMonthLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    paddingVertical: 12,
  },
  donutSvgWrap: {
    width: 130,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  donutCenterLabel: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenterText: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  donutCenterSubtext: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  donutLegendWrap: {
    gap: 12,
    justifyContent: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendBadgeSquare: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  legendLabelText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },

  // Addon Legend List (Web style layout)
  addonLegendListWrap: {
    flex: 1,
    gap: 12,
    justifyContent: 'center',
  },
  addonLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addonLegendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  addonLegendValueText: {
    fontSize: 14,
    fontWeight: '900',
    color: colors.textPrimary,
  },

  // Credit Flow Centered Layout (Web style layout)
  creditFlowContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 16,
  },
  creditFlowDonutCenterWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditFlowNumberText: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  creditFlowSubText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  creditFlowBottomLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    flexWrap: 'wrap',
  },

  // Timeline list styles
  timelineList: {
    marginTop: 14,
    gap: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginVertical: 2,
  },
  timelineNodeCol: {
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginRight: 8,
  },
  timelineLineTop: {
    position: 'absolute',
    top: 0,
    bottom: '50%',
    width: 2,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
  },
  timelineLineBottom: {
    position: 'absolute',
    top: '50%',
    bottom: 0,
    width: 2,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
  },
  timelineNodeCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    borderWidth: 2,
    borderColor: colors.cardBackground,
  },
  timelineCardBody: {
    flex: 1,
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  timelineCardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineTitleText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  timelineAmountText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  timelineCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  timelineMetaDate: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  timelineMetaDot: {
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  timelineMetaTag: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});

