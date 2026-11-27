import AsyncStorage from '@react-native-async-storage/async-storage';

const CRM_API_BASE_URL = 'https://api.zien.ai/api';
const REQUEST_TIMEOUT_MS = 15000;

export interface CRMOverviewResponse {
    stats: {
        totalContacts?: {
            value: string;
            change: string;
        };
        totalLeads?: {
            value: string;
            change: string;
        };
        pendingFollowUps?: {
            value: string;
            change: string;
        };
        activeDeals?: {
            value: string;
            change: string;
        };
        hotLeads?: {
            value: string;
            change: string;
        };
        avgHeatIndex?: {
            value: string;
            change: string;
        };
    };
    recentLeads: Array<{
        name: string;
        source: string;
        time: string;
        score: number;
    }>;
    sourceAttribution: Array<{
        source: string;
        leads: number;
        conversion?: string;
        roi?: string;
        color?: string;
    }>;
    leadVelocity: number[];
    conversionRoi: {
        totalPipelineValue: number;
        closedWonValue: number;
        totalLeadsCount: number;
        closedWonCount: number;
        estimatedAdCost: number;
        netROI: number;
        funnel: Array<{ level: string; count: string | number }>;
    };
    heatIndex: {
        cold: number;
        warm: number;
        hot: number;
        scoringRules: Array<{ event: string; weight: string }>;
    };
    activityLog: Array<any>;
}

export interface CRMMetaResponse {
    groups: Array<{
        id: number;
        user_id: number;
        name: string;
        created_at: string;
        updated_at: string;
    }>;
    tags: Array<{
        id: number;
        user_id: number;
        name: string;
        tag_color: string;
        created_at: string;
        updated_at: string;
    }>;
}

export interface AddCRMContactPayload {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    country_code: string;
    group_id: number;
    tag_id: number;
    auto_merge?: boolean;
}

export interface CRMContact {
    id: string;
    user_id: number;
    first_name: string;
    last_name: string;
    email: string;
    country_code: string;
    phone: string | null;
    group_id: number;
    tag_id: number;
    status: number;
    notes: any[];
    events: any[];
    source: string | null;
    attribution: string | null;
    heat_index: number;
    heat_factors: any;
    activity_timeline: any;
    pipeline_stage: any;
    budget: any;
    timeline: any;
    pre_approved: any;
    created_at: string;
    updated_at: string;
    group: {
        id: number;
        name: string;
    };
    tag: {
        id: number;
        name: string;
        tag_color: string;
    };
    latest_note: any;
}

export interface CRMLead {
    id: string;
    user_id: number;
    first_name: string;
    last_name: string;
    email: string;
    country_code: string;
    phone: string;
    source: string;
    status: number;
    score: number;
    group_id: number;
    tag_id: number;
    lead_date_label: string;
    created_at: string;
    updated_at: string;
    utm_source?: string | null;
    utm_medium?: string | null;
    utm_campaign?: string | null;
    utm_term?: string | null;
    utm_content?: string | null;
    events?: Array<any>;
    group: {
        id: number;
        name: string;
    };
    tag: {
        id: number;
        name: string;
        tag_color: string;
    };
}

export interface CRMFollowUp {
    id: string;
    user_id: number;
    contact_id: string | null;
    subject: string;
    due_at: string;
    status: number;
    completed_at: string | null;
    group_id: number;
    tag_id: number;
    priority: string;
    created_at: string;
    updated_at: string;
    contact: any | null;
    group: {
        id: number;
        name: string;
    } | null;
    tag: {
        id: number;
        name: string;
        tag_color: string;
    } | null;
}
export interface CRMStage {
    id: string;
    name: string;
    sort_order: number;
    pipeline_id: string;
}

export interface CRMPipeline {
    id: string;
    name: string;
    sort_order: number;
    created_at: string;
    updated_at: string;
    stages: CRMStage[];
}

export interface AddCRMDealPayload {
    contact_id: string;
    pipeline_id: string;
    stage_id: string;
    related_property: string;
    deal_value: number;
}

export interface CRMDeal {
    id: string;
    user_id: number;
    contact_id: string | null;
    pipeline_id: string;
    stage_id: string;
    related_property: string;
    deal_value: string | number;
    last_activity_at: string;
    created_at: string;
    updated_at: string;
    contact: {
        id: string;
        first_name: string;
        last_name: string | null;
        email: string;
    } | null;
    stage: CRMStage;
    pipeline: {
        id: string;
        name: string;
        sort_order: number;
    };
}

