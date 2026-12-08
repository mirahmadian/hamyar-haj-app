// Honoree Module: report form and profile for honorary staff

const honoree = {
    get currentUser() {
        return auth.getCurrentUser();
    },

    init() {
        fillSelect(document.getElementById('stage'), STAGE_LABELS, { value: '', label: 'انتخاب کنید' });
        this.setupEventListeners();
        this.updateTypes('');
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
            });
            reportForm.addEventListener('reset', () => {
                setTimeout(() => this.updateTypes(''), 0);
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

    // Show which caravan reports are sent for (set from the user's account)
    showCaravan() {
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
