// Dashboard Module

const STATUS_LABELS = {
    pending: 'در انتظار بررسی',
    in_review: 'در حال بررسی',
    answered: 'پاسخ داده شد'
};

const STATUS_ICONS = {
    pending: '⏳',
    in_review: '🔍',
    answered: '✅'
};

// Departments a report can be assigned to (matches officer user types)
const DEPARTMENT_LABELS = {
    nutrition: 'ناظر تغذیه',
    accommodation: 'ناظر اسکان',
    transport: 'ناظر نقل‌قول',
    regional: 'بازرس منطقه'
};

const ROLE_TEXT = {
    admin: {
        reportsNav: '📰 همه گزارش‌ها',
        reportsTitle: '📰 مدیریت گزارش‌ها',
        reportsSubtitle: 'همه گزارش‌های دریافتی؛ برای تغییر وضعیت، ارجاع یا پاسخ روی گزارش کلیک کنید'
    },
    honorary: {
        reportsNav: '📰 گزارش‌های من',
        reportsTitle: '📰 گزارش‌های من',
        reportsSubtitle: 'وضعیت گزارش‌هایی که ثبت کرده‌اید و پاسخ مسئولین'
    },
    officer: {
        reportsNav: '📥 گزارش‌های ارجاعی',
        reportsTitle: '📥 گزارش‌های ارجاع‌شده به شما',
        reportsSubtitle: 'گزارش‌های حوزه کاری شما؛ برای پاسخ روی گزارش کلیک کنید'
    }
};

