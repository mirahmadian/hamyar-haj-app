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

    // Sees every report (by permission, not by role)
    isManager() {
        return hasPerm('reports_all');
    },

    // Roles that receive referred reports
    isOfficer(role = this.getRole()) {
        return Object.prototype.hasOwnProperty.call(DEPARTMENT_LABELS, role);
    },

    // Reports the current user is allowed to see
    visibleReports() {
        const user = auth.getCurrentUser();
        if (!user) return [];
        if (this.isManager()) return this.reports;
        if (user.type === 'honorary') return this.reports.filter(r => r.createdBy === user.id);
        if (this.isOfficer(user.type)) return this.reports.filter(r => r.assignedTo === user.type);
        return [];
    },

    // Show/hide elements marked with data-roles and set role-specific texts
    applyRole() {
        const role = this.getRole();
        if (!role) return;
        const roleGroup = this.isManager() ? 'manager' : this.isOfficer(role) ? 'officer' : role;

        // data-roles: shown to these roles; data-perm: shown with any of these permissions ("any" = any at all)
        document.querySelectorAll('[data-roles], [data-perm]').forEach(el => {
            let allowed = false;
            if (el.dataset.roles) {
                const roles = el.dataset.roles.split(/\s+/);
                allowed = roles.includes(role)
                    || (roles.includes('officer') && this.isOfficer(role) && !this.isManager())
                    || (roles.includes('manager') && this.isManager());
            }
            if (!allowed && el.dataset.perm) {
                const user = auth.getCurrentUser();
                allowed = el.dataset.perm.split(/\s+/).some(p => p === 'superadmin' ? !!(user && user.superadmin)
                    : p === 'any' ? !!(user && (user.superadmin || (user.permissions || []).length))
                    : hasPerm(p));
            }
            el.classList.toggle('hidden', !allowed);
        });

        const text = ROLE_TEXT[roleGroup];
        if (text) {
            this.setText('nav-reports', text.reportsNav);
            this.setText('tab-reports', text.reportsTab);
            this.setText('reports-title', text.reportsTitle);
            this.setText('reports-subtitle', text.reportsSubtitle);
            this.setText('home-sub', text.homeSub);
        }
    },

    // The management dashboard if allowed, home for staff and officers, otherwise the first page the account may open
    homeView() {
        if (hasPerm('dashboard')) return 'admin';
        if (this.canView('home')) return 'home';
        const first = document.querySelector('.sidebar .nav-link[data-view]:not(.hidden)');
        return first ? first.dataset.view : 'home';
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

            // Status tabs drive the (hidden) status select
            const tabs = document.getElementById('status-tabs');
            if (tabs) tabs.addEventListener('click', (e) => {
                const tab = e.target.closest('[data-status]');
                if (!tab) return;
                document.getElementById('filter-status').value = tab.dataset.status;
                this.filterReports();
            });

            const toggle = document.querySelector('[data-filter-toggle]');
            if (toggle) toggle.addEventListener('click', () => {
                const panel = document.getElementById('filter-panel');
                const open = !panel.classList.contains('is-open');
                panel.classList.toggle('is-open', open);
                toggle.setAttribute('aria-expanded', String(open));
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
                // Cards are focusable: Enter opens them too
                container.addEventListener('keydown', (e) => {
                    const card = e.target.closest('[data-report-id]');
                    if (card && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        reportDetail.open(card.dataset.reportId);
                    }
                });
            });

            const banner = document.getElementById('honorary-updates');
            if (banner) banner.addEventListener('click', (e) => {
                if (e.target.closest('[data-go-reports]')) router.navigateTo('reports');
            });

            // Home: stat cards and the urgent strip open the list already filtered
            const home = document.getElementById('view-home');
            if (home) home.addEventListener('click', (e) => {
                const stat = e.target.closest('[data-filter-status]');
                const urgent = e.target.closest('[data-filter-urgent]');
                if (!stat && !urgent) return;
                this.showReports(stat ? stat.dataset.filterStatus : 'all', !!urgent);
            });
        }
    },

    // Open the reports list with a status filter (and optionally only urgent ones)
    showReports(status = 'all', urgentOnly = false) {
        router.navigateTo('reports');
        document.getElementById('filter-status').value = status;
        document.getElementById('filter-urgent').checked = urgentOnly;
        this.filterReports();
    },

    // ---------- Rendering ----------

    updateStats() {
        const reports = this.visibleReports();
        const count = status => reports.filter(r => r.status === status).length;
        const fa = n => n.toLocaleString('fa-IR');

        this.setText('total-reports', fa(reports.length));
        this.setText('pending-reports', fa(count('pending')));
        this.setText('review-reports', fa(count('in_review')));
        this.setText('answered-reports', fa(count('answered')));

        // Open urgent reports: a strip on the home page for officers and staff
        const urgentOpen = reports.filter(r => r.urgent && r.status !== 'answered').length;
        const strip = document.getElementById('home-urgent');
        if (strip) {
            strip.classList.toggle('hidden', urgentOpen === 0);
            strip.innerHTML = urgentOpen
                ? `${icon('siren')}<span>${fa(urgentOpen)} گزارش فوری هنوز پاسخ نگرفته است</span>${icon('chevron-left')}`
                : '';
        }
    },

    filterReports() {
        const statusFilter = document.getElementById('filter-status').value;
        const typeFilter = document.getElementById('filter-type').value;
        const deptSelect = document.getElementById('filter-department');
        const deptFilter = deptSelect && this.isManager() ? deptSelect.value : 'all';
        const categoryFilter = document.getElementById('filter-category').value;
        const urgentOnly = document.getElementById('filter-urgent').checked;

        let filtered = this.visibleReports();

        if (categoryFilter !== 'all') filtered = filtered.filter(r => r.category === categoryFilter);
        if (urgentOnly) filtered = filtered.filter(r => r.urgent);
        if (typeFilter !== 'all') filtered = filtered.filter(r => r.type === typeFilter);
        if (deptFilter !== 'all') filtered = filtered.filter(r => r.assignedTo === deptFilter);

        this.renderStatusTabs(filtered, statusFilter);
        const otherFilters = categoryFilter !== 'all' || urgentOnly || typeFilter !== 'all' || deptFilter !== 'all';
        const dot = document.getElementById('filter-dot');
        if (dot) dot.classList.toggle('hidden', !otherFilters);

        if (statusFilter !== 'all') filtered = filtered.filter(r => r.status === statusFilter);

        this.renderReportsList(filtered);
    },

    // Tabs show how many reports each status has under the other filters
    renderStatusTabs(reports, active) {
        document.querySelectorAll('#status-tabs [data-status]').forEach(tab => {
            const status = tab.dataset.status;
            const n = status === 'all' ? reports.length : reports.filter(r => r.status === status).length;
            tab.classList.toggle('is-active', status === active);
            tab.setAttribute('aria-selected', String(status === active));
            const count = tab.querySelector('.tab-count');
            if (count) count.textContent = n ? n.toLocaleString('fa-IR') : '';
        });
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
        return `<span class="update-badge">${icon('bell')}${report.reply ? 'پاسخ تازه' : 'وضعیت تازه'}</span>`;
    },

    // Banner on home, count on the bell and on the reports menu item
    renderUpdates() {
        const banner = document.getElementById('honorary-updates');
        const count = this.getRole() === 'honorary' ? this.visibleReports().filter(r => this.hasUpdate(r)).length : 0;
        const fa = count.toLocaleString('fa-IR');

        const bell = document.getElementById('bell-count');
        if (bell) {
            bell.textContent = fa;
            bell.classList.toggle('hidden', count === 0);
        }
        const navCount = document.getElementById('nav-reports-count');
        if (navCount) {
            navCount.textContent = fa;
            navCount.classList.toggle('hidden', count === 0);
        }

        if (!banner) return;
        banner.classList.toggle('hidden', count === 0);
        if (count === 0) return;
        banner.innerHTML = `
            <span class="banner-icon">${icon('bell')}</span>
            <span>${fa} گزارش شما پاسخ یا وضعیت تازه دارد.</span>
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
            const done = i < current || (step.status === 'answered' && i === current);
            const at = withDates && i <= current ? this.statusTime(report, step.status) : null;
            return `<li class="${state}"><span class="step-dot">${done ? icon('check') : (i + 1).toLocaleString('fa-IR')}</span>
                <span class="step-label">${step.label}</span>${at ? `<small>${this.formatDate(at, true)}</small>` : ''}</li>`;
        }).join('')}</ol>`;
    },

    hotelLabel(report) {
        if (!report.hotel) return '';
        const city = CITY_LABELS[report.stage];
        return this.escapeHtml(report.hotel) + (city ? ` (${city})` : '');
    },

    urgentBadge(report) {
        return report.urgent ? `<span class="urgent-badge">${icon('siren')}فوری</span>` : '';
    },

    statusBadge(status) {
        const label = STATUS_LABELS[status] || status;
        return `<span class="status-badge status-${status.replace('_', '-')}">${label}</span>`;
    },

    truncate(text, max) {
        const value = text || '';
        return this.escapeHtml(value.length > max ? value.substring(0, max) + '…' : value);
    },

    metaItem(iconName, html) {
        return `<span class="report-meta-item">${icon(iconName)}${html}</span>`;
    },

    renderReportsList(reports) {
        const container = document.getElementById('reports-container');
        if (!container) return;

        if (reports.length === 0) {
            const none = this.visibleReports().length === 0;
            container.innerHTML = `<div class="empty-state">${icon(none ? 'inbox' : 'search')}
                <strong>${none ? 'هنوز گزارشی ثبت نشده است' : 'گزارشی با این فیلترها پیدا نشد'}</strong>
                <span>${none
                    ? (this.getRole() === 'honorary' ? 'از دکمه «ثبت گزارش» اولین گزارش خود را بفرستید.' : 'گزارش‌های تازه اینجا نمایش داده می‌شوند.')
                    : 'فیلترها را تغییر دهید.'}</span></div>`;
            return;
        }

        const honorary = this.getRole() === 'honorary';
        const esc = v => this.escapeHtml(v);

        container.innerHTML = this.sortReports(reports).map(report => `
            <article class="report-card${report.urgent ? ' is-urgent' : ''}${this.hasUpdate(report) ? ' has-update' : ''}" data-report-id="${esc(report.id)}" data-status="${esc(report.status)}" tabindex="0">
                <div class="report-card-top">
                    ${this.statusBadge(report.status)}${this.urgentBadge(report)}${this.updateBadge(report)}
                    <span class="report-code">${esc(report.id)}</span>
                </div>
                <h4 class="report-card-title">${this.truncate(report.description, 160)}</h4>
                <div class="report-card-meta">
                    ${this.metaItem('tag', this.getTypeLabel(report.type))}
                    ${report.stage ? this.metaItem('route', this.getStageLabel(report.stage)) : ''}
                    ${honorary ? '' : this.metaItem('bus', esc(report.caravan))}
                    ${report.hotel ? this.metaItem('hotel', this.hotelLabel(report)) : ''}
                    ${report.region ? this.metaItem('map-pin', esc(report.region)) : ''}
                </div>
                ${honorary ? this.progressSteps(report) : ''}
                ${report.reply ? `
                    <div class="reply-preview">${icon('message-square-text')}
                        <p><strong>پاسخ مسئول:</strong> ${this.truncate(report.reply, 140)}</p>
                    </div>` : ''}
                <div class="report-card-foot">
                    ${this.metaItem('calendar', this.formatDate(report.createdAt))}
                    ${honorary
                        ? (report.category ? this.metaItem('folder', this.getCategoryLabel(report.category)) : '')
                        : this.metaItem('user', this.getDepartmentLabel(report.assignedTo))}
                </div>
            </article>
        `).join('');
    },

    renderActivityList() {
        const container = document.getElementById('activity-list');
        if (!container) return;

        const recent = this.sortReports(this.visibleReports()).slice(0, 5);

        if (recent.length === 0) {
            container.innerHTML = `<p class="no-activity">${this.getRole() === 'honorary'
                ? 'هنوز گزارشی ثبت نکرده‌اید.'
                : 'هنوز فعالیتی ثبت نشده است'}</p>`;
            return;
        }

        container.innerHTML = recent.map(report => {
            const urgentOpen = report.urgent && report.status !== 'answered';
            const tone = urgentOpen ? 'urgent' : STATUS_TONES[report.status] || 'neutral';
            const iconName = urgentOpen ? 'siren' : STATUS_ICONS[report.status] || 'file-text';
            return `
            <div class="activity-item" data-report-id="${this.escapeHtml(report.id)}" tabindex="0" role="button">
                <span class="activity-dot tone-${tone}">${icon(iconName)}</span>
                <div class="activity-body">
                    <p class="activity-title">${this.truncate(report.description, 90)}</p>
                    <p class="activity-meta">${this.updateBadge(report)} ${STATUS_LABELS[report.status] || ''} · ${this.getTypeLabel(report.type)} · ${this.formatDate(report.createdAt)}</p>
                </div>
                ${icon('chevron-left', 'chev')}
            </div>`;
        }).join('');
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
        labelCells(container);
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
