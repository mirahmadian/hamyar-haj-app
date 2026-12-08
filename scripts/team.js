// Team module (admin & coordinator): caravans, invite codes and honorary staff per caravan

const team = {
    caravans: [],
    unassigned: [],
    invites: [],
    editingCaravan: null,
    bound: false,

    init() {
        fillSelect(document.getElementById('caravan-province'), PROVINCES, { value: '', label: 'انتخاب کنید' });
        fillSelect(document.getElementById('invite-gender'), GENDER_LABELS, { value: '', label: 'انتخاب کنید' });
    },

    bindEvents() {
        if (this.bound) return;
        this.bound = true;

        document.getElementById('caravan-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.addCaravan();
        });
        document.getElementById('invite-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.createInvite();
        });

        // Delegated buttons in the tables and the result box
        document.getElementById('view-team').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action]');
            if (!btn) return;
            const { action, code, user } = btn.dataset;
            if (action === 'copy-invite') this.copyInvite(code, btn);
            if (action === 'revoke-invite') this.revokeInvite(code, btn);
            if (action === 'attach-user') this.attachUser(user, btn);
            if (action === 'invite-for') this.prefillInvite(btn.dataset.caravan, btn.dataset.gender);
            if (action === 'edit-caravan') { this.editingCaravan = btn.dataset.caravan; this.renderCaravans(); }
            if (action === 'cancel-caravan') { this.editingCaravan = null; this.renderCaravans(); }
            if (action === 'save-caravan') this.saveCaravan(btn.dataset.caravan, btn);
        });
    },

    async load() {
        this.bindEvents();
        try {
            const [{ caravans, unassigned }, { invites }] = await Promise.all([api.listCaravans(), api.listInvites()]);
            this.caravans = caravans;
            this.unassigned = unassigned;
            this.invites = invites;
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
        this.render();
    },

    render() {
        const caravanOptions = Object.fromEntries(this.caravans.map(c => [c.id, `${c.name} — ${c.province}`]));
        const inviteCaravan = document.getElementById('invite-caravan');
        const keep = inviteCaravan.value;
        fillSelect(inviteCaravan, caravanOptions, { value: '', label: this.caravans.length ? 'انتخاب کنید' : 'ابتدا کاروان اضافه کنید' });
        inviteCaravan.value = keep;

        this.renderCaravans();
        this.renderUnassigned(caravanOptions);
        this.renderInvites();
    },

    renderCaravans() {
        const body = document.getElementById('caravan-table-body');
        const esc = v => dashboard.escapeHtml(v);

        if (this.caravans.length === 0) {
            body.innerHTML = '<tr><td colspan="5" class="empty-cell">هنوز کاروانی ثبت نشده است. از فرم بالا کاروان اضافه کنید.</td></tr>';
            return;
        }

        const genderCell = (c, gender) => {
            const members = c.members.filter(m => m.gender === gender);
            const open = c.openInvites[gender] || 0;
            const full = members.length >= MEMBERS_PER_GENDER;
            const names = members.map(m => `<span class="member">${esc(m.name)}${m.phone ? ` <small dir="ltr">${esc(m.phone)}</small>` : ''}</span>`).join('');
            return `
                <td>
                    <span class="count-chip${full ? ' is-full' : ''}">${members.length} از ${MEMBERS_PER_GENDER}</span>
                    ${open ? `<span class="count-chip is-open">${open} دعوت باز</span>` : ''}
                    <div class="member-list">${names}</div>
                    ${!full && members.length + open < MEMBERS_PER_GENDER
                        ? `<button type="button" class="btn-link" data-action="invite-for" data-caravan="${esc(c.id)}" data-gender="${gender}">${icon('user-plus')}دعوت ${GENDER_LABELS[gender]}</button>`
                        : ''}
                </td>`;
        };

        const detailsCell = c => {
            if (this.editingCaravan === c.id) {
                return `
                <td class="caravan-edit">
                    <input type="text" data-field="managerName" maxlength="80" placeholder="نام مدیر کاروان" value="${esc(c.managerName)}">
                    <input type="tel" data-field="managerPhone" maxlength="20" dir="ltr" placeholder="تلفن مدیر" value="${esc(c.managerPhone)}">
                    <input type="text" data-field="hotelMakkah" maxlength="100" placeholder="هتل مکه" value="${esc(c.hotelMakkah)}">
                    <input type="text" data-field="hotelMadinah" maxlength="100" placeholder="هتل مدینه" value="${esc(c.hotelMadinah)}">
                    <span class="actions-cell">
                        <button type="button" class="btn btn-primary btn-small" data-action="save-caravan" data-caravan="${esc(c.id)}">ذخیره</button>
                        <button type="button" class="btn-link" data-action="cancel-caravan">انصراف</button>
                    </span>
                </td>`;
            }
            const line = (iconName, label, value) => `<span class="caravan-detail">${icon(iconName)}${label}: ${value ? esc(value) : '<span class="muted">—</span>'}</span>`;
            return `
                <td>
                    ${line('user', 'مدیر', c.managerName + (c.managerPhone ? ' · ' + c.managerPhone : ''))}
                    ${line('hotel', 'مکه', c.hotelMakkah)}
                    ${line('hotel', 'مدینه', c.hotelMadinah)}
                    <button type="button" class="btn-link" data-action="edit-caravan" data-caravan="${esc(c.id)}">${icon('pencil')}ویرایش</button>
                </td>`;
        };

        body.innerHTML = this.caravans.map(c => `
            <tr>
                <td>${esc(c.province)}</td>
                <td>${esc(c.name)}</td>
                ${detailsCell(c)}
                ${genderCell(c, 'female')}
                ${genderCell(c, 'male')}
            </tr>
        `).join('');
        labelCells(body);
    },

    async saveCaravan(caravanId, btn) {
        const cell = btn.closest('td');
        const data = {};
        cell.querySelectorAll('[data-field]').forEach(input => { data[input.dataset.field] = input.value.trim(); });
        btn.disabled = true;
        try {
            const { caravan } = await api.updateCaravan(caravanId, data);
            const target = this.caravans.find(c => c.id === caravanId);
            if (target) Object.assign(target, caravan);
            this.editingCaravan = null;
            this.renderCaravans();
            auth.showToast('اطلاعات کاروان ذخیره شد.');
        } catch (e) {
            auth.showToast(e.message, 'error');
            btn.disabled = false;
        }
    },

    renderUnassigned(caravanOptions) {
        const box = document.getElementById('unassigned-box');
        const body = document.getElementById('unassigned-body');
        const esc = v => dashboard.escapeHtml(v);
        box.classList.toggle('hidden', this.unassigned.length === 0);
        if (this.unassigned.length === 0) return;

        const options = Object.entries(caravanOptions).map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
        const genders = Object.entries(GENDER_LABELS).map(([g, label]) => `<option value="${g}">${label}</option>`).join('');

        body.innerHTML = this.unassigned.map(u => `
            <tr>
                <td>${esc(u.name)}</td>
                <td dir="ltr">${esc(u.username)}</td>
                <td><select data-user-caravan="${esc(u.id)}"><option value="">کاروان</option>${options}</select></td>
                <td><select data-user-gender="${esc(u.id)}"><option value="">جنسیت</option>${genders}</select></td>
                <td><button type="button" class="btn btn-primary btn-small" data-action="attach-user" data-user="${esc(u.id)}">وصل کن</button></td>
            </tr>
        `).join('');
        labelCells(body);
    },

    renderInvites() {
        const body = document.getElementById('invite-table-body');
        const esc = v => dashboard.escapeHtml(v);

        if (this.invites.length === 0) {
            body.innerHTML = '<tr><td colspan="6" class="empty-cell">هنوز کد دعوتی ساخته نشده است.</td></tr>';
            return;
        }

        body.innerHTML = this.invites.map(i => `
            <tr>
                <td dir="ltr" class="code-cell">${esc(i.code)}</td>
                <td>${esc(i.caravan)} <small>(${esc(i.province)})</small></td>
                <td>${GENDER_LABELS[i.gender] || ''}</td>
                <td>${esc(i.name)}</td>
                <td>${i.usedBy
                    ? `<span class="status-badge status-answered">ثبت‌نام کرد: ${esc(i.usedBy)}</span>`
                    : '<span class="status-badge status-pending">استفاده نشده</span>'}</td>
                <td class="actions-cell">${i.usedBy ? '' : `
                    <button type="button" class="btn btn-outline btn-small" data-action="copy-invite" data-code="${esc(i.code)}">کپی پیام دعوت</button>
                    <button type="button" class="btn-link danger" data-action="revoke-invite" data-code="${esc(i.code)}">لغو</button>`}
                </td>
            </tr>
        `).join('');
        labelCells(body);
    },

    async addCaravan() {
        const form = document.getElementById('caravan-form');
        auth.setBusy(form, true);
        try {
            await api.createCaravan({
                province: document.getElementById('caravan-province').value,
                name: document.getElementById('caravan-name').value.trim()
            });
            document.getElementById('caravan-name').value = '';
            auth.showToast('کاروان اضافه شد.');
            await this.load();
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    prefillInvite(caravanId, gender) {
        document.getElementById('invite-caravan').value = caravanId;
        document.getElementById('invite-gender').value = gender;
        const form = document.getElementById('invite-form');
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        document.getElementById('invite-name').focus({ preventScroll: true });
    },

    async createInvite() {
        const form = document.getElementById('invite-form');
        auth.setBusy(form, true);
        try {
            const { invite } = await api.createInvite({
                caravanId: document.getElementById('invite-caravan').value,
                gender: document.getElementById('invite-gender').value,
                name: document.getElementById('invite-name').value.trim(),
                phone: document.getElementById('invite-phone').value.trim()
            });
            document.getElementById('invite-name').value = '';
            document.getElementById('invite-phone').value = '';
            await this.load();
            this.showInviteResult(invite.code);
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    inviteLink(code) {
        return `${location.origin}${location.pathname}?invite=${encodeURIComponent(code)}`;
    },

    inviteMessage(code, known) {
        const invite = known || this.invites.find(i => i.code === code) || {};
        const greeting = invite.name ? `${invite.name} گرامی، سلام.` : 'سلام.';
        return `${greeting}
شما به عنوان همکار افتخاری مدیریت بازرسی بعثه مقام معظم رهبری در کاروان «${invite.caravan || ''}» انتخاب شده‌اید.
لطفاً از طریق لینک زیر در «${APP_NAME}» ثبت‌نام کنید و هر ملاحظه یا مشکلی را از زمان ثبت‌نام در کاروان تا پایان سفر از همان‌جا گزارش دهید.

لینک ثبت‌نام: ${this.inviteLink(code)}
کد دعوت: ${code}`;
    },

    showInviteResult(code) {
        const box = document.getElementById('invite-result');
        box.classList.remove('hidden');
        document.getElementById('invite-result-code').textContent = code;
        document.getElementById('invite-result-text').value = this.inviteMessage(code);
        box.querySelector('[data-action="copy-invite"]').dataset.code = code;
    },

    async copyInvite(code, btn) {
        const text = this.inviteMessage(code);
        let ok = false;
        try {
            await navigator.clipboard.writeText(text);
            ok = true;
        } catch (e) {
            // Fallback: put the text in the result box so it can be copied by hand
            this.showInviteResult(code);
            const area = document.getElementById('invite-result-text');
            area.focus();
            area.select();
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        }
        auth.showToast(ok ? 'پیام دعوت کپی شد؛ آن را در بله، ایتا یا واتساپ برای فرد بفرستید.' : 'متن پیام را از کادر بالا کپی کنید.', ok ? 'success' : 'error');
        if (ok && btn) {
            const label = btn.textContent;
            btn.textContent = 'کپی شد';
            setTimeout(() => { btn.textContent = label; }, 2000);
        }
    },

    async revokeInvite(code, btn) {
        if (btn.dataset.confirming !== '1') {
            btn.dataset.confirming = '1';
            btn.textContent = 'مطمئنید؟ دوباره بزنید';
            setTimeout(() => { btn.dataset.confirming = ''; btn.textContent = 'لغو'; }, 4000);
            return;
        }
        try {
            await api.revokeInvite(code);
            auth.showToast('کد دعوت لغو شد.');
            await this.load();
        } catch (e) {
            auth.showToast(e.message, 'error');
        }
    },

    async attachUser(userId, btn) {
        const caravanId = document.querySelector(`[data-user-caravan="${userId}"]`).value;
        const gender = document.querySelector(`[data-user-gender="${userId}"]`).value;
        if (!caravanId || !gender) {
            auth.showToast('کاروان و جنسیت را انتخاب کنید.', 'error');
            return;
        }
        btn.disabled = true;
        try {
            await api.setUserCaravan(userId, { caravanId, gender });
            auth.showToast('همکار به کاروان وصل شد.');
            await this.load();
        } catch (e) {
            auth.showToast(e.message, 'error');
            btn.disabled = false;
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    team.init();
});

if (typeof window !== 'undefined') {
    window.team = team;
}
