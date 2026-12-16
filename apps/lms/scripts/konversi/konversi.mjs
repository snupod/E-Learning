#!/usr/bin/env node
// Konversi data MongoDB (db `lms`) -> SQL MariaDB, satu converter per collection
// di koleksi/*.mjs, dijalankan dengan urutan FK aman (users -> ... -> anak).
//
// Pakai (dry-run, default):  node konversi.mjs [--collection=users,courses] [--out=path.sql]
// Script TIDAK menulis apa pun ke Mongo/MariaDB pada dry-run; output hanya
// berkas .sql (di folder hasil/) + ringkasan hitungan di stdout & ringkasan.json.
// Berkas .sql berisi data sensitif (hash sandi) — perlakukan sebagai rahasia.
//
// Mode tulis (EKSPLISIT, jangan dijalankan tanpa backup MariaDB):
//   node konversi.mjs --write
// --write menjalankan .sql yang dihasilkan lewat `docker exec -i Mariadb
// mariadb` (container dari MIGRATION.md) dengan sandi dari env MARIA_PASSWORD
// (default 'root', hanya untuk dev lokal). Tidak ada driver MySQL di workspace.
// Script ini tidak pernah menghapus data (tidak ada DELETE/DROP/TRUNCATE).
//
// Koneksi Mongo: mongodb://127.0.0.1:27017/?directConnection=true
// (directConnection wajib: replica set rs1 mengiklankan hostname `mongodb`
// yang tidak ter-resolve dari host). Override: MONGODB_URI, MONGO_DB.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

import { Lewati, idStr } from './lib.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));

// Urutan = arah FK: induk dulu, anak kemudian. Lihat tests/paritas_skema.rs.
const URUTAN = [
    'users',
    'categories',
    'courses',
    'sections',
    'subsections',
    'lectures',
    'articles',
    'coupons',
    'site_pages',
    'contact_messages',
    'audit_logs',
    'enrollments',
    'lecture_progress',
    'quiz_attempts',
    'assignments',
    'assignment_submissions',
    'notes',
    'certificates',
    'discussion_threads',
    'ratings',
    'announcements',
    'notifications',
    'transactions',
    'earnings_ledger',
    'payment_invoices',
    'payout_requests',
    'ai_pricing_settings',
    'ai_orders',
    'ai_subscriptions',
    'ai_credit_ledger',
    'ai_usage_daily',
    'ai_sessions',
    'auth_otps',
    'email_challenges',
    'sso_tokens',
    'refresh_sessions',
];

const arg = (nama) => {
    const hit = process.argv.find((a) => a.startsWith(`--${nama}=`));
    return hit ? hit.slice(nama.length + 3) : undefined;
};
const TULIS = process.argv.includes('--write');
const PILIH = arg('collection')
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const KELUARAN = arg('out') ?? resolve(DIR, 'hasil', 'konversi.sql');

async function muat(modulNama) {
    return import(new URL(`./koleksi/${modulNama}.mjs`, import.meta.url));
}