export interface CRMCampaign {
    id: string;
    user_id: number;
    template_id: string;
    name: string;
    channel: string;
    target_segment: string;
    sending_account: string;
    schedule_type: number;
    scheduled_at: string | null;
    sent_at: string | null;
    status: number;
    open_rate: string;
    click_rate: string;
    reply_rate: string;
    conversion_rate: string;
    ai_prompt: string | null;
    created_at: string;
    updated_at: string;
    template: {
        id: string;
        name: string;
        template_type: string;
    };
    ab_testing?: number | boolean;
    version_a?: string | null;
    version_b?: string | null;
}

export interface AddCRMFollowUpPayload {
    subject: string;
    contact_id: string | null;
    due_at: string;
    group_id: number | null;
    tag_id: number | null;
    priority: string;
    status: number;
}

export interface CRMAutomation {
    id: string;
    user_id: number;
    name: string;
    trigger: string;
    action: string;
    status: number;
    category: string;
    target: string;
    target_id: string | null;
    template_id: string | null;
    execution: string;
    reasoning?: string;
    icon: string;
    created_at: string;
    updated_at: string;
}





export const getCRMAuthHeaders = (token?: string): Record<string, string> => {
    let cleanToken = token || '';
    if (cleanToken.startsWith('Bearer ')) {
        cleanToken = cleanToken.slice(7).trim();
    }
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
    };
    if (cleanToken) {
        headers['Authorization'] = `Bearer ${cleanToken}`;
        headers['Cookie'] = `website_access_token=${cleanToken}; access_token=${cleanToken}; token=${cleanToken}; auth_token=${cleanToken}`;
    }
    return headers;
};

