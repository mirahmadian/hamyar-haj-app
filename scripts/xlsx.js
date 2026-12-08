// Minimal Excel (.xlsx) and CSV reader, and .xlsx writer, with no external library.
// Reading uses the browser's DecompressionStream; writing stores files uncompressed.

const xlsx = {
    // Returns the first sheet as an array of rows, each an array of cell strings
    async readFile(file) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
        if (isZip) return this.readXlsx(bytes);
        if (/\.xls$/i.test(file.name)) {
            throw new Error('فایل‌های قدیمی .xls پشتیبانی نمی‌شوند؛ فایل را در اکسل با قالب .xlsx ذخیره کنید.');
        }
        return this.readCsv(bytes);
    },

    // ---------- XLSX ----------

    async readXlsx(bytes) {
        const files = this.unzipIndex(bytes);
        const text = async (name) => {
            const entry = files.get(name);
            return entry ? new TextDecoder('utf-8').decode(await this.inflate(bytes, entry)) : null;
        };
        const parse = (xml) => new DOMParser().parseFromString(xml, 'application/xml');
        const byTag = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));

        // Find the first sheet's file through workbook.xml and its relationships
        let sheetPath = 'xl/worksheets/sheet1.xml';
        const workbook = await text('xl/workbook.xml');
        const rels = await text('xl/_rels/workbook.xml.rels');
        if (workbook && rels) {
            const firstSheet = byTag(parse(workbook), 'sheet')[0];
            const relId = firstSheet && (firstSheet.getAttribute('r:id')
                || firstSheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
            const rel = byTag(parse(rels), 'Relationship').find(r => r.getAttribute('Id') === relId);
            if (rel) {
                const target = rel.getAttribute('Target');
                sheetPath = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
            }
        }

        const sharedXml = await text('xl/sharedStrings.xml');
        const shared = sharedXml
            ? byTag(parse(sharedXml), 'si').map(si => byTag(si, 't').map(t => t.textContent).join(''))
            : [];

        const sheetXml = await text(sheetPath);
        if (!sheetXml) throw new Error('برگه‌ای در فایل اکسل پیدا نشد.');

        const rows = [];
        byTag(parse(sheetXml), 'row').forEach((rowEl, rowIndex) => {
            const rowNumber = parseInt(rowEl.getAttribute('r'), 10) || rowIndex + 1;
            const row = [];
            byTag(rowEl, 'c').forEach((cell, cellIndex) => {
                const ref = cell.getAttribute('r');
                const col = ref ? this.columnIndex(ref) : cellIndex;
                const type = cell.getAttribute('t');
                const v = byTag(cell, 'v')[0];
                let value = '';
                if (type === 's') value = shared[parseInt(v && v.textContent, 10)] || '';
                else if (type === 'inlineStr') value = byTag(cell, 't').map(t => t.textContent).join('');
                else if (v) value = v.textContent;
                row[col] = value;
            });
            rows[rowNumber - 1] = Array.from(row, c => (c == null ? '' : String(c)));
        });
        return Array.from(rows, r => r || []);
    },

    columnIndex(ref) {
        const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
        let n = 0;
        for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
        return n - 1;
    },

    // Map of file name -> { method, offset, size } read from the zip central directory
    unzipIndex(bytes) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let eocd = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
            if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) throw new Error('فایل اکسل خراب است یا قالب آن درست نیست.');

        const count = view.getUint16(eocd + 10, true);
        let p = view.getUint32(eocd + 16, true);
        const files = new Map();
        const decoder = new TextDecoder('utf-8');
        for (let i = 0; i < count; i++) {
            if (view.getUint32(p, true) !== 0x02014b50) break;
            const method = view.getUint16(p + 10, true);
            const size = view.getUint32(p + 20, true);
            const nameLen = view.getUint16(p + 28, true);
            const extraLen = view.getUint16(p + 30, true);
            const commentLen = view.getUint16(p + 32, true);
            const local = view.getUint32(p + 42, true);
            const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
            const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
            files.set(name, { method, offset: dataStart, size });
            p += 46 + nameLen + extraLen + commentLen;
        }
        return files;
    },

    async inflate(bytes, entry) {
        const data = bytes.subarray(entry.offset, entry.offset + entry.size);
        if (entry.method === 0) return data;
        if (entry.method !== 8) throw new Error('قالب فشرده‌سازی فایل پشتیبانی نمی‌شود.');
        if (typeof DecompressionStream === 'undefined') {
            throw new Error('مرورگر شما خواندن فایل اکسل را پشتیبانی نمی‌کند؛ از نسخه تازه Chrome، Edge یا Firefox استفاده کنید.');
        }
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
    },

    // ---------- CSV ----------

    readCsv(bytes) {
        let text = new TextDecoder('utf-8').decode(bytes);
        if (text.includes('�')) {
            try { text = new TextDecoder('windows-1256').decode(bytes); } catch (e) { /* keep utf-8 */ }
        }
        text = text.replace(/^﻿/, '');
        const firstLine = text.split(/\r?\n/)[0] || '';
        const delimiter = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];

        const rows = [];
        let row = [], cell = '', quoted = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (quoted) {
                if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
                else if (ch === '"') quoted = false;
                else cell += ch;
            } else if (ch === '"') quoted = true;
            else if (ch === delimiter) { row.push(cell); cell = ''; }
            else if (ch === '\n' || ch === '\r') {
                if (ch === '\r' && text[i + 1] === '\n') i++;
                row.push(cell); rows.push(row); row = []; cell = '';
            } else cell += ch;
        }
        if (cell || row.length) { row.push(cell); rows.push(row); }
        return rows;
    },

    // ---------- Writing ----------

    // sheets: [{ name, rows: [[...]], widths: [chars...] }] -> Blob (.xlsx)
    write(sheets) {
        const esc = (v) => String(v == null ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
        const colName = (i) => {
            let s = '';
            for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
            return s;
        };

        const sheetXml = (sheet) => {
            const cols = (sheet.widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
            const rows = sheet.rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) =>
                `<c r="${colName(c)}${r + 1}" t="inlineStr"${r === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${esc(value)}</t></is></c>`
            ).join('')}</row>`).join('');
            return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                + '<sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
                + (cols ? `<cols>${cols}</cols>` : '')
                + `<sheetData>${rows}</sheetData></worksheet>`;
        };

        const files = [
            ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                + '<Default Extension="xml" ContentType="application/xml"/>'
                + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
                + '</Types>'],
            ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                + '</Relationships>'],
            ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                + '<sheets>' + sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>'
                + '</workbook>'],
            ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
                + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
                + '</Relationships>'],
            ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                + '<fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font></fonts>'
                + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
                + '<fill><patternFill patternType="solid"><fgColor rgb="FF1E6B3F"/><bgColor indexed="64"/></patternFill></fill></fills>'
                + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
                + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
                + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
                + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
                + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
                + '</styleSheet>'],
            ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
        ];
        return new Blob([this.zip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    },

    // Stored (uncompressed) zip archive
    zip(files) {
        const encoder = new TextEncoder();
        const chunks = [];
        const central = [];
        let offset = 0;

        for (const [name, content] of files) {
            const nameBytes = encoder.encode(name);
            const data = encoder.encode(content);
            const crc = this.crc32(data);

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(6, 0x0800, true); // UTF-8 names
            local.setUint32(14, crc, true);
            local.setUint32(18, data.length, true);
            local.setUint32(22, data.length, true);
            local.setUint16(26, nameBytes.length, true);
            chunks.push(new Uint8Array(local.buffer), nameBytes, data);

            const entry = new DataView(new ArrayBuffer(46));
            entry.setUint32(0, 0x02014b50, true);
            entry.setUint16(4, 20, true);
            entry.setUint16(6, 20, true);
            entry.setUint16(8, 0x0800, true);
            entry.setUint32(16, crc, true);
            entry.setUint32(20, data.length, true);
            entry.setUint32(24, data.length, true);
            entry.setUint16(28, nameBytes.length, true);
            entry.setUint32(42, offset, true);
            central.push(new Uint8Array(entry.buffer), nameBytes);

            offset += 30 + nameBytes.length + data.length;
        }

        const centralSize = central.reduce((n, c) => n + c.length, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, files.length, true);
        end.setUint16(10, files.length, true);
        end.setUint32(12, centralSize, true);
        end.setUint32(16, offset, true);

        const parts = [...chunks, ...central, new Uint8Array(end.buffer)];
        const out = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
        let p = 0;
        for (const part of parts) { out.set(part, p); p += part.length; }
        return out;
    },

    crc32(data) {
        if (!this.crcTable) {
            this.crcTable = new Uint32Array(256);
            for (let n = 0; n < 256; n++) {
                let c = n;
                for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                this.crcTable[n] = c >>> 0;
            }
        }
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < data.length; i++) crc = this.crcTable[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    },

    download(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
};

if (typeof window !== 'undefined') {
    window.xlsx = xlsx;
}
