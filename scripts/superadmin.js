// Super admin: default permissions of each role, and the backup page

const permissionsPage = {
    info: null,
    bound: false,

    bind() {
        if (this.bound) return;
        this.bound = true;
        document.getElementById('perm-save').addEventListener('click', () => this.save());
        document.getElementById('perm-reset').addEventListener('click', () => this.reset());
    },

    async load() {
        this.bind();
        try {
            this.info = await api.getPermissions();
        } catch (e) {
            auth.showToast(e.message, 'error');
            return;
        }
        this.render(this.info.defaults);
    },

    render(defaults) {
        const esc = v => dashboard.escapeHtml(v);
        const perms = Object.entries(PERMISSION_LABELS);
        document.getElementById('perm-table-head').innerHTML =
            `<tr><th>نقش</th>${perms.map(([, label]) => `<th>${esc(label)}</th>`).join('')}</tr>`;
        const tbody = document.getElementById('perm-table-body');
        tbody.innerHTML = Object.entries(this.info.roles).map(([role, name]) => `
            <tr>
                <td><span class="role-badge role-${esc(role)}">${esc(name)}</span></td>
                ${perms.map(([key, label]) => `<td class="perm-cell"><input type="checkbox" data-role="${esc(role)}" data-key="${key}"
                    aria-label="${esc(label)} برای ${esc(name)}"${(defaults[role] || []).includes(key) ? ' checked' : ''}></td>`).join('')}
            </tr>`).join('');
        labelCells(tbody);
        document.getElementById('perm-legend').innerHTML = perms.map(([key, label]) =>
            `<dt>${esc(label)}</dt><dd>${esc(PERMISSION_HINTS[key] || '')}</dd>`).join('');
    },

    collect() {
        const roles = {};
        Object.keys(this.info.roles).forEach(r => { roles[r] = []; });
        document.querySelectorAll('#perm-table-body input[data-role]:checked').forEach(c => roles[c.dataset.role].push(c.dataset.key));
        return roles;
    },

    async save() {
        const btn = document.getElementById('perm-save');
        btn.disabled = true;
        try {
            this.info = await api.saveRolePermissions(this.collect());
            this.render(this.info.defaults);
            auth.showToast('پیش‌فرض دسترسی نقش‌ها ذخیره شد.');
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            btn.disabled = false;
        }
    },

    // Puts the built-in defaults in the table; nothing changes until "save"
    reset() {
        if (!this.info) return;
        this.render(this.info.builtin);
        auth.showToast('تنظیمات اولیه در جدول گذاشته شد؛ برای اعمال، «ذخیره پیش‌فرض‌ها» را بزنید.', 'info');
    }
};

