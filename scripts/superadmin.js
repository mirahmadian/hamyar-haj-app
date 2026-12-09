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
}
