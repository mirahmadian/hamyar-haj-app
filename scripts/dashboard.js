// Dashboard Module

const dashboard = {
    reports: [],
    filtersBound: false,
    listsBound: false,

    // Fetch reports from the server, then render; resolves when done
    load() {
        this.ready = this.fetchAndRender();
        return this.ready;
    },

    async fetchAndRender() {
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
        this.renderUpdates();
        this.filterReports();
        if (window.adminDashboard && this.isManager()) adminDashboard.render();
    },

    getReport(id) {
        return this.reports.find(r => r.id === id);
    },

    // ---------- Roles ----------

    getRole() {
        const user = auth.getCurrentUser();
        return user ? user.type : null;
    },

    isManager(role = this.getRole()) {
        return MANAGER_ROLES.includes(role);
    },

    // Department officers (the coordinator is a manager, not an officer)
    isOfficer(role = this.getRole()) {
        return role !== 'coordinator' && Object.prototype.hasOwnProperty.call(DEPARTMENT_LABELS, role);
    },

    // Reports the current user is allowed to see
    visibleReports() {
        const user = auth.getCurrentUser();
        if (!user) return [];
        if (this.isManager(user.type)) return this.reports;
        if (user.type === 'honorary') return this.reports.filter(r => r.createdBy === user.id);
        if (this.isOfficer(user.type)) return this.reports.filter(r => r.assignedTo === user.type);
        return [];
    },

    // Show/hide elements marked with data-roles and set role-specific texts
    applyRole() {
        const role = this.getRole();
        if (!role) return;
        const roleGroup = this.isManager(role) ? 'manager' : this.isOfficer(role) ? 'officer' : role;

        document.querySelectorAll('[data-roles]').forEach(el => {
            const roles = el.dataset.roles.split(/\s+/);
            const allowed = roles.includes(role)
                || (roles.includes('officer') && this.isOfficer(role))
                || (roles.includes('manager') && this.isManager(role));
            el.classList.toggle('hidden', !allowed);
        });

        const text = ROLE_TEXT[roleGroup];
        if (text) {
            this.setText('nav-reports', text.reportsNav);
            this.setText('reports-title', text.reportsTitle);
            this.setText('reports-subtitle', text.reportsSubtitle);
        }
    },

    // Managers start on the management dashboard, everyone else on home
    homeView() {
        return this.isManager() ? 'admin' : 'home';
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
            fillSelect(document.getElementById('filter-category'), CATEGORY_LABELS, { value: 'all', label: 'همه' });
            fillSelect(document.getElementById('filter-type'), TYPE_LABELS, { value: 'all', label: 'همه' });
            fillSelect(document.getElementById('filter-department'), DEPARTMENT_LABELS, { value: 'all', label: 'همه' });
            ['filter-status', 'filter-category', 'filter-type', 'filter-department', 'filter-urgent'].forEach(id => {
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

            const banner = document.getElementById('honorary-updates');
            if (banner) banner.addEventListener('click', (e) => {
                if (e.target.closest('[data-go-reports]')) router.navigateTo('reports');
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
        const deptFilter = deptSelect && this.isManager() ? deptSelect.value : 'all';
        const categoryFilter = document.getElementById('filter-category').value;
        const urgentOnly = document.getElementById('filter-urgent').checked;

        let filtered = this.visibleReports();

        if (statusFilter !== 'all') filtered = filtered.filter(r => r.status === statusFilter);
        if (categoryFilter !== 'all') filtered = filtered.filter(r => r.category === categoryFilter);
        if (urgentOnly) filtered = filtered.filter(r => r.urgent);
        if (typeFilter !== 'all') filtered = filtered.filter(r => r.type === typeFilter);
        if (deptFilter !== 'all') filtered = filtered.filter(r => r.assignedTo === deptFilter);

        this.renderReportsList(filtered);
    },

    // Open urgent reports first, then newest first
    sortReports(reports) {
        const urgentOpen = r => (r.urgent && r.status !== 'answered' ? 1 : 0);
        return [...reports].sort((a, b) => urgentOpen(b) - urgentOpen(a) || new Date(b.createdAt) - new Date(a.createdAt));
    },

    // ---------- Progress and new replies (honorary staff) ----------

    // Which report versions this user has already opened, kept on this device
    seenStore() {
        const user = auth.getCurrentUser();
        const key = user ? 'hamyarSeen:' + user.id : '';
        if (this.seenKey !== key) {
            this.seenKey = key;
            try { this.seen = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { this.seen = {}; }
        }
        return this.seen;
    },

    markSeen(report) {
        if (this.getRole() !== 'honorary' || !this.hasUpdate(report)) return;
        const seen = this.seenStore();
        seen[report.id] = report.updatedAt;
        try { localStorage.setItem(this.seenKey, JSON.stringify(seen)); } catch (e) { /* kept in memory */ }
        this.renderUpdates();
        this.renderActivityList();
        this.filterReports();
    },

    // Something changed (reply or status) since the honorary staff member last opened it
    hasUpdate(report) {
        if (this.getRole() !== 'honorary' || report.updatedAt === report.createdAt) return false;
        return this.seenStore()[report.id] !== report.updatedAt;
    },

    updateBadge(report) {
        if (!this.hasUpdate(report)) return '';
        return `<span class="update-badge">🔔 ${report.reply ? 'پاسخ تازه' : 'وضعیت تازه'}</span>`;
    },

    renderUpdates() {
        const banner = document.getElementById('honorary-updates');
        if (!banner) return;
        const count = this.getRole() === 'honorary' ? this.visibleReports().filter(r => this.hasUpdate(r)).length : 0;
        banner.classList.toggle('hidden', count === 0);
        if (count === 0) return;
        banner.innerHTML = `
            <span>🔔 ${count.toLocaleString('fa-IR')} گزارش شما پاسخ یا وضعیت تازه دارد.</span>
            <button type="button" class="btn btn-primary btn-small" data-go-reports>مشاهده</button>`;
    },

    // When the report reached a status: creation time, or the last history entry setting it
    statusTime(report, status) {
        if (status === 'pending') return report.createdAt;
        const label = `«${STATUS_LABELS[status]}»`;
        const entry = [...(report.history || [])].reverse().find(h => h.action.includes(label));
        return entry ? entry.at : null;
    },

    // ثبت شد → در حال بررسی → پاسخ داده شد
    progressSteps(report, withDates = false) {
        const current = PROGRESS_STEPS.findIndex(step => step.status === report.status);
        return `<ol class="progress-steps${withDates ? '' : ' is-compact'}">${PROGRESS_STEPS.map((step, i) => {
            const state = i < current ? 'is-done' : i === current ? 'is-current' : '';
            const at = withDates && i <= current ? this.statusTime(report, step.status) : null;
            return `<li class="${state}"><span class="step-dot">${i < current || step.status === 'answered' && i === current ? '✓' : (i + 1).toLocaleString('fa-IR')}</span>
                <span class="step-label">${step.label}</span>${at ? `<small>${this.formatDate(at, true)}</small>` : ''}</li>`;
        }).join('')}</ol>`;
    },

    hotelLabel(report) {
        if (!report.hotel) return '';
        const city = CITY_LABELS[report.stage];
        return this.escapeHtml(report.hotel) + (city ? ` (${city})` : '');
    },

    urgentBadge(report) {
        return report.urgent ? '<span class="urgent-badge">🚨 فوری</span>' : '';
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

        const honorary = this.getRole() === 'honorary';
        const showDept = !honorary;

        container.innerHTML = this.sortReports(reports).map(report => `
            <div class="report-card${report.urgent ? ' is-urgent' : ''}${this.hasUpdate(report) ? ' has-update' : ''}" data-report-id="${this.escapeHtml(report.id)}">
                <div class="report-card-header">
                    <div class="report-card-title">
                        <h4>${this.updateBadge(report)}${this.urgentBadge(report)}${this.truncate(report.description, 100)}</h4>
                        <div class="report-card-meta">
                            <span class="report-meta-item">🚗 ${this.escapeHtml(report.caravan)}</span>
                            <span class="report-meta-item">📍 ${this.escapeHtml(report.region)}</span>
                            ${report.category ? `<span class="report-meta-item">📂 ${this.getCategoryLabel(report.category)}</span>` : ''}
                            ${report.stage ? `<span class="report-meta-item">🧭 ${this.getStageLabel(report.stage)}</span>` : ''}
                            ${report.hotel ? `<span class="report-meta-item">🏨 ${this.hotelLabel(report)}</span>` : ''}
                            <span class="report-meta-item">🏷️ ${this.getTypeLabel(report.type)}</span>
                            ${showDept ? `<span class="report-meta-item">👤 ${this.getDepartmentLabel(report.assignedTo)}</span>` : ''}
                        </div>
                    </div>
                    ${this.statusBadge(report.status)}
                </div>
                ${honorary ? this.progressSteps(report) : ''}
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

        const recent = this.sortReports(this.visibleReports()).slice(0, 5);

        if (recent.length === 0) {
            container.innerHTML = '<p class="no-activity">هنوز فعالیتی ثبت نشده است</p>';
            return;
        }

        container.innerHTML = recent.map(report => `
            <div class="activity-item" data-report-id="${this.escapeHtml(report.id)}" style="cursor: pointer;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: var(--spacing-sm);">
                    <div>
                        <p><strong>${this.updateBadge(report)}${this.urgentBadge(report)}${this.truncate(report.description, 80)}</strong></p>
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
        if (!container || !this.isManager()) return;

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
        return TYPE_LABELS[type] || this.escapeHtml(type);
    },

    getCategoryLabel(category) {
        return CATEGORY_LABELS[category] || this.escapeHtml(category);
    },

    getStageLabel(stage) {
        return STAGE_LABELS[stage] || this.escapeHtml(stage);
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