function bangunCtx(docs, peringatan) {
    const ctx = {
        peringatan,
        emailByUserId: new Map(),
        slugByCategoryId: new Map(),
        slugByCourseId: new Map(),
        sectionById: new Map(),
        subSectionById: new Map(),
        lectureById: new Map(),
        assignmentById: new Map(),
        enrollmentById: new Map(),
        orderIdByTransactionId: new Map(),
        codeByCouponId: new Map(),
    };
    for (const u of docs.users ?? []) ctx.emailByUserId.set(idStr(u._id), String(u.email).toLowerCase());
    for (const c of docs.categories ?? []) ctx.slugByCategoryId.set(idStr(c._id), String(c.slug));
    for (const c of docs.courses ?? []) ctx.slugByCourseId.set(idStr(c._id), String(c.slug));
    for (const s of docs.sections ?? []) {
        ctx.sectionById.set(idStr(s._id), {
            courseSlug: ctx.slugByCourseId.get(idStr(s.courseId)),
            order: s.order,
            title: s.title,
        });
    }
    for (const s of docs.subsections ?? []) {
        const sec = ctx.sectionById.get(idStr(s.sectionId));
        ctx.subSectionById.set(idStr(s._id), {
            courseSlug: ctx.slugByCourseId.get(idStr(s.courseId)),
            sectionOrder: sec?.order,
            sectionTitle: sec?.title,
            order: s.order,
            title: s.title,
        });
    }
    for (const l of docs.lectures ?? []) {
        const sec = ctx.sectionById.get(idStr(l.sectionId));
        ctx.lectureById.set(idStr(l._id), {
            courseSlug: ctx.slugByCourseId.get(idStr(l.courseId)),
            sectionOrder: sec?.order,
            sectionTitle: sec?.title,
            order: l.order,
            title: l.title,
        });
    }
    for (const a of docs.assignments ?? []) {
        ctx.assignmentById.set(idStr(a._id), {
            courseSlug: ctx.slugByCourseId.get(idStr(a.courseId)),
            title: a.title,
            mentorEmail: ctx.emailByUserId.get(idStr(a.mentorId)),
        });
    }
    for (const e of docs.enrollments ?? []) {
        ctx.enrollmentById.set(idStr(e._id), {
            userEmail: ctx.emailByUserId.get(idStr(e.userId)),
            courseSlug: ctx.slugByCourseId.get(idStr(e.courseId)),
        });
    }
    for (const t of docs.transactions ?? []) ctx.orderIdByTransactionId.set(idStr(t._id), String(t.orderId));
    for (const k of docs.coupons ?? []) ctx.codeByCouponId.set(idStr(k._id), String(k.code).toUpperCase());
    return ctx;
}

