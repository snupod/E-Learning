// Helper SQL untuk script konversi Mongo -> MariaDB.
// Semua nilai SQL dibuat di sini supaya escaping konsisten. FK dirujuk lewat
// kunci alamiah (email/slug/kode/orderId) sebagai subquery, jadi berkas .sql
// hasil dry-run bisa dijalankan berurutan pada MariaDB tanpa tahu id numerik.

export class Lewati extends Error {
    constructor(alasan) {
        super(alasan);
        this.alasan = alasan;
    }
}

/** SQL mentah (subquery/NULL) yang tidak boleh di-escape sebagai string. */
export class Mentah {
    constructor(sql) {
        this.sql = sql;
    }
}

export const mentah = (sql) => new Mentah(sql);
export const kosong = (v) => v === undefined || v === null || v === '';

export function esc(v) {
    if (v instanceof Mentah) return v.sql;
    if (v === undefined || v === null) return 'NULL';
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'number') {
        if (!Number.isFinite(v)) throw new Lewati(`angka tak hingga: ${v}`);
        return String(v);
    }
    if (v instanceof Date) return `'${tgl(v)}'`;
    const s = String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `'${s}'`;
}

/** Tanggal JS -> 'YYYY-MM-DD HH:mm:ss.ffffff' (datetime(6) MariaDB). */
export function tgl(v) {
    if (kosong(v)) return null;
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 23).replace('T', ' ') + '000';
}

export const atauNull = (v) => (kosong(v) ? mentah('NULL') : v);
export const tglAtauNull = (v) => {
    const t = tgl(v);
    return t === null ? mentah('NULL') : mentah(`'${t}'`);
};
export const str = (v, def = '') => (v === undefined || v === null ? def : String(v));
export const potong = (v, maks) => str(v).slice(0, maks);
export const num = (v, def = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : def;
};
export const json = (v, def = null) => JSON.stringify(v === undefined ? def : v);
export const idStr = (v) => (v === undefined || v === null ? '' : String(v));

/** Validasi enum target; nilai di luar daftar -> baris dilewati (tercatat). */
export function enumAtau(v, daftar, def) {
    const s = str(v, def ?? '');
    if (!daftar.includes(s)) throw new Lewati(`enum di luar daftar: '${s}' (izin: ${daftar.join(',')})`);
    return s;
}

const kutipId = (nama) => `\`${nama}\``;

/** INSERT ... ON DUPLICATE KEY UPDATE pada kunci unik target (idempoten). */
export function upsert(tabel, kolom, updateKolom) {
    const nama = Object.keys(kolom);
    const daftar = updateKolom ?? nama;
    const set = daftar.map((k) => `${kutipId(k)}=VALUES(${kutipId(k)})`).join(', ');
    return (
        `INSERT INTO ${kutipId(tabel)} (${nama.map(kutipId).join(', ')}) ` +
        `VALUES (${nama.map((k) => esc(kolom[k])).join(', ')}) ON DUPLICATE KEY UPDATE ${set};`
    );
}

/** INSERT ... SELECT ... WHERE NOT EXISTS — untuk tabel tanpa kunci unik. */
export function sisipJaga(tabel, kolom, guardSql) {
    const nama = Object.keys(kolom);
    return (
        `INSERT INTO ${kutipId(tabel)} (${nama.map(kutipId).join(', ')}) ` +
        `SELECT ${nama.map((k) => esc(kolom[k])).join(', ')} FROM DUAL ` +
        `WHERE NOT EXISTS (SELECT 1 FROM ${kutipId(tabel)} WHERE ${guardSql});`
    );
}

/** Bungkus satu pernyataan dengan nama tabel target (untuk ringkasan). */
export const baris = (tabel, sql) => ({ tabel, sql });

// --- Resolver kunci alamiah -------------------------------------------------
// ctx dipetakan di konversi.mjs dari dokumen Mongo: id Mongo (string) ->
// kunci alamiah. Bila induk tidak ada di Mongo, lempar Lewati.

function alamat(ctx, peta, id, label) {
    const v = ctx[peta].get(idStr(id));
    if (!v) throw new Lewati(`${label} tak ditemukan di Mongo: ${idStr(id)}`);
    return v;
}

export function refUser(ctx, id) {
    const email = alamat(ctx, 'emailByUserId', id, 'user');
    return mentah(`(SELECT id FROM \`users\` WHERE \`email\`=${esc(email)})`);
}
/** FK user opsional: sentinel ''/null/id tak dikenal -> NULL. */
export function refUserOpsional(ctx, id) {
    if (kosong(id)) return mentah('NULL');
    const email = ctx.emailByUserId.get(idStr(id));
    return email ? mentah(`(SELECT id FROM \`users\` WHERE \`email\`=${esc(email)})`) : mentah('NULL');
}