export const getCRMOverview = async (accessToken?: string): Promise<CRMOverviewResponse> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const targetUrl = `${CRM_API_BASE_URL}/solo/crm/dashboard/overview`;
    const headers = getCRMAuthHeaders(token);

    console.log('====================================');
    console.log('📡 [CRM Overview API] Request URL:', targetUrl);
    console.log('📡 [CRM Overview API] Method: GET');
    console.log('📡 [CRM Overview API] Token Present?:', !!token, token ? `(Length: ${token.length})` : '(EMPTY TOKEN)');
    console.log('📡 [CRM Overview API] Headers:', headers);
    console.log('====================================');

    try {
        const response = await fetch(targetUrl, {
            method: 'GET',
            signal: controller.signal,
            headers,
        });

        const data = await response.json().catch(() => ({}));

        console.log('====================================');
        console.log('📥 [CRM Overview API] Response Status:', response.status, response.statusText);
        console.log('📥 [CRM Overview API] Response Body:', JSON.stringify(data, null, 2));
        console.log('====================================');

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status} ${response.statusText}`);
        }

        return data;
    } catch (error: unknown) {
        console.log('❌ [CRM Overview API] Error:', error);
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out. Please check your connection and try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};


export const DEFAULT_CRM_GROUPS = [
    { id: 114, name: 'Open House' },
    { id: 112, name: 'Digital Cards' },
    { id: 90, name: 'Past Client' },
    { id: 89, name: 'Seller' },
    { id: 88, name: 'Investor' },
    { id: 87, name: 'Buyer' },
    { id: 86, name: 'zien' },
];

export const getCRMGroups = async (accessToken?: string): Promise<{ id: number; name: string }[]> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/groups`, {
            method: 'GET',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/groups`, {
                    method: 'GET',
                    headers: getCRMAuthHeaders(token),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        const data = await response.json().catch(() => ([]));
        if (Array.isArray(data) && data.length > 0) {
            return data;
        }
        if (Array.isArray(data.groups) && data.groups.length > 0) {
            return data.groups;
        }
        if (Array.isArray(data.data) && data.data.length > 0) {
            return data.data;
        }
        return DEFAULT_CRM_GROUPS;
    } catch {
        return DEFAULT_CRM_GROUPS;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const DEFAULT_CRM_TAGS = [
    { id: 117, name: 'WARM', tag_color: '#F37021' },
    { id: 116, name: 'HOT', tag_color: '#ef4444' },
    { id: 115, name: 'Warm Lead', tag_color: '#f59e0b' },
    { id: 72, name: 'VIP', tag_color: '#00A7B5' },
    { id: 71, name: 'Hot Lead', tag_color: '#F37021' },
    { id: 70, name: 'Lead', tag_color: '#64748B' },
    { id: 69, name: 'Urgent', tag_color: '#00A7B5' },
    { id: 68, name: 'High Priority', tag_color: '#F37021' },
    { id: 67, name: 'Website', tag_color: '#64748B' },
    { id: 66, name: 'new', tag_color: '#6366F1' },
];

export const getCRMTags = async (accessToken?: string): Promise<{ id: number; name: string; tag_color: string }[]> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/tags`, {
            method: 'GET',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/tags`, {
                    method: 'GET',
                    headers: getCRMAuthHeaders(token),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        const data = await response.json().catch(() => ([]));
        if (Array.isArray(data) && data.length > 0) {
            return data;
        }
        if (Array.isArray(data.tags) && data.tags.length > 0) {
            return data.tags;
        }
        if (Array.isArray(data.data) && data.data.length > 0) {
            return data.data;
        }
        return DEFAULT_CRM_TAGS;
    } catch {
        return DEFAULT_CRM_TAGS;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMMeta = async (accessToken?: string): Promise<CRMMetaResponse> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        const [metaRes, groupsData, tagsData] = await Promise.allSettled([
            fetch(`${CRM_API_BASE_URL}/solo/crm/meta`, {
                method: 'GET',
                signal: controller.signal,
                headers,
            }).then(async r => {
                if (!r.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
                    try {
                        const fb = await fetch(`https://api.zien.ai/api/solo/crm/meta`, { headers });
                        if (fb.ok) return await fb.json();
                    } catch {}
                }
                return await r.json().catch(() => ({}));
            }),
            getCRMGroups(token),
            getCRMTags(token),
        ]);

        const meta = metaRes.status === 'fulfilled' ? metaRes.value : {};
        const groups = groupsData.status === 'fulfilled' && groupsData.value?.length ? groupsData.value : (meta.groups || []);
        const tags = tagsData.status === 'fulfilled' && tagsData.value?.length ? tagsData.value : (meta.tags || []);

        return {
            ...meta,
            groups,
            tags,
        };
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMGroup = async (accessToken: string, groupId: number): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/groups/${groupId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMTag = async (accessToken: string, tagId: number): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/tags/${tagId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMGroup = async (accessToken: string, name: string): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/groups`, {
            method: 'POST',
            signal: controller.signal,
            headers,
            body: JSON.stringify({ name }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/groups`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name }),
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMTag = async (accessToken: string, name: string, color: string): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/tags`, {
            method: 'POST',
            signal: controller.signal,
            headers,
            body: JSON.stringify({ name, tag_color: color }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/tags`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ name, tag_color: color }),
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};