const dashboard = {
    reports: [],
    filtersBound: false,
    listsBound: false,

    // Fetch reports from the server, then render; resolves when done
    async load() {
        this.applyRole();
        this.bindEvents();
        try {
            const { reports } = await api.listReports();
            this.reports = reports;
        } catch (e) {
            if (auth.currentUser) auth.showToast(e.message, 'error');
        }
        this.render();
    },

    render() {
        this.updateStats();
        this.renderActivityList();
        this.renderDepartmentSummary();
        this.filterReports();
    },

    getReport(id) {
        return this.reports.find(r => r.id === id);
    },

    // ---------- Roles ----------

    getRole() {
        const user = auth.getCurrentUser();
        return user ? user.type : null;
    },

    isOfficer(role = this.getRole()) {
        return Object.prototype.hasOwnProperty.call(DEPARTMENT_LABELS, role);
    },

    // Reports the current user is allowed to see
    visibleReports() {
        const user = auth.getCurrentUser();
        if (!user) return [];
        if (user.type === 'admin') return this.reports;
        if (user.type === 'honorary') return this.reports.filter(r => r.createdBy === user.id);
        if (this.isOfficer(user.type)) return this.reports.filter(r => r.assignedTo === user.type);
        return [];
    },

    // Show/hide elements marked with data-roles and set role-specific texts
    applyRole() {
        const role = this.getRole();
        if (!role) return;
        const roleGroup = this.isOfficer(role) ? 'officer' : role;

        document.querySelectorAll('[data-roles]').forEach(el => {
            const roles = el.dataset.roles.split(/\s+/);
            const allowed = roles.includes(role) || (roles.includes('officer') && this.isOfficer(role));
            el.classList.toggle('hidden', !allowed);
        });

        const text = ROLE_TEXT[roleGroup];
        if (text) {
            this.setText('nav-reports', text.reportsNav);
            this.setText('reports-title', text.reportsTitle);
            this.setText('reports-subtitle', text.reportsSubtitle);
        }
    },

    canView(view) {
        const link = document.querySelector(`.nav-link[data-view="${view}"]`);
        return !link || !link.classList.contains('hidden');
    },

    setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    },

    // ---------- Events ----------

    bindEvents() {
        if (!this.filtersBound) {
            this.filtersBound = true;
            ['filter-status', 'filter-type', 'filter-department'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.addEventListener('change', () => this.filterReports());
            });
        }

        if (!this.listsBound) {
            this.listsBound = true;
            ['reports-container', 'activity-list'].forEach(id => {
                const container = document.getElementById(id);
                if (!container) return;
                container.addEventListener('click', (e) => {
                    const card = e.target.closest('[data-report-id]');
                    if (card) reportDetail.open(card.dataset.reportId);
                });
            });
        }
    },

    // ---------- Rendering ----------

    updateStats() {
        const reports = this.visibleReports();
        const answered = reports.filter(r => r.status === 'answered').length;
        const caravans = new Set(reports.map(r => r.caravan)).size;

        this.setText('total-reports', reports.length);
        this.setText('pending-reports', reports.length - answered);
        this.setText('answered-reports', answered);
        this.setText('caravan-count', caravans);
    },

    filterReports() {
        const statusFilter = document.getElementById('filter-status').value;
        const typeFilter = document.getElementById('filter-type').value;
        const deptSelect = document.getElementById('filter-department');
        const deptFilter = deptSelect && this.getRole() === 'admin' ? deptSelect.value : 'all';

        let filtered = this.visibleReports();

        if (statusFilter !== 'all') filtered = filtered.filter(r => r.status === statusFilter);
        if (typeFilter !== 'all') filtered = filtered.filter(r => r.type === typeFilter);
        if (deptFilter !== 'all') filtered = filtered.filter(r => r.assignedTo === deptFilter);

        this.renderReportsList(filtered);
    },

    sortNewestFirst(reports) {
        return [...reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    statusBadge(status, small = false) {
        const label = STATUS_LABELS[status] || status;
        const icon = small ? `${STATUS_ICONS[status] || ''} ` : '';
        return `<span class="status-badge status-${status.replace('_', '-')}"${small ? ' style="font-size: 0.75rem;"' : ''}>${icon}${label}</span>`;
    },

    truncate(text, max) {
        const value = text || '';
        return this.escapeHtml(value.length > max ? value.substring(0, max) + '...' : value);
    },

    renderReportsList(reports) {
        const container = document.getElementById('reports-container');
        if (!container) return;

        if (reports.length === 0) {
            container.innerHTML = '<p class="no-reports">گزارشی برای نمایش وجود ندارد</p>';
            return;
        }

        const showDept = this.getRole() !== 'honorary';

        container.innerHTML = this.sortNewestFirst(reports).map(report => `
            <div class="report-card" data-report-id="${this.escapeHtml(report.id)}">
                <div class="report-card-header">
                    <div class="report-card-title">
                        <h4>${this.truncate(report.description, 100)}</h4>
                        <div class="report-card-meta">
                            <span class="report-meta-item">🚗 ${this.escapeHtml(report.caravan)}</span>
                            <span class="report-meta-item">📍 ${this.escapeHtml(report.region)}</span>
                            <span class="report-meta-item">🏷️ ${this.getTypeLabel(report.type)}</span>
                            ${showDept ? `<span class="report-meta-item">👤 ${this.getDepartmentLabel(report.assignedTo)}</span>` : ''}
                        </div>
                    </div>
                    ${this.statusBadge(report.status)}
                </div>
                <div class="report-card-meta">
                    <span>📅 ${this.formatDate(report.createdAt)}</span>
                    <span>کد: ${this.escapeHtml(report.id)}</span>
                </div>
                ${report.reply ? `
                    <div class="reply-section">
                        <h5>📌 پاسخ مسئول:</h5>
                        <p style="font-size: 0.9rem;">${this.truncate(report.reply, 150)}</p>
                    </div>
                ` : ''}
            </div>
        `).join('');
    },

    renderActivityList() {
        const container = document.getElementById('activity-list');
        if (!container) return;

        const recent = this.sortNewestFirst(this.visibleReports()).slice(0, 5);

        if (recent.length === 0) {
            container.innerHTML = '<p class="no-activity">هنوز فعالیتی ثبت نشده است</p>';
            return;
        }

        container.innerHTML = recent.map(report => `
            <div class="activity-item" data-report-id="${this.escapeHtml(report.id)}" style="cursor: pointer;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: var(--spacing-sm);">
                    <div>
                        <p><strong>${this.truncate(report.description, 80)}</strong></p>
                        <p style="font-size: 0.875rem; color: var(--text-light); margin-top: var(--spacing-xs)">
                            🚗 ${this.escapeHtml(report.caravan)} • ${this.getTypeLabel(report.type)}
                        </p>
                    </div>
                    ${this.statusBadge(report.status, true)}
                </div>
            </div>
        `).join('');
    },

    // Admin only: open/answered counts per department
    renderDepartmentSummary() {
        const container = document.getElementById('department-summary-body');
        if (!container || this.getRole() !== 'admin') return;

        container.innerHTML = Object.keys(DEPARTMENT_LABELS).map(dept => {
            const reports = this.reports.filter(r => r.assignedTo === dept);
            const count = status => reports.filter(r => r.status === status).length;
            return `
                <tr>
                    <td>${DEPARTMENT_LABELS[dept]}</td>
                    <td>${count('pending')}</td>
                    <td>${count('in_review')}</td>
                    <td>${count('answered')}</td>
                    <td>${reports.length}</td>
                </tr>
            `;
        }).join('');
    },

    // ---------- Labels / helpers ----------

    getTypeLabel(type) {
        const labels = {
            'registration': 'فرآیند ثبت‌نام',
            'flight': 'پرواز',
            'food': 'تغذیه',
            'accommodation': 'اسکان',
            'transport': 'نقل‌قول',
            'shopping': 'خرید',
            'other': 'سایر'
        };
        return labels[type] || this.escapeHtml(type);
    },

    getDepartmentLabel(dept) {
        return DEPARTMENT_LABELS[dept] || 'ارجاع نشده';
    },

    formatDate(iso, withTime = false) {
        const date = new Date(iso);
        return withTime ? date.toLocaleString('fa-IR') : date.toLocaleDateString('fa-IR');
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text == null ? '' : String(text);
        return div.innerHTML.replace(/"/g, '&quot;');
    }
};

if (typeof window !== 'undefined') {
    window.dashboard = dashboard;
}