async function utama() {
    const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/?directConnection=true';
    const namaDb = process.env.MONGO_DB ?? 'lms';
    const client = new MongoClient(uri);
    await client.connect();
    const db = client.db(namaDb);

    const daftar = (await db.listCollections().toArray()).map((c) => c.name).sort();
    const docs = {};
    const hitungMongo = {};
    for (const nama of URUTAN) {
        if (!daftar.includes(nama)) {
            hitungMongo[nama] = 0;
            continue;
        } // skema ada, collection belum pernah dibuat
        docs[nama] = await db.collection(nama).find({}).toArray();
        hitungMongo[nama] = docs[nama].length;
    }
    // Collection Mongo yang tidak dikenal skema baru: laporkan, jangan diam.
    const takDikenal = daftar.filter((n) => !URUTAN.includes(n));

    const peringatan = [];
    const ctx = bangunCtx(docs, peringatan);

    const ringkasan = {
        mode: TULIS ? 'WRITE (eksplisit)' : 'dry-run',
        databaseSumber: namaDb,
        hitungMongo,
        takDikenal,
        perTabel: {},
        dilewatiKoleksi: {},
        dilewatiBaris: [],
        peringatan: [],
        totalBarisSql: 0,
    };
    const pernyataan = [];

    for (const nama of URUTAN) {
        if (PILIH && !PILIH.includes(nama)) continue;
        const mod = await muat(nama);
        if (mod.LEWATI) {
            ringkasan.dilewatiKoleksi[nama] = { alasan: mod.LEWATI, jumlahDokumen: hitungMongo[nama] ?? 0 };
            continue;
        }
        for (const doc of docs[nama] ?? []) {
            try {
                for (const b of mod.konversi(doc, ctx)) {
                    pernyataan.push(`-- ${nama} -> ${b.tabel}\n${b.sql}`);
                    ringkasan.perTabel[b.tabel] = (ringkasan.perTabel[b.tabel] ?? 0) + 1;
                    ringkasan.totalBarisSql += 1;
                }
            } catch (e) {
                if (e instanceof Lewati) {
                    ringkasan.dilewatiBaris.push({ koleksi: nama, _id: idStr(doc._id), alasan: e.alasan });
                } else {
                    ringkasan.dilewatiBaris.push({ koleksi: nama, _id: idStr(doc._id), alasan: `galat: ${e.message}` });
                }
            }
        }
    }
    ringkasan.peringatan = peringatan;

    const kepala = [
        '-- Konversi Mongo -> MariaDB (BUAT OTOMATIS oleh scripts/konversi/konversi.mjs)',
        `-- Mode: ${ringkasan.mode}; sumber: MongoDB db ${namaDb}; waktu: ${new Date().toISOString()}`,
        '-- PERINGATAN: berkas ini berisi hash sandi & data sensitif. Perlakukan sebagai rahasia.',
        '-- Aman dijalankan ulang: upsert pada kunci alamiah / guard NOT EXISTS. Tidak ada DELETE.',
        'START TRANSACTION;',
        '',
    ].join('\n');
    const isi = `${kepala}${pernyataan.join('\n')}\nCOMMIT;\n`;

    mkdirSync(dirname(KELUARAN), { recursive: true });
    writeFileSync(KELUARAN, isi, 'utf8');
    const ringkasanPath = KELUARAN.replace(/\.sql$/, '.ringkasan.json');
    writeFileSync(ringkasanPath, JSON.stringify(ringkasan, null, 2), 'utf8');

    console.log(`Mode: ${ringkasan.mode}`);
    console.log(`Sumber MongoDB db '${namaDb}' — dokumen per collection:`);
    for (const nama of URUTAN) {
        if (nama in hitungMongo) console.log(`  ${nama}: ${hitungMongo[nama]}`);
    }
    if (takDikenal.length) console.log(`Collection tak dikenal (diabaikan): ${takDikenal.join(', ')}`);
    console.log('Baris SQL akan masuk per tabel:');
    const tabelUrut = Object.keys(ringkasan.perTabel).sort();
    if (!tabelUrut.length) console.log('  (kosong — tidak ada baris)');
    for (const t of tabelUrut) console.log(`  ${t}: ${ringkasan.perTabel[t]}`);
    console.log(`Total baris SQL: ${ringkasan.totalBarisSql}`);
    for (const [k, v] of Object.entries(ringkasan.dilewatiKoleksi)) {
        console.log(`Koleksi dilewati ${k} (${v.jumlahDokumen} dokumen): ${v.alasan}`);
    }
    if (ringkasan.dilewatiBaris.length) {
        console.log(`Baris dilewati: ${ringkasan.dilewatiBaris.length}`);
        for (const d of ringkasan.dilewatiBaris.slice(0, 20)) console.log(`  ${d.koleksi} ${d._id}: ${d.alasan}`);
    }
    for (const p of peringatan.slice(0, 20)) console.log(`Peringatan: ${p}`);
    console.log(`SQL: ${KELUARAN}`);
    console.log(`Ringkasan: ${ringkasanPath}`);

    await client.close();

    if (TULIS) {
        const container = process.env.MARIA_CONTAINER ?? 'Mariadb';
        const sandi = process.env.MARIA_PASSWORD ?? 'root';
        const dbTujuan = process.env.MARIA_DB ?? 'lms';
        console.log(`--write: menjalankan SQL ke container '${container}' db '${dbTujuan}' ...`);
        const anak = spawn('docker', ['exec', '-i', container, 'mariadb', '-uroot', `-p${sandi}`, dbTujuan], {
            stdio: ['pipe', 'inherit', 'inherit'],
        });
        anak.stdin.end(isi);
        const kode = await new Promise((res) => anak.on('close', res));
        if (kode !== 0) {
            console.error(`--write GAGAL (exit ${kode}). MariaDB mungkin parsial — periksa & pulihkan dari backup.`);
            process.exit(kode ?? 1);
        }
        console.log('--write selesai.');
    }
}

utama().catch((e) => {
    console.error(e);
    process.exit(1);
});
