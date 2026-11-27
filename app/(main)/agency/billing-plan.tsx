import { DashboardLayout } from '@/components/main';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import {
    getTeamInvoices,
    getTeamProfile,
    getTeamSubscription,
    getWebsitePlans,
    SubscriptionDetail,
    TeamInvoice,
    WebsitePlansResponse
} from '@/services/dashboardService';
import { toggleSoloAddon, cancelSoloSubscription } from '@/services/billingService';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { AGENCY_BG, AGENCY_MENU_ITEMS, AgencyLogo } from './index';

const MANAGE_PLAN_URL = 'https://zien.ai/dashboard/billing';

// Helper to determine currency symbol
const getCurrencySymbol = (currency?: string) => {
    const cur = (currency || '').toLowerCase();
    if (cur === 'usd') return '$';
    if (cur === 'eur') return '€';
    if (cur === 'gbp') return '£';
    return '$';
};

// Helper to format date into "July 18, 2026" or "DD MMM YYYY"
const formatBillingDateLong = (isoString: string | null | undefined) => {
    if (!isoString) return 'July 18, 2026';
    try {
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return 'July 18, 2026';
        const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const day = date.getDate();
        const monthName = months[date.getMonth()];
        const year = date.getFullYear();
        return `${monthName} ${day}, ${year}`;
    } catch {
        return 'July 18, 2026';
    }
};