export const addCRMContact = async (accessToken?: string, payload?: AddCRMContactPayload): Promise<CRMContact> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const bodyData = {
            first_name: payload?.first_name || '',
            last_name: payload?.last_name || '',
            email: payload?.email || '',
            phone: payload?.phone || '',
            country_code: payload?.country_code || '+1',
            group_id: payload?.group_id,
            tag_id: payload?.tag_id,
            auto_merge: payload?.auto_merge !== undefined ? payload.auto_merge : false,
        };

        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts`, {
            method: 'POST',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify(bodyData),
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts`, {
                    method: 'POST',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify(bodyData),
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export interface CRMContactFilters {
    q?: string;
    group_id?: number;
    tag_id?: number;
    status?: number;
}

export const getCRMContacts = async (accessToken?: string, filters?: CRMContactFilters): Promise<CRMContact[]> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (!token) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const queryParts = [];
        if (filters?.q) queryParts.push(`q=${encodeURIComponent(filters.q)}`);
        if (filters?.group_id !== undefined) queryParts.push(`group_id=${filters.group_id}`);
        if (filters?.tag_id !== undefined) queryParts.push(`tag_id=${filters.tag_id}`);
        if (filters?.status !== undefined) queryParts.push(`status=${filters.status}`);

        const url = queryParts.length > 0
            ? `${CRM_API_BASE_URL}/solo/crm/contacts?${queryParts.join('&')}`
            : `${CRM_API_BASE_URL}/solo/crm/contacts`;

        let response = await fetch(url, {
            method: 'GET',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackUrl = queryParts.length > 0
                    ? `https://api.zien.ai/api/solo/crm/contacts?${queryParts.join('&')}`
                    : `https://api.zien.ai/api/solo/crm/contacts`;
                const fallbackRes = await fetch(fallbackUrl, {
                    method: 'GET',
                    headers: getCRMAuthHeaders(token),
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.contacts || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMContact = async (accessToken?: string, contactId?: string): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'DELETE',
                    headers: getCRMAuthHeaders(token),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMContactStatus = async (accessToken?: string, contactId?: string, status?: number): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify({ status }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'PATCH',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify({ status }),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMContact = async (accessToken?: string, contactId?: string, payload?: any): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const bodyData = {
            ...payload,
            auto_merge: payload?.auto_merge !== undefined ? payload.auto_merge : false,
        };

        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify(bodyData),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'PATCH',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify(bodyData),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMContactDetail = async (accessToken?: string, contactId?: string): Promise<CRMContact> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'GET',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'GET',
                    headers: getCRMAuthHeaders(token),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};
export const appendCRMNote = async (accessToken?: string, contactId?: string, content?: string): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify({ append_note: { content } }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'PATCH',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify({ append_note: { content } }),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } finally {
        clearTimeout(timeoutId);
    }
};

export const appendCRMEvent = async (accessToken?: string, contactId?: string, title?: string, date?: string): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/${contactId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify({ append_event: { title, date } }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/${contactId}`, {
                    method: 'PATCH',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify({ append_event: { title, date } }),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMLeads = async (
    accessToken?: string,
    status: number | string = 1
): Promise<CRMLead[]> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (!token) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const headers = getCRMAuthHeaders(token);
        const queryParam = status !== undefined && status !== null ? `?status=${status}` : '?status=1';
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads${queryParam}`, {
            method: 'GET',
            signal: controller.signal,
            headers,
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/leads${queryParam}`, {
                    method: 'GET',
                    headers,
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.leads || []);
    } catch (error: unknown) {
        console.error('Error fetching CRM leads:', error);
        return [];
    } finally {
        clearTimeout(timeoutId);
    }
};

export interface VerifyIdentityResponse {
    status?: string;
    score?: number;
    carrier?: string;
    lineType?: string;
    nameMatch?: string;
    message?: string;
}

export interface SafetyLogItem {
    id: string;
    clientName: string;
    duration: string;
    date: string;
    status: string;
    action: string;
    agentName: string;
    severity: string;
}

export interface SafetyContactItem {
    id: string;
    name: string;
    email: string;
    phone: string;
    relationship: string;
}

export const getSafetyLogs = async (accessToken: string): Promise<SafetyLogItem[]> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/logs`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.logs || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getSafetyContacts = async (accessToken: string): Promise<SafetyContactItem[]> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/contacts`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.contacts || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const createSafetyContact = async (
    accessToken: string,
    payload: { name: string; email?: string; phone: string; relationship: string } | { contacts: SafetyContactItem[] }
): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/contacts`, {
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
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateSafetyContacts = async (
    accessToken: string,
    contacts: SafetyContactItem[]
): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/contacts`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ contacts }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteSafetyContact = async (accessToken: string, contactId: string): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/contacts/${contactId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const triggerSafetyAlert = async (
    accessToken: string,
    clientName: string = 'Unknown Client'
): Promise<{
    success: boolean;
    logId: string;
    dispatched?: string[];
    simulated?: string[];
}> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/safety/trigger-alert`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ clientName }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const verifyCRMLeadIdentity = async (accessToken: string, leadId: string): Promise<VerifyIdentityResponse> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/${leadId}/verify-identity`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMLeadDetail = async (accessToken?: string, leadId?: string): Promise<CRMLead & any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/${leadId}`, {
            method: 'GET',
            signal: controller.signal,
            headers,
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/leads/${leadId}`, {
                    method: 'GET',
                    headers,
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMLead = async (accessToken: string, leadId: string): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/${leadId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers,
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/leads/${leadId}`, {
                    method: 'DELETE',
                    headers,
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};


export const addCRMLead = async (accessToken: string, payload: any): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads`, {
            method: 'POST',
            signal: controller.signal,
            headers,
            body: JSON.stringify(payload),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/leads`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(payload),
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMLead = async (accessToken: string, leadId: string, payload: any): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/${leadId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers,
            body: JSON.stringify(payload),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/leads/${leadId}`, {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify(payload),
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const convertCRMLead = async (accessToken: string, leadId: string): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(token);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/${leadId}/convert`, {
            method: 'POST',
            signal: controller.signal,
            headers,
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fb = await fetch(`https://api.zien.ai/api/solo/crm/leads/${leadId}/convert`, {
                    method: 'POST',
                    headers,
                });
                if (fb.ok) response = fb;
            } catch {}
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMGroup = async (accessToken: string, groupId: number, name: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/groups/${groupId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ name }),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMTag = async (accessToken: string, tagId: number, name: string, color: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/tags/${tagId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ name, tag_color: color }),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};
export const getCRMFollowUps = async (accessToken: string, tab?: string): Promise<CRMFollowUp[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const url = tab
            ? `${CRM_API_BASE_URL}/solo/crm/follow-ups?tab=${tab}`
            : `${CRM_API_BASE_URL}/solo/crm/follow-ups`;
        let response = await fetch(url, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackUrl = tab
                    ? `https://api.zien.ai/api/solo/crm/follow-ups?tab=${tab}`
                    : `https://api.zien.ai/api/solo/crm/follow-ups`;
                const fallbackRes = await fetch(fallbackUrl, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.followUps || data?.tasks || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const createCRMFollowUp = async (accessToken: string, payload: AddCRMFollowUpPayload): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/follow-ups`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMFollowUp = async (accessToken: string, followUpId: string, payload: Partial<AddCRMFollowUpPayload>): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/follow-ups/${followUpId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const markCRMFollowUpDone = async (accessToken: string, followUpId: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/follow-ups/${followUpId}/done`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const rescheduleCRMFollowUp = async (accessToken: string, followUpId: string, dueAt: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/follow-ups/${followUpId}/reschedule`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ due_at: dueAt }),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMFollowUp = async (accessToken: string, followUpId: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/follow-ups/${followUpId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMPipelines = async (accessToken: string): Promise<CRMPipeline[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/pipelines`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/pipelines`, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.pipelines || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMDeals = async (accessToken: string, pipelineId: string): Promise<CRMDeal[]> => {
    if (!accessToken || !pipelineId) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deals?pipeline_id=${pipelineId}`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/deals?pipeline_id=${pipelineId}`, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.deals || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMPipelineStage = async (accessToken: string, pipelineId: string, name: string): Promise<CRMStage> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/pipelines/${pipelineId}/stages`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ name }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMDeal = async (accessToken: string, payload: AddCRMDealPayload): Promise<CRMDeal> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deals`, {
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
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMPipelineStage = async (accessToken: string, stageId: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/pipeline-stages/${stageId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMPipelineStage = async (accessToken: string, stageId: string, name: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/pipeline-stages/${stageId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ name }),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } finally {
        clearTimeout(timeoutId);
    }
};
export const updateCRMDealStage = async (accessToken: string, dealId: string, stageId: string): Promise<CRMDeal> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deals/${dealId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ stage_id: stageId }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMDeal = async (accessToken: string, dealId: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deals/${dealId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMCampaigns = async (accessToken: string): Promise<CRMCampaign[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const CAMPAIGN_API_URL = `${CRM_API_BASE_URL}/solo/crm/campaigns`;
        let response = await fetch(CAMPAIGN_API_URL, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/campaigns`, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.campaigns || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const patchCRMCampaignStatus = async (accessToken: string, campaignId: string, status: number): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const CAMPAIGN_API_URL = `${CRM_API_BASE_URL}/solo/crm/campaigns/${campaignId}`;
        const response = await fetch(CAMPAIGN_API_URL, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ status }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMCampaign = async (accessToken: string, campaignId: string): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const CAMPAIGN_API_URL = `${CRM_API_BASE_URL}/solo/crm/campaigns/${campaignId}`;
        const response = await fetch(CAMPAIGN_API_URL, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export interface CRMCampaignROIStreamItem {
    name: string;
    action: string;
    channel: string;
    time: string;
    score: string;
}

export interface CRMCampaignROI {
    id: string;
    name: string;
    target_segment: string;
    delivered: string;
    open_rate: string;
    click_rate: string;
    reply_rate: string;
    conversion_rate: string;
    click_through_rate: string;
    reply_velocity: string;
    unsubscribe_rate: string;
    delivery_success_rate: string;
    audience_contacts_count: number;
    audience_leads_count: number;
    has_ab_test: boolean;
    ai_insights: string;
    attributed_revenue: number;
    pipeline_value: number;
    average_deal_value: number;
    properties_influenced: any[];
    stream: CRMCampaignROIStreamItem[];
}

export const getCRMCampaignROI = async (accessToken: string, campaignId: string): Promise<CRMCampaignROI> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const CAMPAIGN_ROI_API_URL = `${CRM_API_BASE_URL}/solo/crm/campaigns/${campaignId}/roi`;
        const response = await fetch(CAMPAIGN_ROI_API_URL, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export interface CRMTemplate {
    id: string;
    user_id: number;
    name: string;
    template_type: 'email' | 'sms' | 'whatsapp';
    subject?: string | null;
    content_json: {
        components: any[];
        emailHeader?: {
            company: string;
            greeting: string;
        };
    };
    tokens_json: any | null;
    status: number;
    created_at: string;
    updated_at: string;
}

export const getCRMTemplates = async (accessToken: string): Promise<CRMTemplate[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const TEMPLATE_API_URL = `${CRM_API_BASE_URL}/solo/crm/templates?status=all`;
        let response = await fetch(TEMPLATE_API_URL, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/templates?status=all`, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.templates || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const renderCRMTemplate = async (accessToken: string, contentJson: any): Promise<string> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/templates/render`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ content_json: contentJson }),
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `Server error: ${response.status}`);
        }

        return await response.text();
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMTemplate = async (accessToken: string, templateData: any): Promise<CRMTemplate> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/templates`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(templateData),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const createCRMCampaign = async (accessToken: string, campaignData: any) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/campaigns`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(campaignData),
            signal: controller.signal,
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || 'Failed to create campaign');
        }

        return await response.json();
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};
export const updateCRMCampaign = async (accessToken: string, campaignId: string, campaignData: any) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/campaigns/${campaignId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(campaignData),
            signal: controller.signal,
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || 'Failed to update campaign');
        }

        return await response.json();
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const patchCRMTemplateStatus = async (accessToken: string, templateId: string, status: number): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/templates/${templateId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ status }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMTemplate = async (accessToken: string, templateId: string): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/templates/${templateId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
    } finally {
        clearTimeout(timeoutId);
    }
};

export const duplicateCRMTemplate = async (accessToken: string, templateId: string): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/templates/${templateId}/duplicate`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMAutomations = async (accessToken: string): Promise<CRMAutomation[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/automations`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        // Fallback to staging-api if primary staging proxy returns error
        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/automations`, {
                    method: 'GET',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`,
                    },
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return Array.isArray(data) ? data : (data?.data || data?.automations || []);
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const deleteCRMAutomation = async (accessToken: string, automationId: string): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/automations/${automationId}`, {
            method: 'DELETE',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMAutomationStatus = async (accessToken: string, automationId: string, status: number): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/automations/${automationId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ status }),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMAutomation = async (accessToken: string, automationId: string, payload: any): Promise<void> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/automations/${automationId}`, {
            method: 'PATCH',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const addCRMAutomation = async (accessToken: string, payload: any): Promise<CRMAutomation> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/automations`, {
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
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const analyzeContactsFile = async (
    accessToken: string,
    prompt: string,
    systemInstruction: string,
    file: { mimeType: string; data: string }
): Promise<{ result: string }> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
        const response = await fetch('https://api.zien.ai/api/shared/ai/generate-text', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
                prompt,
                systemInstruction,
                complexity: 'complex',
                file,
            }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const errorMsg = data.error || data.message || (response.status === 402 ? 'Insufficient AI Credits.' : `Server error: ${response.status}`);
            throw new Error(errorMsg);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('AI Analysis timed out. Please try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const extractContactsWithAI = async (
    accessToken: string,
    prompt: string,
    systemInstruction: string
): Promise<{ result: string } | any[]> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
        const response = await fetch('https://api.zien.ai/api/shared/ai/extract-data', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
                prompt,
                systemInstruction,
                complexity: 'complex',
            }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const errorMsg = data.error || data.message || (response.status === 402 ? 'Insufficient AI Credits.' : `Server error: ${response.status}`);
            throw new Error(errorMsg);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('AI extraction timed out. Please try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const importCRMContacts = async (
    accessToken?: string,
    contacts: any[] = []
): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/contacts/import`, {
            method: 'POST',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify({ contacts }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/contacts/import`, {
                    method: 'POST',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify({ contacts }),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Import timed out. Please try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const importCRMLeads = async (
    accessToken?: string,
    leads: any[] = []
): Promise<void> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/leads/import`, {
            method: 'POST',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify({ leads }),
        });

        if (!response.ok && CRM_API_BASE_URL.includes('staging.zien.ai')) {
            try {
                const fallbackRes = await fetch(`https://api.zien.ai/api/solo/crm/leads/import`, {
                    method: 'POST',
                    headers: getCRMAuthHeaders(token),
                    body: JSON.stringify({ leads }),
                });
                if (fallbackRes.ok) response = fallbackRes;
            } catch {}
        }

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || `Server error: ${response.status}`);
        }
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Import timed out. Please try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};


export interface CRMSettingsPayload {
    lead_distribution: string;
    auto_merge: boolean;
    inactivity_threshold: string;
    safety_limit: string;
    target_segment: string;
    reengagement_channel: string;
    protocol_identity: string;
    recovery_script: string;
    ghost_protocol: boolean;
    anniversaries: Array<{ event: string; icon: string; key: string }>;
    anniversary_settings: Record<string, boolean>;
}

export const updateCRMSettings = async (accessToken: string, payload: CRMSettingsPayload): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/settings`, {
            method: 'POST',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
            body: JSON.stringify(payload),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const getCRMSettings = async (accessToken: string): Promise<any> => {
    let token = accessToken || (await AsyncStorage.getItem('access_token')) || '';
    if (token.startsWith('Bearer ')) {
        token = token.slice(7).trim();
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${CRM_API_BASE_URL}/solo/crm/settings`, {
            method: 'GET',
            signal: controller.signal,
            headers: getCRMAuthHeaders(token),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        return data?.settings || data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const generateCRMAutomationWithAI = async (
    accessToken: string,
    prompt: string,
    systemInstruction: string
): Promise<{ result: string }> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
        const response = await fetch('https://api.zien.ai/api/shared/ai/extract-data', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
                prompt,
                systemInstruction,
                complexity: 'complex',
            }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const errorMsg = data.error || data.message || (response.status === 402 ? 'Insufficient AI Credits.' : `Server error: ${response.status}`);
            throw new Error(errorMsg);
        }

        return data;
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('AI generation timed out. Please try again.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export interface CRMDealTrigger {
    stage_name: string;
    type: string;
    active: boolean;
}

export const getCRMDealTriggers = async (accessToken: string): Promise<CRMDealTrigger[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(accessToken);
        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deal-triggers`, {
            method: 'GET',
            signal: controller.signal,
            headers,
        });

        if (!response.ok) {
            try {
                const fallbackRes = await fetch(`https://zien.ai/api/solo/crm/deal-triggers`, {
                    method: 'GET',
                    headers,
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ([]));
        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        const list = Array.isArray(data) ? data : (data?.triggers || data?.data || []);
        return list.map((item: any) => ({
            stage_name: String(item.stage_name || item.name || ''),
            type: String(item.type || item.action || 'Schedule Follow-up Call'),
            active: Boolean(item.active === true || item.active === 1 || item.active === 'true'),
        }));
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};

export const updateCRMDealTriggers = async (accessToken: string, triggers: CRMDealTrigger[]): Promise<CRMDealTrigger[]> => {
    if (!accessToken) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const headers = getCRMAuthHeaders(accessToken);
        const payload = {
            triggers: triggers.map(t => ({
                stage_name: t.stage_name,
                type: t.type || 'Schedule Follow-up Call',
                active: Boolean(t.active),
            }))
        };

        let response = await fetch(`${CRM_API_BASE_URL}/solo/crm/deal-triggers`, {
            method: 'PUT',
            signal: controller.signal,
            headers,
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            try {
                const fallbackRes = await fetch(`https://zien.ai/api/solo/crm/deal-triggers`, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify(payload),
                });
                if (fallbackRes.ok) {
                    response = fallbackRes;
                }
            } catch {}
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data.message || `Server error: ${response.status}`);
        }

        const list = Array.isArray(data) ? data : (data?.triggers || data?.data || triggers);
        return list.map((item: any) => ({
            stage_name: String(item.stage_name || item.name || ''),
            type: String(item.type || item.action || 'Schedule Follow-up Call'),
            active: Boolean(item.active === true || item.active === 1 || item.active === 'true'),
        }));
    } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') {
            throw new Error('Request timed out.');
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};



