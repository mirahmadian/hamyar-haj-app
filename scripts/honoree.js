// Honoree Module: report form and profile for honorary staff

const honoree = {
    get currentUser() {
        return auth.getCurrentUser();
    },

    init() {
        fillSelect(document.getElementById('stage'), STAGE_LABELS, { value: '', label: 'انتخاب کنید' });
        this.setupEventListeners();
        this.updateTypes('');
        this.updateHotel();
    },

    // Regions of Makkah and Madinah defined by the system admin
    regions: [],

    async loadRegions() {
        try {
            const { regions } = await api.listRegions();
            this.regions = regions;
        } catch (e) {
            this.regions = [];
        }
        this.updateRegion();
    },

    // Region list follows the stage: shown only in a city that has regions
    updateRegion() {
        const group = document.getElementById('region-group');
        const select = document.getElementById('region');
        if (!group || !select) return;
        const stage = document.getElementById('stage').value;
        const names = CITY_LABELS[stage] ? this.regions.filter(r => r.city === stage).map(r => r.name) : [];
        const keep = select.value;
        fillSelect(select, names, { value: '', label: 'انتخاب کنید' });
        select.value = names.includes(keep) ? keep : '';
        group.classList.toggle('hidden', names.length === 0);
        if (names.length) document.getElementById('region-label').firstChild.textContent = `منطقه در ${CITY_LABELS[stage]} `;
    },

    setupEventListeners() {
        const reportForm = document.getElementById('report-form');
        if (reportForm) {
            reportForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.submitReport();
            });
            reportForm.addEventListener('change', (e) => {
                if (e.target.name === 'category') this.updateTypes(e.target.value);
                if (e.target.id === 'stage') { this.updateHotel(); this.updateRegion(); }
            });
            reportForm.addEventListener('input', (e) => {
                // Once the user types a hotel, stop replacing it with the caravan's
                if (e.target.id === 'report-hotel') e.target.dataset.auto = '';
            });
            reportForm.addEventListener('reset', () => {
                setTimeout(() => {
                    this.updateTypes('');
                    document.getElementById('report-hotel').dataset.auto = '';
                    this.updateHotel();
                    this.updateRegion();
                    this.goStep(1);
                }, 0);
            });
            reportForm.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-wizard]');
                if (!btn || btn.type === 'submit') return;
                if (btn.dataset.wizard === 'next') this.nextStep();
                if (btn.dataset.wizard === 'prev') this.goStep(this.step - 1);
            });
        }

        const caravanCard = document.getElementById('my-caravan');
        if (caravanCard) {
            caravanCard.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-action]');
                if (btn && btn.dataset.action === 'edit-caravan') this.renderCaravanCard(true);
                if (btn && btn.dataset.action === 'cancel-caravan') this.renderCaravanCard(false);
            });
            caravanCard.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveCaravan();
            });
        }

        const profileForm = document.getElementById('profile-form');
        if (profileForm) {
            profileForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveProfile();
            });
        }

        // FAQ category buttons filter the questions
        const categoryBtns = document.querySelectorAll('.faq-category-btn');
        categoryBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                categoryBtns.forEach(b => b.classList.toggle('active', b === btn));
                const cat = btn.dataset.category;
                document.querySelectorAll('#faq-container .faq-item').forEach(item => {
                    item.classList.toggle('hidden', cat !== 'all' && item.dataset.category !== cat);
                });
            });
        });
    },

    // ---------- Three-step report form ----------

    step: 1,

    panel(n) {
        return document.querySelector(`#report-form [data-step="${n}"]`);
    },

    // Required fields of one step; with report=true the browser shows the message
    validateStep(n, report = false) {
        const panel = this.panel(n);
        if (!panel) return true;
        const fields = [...panel.querySelectorAll('input, select, textarea')]
            .filter(el => {
                // Skip disabled fields and fields in a hidden group (the step itself may be hidden)
                const hidden = el.closest('.hidden');
                return !el.disabled && (!hidden || hidden === panel);
            });
        for (const el of fields) {
            const valid = el.type === 'radio'
                ? !el.required || !!panel.querySelector(`input[name="${el.name}"]:checked`)
                : el.checkValidity();
            if (!valid) {
                if (report) {
                    if (typeof el.reportValidity === 'function') el.reportValidity();
                    if (typeof el.focus === 'function') el.focus();
                }
                return false;
            }
        }
        return true;
    },

    nextStep() {
        if (!this.validateStep(this.step, true)) {
            auth.showToast('لطفاً موارد ستاره‌دار این گام را کامل کنید.', 'error');
            return;
        }
        this.goStep(this.step + 1);
    },

    goStep(n) {
        this.step = Math.min(3, Math.max(1, n));
        for (let i = 1; i <= 3; i++) {
            const panel = this.panel(i);
            if (panel) panel.classList.toggle('hidden', i !== this.step);
            const dot = document.querySelector(`#report-form [data-step-dot="${i}"]`);
            if (dot) {
                dot.classList.toggle('is-current', i === this.step);
                dot.classList.toggle('is-done', i < this.step);
            }
        }
        const form = document.getElementById('report-form');
        form.querySelector('[data-wizard="prev"]').classList.toggle('hidden', this.step === 1);
        form.querySelector('[data-wizard="next"]').classList.toggle('hidden', this.step === 3);
        form.querySelector('[data-wizard="submit"]').classList.toggle('hidden', this.step !== 3);
        if (this.step === 3) this.renderSummary();
        const view = document.getElementById('view-honorary');
        if (view && typeof view.scrollIntoView === 'function' && !view.classList.contains('hidden')) {
            view.scrollIntoView({ block: 'start' });
        }
    },

    // Chips repeating the choices of steps 1 and 2 above the description
    renderSummary() {
        const box = document.getElementById('report-summary');
        if (!box) return;
        const esc = v => dashboard.escapeHtml(v);
        const checked = document.querySelector('#report-form input[name="category"]:checked');
        const chip = (iconName, text, cls = '') => text ? `<span class="summary-chip${cls}">${icon(iconName)}${esc(text)}</span>` : '';
        const hotelGroup = document.getElementById('hotel-group');
        box.innerHTML = [
            chip('folder', checked ? CATEGORY_LABELS[checked.value] : ''),
            chip('route', STAGE_LABELS[document.getElementById('stage').value]),
            chip('tag', TYPE_LABELS[document.getElementById('report-type').value]),
            chip('map-pin', document.getElementById('region').value),
            hotelGroup.classList.contains('hidden') ? '' : chip('hotel', document.getElementById('report-hotel').value.trim()),
            document.getElementById('urgent').checked ? chip('siren', 'فوری', ' is-urgent') : ''
        ].join('');
    },

    // Topic list depends on the chosen category
    updateTypes(category) {
        const typeSelect = document.getElementById('report-type');
        const hint = document.getElementById('category-hint');
        const types = TYPES_BY_CATEGORY[category] || [];
        const entries = Object.fromEntries(types.map(t => [t, TYPE_LABELS[t]]));
        fillSelect(typeSelect, entries, { value: '', label: category ? 'انتخاب کنید' : 'ابتدا دسته گزارش را انتخاب کنید' });
        typeSelect.disabled = types.length === 0;
        if (hint) hint.textContent = CATEGORY_HINTS[category] || '';
    },

    // Hotel field: only for reports during the stay in Makkah or Madinah,
    // filled in with the caravan's hotel in that city
    updateHotel() {
        const group = document.getElementById('hotel-group');
        const input = document.getElementById('report-hotel');
        if (!group || !input) return;

        const stage = document.getElementById('stage').value;
        const city = CITY_LABELS[stage];
        group.classList.toggle('hidden', !city);
        if (!city) return;

        const caravan = this.currentUser && this.currentUser.caravan;
        const caravanHotel = caravan ? (stage === 'makkah' ? caravan.hotelMakkah : caravan.hotelMadinah) : '';
        document.getElementById('report-hotel-label').textContent = `هتل محل اقامت در ${city}`;
        const list = document.getElementById('report-hotel-list');
        list.innerHTML = '';
        if (caravanHotel) {
            const opt = document.createElement('option');
            opt.value = caravanHotel;
            list.appendChild(opt);
        }
        if (!input.value || input.dataset.auto) {
            input.value = caravanHotel;
            input.dataset.auto = caravanHotel ? '1' : '';
        }
        document.getElementById('report-hotel-hint').textContent = caravanHotel
            ? 'هتل کاروان شما از پیش نوشته شده؛ اگر گزارش درباره هتل دیگری است آن را تغییر دهید.'
            : `هتل کاروان در ${city} هنوز ثبت نشده؛ نامش را بنویسید و در کارت «کاروان من» در داشبورد هم ثبتش کنید.`;
    },

    // "My caravan" card on the honorary home page: caravan, its manager and hotels
    renderCaravanCard(editing = false) {
        const card = document.getElementById('my-caravan');
        if (!card) return;
        const esc = v => dashboard.escapeHtml(v);
        const caravan = this.currentUser && this.currentUser.caravan;
        const title = `<h3>${icon('bus')}کاروان من</h3>`;

        if (!caravan) {
            card.innerHTML = `<div class="panel-head">${title}</div>
                <p class="caravan-info is-warning">${icon('circle-alert')}حساب شما هنوز به کاروانی وصل نشده است؛ با هماهنگ‌کننده همکاران افتخاری تماس بگیرید.</p>`;
            return;
        }

        if (editing) {
            card.innerHTML = `
                <form id="my-caravan-form">
                    <div class="panel-head"><h3>${icon('pencil')}ویرایش اطلاعات کاروان ${esc(caravan.name)}</h3></div>
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="mc-manager">نام مدیر کاروان</label>
                            <input type="text" id="mc-manager" maxlength="80" value="${esc(caravan.managerName)}">
                        </div>
                        <div class="form-group">
                            <label for="mc-manager-phone">شماره تماس مدیر کاروان</label>
                            <input type="tel" id="mc-manager-phone" maxlength="20" dir="ltr" inputmode="tel" value="${esc(caravan.managerPhone)}">
                        </div>
                        <div class="form-group">
                            <label for="mc-hotel-makkah">هتل مکه</label>
                            <input type="text" id="mc-hotel-makkah" maxlength="100" value="${esc(caravan.hotelMakkah)}">
                        </div>
                        <div class="form-group">
                            <label for="mc-hotel-madinah">هتل مدینه</label>
                            <input type="text" id="mc-hotel-madinah" maxlength="100" value="${esc(caravan.hotelMadinah)}">
                        </div>
                    </div>
                    <p class="field-hint">این اطلاعات برای همه همکاران افتخاری این کاروان و برای مسئولین بازرسی نمایش داده می‌شود.</p>
                    <div class="modal-actions" style="margin-top: 1rem;">
                        <button type="submit" class="btn btn-primary">${icon('check')}ذخیره</button>
                        <button type="button" class="btn btn-outline" data-action="cancel-caravan">انصراف</button>
                    </div>
                </form>`;
            document.getElementById('mc-manager').focus();
            return;
        }

        const empty = '<span class="muted">ثبت نشده</span>';
        const phone = caravan.managerPhone
            ? `<a href="tel:${esc(caravan.managerPhone)}" dir="ltr">${icon('phone')}${esc(caravan.managerPhone)}</a>` : '';
        const missing = !caravan.managerName || !caravan.hotelMakkah || !caravan.hotelMadinah;
        const row = (iconName, label, value) => `
            <div class="info-row"><span class="info-icon">${icon(iconName)}</span><div><dt>${label}</dt><dd>${value}</dd></div></div>`;
        card.innerHTML = `
            <div class="my-caravan-head">
                ${title}
                <button type="button" class="btn btn-outline btn-small" data-action="edit-caravan">${icon('pencil')}ویرایش</button>
            </div>
            <dl class="info-list">
                ${row('bus', 'کاروان', `${esc(caravan.name)} <span class="muted">· ${esc(caravan.province)}</span>`)}
                ${row('user', 'مدیر کاروان', (caravan.managerName ? esc(caravan.managerName) : empty) + phone)}
                ${row('hotel', 'هتل مکه', caravan.hotelMakkah ? esc(caravan.hotelMakkah) : empty)}
                ${row('hotel', 'هتل مدینه', caravan.hotelMadinah ? esc(caravan.hotelMadinah) : empty)}
            </dl>
            ${missing ? '<p class="field-hint">جاهای خالی را با «ویرایش» کامل کنید؛ هتل ثبت‌شده در گزارش‌های مکه و مدینه خودکار نوشته می‌شود.</p>' : ''}`;
    },

    async saveCaravan() {
        const caravan = this.currentUser && this.currentUser.caravan;
        const form = document.getElementById('my-caravan-form');
        if (!caravan || !form) return;

        auth.setBusy(form, true);
        try {
            const result = await api.updateCaravan(caravan.id, {
                managerName: document.getElementById('mc-manager').value.trim(),
                managerPhone: document.getElementById('mc-manager-phone').value.trim(),
                hotelMakkah: document.getElementById('mc-hotel-makkah').value.trim(),
                hotelMadinah: document.getElementById('mc-hotel-madinah').value.trim()
            });
            this.currentUser.caravan = result.caravan;
            this.renderCaravanCard(false);
            this.updateHotel();
            auth.showToast('اطلاعات کاروان ذخیره شد.');
        } catch (e) {
            auth.showToast(e.message, 'error');
            auth.setBusy(form, false);
        }
    },

    // Show which caravan reports are sent for (set from the user's account)
    showCaravan() {
        this.renderCaravanCard(false);
        this.updateHotel();
        const el = document.getElementById('report-caravan-info');
        if (!el) return;
        const caravan = this.currentUser && this.currentUser.caravan;
        el.innerHTML = icon(caravan ? 'bus' : 'circle-alert') + dashboard.escapeHtml(caravan
            ? `گزارش برای کاروان ${caravan.name} — استان ${caravan.province}`
            : 'حساب شما هنوز به کاروانی وصل نشده است؛ تا وقتی هماهنگ‌کننده آن را وصل نکند نمی‌توانید گزارش ثبت کنید.');
        el.classList.toggle('is-warning', !caravan);
    },

    async submitReport() {
        if (!this.currentUser || this.currentUser.type !== 'honorary') {
            auth.showToast('ثبت گزارش فقط برای همکاران افتخاری است.', 'error');
            return;
        }
        if (!this.currentUser.caravan) {
            auth.showToast('حساب شما به کاروانی وصل نیست؛ با هماهنگ‌کننده تماس بگیرید.', 'error');
            return;
        }

        const form = document.getElementById('report-form');
        const checkedCategory = form.querySelector('input[name="category"]:checked');
        const data = {
            category: checkedCategory ? checkedCategory.value : '',
            stage: document.getElementById('stage').value,
            type: document.getElementById('report-type').value,
            region: document.getElementById('region').value,
            urgent: document.getElementById('urgent').checked,
            hotel: document.getElementById('report-hotel').value.trim(),
            description: document.getElementById('description').value.trim()
        };

        const needsRegion = !document.getElementById('region-group').classList.contains('hidden');
        if (!needsRegion) data.region = '';
        if (!data.category || !data.stage || !data.type || (needsRegion && !data.region) || !data.description) {
            // Show the first step that still has an empty field
            for (let n = 1; n <= 3; n++) {
                if (!this.validateStep(n)) { this.goStep(n); this.validateStep(n, true); break; }
            }
            auth.showToast('لطفاً تمام فیلدها را پر کنید.', 'error');
            return;
        }

        auth.setBusy(form, true);
        try {
            await api.createReport(data);
            form.reset();
            await dashboard.load();
            dashboard.showReports('all');
            auth.showToast('گزارش شما با موفقیت ثبت شد و به مسئول مربوطه ارجاع داده شد.');
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    },

    async saveProfile() {
        if (!this.currentUser) return;
        const form = document.getElementById('profile-form');

        auth.setBusy(form, true);
        try {
            const { user } = await api.updateProfile({
                name: document.getElementById('profile-name').value.trim(),
                phone: document.getElementById('profile-phone').value.trim(),
                email: document.getElementById('profile-email').value.trim()
            });
            auth.currentUser = user;
            auth.renderUser();
            auth.showToast('اطلاعات پروفایل با موفقیت ذخیره شد.');
        } catch (e) {
            auth.showToast(e.message, 'error');
        } finally {
            auth.setBusy(form, false);
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    honoree.init();
});

if (typeof window !== 'undefined') {
    window.honoree = honoree;
}
