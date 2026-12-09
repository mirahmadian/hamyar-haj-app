// Shared labels and lists (keep in sync with worker/src/index.js)

const APP_NAME = 'سامانه همکاران افتخاری حج';
const APP_ORG = 'مدیریت بازرسی بعثه مقام معظم رهبری';

const STATUS_LABELS = {
    pending: 'در انتظار بررسی',
    in_review: 'در حال بررسی',
    answered: 'پاسخ داده شد'
};

// Lucide icon names (see the sprite in index.html)
const STATUS_ICONS = {
    pending: 'hourglass',
    in_review: 'search',
    answered: 'circle-check'
};

// CSS tone class per status
const STATUS_TONES = {
    pending: 'pending',
    in_review: 'review',
    answered: 'answered'
};

// Who a report can be referred to
const DEPARTMENT_LABELS = {
    coordinator: 'هماهنگ‌کننده همکاران افتخاری',
    makkah: 'مسئول شهر مکه',
    madinah: 'مسئول شهر مدینه',
    nutrition: 'ناظر تغذیه',
    accommodation: 'ناظر اسکان',
    transport: 'ناظر نقل و انتقال',
    regional: 'بازرس منطقه'
};

// Every role, as the system admin picks it for a new account
const ROLE_NAMES = Object.assign({ admin: 'مدیر سامانه' }, DEPARTMENT_LABELS, { honorary: 'همکار افتخاری' });

// Roles that see and manage all reports, caravans and invites
const MANAGER_ROLES = ['admin', 'coordinator'];

const CATEGORY_LABELS = {
    process: 'تخلف یا ایراد فرآیندی',
    trip: 'مشکل سفر'
};

const CATEGORY_HINTS = {
    process: 'کاری که برخلاف قواعد و وظایف کاروان یا سازمان انجام شده؛ مثل گرفتن وجه نقد، کم بودن جلسات یا حاضر نشدن مدیر کاروان',
    trip: 'مشکلی که در طول سفر پیش آمده؛ مثل پرواز، غذا، اسکان، جابه‌جایی یا حادثه'
};

const STAGE_LABELS = {
    registration: 'ثبت‌نام در کاروان',
    contract: 'انعقاد قرارداد',
    meetings: 'جلسات توجیهی',
    departure: 'عزیمت و فرودگاه',
    purchase: 'خرید اقلام',
    makkah: 'اقامت در مکه',
    madinah: 'اقامت در مدینه',
    return: 'بازگشت'
};

// Travel stages that take place in a holy city; a report there names the hotel
const CITY_LABELS = {
    makkah: 'مکه',
    madinah: 'مدینه'
};

// Steps a report goes through, as shown to the honorary staff member who sent it
const PROGRESS_STEPS = [
    { status: 'pending', label: 'ثبت شد' },
    { status: 'in_review', label: 'در حال بررسی' },
    { status: 'answered', label: 'پاسخ داده شد' }
];

const TYPES_BY_CATEGORY = {
    process: ['registration', 'contract', 'cash', 'meetings', 'managers', 'catering', 'process_other'],
    trip: ['flight', 'food', 'accommodation', 'transport', 'shopping', 'health', 'incident', 'other']
};

const TYPE_LABELS = {
    registration: 'فرآیند ثبت‌نام',
    contract: 'قرارداد',
    cash: 'دریافت وجه نقد',
    meetings: 'تعداد یا کیفیت جلسات',
    managers: 'حضور مدیر کاروان',
    catering: 'پذیرایی و محتوای جلسات',
    process_other: 'سایر موارد فرآیندی',
    flight: 'پرواز',
    food: 'تغذیه',
    accommodation: 'اسکان',
    transport: 'نقل و انتقال',
    shopping: 'خرید',
    health: 'بهداشت و درمان',
    incident: 'حادثه',
    other: 'سایر'
};

const GENDER_LABELS = {
    female: 'خانم',
    male: 'آقا'
};

// Iranian National ID validation (کد ملی ۱۰ رقمی)
function validateNationalId(nationalId) {
    if (!nationalId || typeof nationalId !== 'string') return false;
    const digits = nationalId.trim().replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0));
    if (!/^\d{10}$/.test(digits)) return false;
    if (/^(\d)\1{9}$/.test(digits)) return false; // all same digits

    const check = parseInt(digits[9], 10);
    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += parseInt(digits[i], 10) * (10 - i);
    }
    const remainder = sum % 11;
    const validCheck = remainder < 2 ? remainder : 11 - remainder;
    return check === validCheck;
}

// Honorary staff per caravan: two women and two men
const MEMBERS_PER_GENDER = 2;

// Kashan is listed like a province: it has its own Hajj and pilgrimage administration
const PROVINCES = [
    'آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران',
    'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان',
    'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کاشان', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد',
    'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد'
];

const ROLE_TEXT = {
    manager: {
        reportsNav: 'همه گزارش‌ها',
        reportsTab: 'گزارش‌ها',
        reportsTitle: 'مدیریت گزارش‌ها',
        reportsSubtitle: 'همه گزارش‌های دریافتی؛ برای تغییر وضعیت، ارجاع یا پاسخ روی گزارش بزنید',
        homeSub: 'نمای کلی گزارش‌ها و کاروان‌ها'
    },
    honorary: {
        reportsNav: 'گزارش‌های من',
        reportsTab: 'گزارش‌های من',
        reportsTitle: 'گزارش‌های من',
        reportsSubtitle: 'وضعیت گزارش‌هایی که ثبت کرده‌اید و پاسخ مسئولین',
        homeSub: 'گزارش شما مستقیم به مسئول مربوط می‌رسد و پاسخ را همین‌جا می‌بینید'
    },
    officer: {
        reportsNav: 'گزارش‌های ارجاعی',
        reportsTab: 'ارجاعی‌ها',
        reportsTitle: 'گزارش‌های ارجاع‌شده به شما',
        reportsSubtitle: 'گزارش‌های حوزه کاری شما؛ برای پاسخ روی گزارش بزنید',
        homeSub: 'گزارش‌های حوزه کاری شما در یک نگاه'
    }
};

// Inline SVG icon from the sprite in index.html
function icon(name, cls) {
    return `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

// On phones tables are shown as cards: each cell gets its column title as a label
function labelCells(tbody) {
    if (!tbody) return;
    const table = tbody.closest('table');
    const heads = table ? [...table.querySelectorAll('thead th')].map(th => th.textContent.trim()) : [];
    tbody.querySelectorAll('tr').forEach(tr => {
        [...tr.children].forEach((td, i) => {
            if (!td.hasAttribute('colspan')) td.dataset.label = heads[i] || '';
        });
    });
}

// Fill a <select> with options from a {value: label} map or a list of values
function fillSelect(select, entries, placeholder) {
    if (!select) return;
    const pairs = Array.isArray(entries) ? entries.map(v => [v, v]) : Object.entries(entries);
    select.innerHTML = '';
    if (placeholder != null) {
        const opt = document.createElement('option');
        opt.value = placeholder.value;
        opt.textContent = placeholder.label;
        select.appendChild(opt);
    }
    pairs.forEach(([value, label]) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        select.appendChild(opt);
    });
}
