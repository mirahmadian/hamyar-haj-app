// Excel import (admin & coordinator): read a sheet of selected honorary staff,
// preview it, send it to the server, which creates caravans and one invite per person.

const IMPORT_COLUMNS = [
    { key: 'name', label: 'نام و نام خانوادگی', width: 28 },
    { key: 'phone', label: 'شماره همراه', width: 16 },
    { key: 'gender', label: 'جنسیت', width: 10 },
    { key: 'province', label: 'استان', width: 18 },
    { key: 'caravan', label: 'کاروان', width: 24 },
    { key: 'managerName', label: 'مدیر کاروان', width: 22 },
    { key: 'managerPhone', label: 'تلفن مدیر کاروان', width: 16 },
    { key: 'hotelMakkah', label: 'هتل مکه', width: 22 },
    { key: 'hotelMadinah', label: 'هتل مدینه', width: 22 }
];

// Optional caravan details carried by each row
const IMPORT_CARAVAN_FIELDS = ['managerName', 'managerPhone', 'hotelMakkah', 'hotelMadinah'];

// Header words recognised for each column, checked in this order
// (manager columns before "کاروان" and "تلفن", which their titles contain)
const IMPORT_HEADER_WORDS = [
    ['managerPhone', ['تلفن مدیر', 'شماره مدیر', 'همراه مدیر', 'موبایل مدیر', 'manager phone', 'manager mobile']],
    ['managerName', ['مدیر کاروان', 'مدیر', 'manager']],
    ['hotelMakkah', ['هتل مکه', 'مکه', 'makkah', 'mecca', 'makkah hotel']],
    ['hotelMadinah', ['هتل مدینه', 'مدینه', 'madinah', 'medina', 'madinah hotel']],
    ['caravan', ['کاروان', 'caravan']],
    ['phone', ['شماره همراه', 'همراه', 'موبایل', 'تلفن', 'شماره تماس', 'phone', 'mobile']],
    ['gender', ['جنسیت', 'جنس', 'gender', 'sex']],
    ['province', ['استان', 'province']],
    ['family', ['نام خانوادگی', 'فامیلی', 'family', 'lastname', 'last name']],
    ['name', ['نام و نام خانوادگی', 'نام', 'name', 'fullname', 'full name']]
];

const IMPORT_CHUNK = 200;

