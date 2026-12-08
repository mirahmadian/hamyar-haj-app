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
        if (dashboard.isManager(user.type)) return { view: true, manage: true, assign: true };
        if (dashboard.isOfficer(user.type)) {
            const own = report.assignedTo === user.type;
            return { view: own, manage: own, assign: false, returnToCoordinator: own };
        }
        if (user.type === 'honorary') return { view: report.createdBy === user.id };
        return { view: false };
    },

    open(id) {
        const report = dashboard.getReport(id);
        if (!report) return;

        const perms = this.permissions(report);
        if (!perms.view) {
            auth.showToast('اجازه مشاهده این گزارش را ندارید.', 'error');
            return;
        }

        this.currentId = id;
        document.getElementById('report-modal-body').innerHTML = this.render(report, perms);
        document.getElementById('report-modal').classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        dashboard.markSeen(report);
    },

    close() {
        this.currentId = null;
        document.getElementById('report-modal').classList.add('hidden');
        document.body.style.overflow = '';
    },

    render(report, perms) {
        const esc = v => dashboard.escapeHtml(v);

        const info = `
            <div class="detail-header">
                <div>
                    <h2>${dashboard.urgentBadge(report)}گزارش ${esc(report.id)}</h2>
                    <p class="detail-date">ثبت: ${dashboard.formatDate(report.createdAt, true)}</p>
                </div>
                ${dashboard.statusBadge(report.status)}
            </div>

            ${dashboard.progressSteps(report, true)}

            <dl class="detail-grid">
                <div><dt>استان</dt><dd>${esc(report.province)}</dd></div>
                <div><dt>کاروان</dt><dd>${esc(report.caravan)}</dd></div>
                <div><dt>منطقه</dt><dd>${esc(report.region)}</dd></div>
                ${report.category ? `<div><dt>دسته</dt><dd>${dashboard.getCategoryLabel(report.category)}</dd></div>` : ''}
                ${report.stage ? `<div><dt>مرحله سفر</dt><dd>${dashboard.getStageLabel(report.stage)}</dd></div>` : ''}
                ${report.hotel ? `<div><dt>هتل</dt><dd>${dashboard.hotelLabel(report)}</dd></div>` : ''}
                <div><dt>موضوع</dt><dd>${dashboard.getTypeLabel(report.type)}</dd></div>
                <div><dt>ارجاع به</dt><dd>${dashboard.getDepartmentLabel(report.assignedTo)}</dd></div>
                <div><dt>آخرین به‌روزرسانی</dt><dd>${dashboard.formatDate(report.updatedAt, true)}</dd></div>
            </dl>

            <div class="detail-block">
                <h4>شرح گزارش</h4>
                <p class="detail-text">${esc(report.description)}</p>
            </div>
        `;

        const reply = !perms.manage
            ? `<div class="reply-section">
                   <h5>📌 پاسخ مسئول</h5>
                   <p class="detail-text">${report.reply ? esc(report.reply) : 'هنوز پاسخی ثبت نشده است.'}</p>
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
                <h4>${perms.assign ? '⚙️ مدیریت گزارش' : '✍️ پاسخ به گزارش'}</h4>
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
                    <button type="submit" class="btn btn-primary">ذخیره</button>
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
                <h4>🕓 سابقه تغییرات</h4>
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
        const report = dashboard.getReport(this.currentId);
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
        const updated = dashboard.getReport(report.id);
        if (updated && this.permissions(updated).view) {
            this.open(updated.id);
        } else {
            this.close();
        }

        auth.showToast('تغییرات گزارش ذخیره شد.');
    }
};

document.addEventListener('DOMContentLoaded', () => {
    reportDetail.init();
});

if (typeof window !== 'undefined') {
    window.reportDetail = reportDetail;
}
