// Management dashboard (admin & coordinator): figures, charts and lists built from
// all reports plus the caravans, members and invites.

const adminDashboard = {
    data: null,
    bound: false,

    async load() {
        this.bind();
        this.setText('admin-today', new Date().toLocaleDateString('fa-IR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
        try {
            const [team, invites] = await Promise.all([api.listCaravans(), api.listInvites(), dashboard.ready]);
            this.data = { caravans: team.caravans, unassigned: team.unassigned, invites: invites.invites };
        } catch (e) {
            if (auth.currentUser) auth.showToast(e.message, 'error');
        }
        this.render();
    },

    bind() {
        if (this.bound) return;
        this.bound = true;
        const view = document.getElementById('view-admin');
        view.addEventListener('click', (e) => {
            const report = e.target.closest('[data-report-id]');
            if (report) return reportDetail.open(report.dataset.reportId);
            const go = e.target.closest('[data-go]');
            if (go) {
                e.preventDefault();
                router.navigateTo(go.dataset.go);
                if (go.dataset.go === 'reports') {
                    document.getElementById('filter-urgent').checked = go.dataset.filter === 'urgent';
                    document.getElementById('filter-status').value = 'all';
                    dashboard.filterReports();
                }
            }
        });
        document.getElementById('admin-refresh').addEventListener('click', async () => {
            await dashboard.load();
            await this.load();
            auth.showToast('داشبورد به‌روز شد.');
        });
    },

    render() {
        if (!document.getElementById('view-admin')) return;
        const reports = dashboard.reports || [];
        const team = this.data || { caravans: [], unassigned: [], invites: [] };

        this.renderKpis(reports, team);
        this.renderTrend(reports);
        this.renderBars('admin-by-category', this.countBy(reports, r => r.category), CATEGORY_LABELS);
        this.renderBars('admin-by-stage', this.countBy(reports, r => r.stage), STAGE_LABELS, { keepOrder: true });
        this.renderBars('admin-by-type', this.countBy(reports, r => r.type), TYPE_LABELS, { limit: 8 });
        this.renderBars('admin-by-province', this.countBy(reports, r => r.province), null, { limit: 8 });
        this.renderBars('admin-by-hotel', this.countBy(reports, r => dashboard.hotelLabel(r)), null, { limit: 10, html: true });
        this.renderDepartments(reports);
        this.renderUrgent(reports);
        this.renderCoverage(team);
    },

    // ---------- Figures ----------

    renderKpis(reports, team) {
        const open = reports.filter(r => r.status !== 'answered');
        const urgentOpen = open.filter(r => r.urgent);
        const answered = reports.filter(r => r.status === 'answered');
        const weekAgo = Date.now() - 7 * 864e5;
        const lastWeek = reports.filter(r => new Date(r.createdAt).getTime() >= weekAgo).length;
        const members = team.caravans.reduce((n, c) => n + c.members.length, 0);
        const capacity = team.caravans.length * MEMBERS_PER_GENDER * 2;
        const openInvites = team.invites.filter(i => !i.usedBy).length;
        const fullCaravans = team.caravans.filter(c => c.members.length >= MEMBERS_PER_GENDER * 2).length;
        const avg = this.averageResponse(answered);

        const fa = n => Number(n).toLocaleString('fa-IR');
        const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

        const cards = [
            { icon: 'files', label: 'کل گزارش‌ها', value: fa(reports.length), sub: `${fa(lastWeek)} گزارش در ۷ روز اخیر`, go: 'reports' },
            { icon: 'hourglass', label: 'باز (بدون پاسخ)', value: fa(open.length), sub: `${fa(reports.filter(r => r.status === 'pending').length)} هنوز بررسی نشده`, tone: 'pending', go: 'reports' },
            { icon: 'siren', label: 'فوریِ باز', value: fa(urgentOpen.length), sub: urgentOpen.length ? 'نیاز به رسیدگی فوری' : 'مورد فوری بازی نیست', tone: urgentOpen.length ? 'danger' : '', go: 'reports', filter: 'urgent' },
            { icon: 'circle-check', label: 'نرخ پاسخ‌گویی', value: `${fa(pct(answered.length, reports.length))}٪`, sub: avg ? `میانگین زمان پاسخ: ${avg}` : 'هنوز پاسخی ثبت نشده', tone: 'success' },
            { icon: 'users', label: 'همکاران افتخاری', value: fa(members), sub: capacity ? `${fa(pct(members, capacity))}٪ از ظرفیت ${fa(capacity)} نفر` : 'هنوز کاروانی ثبت نشده', go: 'team' },
            { icon: 'bus', label: 'کاروان‌ها', value: fa(team.caravans.length), sub: `${fa(fullCaravans)} کاروان کامل · ${fa(openInvites)} دعوت باز`, go: 'team' }
        ];

        document.getElementById('admin-kpis').innerHTML = cards.map(c => {
            const open = c.go
                ? `<a href="#" class="kpi-card is-link${c.tone ? ' is-' + c.tone : ''}" data-go="${c.go}"${c.filter ? ` data-filter="${c.filter}"` : ''}>`
                : `<div class="kpi-card${c.tone ? ' is-' + c.tone : ''}">`;
            return `${open}
                <span class="kpi-icon">${icon(c.icon)}</span>
                <span class="kpi-label">${c.label}</span>
                <span class="kpi-value">${c.value}</span>
                <span class="kpi-sub">${c.sub}</span>
            ${c.go ? '</a>' : '</div>'}`;
        }).join('');
    },

    // Time from creation to the first reply, from the report history
    responseHours(report) {
        const reply = (report.history || []).find(h => h.action === 'ثبت پاسخ');
        const end = new Date(reply ? reply.at : report.updatedAt).getTime();
        return Math.max(0, (end - new Date(report.createdAt).getTime()) / 36e5);
    },

    averageResponse(answered) {
        if (answered.length === 0) return '';
        const hours = answered.reduce((n, r) => n + this.responseHours(r), 0) / answered.length;
        return this.formatHours(hours);
    },

    formatHours(hours) {
        if (hours < 1) return 'کمتر از یک ساعت';
        if (hours < 48) return `${Math.round(hours).toLocaleString('fa-IR')} ساعت`;
        return `${Math.round(hours / 24).toLocaleString('fa-IR')} روز`;
    },

    countBy(list, keyFn) {
        const counts = {};
        list.forEach(item => {
            const key = keyFn(item);
            if (key) counts[key] = (counts[key] || 0) + 1;
        });
        return counts;
    },

    // ---------- Charts ----------

    // Reports per day for the last 14 days
    renderTrend(reports) {
        const days = [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        for (let i = 13; i >= 0; i--) {
            const day = new Date(today.getTime() - i * 864e5);
            days.push({ day, total: 0, urgent: 0 });
        }
        reports.forEach(r => {
            const d = new Date(r.createdAt);
            d.setHours(0, 0, 0, 0);
            const slot = days.find(x => x.day.getTime() === d.getTime());
            if (slot) { slot.total++; if (r.urgent) slot.urgent++; }
        });
        const max = Math.max(1, ...days.map(d => d.total));
        const total = days.reduce((n, d) => n + d.total, 0);

        document.getElementById('admin-trend').innerHTML = total === 0
            ? '<p class="chart-empty">در ۱۴ روز اخیر گزارشی ثبت نشده است.</p>'
            : `<div class="trend-chart">${days.map(d => `
                <div class="trend-col" title="${d.day.toLocaleDateString('fa-IR')}: ${d.total.toLocaleString('fa-IR')} گزارش">
                    <span class="trend-value">${d.total ? d.total.toLocaleString('fa-IR') : ''}</span>
                    <div class="trend-bar" style="height:${(d.total / max) * 100}%">
                        ${d.urgent ? `<div class="trend-urgent" style="height:${(d.urgent / d.total) * 100}%"></div>` : ''}
                    </div>
                    <span class="trend-day">${d.day.toLocaleDateString('fa-IR', { day: 'numeric' })}</span>
                </div>`).join('')}</div>
               <p class="chart-legend"><span class="legend-dot"></span> همه گزارش‌ها <span class="legend-dot is-urgent"></span> فوری</p>`;
    },

    renderBars(id, counts, labels, options = {}) {
        const el = document.getElementById(id);
        if (!el) return;
        let entries = options.keepOrder && labels
            ? Object.keys(labels).map(k => [k, counts[k] || 0]).filter(([, n]) => n > 0)
            : Object.entries(counts).sort((a, b) => b[1] - a[1]);
        if (options.limit) entries = entries.slice(0, options.limit);
        if (entries.length === 0) {
            el.innerHTML = '<p class="chart-empty">هنوز داده‌ای نیست.</p>';
            return;
        }
        const max = Math.max(...entries.map(([, n]) => n));
        el.innerHTML = entries.map(([key, n]) => `
            <div class="bar-row">
                <span class="bar-label">${options.html ? key : dashboard.escapeHtml(labels ? labels[key] || key : key)}</span>
                <span class="bar-track"><span class="bar-fill" style="width:${(n / max) * 100}%"></span></span>
                <span class="bar-value">${n.toLocaleString('fa-IR')}</span>
            </div>`).join('');
    },

    // ---------- Tables and lists ----------

    renderDepartments(reports) {
        const rows = Object.keys(DEPARTMENT_LABELS).map(dept => {
            const list = reports.filter(r => r.assignedTo === dept);
            const open = list.filter(r => r.status !== 'answered');
            const answered = list.filter(r => r.status === 'answered');
            return { dept, total: list.length, open: open.length, urgent: open.filter(r => r.urgent).length, answered: answered.length, avg: this.averageResponse(answered) };
        });
        const fa = n => n.toLocaleString('fa-IR');
        document.getElementById('admin-departments').innerHTML = rows.map(r => `
            <tr>
                <td>${DEPARTMENT_LABELS[r.dept]}</td>
                <td>${r.open ? `<strong>${fa(r.open)}</strong>` : '۰'}</td>
                <td>${r.urgent ? `<span class="urgent-badge">${icon('siren')}${fa(r.urgent)}</span>` : '—'}</td>
                <td>${fa(r.answered)}</td>
                <td>${r.avg || '—'}</td>
                <td>${fa(r.total)}</td>
            </tr>`).join('');
        labelCells(document.getElementById('admin-departments'));
    },

    renderUrgent(reports) {
        const urgent = reports.filter(r => r.urgent && r.status !== 'answered')
            .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        const el = document.getElementById('admin-urgent');
        if (urgent.length === 0) {
            el.innerHTML = `<p class="chart-empty">${icon('circle-check')}گزارش فوری بی‌پاسخی وجود ندارد.</p>`;
            return;
        }
        el.innerHTML = urgent.slice(0, 6).map(r => `
            <div class="urgent-item" data-report-id="${dashboard.escapeHtml(r.id)}">
                <p><strong>${dashboard.truncate(r.description, 90)}</strong></p>
                <p class="urgent-meta"><span>${icon('bus')}${dashboard.escapeHtml(r.caravan)}</span><span>${icon('user')}${dashboard.getDepartmentLabel(r.assignedTo)}</span><span>${icon('clock')}${this.formatHours((Date.now() - new Date(r.createdAt)) / 36e5)} پیش</span></p>
            </div>`).join('')
            + (urgent.length > 6 ? `<a href="#" class="btn-link" data-go="reports" data-filter="urgent">همه ${urgent.length.toLocaleString('fa-IR')} مورد فوری ${icon('chevron-left')}</a>` : '');
    },

    renderCoverage(team) {
        const el = document.getElementById('admin-coverage');
        if (team.caravans.length === 0) {
            el.innerHTML = '<p class="chart-empty">هنوز کاروانی ثبت نشده است. از «ورود از اکسل» یا «کاروان‌ها و همکاران» شروع کنید.</p>';
            return;
        }
        const need = MEMBERS_PER_GENDER * 2;
        const groups = { full: 0, partial: 0, empty: 0 };
        team.caravans.forEach(c => {
            const n = c.members.length;
            groups[n >= need ? 'full' : n > 0 ? 'partial' : 'empty']++;
        });
        const total = team.caravans.length;
        const fa = n => n.toLocaleString('fa-IR');
        const seg = (key, cls) => (groups[key] ? `<span class="stack-seg ${cls}" style="width:${(groups[key] / total) * 100}%"></span>` : '');

        // Caravans that still need people, fewest members first
        const missing = team.caravans
            .map(c => ({ c, n: c.members.length }))
            .filter(x => x.n < need)
            .sort((a, b) => a.n - b.n)
            .slice(0, 5);

        el.innerHTML = `
            <div class="stack-bar">${seg('full', 'is-full')}${seg('partial', 'is-partial')}${seg('empty', 'is-empty')}</div>
            <p class="chart-legend">
                <span class="legend-dot is-full"></span> کامل (${fa(groups.full)})
                <span class="legend-dot is-partial"></span> ناقص (${fa(groups.partial)})
                <span class="legend-dot is-empty"></span> بدون همکار (${fa(groups.empty)})
            </p>
            ${missing.length ? `<ul class="coverage-list">${missing.map(x => `
                <li><span>${dashboard.escapeHtml(x.c.name)} <small>(${dashboard.escapeHtml(x.c.province)})</small></span><span class="count-chip">${fa(x.n)} از ${fa(need)}</span></li>`).join('')}
            </ul>` : ''}
            ${team.unassigned.length ? `<p class="field-hint">${icon('circle-alert')} ${fa(team.unassigned.length)} همکار به کاروانی وصل نیست.</p>` : ''}
            <a href="#" class="btn-link" data-go="team">مدیریت کاروان‌ها و دعوت‌ها ${icon('chevron-left')}</a>`;
    },

    setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }
};

if (typeof window !== 'undefined') {
    window.adminDashboard = adminDashboard;
}