const rolesPage = {
    info: null,
    editing: null,
    bound: false,

    bind() {
        if (this.bound) return;
        this.bound = true;
        document.getElementById('role-form').addEventListener('submit', (e) => { e.preventDefault(); this.submit(); });
        document.getElementById('role-cancel').addEventListener('click', () => this.resetForm());
        document.getElementById('auto-assign-save').addEventListener('click', () => this.saveAutoAssign());
        document.getElementById('auto-assign-reset').addEventListener('click', () => this.renderAutoAssign(this.info.defaultAutoAssign, true));
        document.getElementById('roles-table-body').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            if (btn.dataset.action === 'edit-role') this.startEdit(btn.dataset.role);
            if (btn.dataset.action === 'delete-role') this.remove(btn.dataset.role, btn);
        });
    },

    async load() {
        this.bind();
        try {
            await this.show(await api.roleSettings());
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
    },

    // New server data: the tables, and the role names used everywhere in the app
    async show(info) {
        this.info = info;
        applyRoles({
            roles: Object.fromEntries(info.roles.map(r => [r.key, r.name])),
            departments: Object.fromEntries(info.roles.filter(r => r.receives).map(r => [r.key, r.name]))
        });
        if (dashboard.filtersBound) {
            const select = document.getElementById('filter-department');
            const keep = select.value;
            fillSelect(select, DEPARTMENT_LABELS, { value: 'all', label: 'همه' });
            select.value = DEPARTMENT_LABELS[keep] ? keep : 'all';
        }
        this.renderRoles();
        this.renderAutoAssign(info.autoAssign);
        if (!this.editing) this.resetForm();
    },

    renderRoles() {
        const esc = v => dashboard.escapeHtml(v);
        const fa = n => Number(n).toLocaleString('fa-IR');
        const tbody = document.getElementById('roles-table-body');
        tbody.innerHTML = this.info.roles.map(r => {
            const buttons = [`<button type="button" class="btn btn-outline btn-small btn-icon" data-action="edit-role" data-role="${esc(r.key)}" title="ویرایش" aria-label="ویرایش ${esc(r.name)}">${icon('pencil')}</button>`];
            if (!r.builtin) buttons.push(`<button type="button" class="btn btn-outline btn-small btn-danger-outline btn-icon" data-action="delete-role" data-role="${esc(r.key)}" title="حذف" aria-label="حذف ${esc(r.name)}">${icon('trash')}</button>`);
            const renamed = r.builtin && r.name !== r.builtinName ? `<small class="muted">نام اولیه: ${esc(r.builtinName)}</small>` : '';
            return `<tr>
                <td><span class="role-badge role-${esc(r.key)}">${esc(r.name)}</span>${renamed}</td>
                <td>${r.builtin ? 'اصلی' : 'تعریف‌شده'}</td>
                <td>${r.receives ? `<span class="count-chip is-full">${icon('check')}بله</span>` : '<span class="muted">—</span>'}</td>
                <td>${fa(r.users)}</td>
                <td>${r.receives ? fa(r.reports) : '<span class="muted">—</span>'}</td>
                <td><div class="user-actions">${buttons.join('')}</div></td>
            </tr>`;
        }).join('');
        labelCells(tbody);
    },

    renderAutoAssign(map, fromDefaults) {
        const esc = v => dashboard.escapeHtml(v);
        const receivers = this.info.roles.filter(r => r.receives);
        const rows = [];
        Object.entries(this.info.types).forEach(([category, types]) => {
            types.forEach(type => {
                const current = map[type] && receivers.some(r => r.key === map[type]) ? map[type] : '';
                const options = [`<option value="">روال عادی</option>`]
                    .concat(receivers.map(r => `<option value="${esc(r.key)}"${r.key === current ? ' selected' : ''}>${esc(r.name)}</option>`));
                rows.push(`<tr>
                    <td>${esc(CATEGORY_LABELS[category] || category)}</td>
                    <td>${esc(TYPE_LABELS[type] || type)}</td>
                    <td><select data-type="${esc(type)}" aria-label="ارجاع خودکار ${esc(TYPE_LABELS[type] || type)}">${options.join('')}</select></td>
                </tr>`);
            });
        });
        const tbody = document.getElementById('auto-assign-body');
        tbody.innerHTML = rows.join('');
        labelCells(tbody);
        if (fromDefaults) auth.showToast('تنظیمات اولیه در جدول گذاشته شد؛ برای اعمال، «ذخیره ارجاع خودکار» را بزنید.', 'info');
    },

    renderPermChecks(list) {
        document.getElementById('role-perm-checks').innerHTML = Object.entries(PERMISSION_LABELS).map(([key, label]) => `
            <label class="perm-check"><input type="checkbox" data-perm-key="${key}"${list.includes(key) ? ' checked' : ''}>
                <span title="${dashboard.escapeHtml(PERMISSION_HINTS[key] || '')}">${dashboard.escapeHtml(label)}</span></label>`).join('');
    },

    resetForm() {
        this.editing = null;
        document.getElementById('role-form').reset();
        document.getElementById('role-form-title').innerHTML = `${icon('plus')}تعریف نقش جدید`;
        document.getElementById('role-submit').innerHTML = `${icon('check')}ساخت نقش`;
        document.getElementById('role-cancel').classList.add('hidden');
        document.getElementById('role-builtin-hint').classList.add('hidden');
        document.getElementById('role-receives').disabled = false;
        document.getElementById('role-perms').classList.remove('hidden');
        this.renderPermChecks([]);
    },

    startEdit(key) {
        const role = this.info.roles.find(r => r.key === key);
        if (!role) return;
        this.editing = key;
        document.getElementById('role-form-title').innerHTML = `${icon('pencil')}ویرایش نقش «${dashboard.escapeHtml(role.name)}»`;
        document.getElementById('role-submit').innerHTML = `${icon('check')}ذخیره تغییرات`;
        document.getElementById('role-cancel').classList.remove('hidden');
        document.getElementById('role-name').value = role.name;
        const receives = document.getElementById('role-receives');
        receives.checked = role.receives;
        receives.disabled = role.builtin;
        const hint = document.getElementById('role-builtin-hint');
        hint.textContent = role.builtin ? `نقش اصلی سامانه (نام اولیه: ${role.builtinName}). فقط نامش عوض می‌شود و کارش همان می‌ماند.` : '';
        hint.classList.toggle('hidden', !role.builtin);
        // Permissions of an existing role are set on the permissions page
        document.getElementById('role-perms').classList.add('hidden');
        document.getElementById('role-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('role-name').focus({ preventScroll: true });
    },

    async submit() {
        const form = document.getElementById('role-form');
        const name = document.getElementById('role-name').value.trim();
        if (name.length < 2) {
            auth.showToast('نام نقش را بنویسید', 'error');
            return;
        }
        const receives = document.getElementById('role-receives').checked;
        auth.setBusy(form, true);
        try {
            if (this.editing) {
                const info = await api.updateRole(this.editing, { name, receives });
                this.editing = null;
                await this.show(info);
                auth.showToast(`نقش «${name}» ذخیره شد.`);
            } else {
                const permissions = [...document.querySelectorAll('#role-perm-checks [data-perm-key]:checked')].map(c => c.dataset.permKey);
                await this.show(await api.createRole({ name, receives, permissions }));
                auth.showToast(`نقش «${name}» ساخته شد؛ حالا در صفحه «کاربران سامانه» قابل انتخاب است.`);
            }
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    async remove(key, btn) {
        const role = this.info.roles.find(r => r.key === key);
        if (!role || !confirm(`نقش «${role.name}» حذف شود؟`)) return;
        btn.disabled = true;
        try {
            if (this.editing === key) this.editing = null;
            await this.show(await api.deleteRole(key));
            auth.showToast(`نقش «${role.name}» حذف شد.`);
        } catch (e) {
            btn.disabled = false;
            auth.showToast(e.message, 'error');
        }
    },

    async saveAutoAssign() {
        const btn = document.getElementById('auto-assign-save');
        const map = {};
        document.querySelectorAll('#auto-assign-body select[data-type]').forEach(s => { if (s.value) map[s.dataset.type] = s.value; });
        btn.disabled = true;
        try {
            await this.show(await api.saveAutoAssign(map));
            auth.showToast('ارجاع خودکار ذخیره شد؛ از گزارش بعدی اعمال می‌شود.');
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            btn.disabled = false;
        }
    }
};

const backupPage = {
    bound: false,

    bind() {
        if (this.bound) return;
        this.bound = true;
        document.getElementById('backup-download').addEventListener('click', () => this.download());
    },

    async load() {
        this.bind();
        try {
            this.render(await api.backupInfo());
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
    },

    render(info) {
        const esc = v => dashboard.escapeHtml(v);
        const last = info.lastBackup;
        document.getElementById('backup-last').innerHTML = last
            ? `آخرین پشتیبان: <strong>${esc(dashboard.formatDate(last.at, true))}</strong> توسط ${esc(last.by)}`
            : 'هنوز از این بخش پشتیبانی گرفته نشده است.';
        const tbody = document.getElementById('backup-tables');
        tbody.innerHTML = info.tables.map(t =>
            `<tr><td>${esc(t.label)}</td><td>${Number(t.rows).toLocaleString('fa-IR')}</td></tr>`).join('');
        labelCells(tbody);
    },

    async download() {
        const btn = document.getElementById('backup-download');
        btn.disabled = true;
        try {
            const { filename, sql } = await api.createBackup();
            const url = URL.createObjectURL(new Blob([sql], { type: 'application/sql;charset=utf-8' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            auth.showToast(`فایل پشتیبان «${filename}» دانلود شد.`);
            await this.load();
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            btn.disabled = false;
        }
    }
};

if (typeof window !== 'undefined') {
    window.permissionsPage = permissionsPage;
    window.backupPage = backupPage;
    window.rolesPage = rolesPage;
}
