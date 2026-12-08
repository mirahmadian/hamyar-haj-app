// Authentication Module
const auth = {
    currentUser: null,

    adminPanel: false,

    async init() {
        this.setupEventListeners();
        this.applyAdminPanelFromUrl();
        this.applyInviteFromUrl();

        if (!api.getToken()) return;
        try {
            const { user } = await api.me();
            if (!this.allowedHere(user)) return;
            this.currentUser = user;
            this.showDashboard();
        } catch (e) {
            api.setToken(null);
        }
    },

    // The address .../admin/ (or ?panel=admin) opens the management panel login
    applyAdminPanelFromUrl() {
        this.adminPanel = new URLSearchParams(location.search).get('panel') === 'admin';
        document.body.classList.toggle('admin-mode', this.adminPanel);
        if (!this.adminPanel) return;
        document.getElementById('login-title').textContent = 'ورود به پنل مدیریت';
        document.getElementById('login-badge').classList.remove('hidden');
        document.title = 'پنل مدیریت | ' + APP_NAME;
    },

    // In the management panel only the admin and the coordinator may sign in
    allowedHere(user) {
        return !this.adminPanel || MANAGER_ROLES.includes(user.type);
    },

    setupEventListeners() {
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.login();
            });
        }

        const inviteInput = document.getElementById('reg-invite');
        if (inviteInput) inviteInput.addEventListener('change', () => this.checkInvite());

        const registerForm = document.getElementById('register-form');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.register();
            });
        }

        document.querySelectorAll('[data-auth-switch]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.switchForm(link.dataset.authSwitch);
            });
        });

        // Logout buttons: top bar, menu and profile page
        document.querySelectorAll('[data-logout]').forEach(btn => {
            btn.addEventListener('click', () => this.logout());
        });

        // Show / hide password
        document.querySelectorAll('[data-toggle-password]').forEach(btn => {
            btn.addEventListener('click', () => {
                const input = document.getElementById(btn.dataset.togglePassword);
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.classList.toggle('is-on', show);
                btn.setAttribute('aria-label', show ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور');
            });
        });
    },

    // A link like ...?invite=CODE opens the registration form with the code filled in
    applyInviteFromUrl() {
        const code = new URLSearchParams(location.search).get('invite');
        if (!code) return;
        this.switchForm('register');
        document.getElementById('reg-invite').value = code.toUpperCase();
        this.checkInvite();
    },

    async checkInvite() {
        const info = document.getElementById('reg-invite-info');
        const code = document.getElementById('reg-invite').value.trim();
        info.textContent = '';
        info.className = 'invite-info';
        if (code.length < 6) return;
        try {
            const { invite } = await api.checkInvite(code);
            info.innerHTML = icon('circle-check') + dashboard.escapeHtml(`دعوت برای کاروان «${invite.caravan}» استان ${invite.province} (${GENDER_LABELS[invite.gender] || ''})`);
            info.classList.add('is-valid');
            const nameInput = document.getElementById('reg-name');
            if (invite.name && !nameInput.value) nameInput.value = invite.name;
        } catch (e) {
            info.textContent = e.message;
            info.classList.add('is-invalid');
        }
    },

    switchForm(which) {
        document.getElementById('login-form').classList.toggle('hidden', which !== 'login');
        document.getElementById('register-form').classList.toggle('hidden', which !== 'register');
        const register = which === 'register';
        document.getElementById('auth-heading').textContent = register ? 'ثبت‌نام همکار افتخاری' : 'ورود به سامانه';
        document.getElementById('auth-sub').textContent = register
            ? 'با کد دعوتی که دریافت کرده‌اید حساب بسازید'
            : 'با نام کاربری و رمز عبور خود وارد شوید';
    },

    setBusy(form, busy) {
        const btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = busy;
    },

    async login() {
        const form = document.getElementById('login-form');
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;

        if (!username || !password) {
            this.showToast('لطفاً نام کاربری و رمز عبور را وارد کنید.', 'error');
            return;
        }

        this.setBusy(form, true);
        try {
            const { token, user } = await api.login(username, password);
            if (!this.allowedHere(user)) {
                api.setToken(token);
                try { await api.logout(); } catch (err) { /* ignore */ }
                api.setToken(null);
                throw new Error('پنل مدیریت فقط برای مدیر سامانه و هماهنگ‌کننده است. همکاران افتخاری و مسئولین از صفحه اصلی سامانه وارد شوند.');
            }
            this.startSession(token, user);
            form.reset();
            this.showToast('ورود موفقیت‌آمیز! با موفقیت وارد سامانه شدید.');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            this.setBusy(form, false);
        }
    },

    async register() {
        const form = document.getElementById('register-form');
        const password = document.getElementById('reg-password').value;
        if (password !== document.getElementById('reg-password2').value) {
            this.showToast('تکرار رمز عبور یکسان نیست.', 'error');
            return;
        }

        this.setBusy(form, true);
        try {
            const { token, user } = await api.register({
                inviteCode: document.getElementById('reg-invite').value.trim(),
                name: document.getElementById('reg-name').value.trim(),
                phone: document.getElementById('reg-phone').value.trim(),
                username: document.getElementById('reg-username').value.trim(),
                password
            });
            this.startSession(token, user);
            form.reset();
            this.switchForm('login');
            this.showToast('ثبت‌نام انجام شد و وارد سامانه شدید.');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            this.setBusy(form, false);
        }
    },

    startSession(token, user) {
        api.setToken(token);
        this.currentUser = user;
        this.showDashboard();
    },

    async logout() {
        try { await api.logout(); } catch (e) { /* already logged out on the server */ }
        api.setToken(null);
        this.currentUser = null;
        dashboard.reports = [];
        dashboard.render();
        this.showToast('از سامانه خارج شدید.');
        this.showLogin();
    },

    // Called by api.js when the server rejects the session
    handleExpired() {
        this.currentUser = null;
        dashboard.reports = [];
        dashboard.render();
        reportDetail.close();
        this.showToast('نشست شما منقضی شده است؛ دوباره وارد شوید.', 'error');
        this.showLogin();
    },

    showDashboard() {
        // Hide login, show dashboard
        document.getElementById('login-page').classList.add('hidden');
        document.getElementById('dashboard-page').classList.remove('hidden');

        this.renderUser();

        // Update profile form
        const profileName = document.getElementById('profile-name');
        const profilePhone = document.getElementById('profile-phone');
        const profileEmail = document.getElementById('profile-email');

        if (this.currentUser) {
            if (profileName) {
                profileName.value = this.currentUser.name || '';
            }
            if (profilePhone) {
                profilePhone.value = this.currentUser.phone || '';
            }
            if (profileEmail) {
                profileEmail.value = this.currentUser.email || '';
            }
        }

        honoree.showCaravan();
        if (this.currentUser.type === 'honorary') honoree.loadRegions();

        // Load dashboard data for this role and start on home
        dashboard.load();
        router.navigateTo(dashboard.homeView());
    },

    roleLabel(user) {
        return ROLE_NAMES[user.type] || 'همکار افتخاری';
    },

    // Name, role, avatar and greeting wherever they appear
    renderUser() {
        const user = this.currentUser;
        if (!user) return;
        const name = user.name || user.username || '';
        const initial = name.trim().charAt(0) || '؟';
        document.querySelectorAll('[data-user-name]').forEach(el => { el.textContent = name; });
        document.querySelectorAll('[data-user-role]').forEach(el => { el.textContent = this.roleLabel(user); });
        document.querySelectorAll('[data-user-avatar]').forEach(el => { el.textContent = initial; });
        const username = document.getElementById('profile-username');
        if (username) username.textContent = user.username ? '@' + user.username : '';

        const hour = new Date().getHours();
        const hello = hour < 12 ? 'صبح بخیر' : hour < 17 ? 'روز بخیر' : 'عصر بخیر';
        const firstName = name.trim().split(/\s+/)[0] || '';
        const today = new Date().toLocaleDateString('fa-IR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
        set('topbar-hello', `${hello}، ${name}`);
        set('topbar-date', today);
        set('home-greeting', `سلام ${firstName}، ${hello}`);
        set('home-date', today);
    },

    showLogin() {
        // Show login, hide dashboard
        document.getElementById('login-page').classList.remove('hidden');
        document.getElementById('dashboard-page').classList.add('hidden');
    },

    getCurrentUser() {
        return this.currentUser;
    },

    showToast(message, type = 'success') {
        let region = document.getElementById('toast-region');
        if (!region) {
            region = document.createElement('div');
            region.id = 'toast-region';
            region.className = 'toast-region';
            document.body.appendChild(region);
        }

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.innerHTML = icon(type === 'error' ? 'circle-alert' : type === 'info' ? 'info' : 'circle-check');
        const text = document.createElement('span');
        text.textContent = message;
        toast.appendChild(text);
        region.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('is-leaving');
            setTimeout(() => toast.remove(), 250);
        }, type === 'error' ? 4500 : 3000);
    }
};

// Initialize auth
document.addEventListener('DOMContentLoaded', () => {
    auth.init();
});

// Export auth for use in other modules
if (typeof window !== 'undefined') {
    window.auth = auth;
}
