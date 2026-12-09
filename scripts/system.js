// System admin: accounts with any role, and the regions of Makkah and Madinah

const systemAdmin = {
    users: [],
    regions: [],
    caravans: [],
    bound: false,
    lastCreated: null,

    bindEvents() {
        if (this.bound) return;
        this.bound = true;

        fillSelect(document.getElementById('new-user-role'), ROLE_NAMES, { value: '', label: 'انتخاب کنید' });
        fillSelect(document.getElementById('new-user-gender'), GENDER_LABELS, { value: '', label: 'انتخاب کنید' });

        document.getElementById('user-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createUser();
        });
        document.getElementById('new-user-role').addEventListener('change', () => this.updateRoleFields());
        document.getElementById('new-user-caravan').addEventListener('change', () => this.updateRoleFields());

        document.getElementById('view-users').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            if (btn.dataset.action === 'generate-password') this.generatePassword();
            if (btn.dataset.action === 'copy-account') this.copyAccount(btn);
            if (btn.dataset.action === 'rename-user') this.renameUser(btn.dataset.user, btn);
        });

        document.querySelectorAll('[data-region-form]').forEach(form => {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.addRegion(form);
            });
        });
        document.getElementById('view-regions').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action="delete-region"]');
            if (btn) this.deleteRegion(btn.dataset.id, btn);
        });
    },

    // ---------- Accounts ----------

    async loadUsers() {
        this.bindEvents();
        try {
            const [{ users }, { caravans }] = await Promise.all([api.listUsers(), api.listCaravans()]);
            this.users = users;
            this.caravans = caravans;
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
        const select = document.getElementById('new-user-caravan');
        const keep = select.value;
        fillSelect(select, Object.fromEntries(this.caravans.map(c => [c.id, `${c.name} — ${c.province}`])),
            { value: '', label: 'بعداً تعیین می‌شود' });
        select.value = keep;
        this.updateRoleFields();
        this.renderUsers();
    },

    // Caravan and gender only for honorary staff; gender only once a caravan is chosen
    updateRoleFields() {
        const role = document.getElementById('new-user-role').value;
        const honorary = role === 'honorary';
        const withCaravan = honorary && document.getElementById('new-user-caravan').value !== '';
        document.getElementById('new-user-honorary').classList.toggle('hidden', !honorary);
        document.getElementById('new-user-gender-group').classList.toggle('hidden', !withCaravan);
        document.getElementById('new-user-gender').required = withCaravan;

    },

    generatePassword() {
        const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
        const bytes = new Uint8Array(10);
        crypto.getRandomValues(bytes);
        const input = document.getElementById('new-user-password');
        input.value = Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
        input.type = 'text';
    },

    async createUser() {
        const form = document.getElementById('user-form');
        if (!form.reportValidity()) return;
        const role = document.getElementById('new-user-role').value;
        const username = document.getElementById('new-user-username').value.trim();
        
        if (!validateNationalId(username)) {
            auth.showToast('کد ملی وارد شده معتبر نیست؛ کد ملی ۱۰ رقمی فرد را وارد کنید.', 'error');
            return;
        }

        const data = {
            name: document.getElementById('new-user-name').value.trim(),
            username,
            password: document.getElementById('new-user-password').value,
            phone: document.getElementById('new-user-phone').value.trim(),
            role
        };
        if (role === 'honorary') {
            data.caravanId = document.getElementById('new-user-caravan').value;
            data.gender = data.caravanId ? document.getElementById('new-user-gender').value : '';
        }

        auth.setBusy(form, true);
        try {
            const { user } = await api.createUser(data);
            this.lastCreated = { ...user, password: data.password };
            form.reset();
            document.getElementById('new-user-password').type = 'password';
            this.updateRoleFields();
            this.showAccount();
            auth.showToast(`حساب «${user.name}» با نقش ${ROLE_NAMES[user.role]} ساخته شد.`);
            await this.loadUsers();
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    // Managers sign in from the admin address, everyone else from the main one
    loginLink(role) {
        const base = `${location.origin}${location.pathname}`;
        return MANAGER_ROLES.includes(role) ? `${base}?panel=admin` : base;
    },

    accountMessage(u) {
        return `${u.name} گرامی، سلام.
حساب شما در «${APP_NAME}» با نقش «${ROLE_NAMES[u.role]}» ساخته شد.

نشانی ورود: ${this.loginLink(u.role)}
کد ملی (نام کاربری): ${u.username}
رمز عبور: ${u.password}

لطفاً پس از ورود، در بخش «پروفایل و تنظیمات» رمز عبور را عوض کنید و حسابتان را به بات بله وصل کنید تا اگر رمز را فراموش کردید، رمز موقت برایتان فرستاده شود.`;
    },

    showAccount() {
        const box = document.getElementById('user-result');
        box.classList.remove('hidden');
        document.getElementById('user-result-text').value = this.accountMessage(this.lastCreated);
    },

    async copyAccount(btn) {
        const area = document.getElementById('user-result-text');
        let ok = false;
        try {
            await navigator.clipboard.writeText(area.value);
            ok = true;
        } catch (e) {
            area.focus();
            area.select();
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        }
        auth.showToast(ok ? 'اطلاعات ورود کپی شد؛ آن را فقط برای خود فرد بفرستید.' : 'متن را از کادر بالا کپی کنید.', ok ? 'success' : 'error');
        if (ok) {
            const label = btn.innerHTML;
            btn.textContent = 'کپی شد';
            setTimeout(() => { btn.innerHTML = label; }, 2000);
        }
    },

    renderUsers() {
        const esc = v => dashboard.escapeHtml(v);
        const tbody = document.getElementById('users-table-body');
        const counts = {};
        this.users.forEach(u => { counts[u.role] = (counts[u.role] || 0) + 1; });
        document.getElementById('users-summary').innerHTML = Object.keys(ROLE_NAMES)
            .filter(r => counts[r])
            .map(r => `<span class="count-chip is-open">${esc(ROLE_NAMES[r])}: ${counts[r].toLocaleString('fa-IR')}</span>`)
            .join('');

        if (this.users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">کاربری ثبت نشده است.</td></tr>';
            return;
        }
        tbody.innerHTML = this.users.map(u => `
            <tr>
                <td><strong>${esc(u.name)}</strong></td>
                <td>${u.needsNationalId
                    ? `<span dir="ltr" class="code-cell">${esc(u.username)}</span>
                       <div class="rename-row">
                           <input type="text" inputmode="numeric" maxlength="10" dir="ltr" placeholder="کد ملی ۱۰ رقمی" aria-label="کد ملی ${esc(u.name)}" data-rename="${esc(u.id)}">
                           <button type="button" class="btn btn-outline btn-small" data-action="rename-user" data-user="${esc(u.id)}">ثبت کد ملی</button>
                       </div>`
                    : `<span dir="ltr" class="code-cell">${esc(u.username)}</span>`}</td>
                <td><span class="role-badge role-${esc(u.role)}">${esc(ROLE_NAMES[u.role] || u.role)}</span></td>
                <td>${u.caravan ? `${esc(u.caravan)}${u.gender ? ` <small>· ${esc(GENDER_LABELS[u.gender] || '')}</small>` : ''}` : '<span class="muted">—</span>'}</td>
                <td dir="ltr">${u.phone ? esc(u.phone) : '<span class="muted">—</span>'}</td>
                <td>${u.baleLinked ? `<span class="count-chip is-full">${icon('check')}وصل</span>` : '<span class="muted">—</span>'}</td>
            </tr>`).join('');
        labelCells(tbody);
        const pending = this.users.filter(u => u.needsNationalId).length;
        const note = document.getElementById('users-note');
        note.classList.toggle('hidden', pending === 0);
        note.textContent = `${pending.toLocaleString('fa-IR')} حساب قدیمی هنوز به‌جای کد ملی نام کاربری دارد. کد ملی هر کدام را در جدول ثبت کنید؛ از آن پس با کد ملی وارد می‌شوند.`;
    },

    // Older accounts: replace the username with the person's national ID
    async renameUser(id, btn) {
        const input = document.querySelector(`input[data-rename="${id}"]`);
        const value = input.value.trim();
        if (!validateNationalId(value)) {
            auth.showToast('کد ملی وارد شده معتبر نیست.', 'error');
            input.focus();
            return;
        }
        btn.disabled = true;
        try {
            const { username } = await api.setUsername(id, value);
            auth.showToast(`از این پس این کاربر با کد ملی ${username} وارد می‌شود.`);
            await this.loadUsers();
        } catch (e) {
            auth.showToast(e.message, 'error');
            btn.disabled = false;
        }
    },

    // ---------- Regions ----------

    async loadRegions() {
        this.bindEvents();
        try {
            const { regions } = await api.listRegions();
            this.regions = regions;
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
        this.renderRegions();
    },

    renderRegions() {
        const esc = v => dashboard.escapeHtml(v);
        Object.keys(CITY_LABELS).forEach(city => {
            const list = document.getElementById(`regions-${city}`);
            const items = this.regions.filter(r => r.city === city);
            document.getElementById(`regions-${city}-count`).textContent = items.length.toLocaleString('fa-IR');
            list.innerHTML = items.length
                ? items.map(r => `
                    <li class="region-item">
                        ${icon('map-pin')}<span>${esc(r.name)}</span>
                        <button type="button" class="icon-btn" data-action="delete-region" data-id="${esc(r.id)}" aria-label="حذف ${esc(r.name)}" title="حذف">${icon('x')}</button>
                    </li>`).join('')
                : `<li class="region-empty">هنوز منطقه‌ای برای ${CITY_LABELS[city]} تعریف نشده؛ تا وقتی منطقه‌ای نباشد، فیلد منطقه در فرم گزارش نشان داده نمی‌شود.</li>`;
        });
    },

    async addRegion(form) {
        const input = form.querySelector('input');
        const name = input.value.trim();
        if (!name) { input.focus(); return; }
        auth.setBusy(form, true);
        try {
            const { region } = await api.createRegion({ city: form.dataset.regionForm, name });
            this.regions.push(region);
            this.regions.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
            input.value = '';
            this.renderRegions();
            auth.showToast(`منطقه «${region.name}» به ${CITY_LABELS[region.city]} اضافه شد.`);
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
            input.focus();
        }
    },

    async deleteRegion(id, btn) {
        const region = this.regions.find(r => r.id === id);
        if (!region) return;
        if (btn.dataset.confirming !== '1') {
            btn.dataset.confirming = '1';
            btn.classList.add('is-confirming');
            btn.title = 'برای حذف دوباره بزنید';
            auth.showToast(`برای حذف «${region.name}» دوباره روی ضربدر بزنید. گزارش‌های قبلی تغییری نمی‌کنند.`, 'info');
            setTimeout(() => { btn.dataset.confirming = ''; btn.classList.remove('is-confirming'); btn.title = 'حذف'; }, 4000);
            return;
        }
        try {
            await api.deleteRegion(id);
            this.regions = this.regions.filter(r => r.id !== id);
            this.renderRegions();
            auth.showToast(`منطقه «${region.name}» حذف شد.`);
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
    }
};

if (typeof window !== 'undefined') {
    window.systemAdmin = systemAdmin;
}
