// Honoree Module

// Sample caravan list per province — replace with the real list.
const CARAVANS_BY_PROVINCE = {
    'تهران': ['کاروان ۱۰۱ تهران', 'کاروان ۱۰۲ تهران', 'کاروان ۱۰۳ تهران'],
    'اصفهان': ['کاروان ۲۰۱ اصفهان', 'کاروان ۲۰۲ اصفهان'],
    'خوزستان': ['کاروان ۳۰۱ خوزستان', 'کاروان ۳۰۲ خوزستان'],
    'فارس': ['کاروان ۴۰۱ فارس', 'کاروان ۴۰۲ فارس'],
    'آذربایجان شرقی': ['کاروان ۵۰۱ آذربایجان شرقی', 'کاروان ۵۰۲ آذربایجان شرقی'],
    'آذربایجان غربی': ['کاروان ۶۰۱ آذربایجان غربی', 'کاروان ۶۰۲ آذربایجان غربی'],
    'کرمانشاه': ['کاروان ۷۰۱ کرمانشاه', 'کاروان ۷۰۲ کرمانشاه'],
    'مرکزی': ['کاروان ۸۰۱ مرکزی', 'کاروان ۸۰۲ مرکزی'],
    'خراسان رضوی': ['کاروان ۹۰۱ خراسان رضوی', 'کاروان ۹۰۲ خراسان رضوی'],
    'سمنان': ['کاروان ۱۰۰۱ سمنان', 'کاروان ۱۰۰۲ سمنان']
};

const honoree = {
    get currentUser() {
        return auth.getCurrentUser();
    },

    init() {
        this.setupEventListeners();
        this.populateCaravans('');
    },

    setupEventListeners() {
        const reportForm = document.getElementById('report-form');
        if (reportForm) {
            reportForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.submitReport();
            });
        }

        const provinceSelect = document.getElementById('province');
        if (provinceSelect) {
            provinceSelect.addEventListener('change', () => {
                this.populateCaravans(provinceSelect.value);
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

    populateCaravans(province) {
        const caravanSelect = document.getElementById('caravan');
        if (!caravanSelect) return;

        const caravans = CARAVANS_BY_PROVINCE[province] || [];
        caravanSelect.innerHTML = '';

        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = province ? 'انتخاب کنید' : 'ابتدا استان را انتخاب کنید';
        caravanSelect.appendChild(placeholder);

        caravans.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            caravanSelect.appendChild(option);
        });

        caravanSelect.disabled = caravans.length === 0;
    },

    async submitReport() {
        if (!this.currentUser || this.currentUser.type !== 'honorary') {
            auth.showToast('ثبت گزارش فقط برای همکاران افتخاری است.', 'error');
            return;
        }

        const form = document.getElementById('report-form');
        const data = {
            province: document.getElementById('province').value,
            caravan: document.getElementById('caravan').value,
            region: document.getElementById('region').value,
            type: document.getElementById('report-type').value,
            description: document.getElementById('description').value.trim()
        };

        if (!data.province || !data.caravan || !data.region || !data.type || !data.description) {
            auth.showToast('لطفاً تمام فیلدها را پر کنید.', 'error');
            return;
        }

        auth.setBusy(form, true);
        try {
            await api.createReport(data);
            form.reset();
            this.populateCaravans('');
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