const importer = {
    rows: [],
    results: [],
    bound: false,

    load() {
        if (this.bound) return;
        this.bound = true;

        const input = document.getElementById('import-file');
        input.addEventListener('change', () => {
            if (input.files[0]) this.readFile(input.files[0]);
            input.value = '';
        });

        const drop = document.getElementById('import-drop');
        ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => {
            e.preventDefault();
            drop.classList.add('is-dragging');
        }));
        ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, (e) => {
            e.preventDefault();
            drop.classList.remove('is-dragging');
        }));
        drop.addEventListener('drop', (e) => {
            const file = e.dataTransfer && e.dataTransfer.files[0];
            if (file) this.readFile(file);
        });

        document.getElementById('import-template').addEventListener('click', () => this.downloadTemplate());
        document.getElementById('import-submit').addEventListener('click', () => this.submit());
        document.getElementById('import-cancel').addEventListener('click', () => this.reset());
        document.getElementById('import-download').addEventListener('click', () => this.downloadResults());
        document.getElementById('import-again').addEventListener('click', () => this.reset());
        document.getElementById('import-result-body').addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-action="copy-import"]');
            if (btn) this.copyMessage(btn.dataset.code, btn);
        });
    },

    reset() {
        this.rows = [];
        this.results = [];
        document.getElementById('import-preview').classList.add('hidden');
        document.getElementById('import-result').classList.add('hidden');
        document.getElementById('import-upload').classList.remove('hidden');
    },

    // ---------- Reading ----------

    async readFile(file) {
        try {
            const sheet = await xlsx.readFile(file);
            this.rows = this.toRecords(sheet);
            if (this.rows.length === 0) throw new Error('هیچ ردیفی زیر سطر عنوان پیدا نشد.');
            document.getElementById('import-file-name').textContent = file.name;
            this.renderPreview();
        } catch (e) {
            auth.showToast(e.message || 'خواندن فایل ممکن نشد.', 'error');
        }
    },

    normalize(value) {
        return String(value == null ? '' : value)
            .replace(/ي/g, 'ی').replace(/ك/g, 'ک')
            .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
            .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
            .replace(/[\s‌‏‎]+/g, ' ')
            .trim();
    },

    headerField(cell) {
        const h = this.normalize(cell).toLowerCase();
        if (!h) return null;
        if (h.includes('نام و نام')) return 'name';
        const match = IMPORT_HEADER_WORDS.find(([, words]) => words.some(w => h === w || h.includes(w)));
        return match ? match[0] : null;
    },

    // Finds the header row in the first 10 rows, then maps every row below it
    toRecords(sheet) {
        let headerIndex = -1;
        let map = {};
        for (let i = 0; i < Math.min(sheet.length, 10); i++) {
            const found = {};
            (sheet[i] || []).forEach((cell, col) => {
                const field = this.headerField(cell);
                if (field && found[field] === undefined) found[field] = col;
            });
            if (Object.keys(found).length >= 3) { headerIndex = i; map = found; break; }
        }
        if (headerIndex < 0) {
            throw new Error('سطر عنوان پیدا نشد. ستون‌ها باید «نام و نام خانوادگی، شماره همراه، جنسیت، استان، کاروان» باشند؛ فایل نمونه را ببینید.');
        }
        const missing = ['name', 'gender', 'province', 'caravan'].filter(f => map[f] === undefined);
        if (missing.length) {
            const labels = { name: 'نام', gender: 'جنسیت', province: 'استان', caravan: 'کاروان' };
            throw new Error('این ستون‌ها در فایل نیست: ' + missing.map(f => labels[f]).join('، '));
        }

        const get = (row, field) => (map[field] === undefined ? '' : this.normalize(row[map[field]]));
        const records = [];
        for (let i = headerIndex + 1; i < sheet.length; i++) {
            const row = sheet[i] || [];
            const name = [get(row, 'name'), get(row, 'family')].filter(Boolean).join(' ');
            const record = {
                row: i + 1,
                name,
                phone: get(row, 'phone'),
                gender: get(row, 'gender'),
                province: get(row, 'province'),
                caravan: get(row, 'caravan')
            };
            IMPORT_CARAVAN_FIELDS.forEach(f => { record[f] = get(row, f); });
            if (Object.values(record).slice(1).some(Boolean)) records.push(record);
        }
        return records;
    },

    // Quick checks before sending; the server checks again
    problems(record, seenPhones) {
        const list = [];
        if (!record.name) list.push('نام خالی است');
        if (!this.genderKey(record.gender)) list.push('جنسیت نامعتبر');
        if (!this.provinceName(record.province)) list.push('استان شناخته نشد');
        if (!record.caravan) list.push('کاروان خالی است');
        const phone = this.phone(record.phone);
        if (phone && !/^09\d{9}$/.test(phone)) list.push('شماره همراه نامعتبر');
        if (phone && seenPhones.has(phone)) list.push('شماره تکراری در فایل');
        if (phone) seenPhones.add(phone);
        const managerPhone = this.phone(record.managerPhone);
        if (managerPhone && !/^0\d{9,11}$/.test(managerPhone)) list.push('تلفن مدیر کاروان نامعتبر');
        return list;
    },

    phone(value) {
        let digits = this.normalize(value).replace(/[^\d+]/g, '').replace(/^\+/, '');
        if (digits.startsWith('0098')) digits = digits.slice(4);
        else if (digits.startsWith('98') && digits.length === 12) digits = digits.slice(2);
        if (digits.length === 10 && digits.startsWith('9')) digits = '0' + digits;
        return digits;
    },

    genderKey(value) {
        const v = this.normalize(value).toLowerCase();
        if (['زن', 'خانم', 'بانو', 'مونث', 'مؤنث', 'female', 'f', 'woman'].includes(v)) return 'female';
        if (['مرد', 'آقا', 'اقا', 'مذکر', 'male', 'm', 'man'].includes(v)) return 'male';
        return '';
    },

    provinceName(value) {
        const key = this.normalize(value).replace(/\s+/g, '').replace(/^(استان|شهرستان)/, '');
        return PROVINCES.find(p => this.normalize(p).replace(/\s+/g, '') === key) || '';
    },

    // ---------- Preview ----------

    renderPreview() {
        const esc = v => dashboard.escapeHtml(v);
        const seen = new Set();
        let bad = 0;
        const body = this.rows.map(r => {
            const issues = this.problems(r, seen);
            if (issues.length) bad++;
            return `
                <tr class="${issues.length ? 'row-error' : ''}">
                    <td>${r.row.toLocaleString('fa-IR')}</td>
                    <td>${esc(r.name)}</td>
                    <td dir="ltr">${esc(this.phone(r.phone) || r.phone)}</td>
                    <td>${esc(GENDER_LABELS[this.genderKey(r.gender)] || r.gender)}</td>
                    <td>${esc(this.provinceName(r.province) || r.province)}</td>
                    <td>${esc(r.caravan)}</td>
                    <td class="caravan-cell">${this.caravanDetails(r)}</td>
                    <td>${issues.length
                        ? `<span class="status-badge status-error">${esc(issues.join('، '))}</span>`
                        : '<span class="status-badge status-answered">آماده</span>'}</td>
                </tr>`;
        }).join('');

        document.getElementById('import-preview-body').innerHTML = body;
        labelCells(document.getElementById('import-preview-body'));
        const ok = this.rows.length - bad;
        document.getElementById('import-summary').innerHTML = `
            <span class="count-chip">${this.rows.length.toLocaleString('fa-IR')} ردیف</span>
            <span class="count-chip is-full">${ok.toLocaleString('fa-IR')} آماده ثبت</span>
            ${bad ? `<span class="count-chip is-error">${bad.toLocaleString('fa-IR')} ردیف ایراد دارد و ثبت نمی‌شود</span>` : ''}`;

        const submit = document.getElementById('import-submit');
        submit.disabled = ok === 0;
        submit.textContent = `ثبت ${ok.toLocaleString('fa-IR')} نفر و ساخت کد دعوت`;

        document.getElementById('import-upload').classList.add('hidden');
        document.getElementById('import-result').classList.add('hidden');
        document.getElementById('import-preview').classList.remove('hidden');
    },

    caravanDetails(r) {
        const esc = v => dashboard.escapeHtml(v);
        const parts = [];
        if (r.managerName || r.managerPhone) {
            parts.push(`${icon('user')}مدیر: ${esc(r.managerName)}${r.managerPhone ? ` <span dir="ltr">${esc(this.phone(r.managerPhone) || r.managerPhone)}</span>` : ''}`);
        }
        if (r.hotelMakkah) parts.push(`${icon('hotel')}مکه: ${esc(r.hotelMakkah)}`);
        if (r.hotelMadinah) parts.push(`${icon('hotel')}مدینه: ${esc(r.hotelMadinah)}`);
        return parts.length ? parts.map(p => `<span class="caravan-detail">${p}</span>`).join('') : '<span class="muted">—</span>';
    },

    // ---------- Sending ----------

    async submit() {
        const seen = new Set();
        const ready = this.rows.filter(r => this.problems(r, seen).length === 0);
        if (ready.length === 0) return;

        const btn = document.getElementById('import-submit');
        btn.disabled = true;
        const results = [];
        let caravansCreated = 0;
        let caravansUpdated = 0;
        try {
            for (let i = 0; i < ready.length; i += IMPORT_CHUNK) {
                btn.textContent = `در حال ثبت… ${Math.min(i + IMPORT_CHUNK, ready.length).toLocaleString('fa-IR')} از ${ready.length.toLocaleString('fa-IR')}`;
                const res = await api.importStaff(ready.slice(i, i + IMPORT_CHUNK));
                results.push(...res.results);
                caravansCreated += res.caravansCreated;
                caravansUpdated += res.caravansUpdated || 0;
            }
        } catch (e) {
            auth.showToast(e.message, 'error');
            if (results.length === 0) {
                btn.disabled = false;
                this.renderPreview();
                return;
            }
        }

        // Rows rejected in the browser, or not sent because of a connection error, are reported too
        const answered = new Set(results.map(r => r.row));
        const seen2 = new Set();
        this.rows.forEach(r => {
            const issues = this.problems(r, seen2);
            if (answered.has(r.row)) return;
            results.push({ ...r, status: 'error', message: issues.length ? issues.join('، ') : 'ارسال نشد؛ این ردیف‌ها را دوباره وارد کنید' });
        });
        this.results = results.sort((a, b) => a.row - b.row);
        this.renderResults(caravansCreated, caravansUpdated);
    },

    renderResults(caravansCreated, caravansUpdated = 0) {
        const esc = v => dashboard.escapeHtml(v);
        const created = this.results.filter(r => r.status === 'created').length;
        const failed = this.results.length - created;

        document.getElementById('import-result-summary').innerHTML = `
            <span class="count-chip is-full">${created.toLocaleString('fa-IR')} نفر ثبت شد و کد دعوت گرفت</span>
            ${caravansCreated ? `<span class="count-chip">${caravansCreated.toLocaleString('fa-IR')} کاروان تازه ساخته شد</span>` : ''}
            ${caravansUpdated ? `<span class="count-chip">مدیر یا هتل ${caravansUpdated.toLocaleString('fa-IR')} کاروان به‌روز شد</span>` : ''}
            ${failed ? `<span class="count-chip is-error">${failed.toLocaleString('fa-IR')} ردیف ثبت نشد</span>` : ''}`;

        document.getElementById('import-result-body').innerHTML = this.results.map(r => `
            <tr class="${r.status === 'created' ? '' : 'row-error'}">
                <td>${Number(r.row).toLocaleString('fa-IR')}</td>
                <td>${esc(r.name)}</td>
                <td dir="ltr">${esc(r.phone)}</td>
                <td>${esc(r.caravan)}${r.province ? ` <small>(${esc(this.provinceName(r.province) || r.province)})</small>` : ''}</td>
                <td>${r.status === 'created'
                    ? `<span class="code-cell" dir="ltr">${esc(r.code)}</span>`
                    : `<span class="status-badge status-error">${esc(r.message)}</span>`}</td>
                <td>${r.status === 'created'
                    ? `<button type="button" class="btn btn-outline btn-small" data-action="copy-import" data-code="${esc(r.code)}">کپی پیام دعوت</button>`
                    : ''}</td>
            </tr>`).join('');
        labelCells(document.getElementById('import-result-body'));

        document.getElementById('import-download').classList.toggle('hidden', created === 0);
        document.getElementById('import-preview').classList.add('hidden');
        document.getElementById('import-result').classList.remove('hidden');
        if (created) auth.showToast(`${created.toLocaleString('fa-IR')} همکار افتخاری وارد سامانه شد.`);
    },

    messageFor(result) {
        return team.inviteMessage(result.code, { name: result.name, caravan: result.caravan });
    },

    async copyMessage(code, btn) {
        const result = this.results.find(r => r.code === code);
        if (!result) return;
        try {
            await navigator.clipboard.writeText(this.messageFor(result));
            btn.textContent = 'کپی شد';
            setTimeout(() => { btn.textContent = 'کپی پیام دعوت'; }, 2000);
        } catch (e) {
            auth.showToast('کپی خودکار ممکن نشد؛ از فایل نتیجه استفاده کنید.', 'error');
        }
    },

    // ---------- Files ----------

    downloadTemplate() {
        const header = IMPORT_COLUMNS.map(c => c.label);
        const widths = IMPORT_COLUMNS.map(c => c.width);
        const blob = xlsx.write([
            { name: 'همکاران', rows: [header], widths },
            {
                name: 'راهنما',
                widths,
                rows: [
                    header,
                    ['زهرا احمدی', '09121234567', 'خانم', 'تهران', 'کاروان ۱۲۳', 'حاج آقای محمدی', '09123334444', 'ابراج الکسوه', 'قصرالدیار'],
                    ['مریم کریمی', '09191234567', 'خانم', 'تهران', 'کاروان ۱۲۳', '', '', '', ''],
                    ['علی رضایی', '09351234567', 'آقا', 'اصفهان', 'کاروان ۴۵۶', '', '', 'هیلتون مکه', ''],
                    [],
                    ['نکته‌ها:'],
                    ['اطلاعات را در برگه «همکاران» وارد کنید؛ این برگه فقط نمونه است.'],
                    ['جنسیت: خانم یا آقا (زن یا مرد هم پذیرفته می‌شود).'],
                    ['استان: نام یکی از ۳۱ استان کشور، یا کاشان (که مدیریت حج و زیارت مستقل دارد).'],
                    ['کاروان: نام یا شماره کاروان؛ اگر در سامانه نباشد خودکار ساخته می‌شود.'],
                    [`از هر کاروان حداکثر ${MEMBERS_PER_GENDER} خانم و ${MEMBERS_PER_GENDER} آقا پذیرفته می‌شود.`],
                    ['شماره همراه اختیاری است ولی برای جلوگیری از ثبت تکراری توصیه می‌شود.'],
                    ['مدیر کاروان، تلفن مدیر، هتل مکه و هتل مدینه اختیاری‌اند و برای هر کاروان یک بار نوشتنشان کافی است.'],
                    ['خانه خالی، اطلاعات قبلی کاروان را تغییر نمی‌دهد؛ برای تکمیل هتل‌ها می‌توانید همین فایل را بعداً دوباره بفرستید.']
                ]
            }
        ]);
        xlsx.download(blob, 'نمونه-ورود-همکاران-افتخاری.xlsx');
    },

    downloadResults() {
        const header = ['ردیف فایل', 'نام و نام خانوادگی', 'شماره همراه', 'جنسیت', 'استان', 'کاروان', 'کد دعوت', 'لینک ثبت‌نام', 'پیام دعوت', 'نتیجه'];
        const rows = this.results.map(r => [
            r.row, r.name, r.phone,
            GENDER_LABELS[r.gender] || GENDER_LABELS[this.genderKey(r.gender)] || r.gender || '',
            this.provinceName(r.province) || r.province || '', r.caravan,
            r.code || '', r.code ? team.inviteLink(r.code) : '', r.code ? this.messageFor(r) : '',
            r.status === 'created' ? 'ثبت شد' : r.message
        ]);
        const blob = xlsx.write([{ name: 'نتیجه', rows: [header, ...rows], widths: [8, 26, 15, 8, 16, 22, 12, 50, 60, 30] }]);
        xlsx.download(blob, 'کدهای-دعوت-همکاران-افتخاری.xlsx');
    }
};

if (typeof window !== 'undefined') {
    window.importer = importer;
}