// Robust formatter for invoice dates supporting ISO, timestamps, MM/DD/YYYY, and time
const formatInvoiceDate = (inv: TeamInvoice | null | undefined) => {
    if (!inv) return 'Recent';
    if (inv.timestamp) {
        const d = new Date(Number(inv.timestamp));
        if (!isNaN(d.getTime())) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const formatted = `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
            return inv.time ? `${formatted} • ${inv.time}` : formatted;
        }
    }
    if (inv.date) {
        const parts = inv.date.split('/');
        if (parts.length === 3) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const m = parseInt(parts[0], 10) - 1;
            const day = parseInt(parts[1], 10);
            const year = parts[2];
            const formatted = `${months[m] || parts[0]} ${day}, ${year}`;
            return inv.time ? `${formatted} • ${inv.time}` : formatted;
        }
        return inv.time ? `${inv.date} • ${inv.time}` : inv.date;
    }
    if (inv.created_at) {
        const d = new Date(inv.created_at);
        if (!isNaN(d.getTime())) {
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
        }
    }
    return 'Recent';
};

// Formatter matching Web Payment Ledger (Date DD/MM/YYYY and 24-hr Time HH:mm)
const formatLedgerDateTime = (inv: TeamInvoice | null | undefined) => {
    let dateStr = '13/11/2026';
    let timeStr = '13:09';
    if (!inv) return { date: dateStr, time: timeStr };

    if (inv.date && inv.date.includes('/')) {
        const [m, day, y] = inv.date.split('/');
        dateStr = `${day.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
    } else if (inv.timestamp) {
        const d = new Date(Number(inv.timestamp));
        if (!isNaN(d.getTime())) {
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear();
            dateStr = `${day}/${month}/${year}`;
        }
    }

    if (inv.time) {
        const match = inv.time.match(/(\d+):(\d+)\s*(AM|PM)?/i);
        if (match) {
            let h = parseInt(match[1], 10);
            const min = match[2];
            const mod = (match[3] || '').toUpperCase();
            if (mod === 'PM' && h < 12) h += 12;
            if (mod === 'AM' && h === 12) h = 0;
            timeStr = `${String(h).padStart(2, '0')}:${min}`;
        } else {
            timeStr = inv.time;
        }
    } else if (inv.timestamp) {
        const d = new Date(Number(inv.timestamp));
        if (!isNaN(d.getTime())) {
            const h = String(d.getHours()).padStart(2, '0');
            const min = String(d.getMinutes()).padStart(2, '0');
            timeStr = `${h}:${min}`;
        }
    }

    return { date: dateStr, time: timeStr };
};

// Robust formatter for invoice amounts supporting string 'amt' ($309.95) and numeric 'amount'
const formatInvoiceAmount = (inv: TeamInvoice | null | undefined) => {
    if (!inv) return '$0.00';
    if (inv.amt) {
        const clean = String(inv.amt).trim();
        return clean.startsWith('$') ? clean : `$${clean}`;
    }
    if (inv.amount !== undefined && inv.amount !== null) {
        const sym = getCurrencySymbol(inv.currency);
        return `${sym}${inv.amount}`;
    }
    return '$0.00';
};

// Default fallback comprehensive features list for TEAM plan
const DEFAULT_TEAM_FEATURES = [
    'Everything in Pro Agent — for every agent',
    'Unlimited Extra Seats ($49.95/seat/month)',
    '10 Free Credits per Agent (Staging + Guardian + Intel)',
    'Lead Distribution Engine',
    'Team Performance Dashboard',
    'Shared Pipeline & Deal Visibility',
    'Agent Activity Tracking & Reporting',
    'Role-Based Permissions & Access Control',
    'White-label Branding Options',
    'Team-Wide Marketing Templates',
    'Centralized Contact Database',
    'Bulk Import & Export Tools',
    'Priority Support +',
    'Custom Training Sessions',
    'Admin Analytics Console'
];

// All available Add-ons matching web specification
const DEFAULT_ADDONS = [
    {
        id: 1,
        slug: 'ai-virtual-staging',
        name: 'AI Virtual Staging',
        description: 'AI Virtual Staging, per 20 images',
        price: '14.95',
        currency: 'usd',
    },
    {
        id: 2,
        slug: 'lead-verification',
        name: 'Lead Verification',
        description: 'Lead Verification, per 25 checks',
        price: '14.95',
        currency: 'usd',
    },
    {
        id: 3,
        slug: 'property-intelligence',
        name: 'Property Intelligence',
        description: 'Property Intelligence, per 25 reports',
        price: '14.95',
        currency: 'usd',
    },
    {
        id: 4,
        slug: 'add-team',
        name: 'Add Team',
        description: 'Premium Add-on service.',
        price: '10.00',
        currency: 'usd',
    },
    {
        id: 5,
        slug: '500-ai-credits',
        name: '500 AI Credits',
        description: '500 AI Credits',
        price: '5.00',
        currency: 'usd',
    },
    {
        id: 6,
        slug: '2000-ai-credits',
        name: '2000 AI Credits',
        description: '2000 AI Credits',
        price: '15.00',
        currency: 'usd',
    },
    {
        id: 7,
        slug: '5000-ai-credits',
        name: '5000 AI Credits',
        description: '5000 AI Credits',
        price: '35.00',
        currency: 'usd',
    },
];

export default function BillingPlan() {
    const { colors } = useAppTheme();
    const styles = getStyles(colors);
    const { accessToken } = useAuth();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<'overview' | 'history'>('overview');
    const [showAllFeatures, setShowAllFeatures] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedReceipt, setSelectedReceipt] = useState<TeamInvoice | null>(null);
    const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);
    const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);

    // Fetch team profile for customer name & email on receipts
    const { data: profile } = useQuery({
        queryKey: ['teamProfile'],
        queryFn: () => getTeamProfile(accessToken!),
        enabled: !!accessToken,
    });

    const handleDownloadReceipt = async (inv: TeamInvoice | null) => {
        if (!inv) return;
        const invIdStr = String(inv.id || '');
        setIsDownloadingReceipt(true);
        setDownloadingInvoiceId(invIdStr);
        try {
            const rawUrl = inv.pdf || inv.pdf_url || inv.invoice_url || (inv as any).invoice_pdf || (inv as any).hosted_invoice_url;
            const invoiceRef = `INV-${inv.id}`;
            const amountFormatted = formatInvoiceAmount(inv);
            const dateFormatted = formatInvoiceDate(inv);
            const clientName = (profile as any)?.first_name 
                ? `${(profile as any).first_name} ${(profile as any).last_name || ''}`.trim()
                : (profile as any)?.company?.name || 'Zien Agency Owner';
            const clientEmail = (profile as any)?.email || 'billing@zien.ai';
            const planTitle = inv.desc || billingData?.plan?.name || 'Agency Team Plan';

            // If there is an existing direct PDF url (such as from Stripe or Zien backend), download it directly
            if (rawUrl && typeof rawUrl === 'string' && rawUrl.startsWith('http')) {
                let downloadUrl = rawUrl;
                if (downloadUrl.startsWith('http://')) {
                    downloadUrl = downloadUrl.replace(/^http:\/\//i, 'https://');
                }

                const targetPath = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${invoiceRef}.pdf`;
                const downloadHeaders: Record<string, string> = {
                    Accept: 'application/pdf, application/json, */*',
                };
                if (accessToken) {
                    let cleanToken = accessToken.startsWith('Bearer ') ? accessToken.slice(7).trim() : accessToken;
                    downloadHeaders['Authorization'] = `Bearer ${cleanToken}`;
                    downloadHeaders['Cookie'] = `website_access_token=${cleanToken}; access_token=${cleanToken}; token=${cleanToken}; auth_token=${cleanToken}`;
                }

                try {
                    const dl = await FileSystem.downloadAsync(downloadUrl, targetPath, {
                        headers: downloadHeaders,
                    });

                    if (dl.status >= 200 && dl.status < 300) {
                        if (await Sharing.isAvailableAsync()) {
                            await Sharing.shareAsync(dl.uri, {
                                mimeType: 'application/pdf',
                                dialogTitle: `Download ${invoiceRef}`,
                                UTI: 'com.adobe.pdf',
                            });
                            return;
                        } else {
                            Alert.alert('Downloaded', `Receipt saved to: ${dl.uri}`);
                            return;
                        }
                    } else {
                        console.warn(`Direct PDF download returned HTTP ${dl.status}, opening browser:`, downloadUrl);
                        await WebBrowser.openBrowserAsync(downloadUrl);
                        return;
                    }
                } catch (dlErr) {
                    console.warn('Direct PDF download failed, opening browser:', dlErr);
                    await WebBrowser.openBrowserAsync(downloadUrl);
                    return;
                }
            }

            // Generate an official standalone HTML receipt document with professional invoice styling
            const receiptHtml = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Receipt - ${invoiceRef}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a; }
        .receipt-card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px; }
        .logo { font-size: 24px; font-weight: 900; color: #00a7b5; letter-spacing: -0.5px; }
        .status-badge { display: inline-block; background: #dcfce7; color: #15803d; font-weight: 800; font-size: 12px; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; }
        .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0; }
        .detail-item h4 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.5px; }
        .detail-item p { margin: 0; font-size: 14px; font-weight: 700; color: #0f172a; }
        .table { width: 100%; border-collapse: collapse; margin: 24px 0; }
        .table th { text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b; padding: 10px 0; border-bottom: 1px solid #e2e8f0; }
        .table td { padding: 14px 0; font-size: 14px; border-bottom: 1px solid #f1f5f9; }
        .total-box { margin-top: 16px; border-top: 2px solid #0f172a; padding-top: 16px; display: flex; justify-content: space-between; align-items: center; }
        .total-label { font-size: 16px; font-weight: 800; color: #0f172a; }
        .total-val { font-size: 26px; font-weight: 900; color: #00a7b5; }
        .footer { text-align: center; margin-top: 32px; font-size: 12px; color: #94a3b8; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 16px; }
    </style>
</head>
<body>
    <div class="receipt-card">
        <div class="header">
            <div>
                <div class="logo">ZIEN</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Zien AI Enterprise Workspace</div>
            </div>
            <div style="text-align: right;">
                <div class="status-badge">${inv.status || 'Paid'}</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 6px; font-weight: 600;">Ref: ${invoiceRef}</div>
            </div>
        </div>

        <div class="details-grid">
            <div class="detail-item">
                <h4>Billed To</h4>
                <p>${clientName}</p>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px;">${clientEmail}</div>
            </div>
            <div class="detail-item" style="text-align: right;">
                <h4>Payment Date</h4>
                <p>${dateFormatted}</p>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Payment Method: Card (Stripe)</div>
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
                    <td>
                        <strong>${planTitle} Subscription</strong>
                        <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Full workspace access, enterprise intelligence & agent roster</div>
                    </td>
                    <td style="text-align: right; font-weight: 700;">${amountFormatted}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Taxes & Regulatory Fees (0.00%)</td>
                    <td style="text-align: right; color: #64748b;">$0.00</td>
                </tr>
            </tbody>
        </table>

        <div class="total-box">
            <div class="total-label">Total Amount Paid</div>
            <div class="total-val">${amountFormatted}</div>
        </div>

        <div class="footer">
            Thank you for choosing Zien AI.<br/>
            This is an official transaction receipt generated electronically. Questions? Contact support@zien.ai
        </div>
    </div>
</body>
</html>`;

            const fileName = `Receipt-${invoiceRef}.html`;
            const fileUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${fileName}`;
            await FileSystem.writeAsStringAsync(fileUri, receiptHtml, {
                encoding: FileSystem.EncodingType.UTF8,
            });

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
            console.error('Download Receipt error:', err);
            Alert.alert('Download Error', err?.message || 'Could not download receipt.');
        } finally {
            setIsDownloadingReceipt(false);
            setDownloadingInvoiceId(null);
        }
    };

    // Open manage plan in-app browser
    const handleManagePlan = async () => {
        try {
            await WebBrowser.openBrowserAsync(MANAGE_PLAN_URL, {
                presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
                controlsColor: '#00a7b5',
                toolbarColor: '#0B1E2F',
            });
            onRefresh();
        } catch {
            Linking.openURL(MANAGE_PLAN_URL).catch(() => {
                Linking.openURL('https://zien.ai');
            });
        }
    };

    const handleCancelRenewal = async () => {
        Alert.alert(
            'Cancel Renewal',
            'Are you sure you want to cancel the renewal of your subscription? Your access will remain active until the end of your billing cycle.',
            [
                { text: 'Keep Subscription', style: 'cancel' },
                {
                    text: 'Confirm Cancel',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setRefreshing(true);
                            const res = await cancelSoloSubscription(accessToken);
                            if (res.success) {
                                Alert.alert('Renewal Canceled', res.message || 'Your subscription renewal has been canceled.');
                                await onRefresh();
                            } else {
                                Alert.alert('Notice', res.message || 'Unable to cancel renewal.');
                            }
                        } catch (err: any) {
                            Alert.alert('Error', err?.message || 'Unable to cancel renewal.');
                        } finally {
                            setRefreshing(false);
                        }
                    },
                },
            ]
        );
    };

    const handleToggleAddon = async (addon: any, action: 'activate' | 'cancel') => {
        const symbol = getCurrencySymbol(addon.currency);
        Alert.alert(
            action === 'activate' ? `Activate ${addon.name}` : `Cancel ${addon.name}`,
            action === 'activate'
                ? `Would you like to activate ${addon.name} for ${symbol}${addon.price}/mo? This will be added to your subscription.`
                : `Are you sure you want to remove ${addon.name} from your subscription?`,
            [
                { text: 'Back', style: 'cancel' },
                {
                    text: action === 'activate' ? 'Activate' : 'Confirm Cancel',
                    style: action === 'cancel' ? 'destructive' : 'default',
                    onPress: async () => {
                        try {
                            setRefreshing(true);
                            const res = await toggleSoloAddon(accessToken, addon.id, action, {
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
                                } else {
                                    Alert.alert(
                                        'Success',
                                        res.message || `Add-on ${action === 'activate' ? 'activated' : 'canceled'} successfully.`
                                    );
                                }
                                await onRefresh();
                            } else {
                                Alert.alert('Notice', res.message || 'Unable to update add-on.');
                            }
                        } catch (err: any) {
                            Alert.alert('Error', err?.message || 'Unable to update add-on.');
                        } finally {
                            setRefreshing(false);
                        }
                    },
                },
            ]
        );
    };

    // 1. Fetch live subscription information
    const {
        data: billingData,
        isLoading: loadingSub,
        refetch: refetchSub
    } = useQuery<SubscriptionDetail>({
        queryKey: ['teamSubscription'],
        queryFn: () => getTeamSubscription(accessToken!),
        enabled: !!accessToken,
    });

    // 2. Fetch all website plans & addons
    const {
        data: websitePlansData,
        refetch: refetchPlans
    } = useQuery<WebsitePlansResponse>({
        queryKey: ['websitePlans'],
        queryFn: () => getWebsitePlans(),
        enabled: !!accessToken,
    });

    // 3. Fetch Invoices History
    const {
        data: invoicesData,
        isLoading: loadingInvoices,
        refetch: refetchInvoices
    } = useQuery<TeamInvoice[]>({
        queryKey: ['teamInvoices'],
        queryFn: () => getTeamInvoices(accessToken!),
        enabled: !!accessToken,
    });

    const onRefresh = React.useCallback(async () => {
        setRefreshing(true);
        await Promise.all([refetchSub(), refetchPlans(), refetchInvoices()]);
        setRefreshing(false);
    }, [refetchSub, refetchPlans, refetchInvoices]);

    if (loadingSub && !refreshing) {
        return (
            <DashboardLayout
                menuItems={AGENCY_MENU_ITEMS}
                customLogo={<AgencyLogo />}
                customBackground={AGENCY_BG}
                customHeaderBackground={colors.cardBackground}
                backToMainRoute="/(main)/agency"
                isAgency={true}
            >
                <View style={styles.loadingWrapper}>
                    <ActivityIndicator size="large" color={colors.accentTeal} />
                    <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                        Retrieving billing & packages...
                    </Text>
                </View>
            </DashboardLayout>
        );
    }

    const subscription = billingData?.subscription || {
        id: 0,
        status: 1,
        status_text: 'Active',
        currency: 'usd',
        price: '299.95',
        total_price: '299.95',
        started_at: '',
        current_period_start: null,
        current_period_end: null,
        next_payment_at: null,
        trial_start: null,
        trial_end: null,
        is_trial: false,
        cancel_at_period_end: false,
        canceled_at: null,
    };

    const plan = billingData?.plan || {
        id: 0,
        name: 'TEAM',
        description: '[]',
        benefits: [],
        seats: 'N/A',
        aiCredits: 'N/A',
    };

    const activeAddons = billingData?.addons || [];
    const currencySymbol = getCurrencySymbol(subscription.currency);
    const planPrice = subscription.total_price || '299.95';
    const nextBillingDate = formatBillingDateLong(subscription.next_payment_at || subscription.trial_end);

    // Merge plan features
    const rawFeatures = plan.benefits && plan.benefits.length > 0 ? plan.benefits : DEFAULT_TEAM_FEATURES;
    const displayedFeatures = showAllFeatures ? rawFeatures : rawFeatures.slice(0, 5);

    // Prepare list of add-ons with active state check directly based on API status
    const combinedAddons = DEFAULT_ADDONS.map(defAddon => {
        const found = activeAddons.find((a: any) => {
            const aSlug = (a.slug || '').toLowerCase().replace(/_/g, '-');
            const defSlug = defAddon.slug.toLowerCase().replace(/_/g, '-');
            const aName = (a.name || '').toLowerCase().trim();
            const defName = defAddon.name.toLowerCase().trim();
            return aSlug === defSlug || aName === defName;
        });

        const statusStr = (found?.status || '').toString().toLowerCase().trim();
        const isActive = statusStr === 'active' || statusStr === '1' || statusStr === 'true';

        return {
            ...defAddon,
            price: found?.price ? found.price : defAddon.price,
            currency: found?.currency ? found.currency : defAddon.currency,
            isActive: isActive,
            activeRenewalDate: nextBillingDate
        };
    });

    return (
        <DashboardLayout
            menuItems={AGENCY_MENU_ITEMS}
            customLogo={<AgencyLogo />}
            customBackground={AGENCY_BG}
            customHeaderBackground={colors.cardBackground}
            backToMainRoute="/(main)/agency"
            isAgency={true}
        >
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        colors={[colors.accentTeal]}
                        tintColor={colors.accentTeal}
                    />
                }
            >
                {/* --- HEADER TITLE & SUBTITLE --- */}
                <View style={styles.header}>
                    <View style={styles.headerTextWrap}>
                        <Text style={[styles.mainTitle, { color: colors.textPrimary }]}>Billing & Usage</Text>
                        <Text style={[styles.mainSubtitle, { color: colors.textSecondary }]}>
                            Manage your current plan, add-ons, and view full payment history.
                        </Text>
                    </View>

                    {/* Web-Style Segment Tabs Toggle */}
                    <View style={styles.tabToggleContainer}>
                        <TouchableOpacity
                            style={[
                                styles.tabBtn,
                                activeTab === 'overview' && styles.tabBtnActive
                            ]}
                            onPress={() => setActiveTab('overview')}
                            activeOpacity={0.8}
                        >
                            <Text style={[
                                styles.tabBtnText,
                                activeTab === 'overview' ? styles.tabBtnTextActive : styles.tabBtnTextInactive
                            ]}>
                                Overview
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.tabBtn,
                                activeTab === 'history' && styles.tabBtnActive
                            ]}
                            onPress={() => setActiveTab('history')}
                            activeOpacity={0.8}
                        >
                            <Text style={[
                                styles.tabBtnText,
                                activeTab === 'history' ? styles.tabBtnTextActive : styles.tabBtnTextInactive
                            ]}>
                                History
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {activeTab === 'overview' ? (
                    <>
                        {/* --- MAIN PLAN CARD (Clean White with Green Accents matching Web) --- */}
                        <View style={[styles.activePlanCard, { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }]}>
                            {/* Card Top: Diamond, Name, Active Badge & Price */}
                            <View style={styles.planCardTopRow}>
                                <View style={styles.planCardLeftInfo}>
                                    <View style={styles.planTitleRow}>
                                        <MaterialCommunityIcons name="diamond-stone" size={22} color="#0F172A" />
                                        <Text style={[styles.planTitleText, { color: colors.textPrimary }]}>{plan.name || 'TEAM'}</Text>
                                        <View style={styles.activePillBadge}>
                                            <Text style={styles.activePillText}>Active</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.planSubDesc}>Your premium subscription plan</Text>
                                </View>

                                <View style={styles.planCardRightPrice}>
                                    <Text style={[styles.planPriceNumber, { color: colors.textPrimary }]}>
                                        {currencySymbol}{planPrice}
                                    </Text>
                                    <Text style={styles.planPriceInterval}>/ monthly</Text>
                                </View>
                            </View>

                            {/* Features Checklist with Green Checkmarks */}
                            <View style={styles.featuresListWrap}>
                                {displayedFeatures.map((feat, idx) => (
                                    <View key={idx} style={styles.featureItemRow}>
                                        <MaterialCommunityIcons name="check-circle" size={17} color="#10B981" />
                                        <Text style={[styles.featureText, { color: colors.textPrimary }]}>{feat}</Text>
                                    </View>
                                ))}
                            </View>

                            {/* Show More / Show Less Button */}
                            {rawFeatures.length > 5 && (
                                <TouchableOpacity
                                    style={styles.showMoreRow}
                                    onPress={() => setShowAllFeatures(!showAllFeatures)}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.showMoreText}>
                                        {showAllFeatures ? 'Show Less' : 'Show More'}
                                    </Text>
                                    <MaterialCommunityIcons
                                        name={showAllFeatures ? "chevron-up" : "chevron-down"}
                                        size={18}
                                        color="#0F172A"
                                    />
                                </TouchableOpacity>
                            )}

                            {/* Divider */}
                            <View style={styles.cardDividerLine} />

                            {/* Card Bottom: Next Billing Deduction & Action Buttons */}
                            <View style={styles.cardBottomRow}>
                                <View style={styles.nextBillingBox}>
                                    <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#10B981" />
                                    <View>
                                        <Text style={styles.nextBillingLabel}>NEXT BILLING DEDUCTION</Text>
                                        <Text style={[styles.nextBillingValue, { color: colors.textPrimary }]}>
                                            {nextBillingDate}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.cardButtonsGroup}>
                                    <TouchableOpacity
                                        style={styles.manageMembersBtn}
                                        onPress={() => router.push('/(main)/agency/team-management')}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.manageMembersBtnText}>Manage Members</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.cancelRenewalBtn}
                                        onPress={handleCancelRenewal}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.cancelRenewalBtnText}>Cancel Renewal</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>

                        {/* --- PLAN ADD-ONS SECTION --- */}
                        <View style={styles.addonsSectionHeader}>
                            <Text style={[styles.addonsHeading, { color: colors.textPrimary }]}>Plan Add-ons</Text>
                            <Text style={[styles.addonsSubheading, { color: colors.textSecondary }]}>
                                Customize your plan. Active add-ons renew automatically with your base plan.
                            </Text>
                        </View>

                        {/* Add-ons List */}
                        <View style={styles.addonsListContainer}>
                            {combinedAddons.map((addon, index) => (
                                <View
                                    key={addon.slug ? `addon-${addon.slug}` : `addon-${addon.id}-${index}`}
                                    style={[
                                        styles.addonCard,
                                        { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }
                                    ]}
                                >
                                    <View style={styles.addonCardLeft}>
                                        <View style={styles.addonPlusIconBox}>
                                            <MaterialCommunityIcons name="plus" size={20} color="#0F172A" />
                                        </View>
                                        <View style={styles.addonInfoWrap}>
                                            <Text style={[styles.addonTitle, { color: colors.textPrimary }]}>{addon.name}</Text>
                                            <Text style={styles.addonDescription}>{addon.description}</Text>

                                            {addon.isActive && (
                                                <View style={styles.addonActivePill}>
                                                    <Text style={styles.addonActivePillText}>
                                                        Active (Renews {addon.activeRenewalDate})
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>

                                    <View style={styles.addonCardRight}>
                                        <Text style={[styles.addonPriceValue, { color: colors.textPrimary }]}>
                                            {getCurrencySymbol(addon.currency)}{addon.price}
                                            <Text style={styles.addonPricePeriod}>/mo</Text>
                                        </Text>

                                        {addon.isActive ? (
                                            <TouchableOpacity
                                                style={styles.cancelAddonBtn}
                                                onPress={() => handleToggleAddon(addon, 'cancel')}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.cancelAddonBtnText}>Cancel Add-on</Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <TouchableOpacity
                                                style={styles.activateAddonBtn}
                                                onPress={() => handleToggleAddon(addon, 'activate')}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.activateAddonBtnText}>Activate Add-on</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            ))}
                        </View>
                    </>
                ) : (
                    /* --- HISTORY TAB --- */
                    <View style={styles.historyTabWrap}>
                        <View style={styles.historyHeader}>
                            <Text style={[styles.addonsHeading, { color: colors.textPrimary }]}>Payment & Invoice History</Text>
                            <Text style={[styles.addonsSubheading, { color: colors.textSecondary }]}>
                                View and download your recent transactions and statements.
                            </Text>
                        </View>

                        {loadingInvoices ? (
                            <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                                <ActivityIndicator size="small" color={colors.accentTeal} />
                                <Text style={[styles.loadingText, { color: colors.textSecondary, marginTop: 8 }]}>Loading invoice history...</Text>
                            </View>
                        ) : invoicesData && invoicesData.length > 0 ? (
                            <View style={styles.invoicesList}>
                                {invoicesData.map((inv, i) => {
                                    const amountDisplay = formatInvoiceAmount(inv);
                                    const dateTime = formatLedgerDateTime(inv);
                                    const statusUpper = (inv.status || 'PAID').toUpperCase();
                                    const titleDisplay = inv.desc || '1 × TEAM Plan';

                                    return (
                                        <View
                                            key={inv.id ? String(inv.id) : String(i)}
                                            style={[
                                                styles.invoiceCard,
                                                { backgroundColor: colors.cardBackground, borderColor: colors.cardBorder }
                                            ]}
                                        >
                                            <View style={{ flex: 1, paddingRight: 10 }}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                    <Text style={[styles.invoiceIdText, { color: colors.textPrimary }]} numberOfLines={1}>
                                                        {titleDisplay}
                                                    </Text>
                                                    <View style={[styles.paidBadge, statusUpper === 'PAID' && { backgroundColor: '#DCFCE7' }]}>
                                                        <Text style={[styles.paidBadgeText, statusUpper === 'PAID' && { color: '#15803D' }]}>
                                                            {statusUpper}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <Text style={styles.invoiceDateText}>
                                                    {dateTime.date} • {dateTime.time}
                                                </Text>
                                            </View>

                                            <View style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
                                                <Text style={[styles.invoiceAmountText, { color: colors.textPrimary }]}>
                                                    {amountDisplay}
                                                </Text>
                                                <TouchableOpacity
                                                    style={styles.viewReceiptBtn}
                                                    onPress={() => handleDownloadReceipt(inv)}
                                                    disabled={downloadingInvoiceId === String(inv.id)}
                                                    activeOpacity={0.8}
                                                >
                                                    {downloadingInvoiceId === String(inv.id) ? (
                                                        <ActivityIndicator size="small" color="#00a7b5" />
                                                    ) : (
                                                        <>
                                                            <MaterialCommunityIcons name="file-document-outline" size={13} color="#0F172A" />
                                                            <Text style={styles.viewReceiptBtnText}>Receipt</Text>
                                                        </>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        ) : (
                            <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                                <MaterialCommunityIcons name="receipt" size={36} color={colors.textSecondary} style={{ opacity: 0.5, marginBottom: 8 }} />
                                <Text style={[styles.loadingText, { color: colors.textSecondary }]}>No invoices or transactions found.</Text>
                            </View>
                        )}
                    </View>
                )}

                <View style={{ height: 60 }} />
            </ScrollView>

            {/* Official Receipt Preview & Download Modal */}
            <Modal
                visible={selectedReceipt !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedReceipt(null)}
            >
                <Pressable
                    style={styles.receiptModalOverlay}
                    onPress={() => setSelectedReceipt(null)}
                >
                    <Pressable
                        style={[styles.receiptModalCard, { backgroundColor: colors.cardBackground }]}
                        onPress={(e) => e.stopPropagation()}
                    >
                        {selectedReceipt && (() => {
                            const invoiceRef = `INV-${selectedReceipt.id}`;
                            const dateFormatted = formatInvoiceDate(selectedReceipt);
                            const amountFormatted = formatInvoiceAmount(selectedReceipt);
                            const clientName = (profile as any)?.first_name
                                ? `${(profile as any).first_name} ${(profile as any).last_name || ''}`.trim()
                                : (profile as any)?.company?.name || 'Zien Agency Owner';
                            const clientEmail = (profile as any)?.email || 'billing@zien.ai';
                            const planTitle = selectedReceipt.desc || billingData?.plan?.name || 'Agency Team Plan';
                            const paymentMethod = selectedReceipt.method ? `${selectedReceipt.method} (Stripe)` : 'Card (Stripe)';
                            const statusUpper = (selectedReceipt.status || 'PAID').toUpperCase();

                            return (
                                <>
                                    {/* Modal Top Header */}
                                    <View style={styles.receiptModalHeader}>
                                        <View>
                                            <Text style={[styles.receiptModalTitle, { color: colors.textPrimary }]}>
                                                Receipt Preview
                                            </Text>
                                            <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600', marginTop: 2 }}>
                                                Official Statement
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            onPress={() => setSelectedReceipt(null)}
                                            style={[styles.receiptModalCloseCircle, { backgroundColor: colors.surfaceSoft }]}
                                            hitSlop={8}
                                        >
                                            <MaterialCommunityIcons name="close" size={18} color={colors.textPrimary} />
                                        </TouchableOpacity>
                                    </View>

                                    {/* Scrollable Receipt Body */}
                                    <ScrollView
                                        showsVerticalScrollIndicator={false}
                                        contentContainerStyle={{ paddingBottom: 16 }}
                                    >
                                        {/* Paper Receipt Box */}
                                        <View style={[styles.receiptPaperBox, { backgroundColor: colors.surfaceSoft, borderColor: colors.cardBorder }]}>
                                            {/* Zien Brand Banner */}
                                            <View style={styles.receiptBrandRow}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                    <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.accentTeal, alignItems: 'center', justifyContent: 'center' }}>
                                                        <MaterialCommunityIcons name="lightning-bolt" size={18} color="#FFFFFF" />
                                                    </View>
                                                    <View>
                                                        <Text style={{ fontSize: 16, fontWeight: '900', color: colors.textPrimary, letterSpacing: -0.5 }}>
                                                            ZIEN
                                                        </Text>
                                                        <Text style={{ fontSize: 10, color: colors.textMuted, fontWeight: '600' }}>
                                                            Enterprise Intelligence
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View style={styles.receiptPaidPill}>
                                                    <MaterialCommunityIcons name="check-circle" size={12} color="#16A34A" />
                                                    <Text style={styles.receiptPaidPillText}>
                                                        {(selectedReceipt.status || 'PAID').toUpperCase()}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.receiptDashedLine} />

                                            {/* Metadata Row */}
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                                                <View>
                                                    <Text style={styles.receiptMetaLabel}>INVOICE NUMBER</Text>
                                                    <Text style={[styles.receiptMetaValue, { color: colors.textPrimary }]}>
                                                        {invoiceRef}
                                                    </Text>
                                                </View>
                                                <View style={{ alignItems: 'flex-end' }}>
                                                    <Text style={styles.receiptMetaLabel}>PAYMENT DATE</Text>
                                                    <Text style={[styles.receiptMetaValue, { color: colors.textPrimary }]}>
                                                        {dateFormatted}
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Billed To Row */}
                                            <View style={{ marginBottom: 14 }}>
                                                <Text style={styles.receiptMetaLabel}>BILLED TO</Text>
                                                <Text style={[styles.receiptMetaValue, { color: colors.textPrimary }]}>
                                                    {clientName}
                                                </Text>
                                                <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '500', marginTop: 2 }}>
                                                    {clientEmail}
                                                </Text>
                                            </View>

                                            <View style={styles.receiptDashedLine} />

                                            {/* Itemized breakdown */}
                                            <View style={{ gap: 8, marginVertical: 4 }}>
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                    <View style={{ flex: 1, paddingRight: 12 }}>
                                                        <Text style={{ fontSize: 13, fontWeight: '800', color: colors.textPrimary }}>
                                                            {planTitle}
                                                        </Text>
                                                        <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                                                            {selectedReceipt.desc ? 'Processed via Stripe ledger' : 'Monthly agency workspace & platform modules'}
                                                        </Text>
                                                    </View>
                                                    <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textPrimary }}>
                                                        {amountFormatted}
                                                    </Text>
                                                </View>

                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                                                    <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: '500' }}>
                                                        Taxes & Fees (0.00%)
                                                    </Text>
                                                    <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: '600' }}>
                                                        $0.00
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.receiptDashedLine} />

                                            {/* Total Row */}
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                                                <View>
                                                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary }}>
                                                        Total Amount Paid
                                                    </Text>
                                                    <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                                                        Processed via {paymentMethod}
                                                    </Text>
                                                </View>
                                                <Text style={{ fontSize: 22, fontWeight: '900', color: colors.accentTeal }}>
                                                    {amountFormatted}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Security Verification Badge */}
                                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 }}>
                                            <MaterialCommunityIcons name="shield-check" size={15} color="#10B981" />
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>
                                                Verified & secured enterprise payment
                                            </Text>
                                        </View>
                                    </ScrollView>

                                    {/* Bottom Buttons */}
                                    <View style={styles.receiptModalFooter}>
                                        <TouchableOpacity
                                            style={[styles.receiptDownloadBtn, { backgroundColor: colors.accentTeal }]}
                                            onPress={() => handleDownloadReceipt(selectedReceipt)}
                                            disabled={isDownloadingReceipt}
                                            activeOpacity={0.85}
                                        >
                                            {isDownloadingReceipt ? (
                                                <ActivityIndicator size="small" color="#FFFFFF" />
                                            ) : (
                                                <>
                                                    <MaterialCommunityIcons name="download" size={18} color="#FFFFFF" />
                                                    <Text style={styles.receiptDownloadBtnText}>
                                                        Download Receipt
                                                    </Text>
                                                </>
                                            )}
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[styles.receiptCloseBtn, { borderColor: colors.cardBorder }]}
                                            onPress={() => setSelectedReceipt(null)}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={[styles.receiptCloseBtnText, { color: colors.textSecondary }]}>
                                                Close
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </>
                            );
                        })()}
                    </Pressable>
                </Pressable>
            </Modal>
        </DashboardLayout>
    );
}

const getStyles = (colors: any) => StyleSheet.create({
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 12,
    },
    header: {
        marginBottom: 20,
        gap: 14,
    },
    headerTextWrap: {
        gap: 4,
    },
    mainTitle: {
        fontSize: 26,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    mainSubtitle: {
        fontSize: 13,
        fontWeight: '500',
        lineHeight: 18,
    },
    tabToggleContainer: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 3,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tabBtn: {
        paddingVertical: 7,
        paddingHorizontal: 16,
        borderRadius: 9,
    },
    tabBtnActive: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
        elevation: 2,
    },
    tabBtnText: {
        fontSize: 13,
        fontWeight: '700',
    },
    tabBtnTextActive: {
        color: '#0F172A',
    },
    tabBtnTextInactive: {
        color: '#64748B',
    },
    loadingWrapper: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 140,
        gap: 12,
    },
    loadingText: {
        fontSize: 13,
        fontWeight: '700',
    },
    activePlanCard: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 20,
        marginBottom: 28,
        shadowColor: colors.cardShadowColor || '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    planCardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 20,
    },
    planCardLeftInfo: {
        flex: 1,
        gap: 4,
    },
    planTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    planTitleText: {
        fontSize: 20,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    activePillBadge: {
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
    },
    activePillText: {
        color: '#16A34A',
        fontSize: 11,
        fontWeight: '800',
    },
    planSubDesc: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    planCardRightPrice: {
        alignItems: 'flex-end',
    },
    planPriceNumber: {
        fontSize: 22,
        fontWeight: '900',
        letterSpacing: -0.5,
    },
    planPriceInterval: {
        fontSize: 11,
        color: '#64748B',
        fontWeight: '600',
    },
    featuresListWrap: {
        gap: 12,
        marginBottom: 16,
    },
    featureItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    featureText: {
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
    },
    showMoreRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 6,
        marginBottom: 8,
    },
    showMoreText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#0F172A',
    },
    cardDividerLine: {
        height: 1,
        backgroundColor: '#F1F5F9',
        marginVertical: 16,
    },
    cardBottomRow: {
        gap: 14,
    },
    nextBillingBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
    },
    nextBillingLabel: {
        fontSize: 8.5,
        fontWeight: '900',
        color: '#64748B',
        letterSpacing: 0.5,
    },
    nextBillingValue: {
        fontSize: 13,
        fontWeight: '800',
        marginTop: 1,
    },
    cardButtonsGroup: {
        flexDirection: 'row',
        gap: 10,
    },
    manageMembersBtn: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        height: 42,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    manageMembersBtnText: {
        color: '#0F172A',
        fontSize: 12.5,
        fontWeight: '800',
    },
    cancelRenewalBtn: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FECACA',
        height: 42,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelRenewalBtnText: {
        color: '#EF4444',
        fontSize: 12.5,
        fontWeight: '800',
    },
    addonsSectionHeader: {
        marginBottom: 16,
        gap: 4,
    },
    addonsHeading: {
        fontSize: 20,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    addonsSubheading: {
        fontSize: 13,
        fontWeight: '500',
        lineHeight: 18,
    },
    addonsListContainer: {
        gap: 12,
        marginBottom: 20,
    },
    addonCard: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        shadowColor: colors.cardShadowColor || '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.02,
        shadowRadius: 4,
        elevation: 1,
    },
    addonCardLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    addonPlusIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addonInfoWrap: {
        flex: 1,
        gap: 2,
    },
    addonTitle: {
        fontSize: 14.5,
        fontWeight: '800',
    },
    addonDescription: {
        fontSize: 11.5,
        color: '#64748B',
        fontWeight: '500',
    },
    addonActivePill: {
        alignSelf: 'flex-start',
        marginTop: 4,
    },
    addonActivePillText: {
        color: '#16A34A',
        fontSize: 10.5,
        fontWeight: '800',
    },
    addonCardRight: {
        alignItems: 'flex-end',
        gap: 8,
    },
    addonPriceValue: {
        fontSize: 14.5,
        fontWeight: '900',
    },
    addonPricePeriod: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748B',
    },
    activateAddonBtn: {
        backgroundColor: '#14532D',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    activateAddonBtnText: {
        color: '#FFFFFF',
        fontSize: 11.5,
        fontWeight: '800',
    },
    cancelAddonBtn: {
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    cancelAddonBtnText: {
        color: '#EF4444',
        fontSize: 11,
        fontWeight: '800',
    },
    historyTabWrap: {
        gap: 16,
    },
    ledgerCard: {
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
        paddingVertical: 18,
    },
    ledgerHeader: {
        paddingHorizontal: 18,
        marginBottom: 16,
        gap: 4,
    },
    ledgerTitle: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    ledgerSubtitle: {
        fontSize: 12,
        fontWeight: '500',
    },
    ledgerTableHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
    },
    ledgerColHeader: {
        fontSize: 12,
        fontWeight: '700',
    },
    ledgerTableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    ledgerDateText: {
        fontSize: 13,
        fontWeight: '800',
    },
    ledgerTimeText: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
    ledgerDescText: {
        fontSize: 13,
        fontWeight: '600',
        lineHeight: 18,
    },
    ledgerAmountText: {
        fontSize: 14,
        fontWeight: '800',
    },
    ledgerPaidBadge: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 12,
    },
    ledgerPaidBadgeText: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
    historyHeader: {
        gap: 4,
    },
    invoicesList: {
        gap: 12,
    },
    invoiceCard: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    invoiceIdText: {
        fontSize: 14,
        fontWeight: '800',
    },
    invoiceDateText: {
        fontSize: 12,
        color: '#64748B',
        marginTop: 4,
        fontWeight: '500',
    },
    paidBadge: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    paidBadgeText: {
        color: '#16A34A',
        fontSize: 10,
        fontWeight: '800',
    },
    invoiceAmountText: {
        fontSize: 16,
        fontWeight: '900',
    },
    viewReceiptBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 6,
        minWidth: 70,
        minHeight: 28,
    },
    viewReceiptBtnText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#0F172A',
    },
    receiptModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    receiptModalCard: {
        width: '100%',
        maxWidth: 440,
        maxHeight: '90%',
        borderRadius: 24,
        padding: 22,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 10,
    },
    receiptModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    receiptModalTitle: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: -0.3,
    },
    receiptModalCloseCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    receiptPaperBox: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 18,
    },
    receiptBrandRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    receiptPaidPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
    },
    receiptPaidPillText: {
        fontSize: 11,
        fontWeight: '900',
        color: '#16A34A',
    },
    receiptDashedLine: {
        height: 1,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderStyle: 'dashed',
        marginVertical: 12,
    },
    receiptMetaLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: '#94A3B8',
        letterSpacing: 0.5,
        marginBottom: 2,
    },
    receiptMetaValue: {
        fontSize: 13,
        fontWeight: '800',
    },
    receiptModalFooter: {
        flexDirection: 'column',
        gap: 10,
        marginTop: 16,
    },
    receiptDownloadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 48,
        borderRadius: 14,
    },
    receiptDownloadBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    receiptCloseBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        height: 42,
        borderRadius: 12,
        borderWidth: 1,
    },
    receiptCloseBtnText: {
        fontSize: 13,
        fontWeight: '700',
    },
});