export function refCourse(ctx, id) {
    const slug = alamat(ctx, 'slugByCourseId', id, 'course');
    return mentah(`(SELECT id FROM \`courses\` WHERE \`slug\`=${esc(slug)})`);
}

export function refCategoryOpsional(ctx, id) {
    if (kosong(id)) return mentah('NULL');
    const slug = ctx.slugByCategoryId.get(idStr(id));
    return slug ? mentah(`(SELECT id FROM \`categories\` WHERE \`slug\`=${esc(slug)})`) : mentah('NULL');
}

export function refSection(ctx, id) {
    const s = alamat(ctx, 'sectionById', id, 'section');
    return mentah(
        `(SELECT s.id FROM \`sections\` s JOIN \`courses\` c ON c.id = s.course_id ` +
            `WHERE c.slug=${esc(s.courseSlug)} AND s.\`order\`=${num(s.order)} AND s.title=${esc(s.title)})`,
    );
}

export function refSubSectionOpsional(ctx, id) {
    if (kosong(id)) return mentah('NULL');
    const s = ctx.subSectionById.get(idStr(id));
    if (!s) return mentah('NULL');
    return mentah(
        `(SELECT ss.id FROM \`sub_sections\` ss JOIN \`sections\` s ON s.id = ss.section_id ` +
            `JOIN \`courses\` c ON c.id = s.course_id ` +
            `WHERE c.slug=${esc(s.courseSlug)} AND s.\`order\`=${num(s.sectionOrder)} AND s.title=${esc(s.sectionTitle)} ` +
            `AND ss.\`order\`=${num(s.order)} AND ss.title=${esc(s.title)})`,
    );
}

export function refLecture(ctx, id) {
    const l = alamat(ctx, 'lectureById', id, 'lecture');
    return mentah(
        `(SELECT l.id FROM \`lectures\` l JOIN \`courses\` c ON c.id = l.course_id ` +
            `JOIN \`sections\` s ON s.id = l.section_id ` +
            `WHERE c.slug=${esc(l.courseSlug)} AND s.\`order\`=${num(l.sectionOrder)} AND s.title=${esc(l.sectionTitle)} ` +
            `AND l.\`order\`=${num(l.order)} AND l.title=${esc(l.title)})`,
    );
}

export function refLectureOpsional(ctx, id) {
    if (kosong(id)) return mentah('NULL');
    return ctx.lectureById.has(idStr(id)) ? refLecture(ctx, id) : mentah('NULL');
}

export function refEnrollment(ctx, id) {
    const e = alamat(ctx, 'enrollmentById', id, 'enrollment');
    return mentah(
        `(SELECT e.id FROM \`enrollments\` e JOIN \`users\` u ON u.id = e.user_id ` +
            `JOIN \`courses\` c ON c.id = e.course_id WHERE u.email=${esc(e.userEmail)} AND c.slug=${esc(e.courseSlug)})`,
    );
}

export function refAssignment(ctx, id) {
    const a = alamat(ctx, 'assignmentById', id, 'assignment');
    return mentah(
        `(SELECT a.id FROM \`assignments\` a JOIN \`courses\` c ON c.id = a.course_id ` +
            `JOIN \`users\` u ON u.id = a.mentor_id WHERE c.slug=${esc(a.courseSlug)} AND a.title=${esc(a.title)} AND u.email=${esc(a.mentorEmail)})`,
    );
}

export function refPaymentByTransaction(ctx, id) {
    const orderId = alamat(ctx, 'orderIdByTransactionId', id, 'transaction');
    return mentah(`(SELECT id FROM \`payments\` WHERE \`order_id\`=${esc(orderId)})`);
}

export function refCoupon(ctx, id) {
    const code = alamat(ctx, 'codeByCouponId', id, 'coupon');
    return mentah(`(SELECT id FROM \`coupons\` WHERE \`code\`=${esc(code)})`);
}

export const refSettings = () => mentah(`(SELECT id FROM \`ai_pricing_settings\` WHERE \`key\`='default')`);

/** created_at/updated_at bersama dari dokumen Mongo (timestamps). */
export function capWaktu(doc) {
    return { created_at: tglAtauNull(doc.createdAt), updated_at: tglAtauNull(doc.updatedAt) };
}
