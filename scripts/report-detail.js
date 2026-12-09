// Report detail modal: view for everyone, manage for admin, respond for officers
const reportDetail = {
    currentId: null,

    init() {
        const modal = document.getElementById('report-modal');
        if (!modal) return;

        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.closest('[data-close-modal]')) this.close();
        });

        modal.addEventListener('submit', (e) => {
            if (e.target.id === 'report-action-form') {
                e.preventDefault();
                this.save();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modal.classList.contains('hidden')) this.close();
        });
    },

    // What the current user may do with a report
    permissions(report) {
        const user = auth.getCurrentUser();
        if (!user) return { view: false };
        if (hasPerm('reports_manage')) return { view: true, manage: true, assign: true };
        const seesAll = hasPerm('reports_all');
        if (dashboard.isOfficer(user.type)) {
            const own = report.assignedTo === user.type;
            return { view: own || seesAll, manage: own, assign: false, returnToCoordinator: own && user.type !== 'coordinator' };
        }
        if (seesAll) return { view: true };
        if (user.type === 'honorary') return { view: report.createdBy === user.id };
        return { view: false };
    },

    // Honorary staff have their reports here already; others fetch the report with its history.
    // Resolves to whether it opened; quiet: no message when it cannot
    async open(id, quiet = false) {
        let report = dashboard.getReport(id);
        if (dashboard.paged()) {
            try {
                report = (await api.getReport(id)).report;
            } catch (e) {
                if (!quiet) auth.showToast(e.message, 'error');
                return false;
            }
        }
        if (!report) return false;

        const perms = this.permissions(report);
        if (!perms.view) {
            if (!quiet) auth.showToast('اجازه مشاهده این گزارش را ندارید.', 'error');
            return false;
        }

        this.currentId = id;
        this.current = report;
        document.getElementById('report-modal-body').innerHTML = this.render(report, perms);
        document.getElementById('report-modal').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        dashboard.markSeen(report);
        return true;
    },

    close() {
        this.currentId = null;
        this.current = null;
        document.getElementById('report-modal').classList.add('hidden');
        document.body.style.overflow = '';
    },

    render(report, perms) {
        const esc = v => dashboard.escapeHtml(v);
        const item = (iconName, label, value) =>
            `<div><dt>${icon(iconName)}${label}</dt><dd>${value}</dd></div>`;

        const info = `
            <div class="detail-header">
                <div>
                    <h2>گزارش <span class="report-code">${esc(report.id)}</span></h2>
                    <p class="detail-date">${icon('calendar')}ثبت: ${dashboard.formatDate(report.createdAt, true)}</p>
                </div>
                <div class="detail-badges">${dashboard.statusBadge(report.status)}${dashboard.urgentBadge(report)}</div>
            </div>

            <div class="detail-progress">${dashboard.progressSteps(report, true)}</div>

            <dl class="detail-grid">
                ${item('map', 'استان', esc(report.province))}
                ${item('bus', 'کاروان', esc(report.caravan))}
                ${item('map-pin', 'منطقه', esc(report.region))}
                ${report.category ? item('folder', 'دسته', dashboard.getCategoryLabel(report.category)) : ''}
                ${report.stage ? item('route', 'مرحله سفر', dashboard.getStageLabel(report.stage)) : ''}
                ${report.hotel ? item('hotel', 'هتل', dashboard.hotelLabel(report)) : ''}
                ${item('tag', 'موضوع', dashboard.getTypeLabel(report.type))}
                ${item('user', 'مسئول رسیدگی', dashboard.getDepartmentLabel(report.assignedTo))}
                ${item('clock', 'آخرین به‌روزرسانی', dashboard.formatDate(report.updatedAt, true))}
            </dl>

            <div class="detail-block">
                <h4>${icon('file-text')}شرح گزارش</h4>
                <p class="detail-text">${esc(report.description)}</p>
            </div>
        `;

        const reply = !perms.manage
            ? `<div class="reply-section${report.reply ? '' : ' is-empty'}">
                   <h5>${icon('message-square-text')}پاسخ مسئول</h5>
                   <p class="detail-text">${report.reply ? esc(report.reply) : 'هنوز پاسخی ثبت نشده است؛ به محض پاسخ مسئول، اینجا نمایش داده می‌شود.'}</p>
               </div>`
            : '';

        return info + reply + (perms.manage ? this.renderActionForm(report, perms) : '') + this.renderHistory(report);
    },

    renderActionForm(report, perms) {
        const statusOptions = Object.keys(STATUS_LABELS).map(s =>
            `<option value="${s}"${s === report.status ? ' selected' : ''}>${STATUS_LABELS[s]}</option>`
        ).join('');

        const deptOptions = Object.keys(DEPARTMENT_LABELS).map(d =>
            `<option value="${d}"${d === report.assignedTo ? ' selected' : ''}>${DEPARTMENT_LABELS[d]}</option>`
        ).join('');

        return `
            <form id="report-action-form" class="detail-block action-form">
                <h4>${perms.assign ? icon('settings') + 'مدیریت و ارجاع گزارش' : icon('pencil') + 'پاسخ به گزارش'}</h4>
                <div class="form-grid">
                    <div class="form-group">
                        <label for="action-status">وضعیت</label>
                        <select id="action-status">${statusOptions}</select>
                    </div>
                    ${perms.assign ? `
                    <div class="form-group">
                        <label for="action-assign">ارجاع به</label>
                        <select id="action-assign">${deptOptions}</select>
                    </div>` : ''}
                </div>
                <div class="form-group">
                    <label for="action-reply">پاسخ به همکار افتخاری</label>
                    <textarea id="action-reply" rows="4" placeholder="پاسخ خود را بنویسید...">${dashboard.escapeHtml(report.reply || '')}</textarea>
                </div>
                ${perms.returnToCoordinator ? `
                <label class="checkbox-row">
                    <input type="checkbox" id="action-return">
                    <span>بازگرداندن گزارش به هماهنگ‌کننده همکاران افتخاری (گزارش از فهرست شما خارج می‌شود)</span>
                </label>` : ''}
                <div class="modal-actions">
                    <button type="submit" class="btn btn-primary">${icon('check')}ذخیره</button>
                    <button type="button" class="btn btn-outline" data-close-modal>انصراف</button>
                </div>
            </form>
        `;
    },

    renderHistory(report) {
        if (!report.history || report.history.length === 0) return '';
        const esc = v => dashboard.escapeHtml(v);

        return `
            <div class="detail-block">
                <h4>${icon('history')}سابقه تغییرات</h4>
                <ul class="history-list">
                    ${[...report.history].reverse().map(h => `
                        <li>
                            <span class="history-meta">${dashboard.formatDate(h.at, true)} — ${esc(h.by)}</span>
                            <span>${esc(h.action)}</span>
                        </li>
                    `).join('')}
                </ul>
            </div>
        `;
    },

    async save() {
        const report = this.current;
        if (!report) return;

        const perms = this.permissions(report);
        if (!perms.manage) {
            auth.showToast('اجازه تغییر این گزارش را ندارید.', 'error');
            return;
        }

        const status = document.getElementById('action-status').value;
        const reply = document.getElementById('action-reply').value.trim();
        const assignSelect = document.getElementById('action-assign');
        const returnBox = document.getElementById('action-return');
        let assignedTo = report.assignedTo;
        if (perms.assign && assignSelect) assignedTo = assignSelect.value;
        else if (perms.returnToCoordinator && returnBox && returnBox.checked) assignedTo = 'coordinator';

        if (status === 'answered' && !reply) {
            auth.showToast('برای «پاسخ داده شد» باید متن پاسخ را بنویسید.', 'error');
            return;
        }

        const changed = assignedTo !== report.assignedTo || status !== report.status || reply !== (report.reply || '');
        if (!changed) {
            auth.showToast('تغییری ایجاد نشده است.', 'error');
            return;
        }

        const form = document.getElementById('report-action-form');
        auth.setBusy(form, true);
        try {
            const data = { status, reply };
            if (assignedTo !== report.assignedTo) data.assignedTo = assignedTo;
            await api.updateReport(report.id, data);
        } catch (e) {
            auth.showToast(e.message, 'error');
            auth.setBusy(form, false);
            return;
        }

        await dashboard.load();

        // An officer who reassigned away can no longer see it; otherwise re-render
        if (!(await this.open(report.id, true))) this.close();

        auth.showToast('تغییرات گزارش ذخیره شد.');
    }
};

document.addEventListener('DOMContentLoaded', () => {
    reportDetail.init();
});

if (typeof window !== 'undefined') {
    window.reportDetail = reportDetail;
}
