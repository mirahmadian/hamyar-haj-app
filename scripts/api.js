// Connection to the Hamyar-Haj server (Cloudflare Worker + D1)
// On GitHub Pages (and local preview) the API is the Cloudflare Worker; on your own server it is the same address
const API_BASE = (/github\.io$/.test(location.hostname) || location.port === '8080' || location.protocol === 'file:')
    ? 'https://hamyar-haj-api.hamyar-karevan.workers.dev/api'
    : location.origin + '/api';
// Each panel keeps its own login, so the admin panel and the main page do not share one.
// ?viewas=<id> (an admin looking at a staff member's page) uses the admin panel's login.
const PAGE_PARAMS = new URLSearchParams(location.search);
const TOKEN_KEY = (PAGE_PARAMS.get('panel') === 'admin' || PAGE_PARAMS.has('viewas'))
    ? 'hamyarTokenAdmin' : 'hamyarToken';

const api = {
    getToken() {
        try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
    },

    setToken(token) {
        try {
            if (token) localStorage.setItem(TOKEN_KEY, token);
            else localStorage.removeItem(TOKEN_KEY);
        } catch (e) { /* storage unavailable: session lasts until reload */ }
        this.memoryToken = token;
    },

    async request(method, path, data) {
        // Looking at a staff member's page: their data is already here and nothing may be changed
        const viewAs = window.auth && auth.viewAs;
        if (viewAs) {
            if (method !== 'GET') throw new Error('این صفحه فقط برای مشاهده است؛ از اینجا چیزی ثبت یا تغییر نمی‌کند.');
            if (path === '/reports') return { reports: viewAs.reports };
            if (path === '/me') return { user: viewAs.user };
        }
        const token = this.getToken() || this.memoryToken;
        const headers = {};
        if (data !== undefined) headers['Content-Type'] = 'application/json';
        if (token) headers['Authorization'] = 'Bearer ' + token;

        let response;
        try {
            response = await fetch(API_BASE + path, {
                method,
                headers,
                body: data === undefined ? undefined : JSON.stringify(data)
            });
        } catch (e) {
            throw new Error('اتصال به سرور برقرار نشد. اینترنت خود را بررسی کنید.');
        }

        let result = {};
        try { result = await response.json(); } catch (e) { /* empty body */ }

        if (response.status === 401 && path !== '/login') {
            this.setToken(null);
            if (window.auth && auth.currentUser) auth.handleExpired();
        }
        if (!response.ok) throw new Error(result.error || 'خطا در ارتباط با سرور');
        return result;
    },

    login: (username, password) => api.request('POST', '/login', { username, password }),
    register: (data) => api.request('POST', '/register', data),
    me: () => api.request('GET', '/me'),
    logout: () => api.request('POST', '/logout', {}),
    updateProfile: (data) => api.request('PUT', '/me', data),
    listReports: () => api.request('GET', '/reports'),
    reportPage: (params) => api.request('GET', '/reports?' + new URLSearchParams(params)),
    reportSummary: () => api.request('GET', '/reports/summary?tz=' + -new Date().getTimezoneOffset()),
    getReport: (id) => api.request('GET', '/reports/' + encodeURIComponent(id)),
    createReport: (data) => api.request('POST', '/reports', data),
    updateReport: (id, data) => api.request('PATCH', '/reports/' + encodeURIComponent(id), data),
    checkInvite: (code) => api.request('GET', '/invites/' + encodeURIComponent(code)),
    listInvites: () => api.request('GET', '/invites'),
    createInvite: (data) => api.request('POST', '/invites', data),
    revokeInvite: (code) => api.request('DELETE', '/invites/' + encodeURIComponent(code)),
    listCaravans: () => api.request('GET', '/caravans'),
    createCaravan: (data) => api.request('POST', '/caravans', data),
    updateCaravan: (id, data) => api.request('PUT', '/caravans/' + encodeURIComponent(id), data),
    setUserCaravan: (id, data) => api.request('PUT', '/users/' + encodeURIComponent(id) + '/caravan', data),
    importStaff: (rows) => api.request('POST', '/import', { rows }),
    forgotPassword: (username) => api.request('POST', '/password/forgot', { username }),
    changePassword: (data) => api.request('PUT', '/me/password', data),
    baleLink: () => api.request('POST', '/bale/link', {}),
    baleCheck: () => api.request('POST', '/bale/check', {}),
    baleUnlink: () => api.request('DELETE', '/bale/link'),
    listUsers: () => api.request('GET', '/users'),
    setUsername: (id, username) => api.request('PUT', '/users/' + encodeURIComponent(id) + '/username', { username }),
    createUser: (data) => api.request('POST', '/users', data),
    updateUser: (id, data) => api.request('PUT', '/users/' + encodeURIComponent(id), data),
    viewAsUser: (id) => api.request('GET', '/users/' + encodeURIComponent(id) + '/view'),
    deleteUser: (id) => api.request('DELETE', '/users/' + encodeURIComponent(id)),
    setUserStatus: (id, disabled) => api.request('PUT', '/users/' + encodeURIComponent(id) + '/status', { disabled }),
    listRegions: () => api.request('GET', '/regions'),
    createRegion: (data) => api.request('POST', '/regions', data),
    deleteRegion: (id) => api.request('DELETE', '/regions/' + encodeURIComponent(id)),
    getPermissions: () => api.request('GET', '/permissions'),
    saveRolePermissions: (roles) => api.request('PUT', '/permissions', { roles }),
    setUserPermissions: (id, permissions) => api.request('PUT', '/users/' + encodeURIComponent(id) + '/permissions', { permissions }),
    getRoles: () => api.request('GET', '/roles'),
    roleSettings: () => api.request('GET', '/role-settings'),
    createRole: (data) => api.request('POST', '/roles', data),
    updateRole: (key, data) => api.request('PUT', '/roles/' + encodeURIComponent(key), data),
    deleteRole: (key) => api.request('DELETE', '/roles/' + encodeURIComponent(key)),
    saveAutoAssign: (autoAssign) => api.request('PUT', '/role-settings/auto-assign', { autoAssign }),
    backupInfo: () => api.request('GET', '/backup'),
    createBackup: () => api.request('POST', '/backup', {})
};

if (typeof window !== 'undefined') {
    window.api = api;
}
