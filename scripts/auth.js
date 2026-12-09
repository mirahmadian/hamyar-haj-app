// Authentication Module
const auth = {
    currentUser: null,

    adminPanel: false,

    async init() {
        this.setupEventListeners();
        this.applyAdminPanelFromUrl();
        this.applyInviteFromUrl();
        await loadRoles();

        const viewAsId = new URLSearchParams(location.search).get('viewas');
        if (viewAsId) return this.startViewAs(viewAsId);

        if (!api.getToken()) return;
        try {
            const { user } = await api.me();
            if (!this.allowedHere(user)) return;
            this.currentUser = user;
            if (user.mustChangePassword) this.showForcedChange();
            else this.showDashboard();
        } catch (e) {
            api.setToken(null);
        }
    },

    // An admin sees a staff member's page exactly as they do, read-only (from the users page, in a new tab)
    async startViewAs(userId) {
        const back = `${location.origin}${location.pathname}?panel=admin`;
        if (!api.getToken()) {
            location.replace(back);
            return;
        }
        try {
            const { user, reports } = await api.viewAsUser(userId);
            this.viewAs = { user, reports };
        } catch (e) {
            document.getElementById('login-page').classList.add('hidden');
            this.showToast(e.message, 'error');
            setTimeout(() => location.replace(back), 2500);
            return;
        }
        this.currentUser = this.viewAs.user;
        document.body.classList.add('view-as');
        document.title = `مشاهده به‌جای ${this.currentUser.name} | ${APP_NAME}`;
        const bar = document.createElement('div');
        bar.className = 'view-as-bar';
        bar.setAttribute('role', 'status');
        bar.innerHTML = `${icon('eye')}<span>در حال مشاهده سامانه به‌جای <strong></strong>؛ فقط مشاهده است و از اینجا چیزی ثبت یا تغییر نمی‌کند.</span>
            <button type="button" class="btn btn-small">${icon('arrow-right')}بازگشت به پنل مدیریت</button>`;
        bar.querySelector('strong').textContent = this.currentUser.name;
        bar.querySelector('button').addEventListener('click', () => this.endViewAs());
        document.body.prepend(bar);
        this.showDashboard();
    },

    endViewAs() {
        window.close();
        // A tab the script did not open cannot close itself
        setTimeout(() => location.replace(`${location.origin}${location.pathname}?panel=admin`), 150);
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

    // In the management panel only accounts with at least one management permission may sign in
    allowedHere(user) {
        return !this.adminPanel || user.superadmin || (user.permissions || []).length > 0;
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

        document.getElementById('forgot-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.forgotPassword();
        });
        document.getElementById('change-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.finishForcedChange();
        });
        document.getElementById('password-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.changePassword();
        });
        document.querySelector('.bale-card').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            if (btn.dataset.action === 'bale-code') this.baleCode(btn);
            if (btn.dataset.action === 'bale-check') this.baleCheck(btn);
            if (btn.dataset.action === 'bale-unlink') this.baleUnlink(btn);
        });

        document.querySelectorAll('[data-auth-switch]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.switchForm(link.dataset.authSwitch);
            });
        });

        // Logout buttons: top bar, menu and profile page
        document.querySelectorAll('[data-logout]').forEach(btn => {
            btn.addEventListener('click', (e) => { e.preventDefault(); this.logout(); });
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
        const texts = {
            login: [this.adminPanel ? 'ورود به پنل مدیریت' : 'ورود به سامانه', 'با کد ملی و رمز عبور خود وارد شوید'],
            register: ['ثبت‌نام همکار افتخاری', 'با کد دعوتی که دریافت کرده‌اید حساب بسازید'],
            forgot: ['فراموشی رمز عبور', 'رمز موقت از طریق بات بله فرستاده می‌شود'],
            change: ['انتخاب رمز عبور تازه', 'پیش از ورود، رمز موقت را با رمز دلخواه خود عوض کنید']
        };
        ['login', 'register', 'forgot', 'change'].forEach(f => {
            document.getElementById(f + '-form').classList.toggle('hidden', f !== which);
        });
        document.getElementById('auth-heading').textContent = texts[which][0];
        document.getElementById('auth-sub').textContent = texts[which][1];
        if (which === 'forgot') {
            const typed = document.getElementById('username').value.trim();
            const input = document.getElementById('forgot-username');
            if (typed && !input.value) input.value = typed;
            document.getElementById('forgot-result').classList.add('hidden');
        }
    },

    // ---------- Forgotten and changed passwords ----------

    async forgotPassword() {
        const form = document.getElementById('forgot-form');
        const username = document.getElementById('forgot-username').value.trim();
        if (!username) { this.showToast('کد ملی را وارد کنید.', 'error'); return; }

        this.setBusy(form, true);
        try {
            const { message } = await api.forgotPassword(username);
            const box = document.getElementById('forgot-result');
            box.textContent = message;
            box.classList.remove('hidden');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            this.setBusy(form, false);
        }
    },

    // Signed in with a temporary password: a new one before anything else
    showForcedChange() {
        document.getElementById('login-page').classList.remove('hidden');
        document.getElementById('dashboard-page').classList.add('hidden');
        this.switchForm('change');
        document.getElementById('change-password').focus();
    },

    async finishForcedChange() {
        const form = document.getElementById('change-form');
        const password = document.getElementById('change-password').value;
        if (password.length < 6) { this.showToast('رمز عبور باید حداقل ۶ نویسه باشد.', 'error'); return; }
        if (password !== document.getElementById('change-password2').value) {
            this.showToast('تکرار رمز عبور یکسان نیست.', 'error');
            return;
        }
        this.setBusy(form, true);
        try {
            const { user } = await api.changePassword({ password });
            this.currentUser = user;
            form.reset();
            this.switchForm('login');
            this.showDashboard();
            this.showToast('رمز عبور تازه ذخیره شد.');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            this.setBusy(form, false);
        }
    },

    async changePassword() {
        const form = document.getElementById('password-form');
        if (!form.reportValidity()) return;
        const password = document.getElementById('pw-new').value;
        if (password !== document.getElementById('pw-new2').value) {
            this.showToast('تکرار رمز عبور یکسان نیست.', 'error');
            return;
        }
        this.setBusy(form, true);
        try {
            await api.changePassword({ current: document.getElementById('pw-current').value, password });
            form.reset();
            this.showToast('رمز عبور تغییر کرد.');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            this.setBusy(form, false);
        }
    },

    // ---------- Bale bot ----------

    renderBale() {
        const linked = !!(this.currentUser && this.currentUser.baleLinked);
        const status = document.getElementById('bale-status');
        status.textContent = linked ? 'وصل است' : 'وصل نیست';
        status.className = 'count-chip ' + (linked ? 'is-full' : 'is-open');
        document.getElementById('bale-linked').classList.toggle('hidden', !linked);
        document.getElementById('bale-unlinked').classList.toggle('hidden', linked);
        if (linked) document.getElementById('bale-code-box').classList.add('hidden');
    },

    async baleCode(btn) {
        btn.disabled = true;
        try {
            const { code, bot, minutes } = await api.baleLink();
            document.getElementById('bale-code-box').classList.remove('hidden');
            document.getElementById('bale-code').textContent = code;
            const link = document.getElementById('bale-bot-link');
            document.getElementById('bale-bot-line').classList.toggle('hidden', !bot);
            if (bot) {
                link.href = `https://ble.ir/${encodeURIComponent(bot)}`;
                link.textContent = '@' + bot;
            }
            document.getElementById('bale-code-hint').textContent = `این کد تا ${minutes.toLocaleString('fa-IR')} دقیقه معتبر است.`;
            btn.innerHTML = icon('key-round') + 'کد تازه';
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            btn.disabled = false;
        }
    },

    async baleCheck(btn) {
        btn.disabled = true;
        try {
            const { user } = await api.baleCheck();
            this.currentUser = user;
            this.renderBale();
            this.showToast(user.baleLinked
                ? 'حساب شما به بات بله وصل شد.'
                : 'هنوز پیامی با این کد به بات نرسیده؛ چند ثانیه بعد دوباره بزنید.', user.baleLinked ? 'success' : 'info');
        } catch (e) {
            this.showToast(e.message, 'error');
        } finally {
            btn.disabled = false;
        }
    },

    async baleUnlink(btn) {
        if (btn.dataset.confirming !== '1') {
            btn.dataset.confirming = '1';
            const label = btn.innerHTML;
            btn.textContent = 'مطمئنید؟ دوباره بزنید';
            setTimeout(() => { btn.dataset.confirming = ''; btn.innerHTML = label; }, 4000);
            return;
        }
        try {
            const { user } = await api.baleUnlink();
            this.currentUser = user;
            this.renderBale();
            this.showToast('اتصال به بله قطع شد.');
        } catch (e) {
            this.showToast(e.message, 'error');
        }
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
            this.showToast('لطفاً کد ملی و رمز عبور را وارد کنید.', 'error');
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
            this.showToast(user.mustChangePassword
                ? 'با رمز موقت وارد شدید؛ یک رمز عبور تازه انتخاب کنید.'
                : 'ورود موفقیت‌آمیز! با موفقیت وارد سامانه شدید.', user.mustChangePassword ? 'info' : 'success');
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
        if (user.mustChangePassword) this.showForcedChange();
        else this.showDashboard();
    },

    async logout() {
        if (this.viewAs) return this.endViewAs();
        try { await api.logout(); } catch (e) { /* already logged out on the server */ }
        api.setToken(null);
        this.currentUser = null;
        dashboard.reports = [];
        dashboard.summary = null;
        dashboard.pageSeq++;
        dashboard.render();
        this.showToast('از سامانه خارج شدید.');
        this.showLogin();
    },

    // Called by api.js when the server rejects the session
    handleExpired() {
        this.currentUser = null;
        dashboard.reports = [];
        dashboard.summary = null;
        dashboard.pageSeq++;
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
        this.renderBale();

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
        this.switchForm('login');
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
