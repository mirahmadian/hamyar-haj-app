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

        fillSelect(document.getElementById('new-user-gender'), GENDER_LABELS, { value: '', label: 'انتخاب کنید' });

        document.getElementById('user-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createUser();
        });
        document.getElementById('new-user-role').addEventListener('change', () => this.updateRoleFields());
        document.querySelectorAll('[data-perm-box] [data-perm-custom]').forEach(box => {
            box.addEventListener('change', () => {
                const fieldset = box.closest('[data-perm-box]');
                this.renderPermBox(fieldset, fieldset.dataset.role, box.checked ? this.checkedPerms(fieldset) : null);
            });
        });
        document.getElementById('new-user-caravan').addEventListener('change', () => this.updateRoleFields());

        document.getElementById('view-users').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            if (btn.dataset.action === 'generate-password') this.generatePassword();
            if (btn.dataset.action === 'copy-account') this.copyAccount(btn);
            if (btn.dataset.action === 'rename-user') this.renameUser(btn.dataset.user, btn);
            if (btn.dataset.action === 'edit-user') this.openEdit(btn.dataset.user);
            if (btn.dataset.action === 'view-as-user') window.open(`${location.origin}${location.pathname}?viewas=${encodeURIComponent(btn.dataset.user)}`, '_blank');
            if (btn.dataset.action === 'delete-user') this.deleteUser(btn.dataset.user, btn);
            if (btn.dataset.action === 'disable-user') this.setStatus(btn.dataset.user, true, btn);
            if (btn.dataset.action === 'enable-user') this.setStatus(btn.dataset.user, false, btn);
        });

        fillSelect(document.getElementById('edit-user-gender'), GENDER_LABELS, { value: '', label: 'انتخاب کنید' });
        const modal = document.getElementById('user-modal');
        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.closest('[data-close-user]')) this.closeEdit();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) this.closeEdit();
        });
        document.getElementById('edit-user-role').addEventListener('change', () => this.updateEditFields());
        document.getElementById('edit-user-caravan').addEventListener('change', () => this.updateEditFields());
        document.getElementById('edit-user-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveEdit();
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
        this.superadmin = !!(auth.currentUser && auth.currentUser.superadmin);
        // Only the super admin gives the admin roles
        const roles = Object.fromEntries(Object.entries(ROLE_NAMES).filter(([r]) => this.superadmin || !TOP_ROLES.includes(r)));
        ['new-user-role', 'edit-user-role'].forEach(id => {
            const select = document.getElementById(id);
            const keep = select.value;
            fillSelect(select, roles, { value: '', label: 'انتخاب کنید' });
            select.value = keep;
        });
        try {
            const [{ users, canManageTop }, { caravans }, perms] = await Promise.all([
                api.listUsers(), api.listCaravans(), this.superadmin ? api.getPermissions() : null
            ]);
            this.users = users;
            this.canManageTop = canManageTop;
            this.caravans = caravans;
            if (perms) this.roleDefaults = perms.defaults;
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
        const box = document.getElementById('new-user-perms');
        const custom = box.querySelector('[data-perm-custom]').checked;
        this.renderPermBox(box, role, custom ? this.checkedPerms(box) : null);
    },

    // ---------- Permissions of one account (super admin) ----------

    checkedPerms(box) {
        return [...box.querySelectorAll('[data-perm-key]:checked')].map(c => c.dataset.permKey);
    },

    // custom: the account's own list, or null to follow its role's defaults
    renderPermBox(box, role, custom) {
        box.dataset.role = role || '';
        const show = this.superadmin && !!role && role !== 'superadmin' && !!this.roleDefaults;
        box.classList.toggle('hidden', !show);
        if (!show) return;
        const defaults = this.roleDefaults[role] || [];
        const list = custom || defaults;
        box.querySelector('[data-perm-custom]').checked = !!custom;
        box.querySelector('[data-perm-hint]').textContent = custom
            ? 'این حساب دسترسی‌های خودش را دارد و از پیش‌فرض نقش پیروی نمی‌کند.'
            : `پیرو پیش‌فرض نقش «${ROLE_NAMES[role]}» (از صفحه «دسترسی‌ها» تغییر می‌کند). برای تعیین دسترسی جدا، تیک بالا را بزنید.`;
        box.querySelector('[data-perm-checks]').innerHTML = Object.entries(PERMISSION_LABELS).map(([key, label]) => `
            <label class="perm-check"><input type="checkbox" data-perm-key="${key}"${list.includes(key) ? ' checked' : ''}${custom ? '' : ' disabled'}>
                <span>${dashboard.escapeHtml(label)}</span></label>`).join('');
    },

    permsValue(box) {
        if (box.classList.contains('hidden')) return undefined;
        return box.querySelector('[data-perm-custom]').checked ? this.checkedPerms(box) : null;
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
        const perms = this.permsValue(document.getElementById('new-user-perms'));
        if (perms) data.permissions = perms;

        auth.setBusy(form, true);
        try {
            const { user } = await api.createUser(data);
            this.lastCreated = { ...user, password: data.password };
            form.reset();
            document.querySelector('#new-user-perms [data-perm-custom]').checked = false;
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
        const managing = MANAGER_ROLES.includes(role) || ((this.roleDefaults && this.roleDefaults[role]) || []).length > 0;
        return managing ? `${base}?panel=admin` : base;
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

    // ---------- Edit, delete, disable ----------

    // The account "admin" and your own account keep their role and cannot be deleted or disabled
    isProtected(u) {
        return u.username === 'admin' || (auth.currentUser && u.id === auth.currentUser.id);
    },

    openEdit(id) {
        const u = this.users.find(x => x.id === id);
        if (!u) return;
        this.editing = u;
        const prot = this.isProtected(u);
        const legacy = u.username === 'admin';
        document.getElementById('edit-user-title').textContent = `ویرایش «${u.name}»`;
        document.getElementById('edit-user-name').value = u.name;
        const uname = document.getElementById('edit-user-username');
        uname.value = u.username;
        uname.disabled = legacy;
        document.getElementById('edit-user-username-hint').classList.toggle('hidden', !legacy);
        const role = document.getElementById('edit-user-role');
        role.value = u.role;
        role.disabled = prot;
        document.getElementById('edit-user-role-hint').classList.toggle('hidden', !prot);
        fillSelect(document.getElementById('edit-user-caravan'),
            Object.fromEntries(this.caravans.map(c => [c.id, `${c.name} — ${c.province}`])),
            { value: '', label: 'بدون کاروان' });
        document.getElementById('edit-user-caravan').value = u.caravanId || '';
        document.getElementById('edit-user-gender').value = u.gender || '';
        document.getElementById('edit-user-phone').value = u.phone || '';
        document.getElementById('edit-user-email').value = u.email || '';
        document.getElementById('edit-user-password').value = '';
        this.editPerms = u.customPermissions;
        this.updateEditFields();
        document.getElementById('user-modal').classList.remove('hidden');
        document.getElementById('edit-user-name').focus();
    },

    closeEdit() {
        document.getElementById('user-modal').classList.add('hidden');
        document.getElementById('edit-user-perms').dataset.role = '';
        this.editing = null;
    },

    updateEditFields() {
        const honorary = document.getElementById('edit-user-role').value === 'honorary';
        const withCaravan = honorary && document.getElementById('edit-user-caravan').value !== '';
        document.getElementById('edit-user-honorary').classList.toggle('hidden', !honorary);
        document.getElementById('edit-user-gender-group').classList.toggle('hidden', !withCaravan);
        document.getElementById('edit-user-gender').required = withCaravan;
        const box = document.getElementById('edit-user-perms');
        const role = document.getElementById('edit-user-role').value;
        const custom = box.dataset.role ? (box.querySelector('[data-perm-custom]').checked ? this.checkedPerms(box) : null) : this.editPerms;
        this.renderPermBox(box, role, custom);
    },

    async saveEdit() {
        const u = this.editing;
        const form = document.getElementById('edit-user-form');
        if (!u || !form.reportValidity()) return;
        const username = document.getElementById('edit-user-username').value.trim();
        if (u.username !== 'admin' && !validateNationalId(username)) {
            auth.showToast('کد ملی وارد شده معتبر نیست؛ کد ملی ۱۰ رقمی فرد را وارد کنید.', 'error');
            return;
        }
        const data = {
            name: document.getElementById('edit-user-name').value.trim(),
            username,
            role: document.getElementById('edit-user-role').value,
            phone: document.getElementById('edit-user-phone').value.trim(),
            email: document.getElementById('edit-user-email').value.trim(),
            password: document.getElementById('edit-user-password').value
        };
        if (data.password && data.password.length < 6) {
            auth.showToast('رمز عبور تازه باید حداقل ۶ نویسه باشد.', 'error');
            return;
        }
        const perms = this.permsValue(document.getElementById('edit-user-perms'));
        if (data.role === 'honorary') {
            data.caravanId = document.getElementById('edit-user-caravan').value;
            data.gender = data.caravanId ? document.getElementById('edit-user-gender').value : '';
        }
        auth.setBusy(form, true);
        try {
            await api.updateUser(u.id, data);
            if (perms !== undefined && JSON.stringify(perms) !== JSON.stringify(u.customPermissions)) {
                await api.setUserPermissions(u.id, perms);
            }
            auth.showToast(data.password ? `اطلاعات «${data.name}» ذخیره شد و رمز تازه فعال است.` : `اطلاعات «${data.name}» ذخیره شد.`);
            this.closeEdit();
            await this.loadUsers();
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    async deleteUser(id, btn) {
        const u = this.users.find(x => x.id === id);
        if (!u || !confirm(`حساب «${u.name}» برای همیشه حذف شود؟ این کار برگشت‌پذیر نیست.`)) return;
        btn.disabled = true;
        try {
            await api.deleteUser(id);
            auth.showToast(`حساب «${u.name}» حذف شد.`);
            await this.loadUsers();
        } catch (e) {
            auth.showToast(e.message, 'error');
            btn.disabled = false;
        }
    },

    async setStatus(id, disabled, btn) {
        const u = this.users.find(x => x.id === id);
        if (!u) return;
        if (disabled && !confirm(`حساب «${u.name}» غیرفعال شود؟ این فرد فوراً از سامانه خارج می‌شود و تا وقتی دوباره فعالش نکنید نمی‌تواند وارد شود. سابقه‌اش باقی می‌ماند.`)) return;
        btn.disabled = true;
        try {
            await api.setUserStatus(id, disabled);
            auth.showToast(disabled ? `حساب «${u.name}» غیرفعال شد.` : `حساب «${u.name}» دوباره فعال شد.`);
            await this.loadUsers();
        } catch (e) {
            auth.showToast(e.message, 'error');
            btn.disabled = false;
        }
    },

    userActions(u) {
        const esc = v => dashboard.escapeHtml(v);
        const id = esc(u.id);
        if (TOP_ROLES.includes(u.role) && !this.canManageTop) return '<span class="muted">فقط مدیر ارشد</span>';
        const name = esc(u.name);
        const buttons = [];
        // See the page exactly as this staff member does (read-only)
        if (u.role === 'honorary') buttons.push(`<button type="button" class="btn btn-outline btn-small btn-icon" data-action="view-as-user" data-user="${id}" title="دیدن سامانه از چشم این همکار" aria-label="دیدن سامانه از چشم ${name}">${icon('eye')}</button>`);
        buttons.push(`<button type="button" class="btn btn-outline btn-small btn-icon" data-action="edit-user" data-user="${id}" title="ویرایش" aria-label="ویرایش ${name}">${icon('pencil')}</button>`);
        if (!this.isProtected(u)) {
            if (u.disabled) buttons.push(`<button type="button" class="btn btn-outline btn-small" data-action="enable-user" data-user="${id}">فعال کردن</button>`);
            else if (u.activity > 0) buttons.push(`<button type="button" class="btn btn-outline btn-small btn-warn" data-action="disable-user" data-user="${id}" title="این کاربر در سامانه سابقه دارد؛ حذف نمی‌شود">غیرفعال کردن</button>`);
            else buttons.push(`<button type="button" class="btn btn-outline btn-small btn-danger-outline btn-icon" data-action="delete-user" data-user="${id}" title="حذف" aria-label="حذف ${name}">${icon('trash')}</button>`);
        }
        return `<div class="user-actions">${buttons.join('')}</div>`;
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
            tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">کاربری ثبت نشده است.</td></tr>';
            return;
        }
        tbody.innerHTML = this.users.map(u => `
            <tr class="${u.disabled ? 'is-disabled' : ''}">
                <td><strong>${esc(u.name)}</strong>${u.disabled ? ' <span class="status-off">غیرفعال</span>' : ''}</td>
                <td>${u.needsNationalId
                    ? `<span dir="ltr" class="code-cell">${esc(u.username)}</span>
                       <div class="rename-row">
                           <input type="text" inputmode="numeric" maxlength="10" dir="ltr" placeholder="کد ملی ۱۰ رقمی" aria-label="کد ملی ${esc(u.name)}" data-rename="${esc(u.id)}">
                           <button type="button" class="btn btn-outline btn-small" data-action="rename-user" data-user="${esc(u.id)}">ثبت کد ملی</button>
                       </div>`
                    : `<span dir="ltr" class="code-cell">${esc(u.username)}</span>`}</td>
                <td><span class="role-badge role-${esc(u.role)}">${esc(ROLE_NAMES[u.role] || u.role)}</span></td>
                <td>${this.permsCell(u)}</td>
                <td>${u.caravan ? `${esc(u.caravan)}${u.gender ? ` <small>· ${esc(GENDER_LABELS[u.gender] || '')}</small>` : ''}` : '<span class="muted">—</span>'}</td>
                <td dir="ltr">${u.phone ? esc(u.phone) : '<span class="muted">—</span>'}</td>
                <td>${u.baleLinked ? `<span class="count-chip is-full">${icon('check')}وصل</span>` : '<span class="muted">—</span>'}</td>
                <td>${u.lastLogin
                    ? `${esc(dashboard.formatDate(u.lastLogin.at, true))}<div class="last-login"><small>${esc(u.lastLogin.os)}</small>${u.lastLogin.ip ? ` <small dir="ltr" class="code-cell">${esc(u.lastLogin.ip)}</small>` : ''}</div>`
                    : '<span class="muted">هنوز وارد نشده</span>'}</td>
                <td>${this.userActions(u)}</td>
            </tr>`).join('');
        labelCells(tbody);
        const pending = this.users.filter(u => u.needsNationalId).length;
        const note = document.getElementById('users-note');
        note.classList.toggle('hidden', pending === 0);
        note.textContent = `${pending.toLocaleString('fa-IR')} حساب قدیمی هنوز به‌جای کد ملی نام کاربری دارد. کد ملی هر کدام را در جدول ثبت کنید؛ از آن پس با کد ملی وارد می‌شوند.`;
    },

    permsCell(u) {
        const esc = v => dashboard.escapeHtml(v);
        if (u.role === 'superadmin') return '<span class="count-chip is-full">همه دسترسی‌ها</span>';
        const list = u.permissions || [];
        const tag = u.customPermissions ? ' <span class="perm-tag">سفارشی</span>' : '';
        if (!list.length) return `<span class="muted">—</span>${tag}`;
        const names = list.map(p => PERMISSION_LABELS[p] || p);
        return `<span class="perm-count" title="${esc(names.join('، '))}">${list.length.toLocaleString('fa-IR')} دسترسی</span>${tag}`;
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
