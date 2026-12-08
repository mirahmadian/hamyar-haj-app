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

    setupEventListeners() {
        const reportForm = document.getElementById('report-form');
        if (reportForm) {
            reportForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.submitReport();
            });
            reportForm.addEventListener('change', (e) => {
                if (e.target.name === 'category') this.updateTypes(e.target.value);
                if (e.target.id === 'stage') this.updateHotel();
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
                }, 0);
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

        // Category buttons for FAQ
        const categoryBtns = document.querySelectorAll('.faq-category-btn');
        categoryBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                categoryBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });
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

        if (!caravan) {
            card.innerHTML = `<h3>🚌 کاروان من</h3>
                <p class="caravan-info is-warning">حساب شما هنوز به کاروانی وصل نشده است؛ با هماهنگ‌کننده همکاران افتخاری تماس بگیرید.</p>`;
            return;
        }

        if (editing) {
            card.innerHTML = `
                <form id="my-caravan-form">
                    <h3>🚌 ویرایش اطلاعات کاروان ${esc(caravan.name)}</h3>
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="mc-manager">نام مدیر کاروان</label>
                            <input type="text" id="mc-manager" maxlength="80" value="${esc(caravan.managerName)}">
                        </div>
                        <div class="form-group">
                            <label for="mc-manager-phone">شماره تماس مدیر کاروان</label>
                            <input type="tel" id="mc-manager-phone" maxlength="20" dir="ltr" value="${esc(caravan.managerPhone)}">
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
                    <div class="modal-actions">
                        <button type="submit" class="btn btn-primary">ذخیره</button>
                        <button type="button" class="btn btn-outline" data-action="cancel-caravan">انصراف</button>
                    </div>
                </form>`;
            document.getElementById('mc-manager').focus();
            return;
        }

        const empty = '<span class="muted">ثبت نشده</span>';
        const phone = caravan.managerPhone
            ? ` <a href="tel:${esc(caravan.managerPhone)}" dir="ltr">${esc(caravan.managerPhone)}</a>` : '';
        const missing = !caravan.managerName || !caravan.hotelMakkah || !caravan.hotelMadinah;
        card.innerHTML = `
            <div class="my-caravan-head">
                <h3>🚌 کاروان من</h3>
                <button type="button" class="btn btn-outline btn-small" data-action="edit-caravan">✏️ ویرایش</button>
            </div>
            <dl class="detail-grid">
                <div><dt>کاروان</dt><dd>${esc(caravan.name)}</dd></div>
                <div><dt>استان</dt><dd>${esc(caravan.province)}</dd></div>
                <div><dt>مدیر کاروان</dt><dd>${caravan.managerName ? esc(caravan.managerName) : empty}${phone}</dd></div>
                <div><dt>🕋 هتل مکه</dt><dd>${caravan.hotelMakkah ? esc(caravan.hotelMakkah) : empty}</dd></div>
                <div><dt>🕌 هتل مدینه</dt><dd>${caravan.hotelMadinah ? esc(caravan.hotelMadinah) : empty}</dd></div>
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
        el.textContent = caravan
            ? `🚗 کاروان ${caravan.name} — استان ${caravan.province}`
            : 'حساب شما هنوز به کاروانی وصل نشده است؛ تا وقتی هماهنگ‌کننده آن را وصل نکند نمی‌توانید گزارش ثبت کنید.';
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

        if (!data.category || !data.stage || !data.type || !data.region || !data.description) {
            auth.showToast('لطفاً تمام فیلدها را پر کنید.', 'error');
            return;
        }

        auth.setBusy(form, true);
        try {
            await api.createReport(data);
            form.reset();
            await dashboard.load();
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
            const userInfo = document.getElementById('user-info');
            if (userInfo) userInfo.textContent = `کاربر: ${user.name}`;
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
