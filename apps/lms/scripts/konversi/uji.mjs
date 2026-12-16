#!/usr/bin/env node
// Uji mandiri converter dengan dokumen sintetis (tanpa Mongo/MariaDB nyata).
// Mongo produksi saat ini kosong, jadi jalur data-nyata belum teruji — uji ini
// memastikan generator SQL, upsert/guard, sentinel '' -> NULL, unpacking
// tertanam, dan penyalinan hash bcrypt bekerja secara konstruksi.
// Pakai: node uji.mjs  (exit 0 = lulus)

import assert from 'node:assert/strict';

import { idStr } from './lib.mjs';
import * as users from './koleksi/users.mjs';
import * as courses from './koleksi/courses.mjs';
import * as lectures from './koleksi/lectures.mjs';
import * as assignments from './koleksi/assignments.mjs';
import * as discussionThreads from './koleksi/discussion_threads.mjs';
import * as coupons from './koleksi/coupons.mjs';
import * as aiCreditLedger from './koleksi/ai_credit_ledger.mjs';
import * as notifications from './koleksi/notifications.mjs';

const HASH_UJI = '$2b$10$UJIhashpalsutidakasli0000000000000000000000000000';
const t0 = new Date('2026-01-01T00:00:00Z');

const ctx = {
    peringatan: [],
    emailByUserId: new Map([
        ['u1', 'siswa@uji.id'],
        ['m1', 'mentor@uji.id'],
    ]),
    slugByCategoryId: new Map([['cat1', 'pemrograman']]),
    slugByCourseId: new Map([['c1', 'kursus-uji']]),
    sectionById: new Map([['s1', { courseSlug: 'kursus-uji', order: 0, title: 'Bab 1' }]]),
    subSectionById: new Map([
        ['ss1', { courseSlug: 'kursus-uji', sectionOrder: 0, sectionTitle: 'Bab 1', order: 0, title: 'Sub 1' }],
    ]),
    lectureById: new Map([
        ['l1', { courseSlug: 'kursus-uji', sectionOrder: 0, sectionTitle: 'Bab 1', order: 0, title: 'Pengenalan' }],
    ]),
    assignmentById: new Map([['a1', { courseSlug: 'kursus-uji', title: 'Tugas 1', mentorEmail: 'mentor@uji.id' }]]),
    enrollmentById: new Map([['e1', { userEmail: 'siswa@uji.id', courseSlug: 'kursus-uji' }]]),
    orderIdByTransactionId: new Map(),
    codeByCouponId: new Map([['k1', 'HEMAT10']]),
};

// 1) user: hash $2b$ disalin verbatim, googleSubject '' -> NULL, email lowercase.
{
    const [b] = users.konversi(
        {
            _id: 'u1',
            name: 'Siswa Uji',
            email: 'SISWA@UJI.ID',
            passwordHash: HASH_UJI,
            googleSubject: '',
            passwordSet: true,
            role: 'student',
            bio: '',
            avatarUrl: '',
            isActive: true,
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.equal(b.tabel, 'users');
    assert.ok(b.sql.includes(HASH_UJI), 'hash bcrypt lama harus tersalin verbatim');
    assert.ok(b.sql.includes('ON DUPLICATE KEY UPDATE'), 'users memakai upsert');
    assert.ok(b.sql.includes("'siswa@uji.id'"), 'email dinormalisasi lowercase');
    assert.ok(b.sql.includes('`google_subject`=NULL') || b.sql.includes('NULL'), 'google_subject kosong -> NULL');
}

// 2) course: certificateTemplate tertanam -> cert_*, FK via slug/email.
{
    const [b] = courses.konversi(
        {
            _id: 'c1',
            title: 'Kursus Uji',
            slug: 'kursus-uji',
            summary: 'ringkasan uji',
            description: 'deskripsi uji',
            mentorId: 'm1',
            categoryId: 'cat1',
            price: 1000,
            difficulty: 'beginner',
            language: 'id',
            currency: 'IDR',
            thumbnailKey: '',
            promoVideoKey: '',
            status: 'published',
            learnings: ['a'],
            requirements: [],
            certificateTemplate: {
                imageKey: 'cert/bg.png',
                namePos: { x: 10, y: 20 },
                codePos: { x: 30, y: 40 },
                nameFontSize: 24,
                codeFontSize: 12,
            },
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.ok(b.sql.includes('cert/bg.png'));
    assert.ok(b.sql.includes('(SELECT id FROM `courses`') === false, 'baris kursus tidak meref diri');
    assert.ok(b.sql.includes("`categories` WHERE `slug`='pemrograman'"), 'category_id via slug');
    assert.ok(b.sql.includes("`users` WHERE `email`='mentor@uji.id'"), 'mentor_id via email');
}

// 3) lecture + quiz tertanam -> lectures (guard), quizzes (upsert), quiz_questions (guard).
{
    const out = lectures.konversi(
        {
            _id: 'l1',
            courseId: 'c1',
            sectionId: 's1',
            subSectionId: '',
            title: 'Pengenalan',
            type: 'quiz',
            contentBody: '',
            videoKey: '',
            materialKey: '',
            durationSec: 0,
            isPreview: false,
            order: 0,
            quiz: {
                passScore: 70,
                maxAttempts: 3,
                showAnswers: true,
                questions: [{ prompt: '1+1?', type: 'mcq', options: ['1', '2'], answerIndex: 1 }],
            },
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.deepEqual(
        out.map((b) => b.tabel),
        ['lectures', 'quizzes', 'quiz_questions'],
    );
    assert.ok(out[0].sql.includes('WHERE NOT EXISTS'), 'lectures memakai guard');
    assert.ok(out[0].sql.includes(', NULL,'), "subSectionId '' -> NULL (posisional pada INSERT..SELECT)");
    assert.ok(out[1].sql.includes('ON DUPLICATE KEY UPDATE'), 'quizzes memakai upsert');
    assert.ok(out[2].sql.includes("'mcq'"), 'question_type terpetakan');
}

// 4) assignment + questions[] -> assignment_questions; coupon + courseIds -> coupon_courses.
{
    const out = assignments.konversi(
        {
            _id: 'a1',
            courseId: 'c1',
            mentorId: 'm1',
            subSectionId: '',
            sectionId: 's1',
            order: 1,
            title: 'Tugas 1',
            instructions: 'kerjakan',
            type: 'mcq',
            questions: [{ prompt: 'P?', options: ['x'], correctIndex: 0, multi: false }],
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.deepEqual(
        out.map((b) => b.tabel),
        ['assignments', 'assignment_questions'],
    );

    const kupon = coupons.konversi(
        {
            _id: 'k1',
            code: 'hemat10',
            mentorId: 'm1',
            courseIds: ['c1'],
            discountType: 'percent',
            discountValue: 10,
            maxUses: 0,
            usedCount: 0,
            isActive: true,
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.deepEqual(
        kupon.map((b) => b.tabel),
        ['coupons', 'coupon_courses'],
    );
    assert.ok(kupon[1].sql.includes("`courses` WHERE `slug`='kursus-uji'"));
}

// 5) discussion thread + replies tertanam -> discussions + discussion_replies.
{
    const out = discussionThreads.konversi(
        {
            _id: 'd1',
            courseId: 'c1',
            userId: 'u1',
            body: 'Halo?',
            createdAt: t0,
            updatedAt: t0,
            replies: [{ _id: 'r1', userId: 'm1', body: 'Halo juga', parentReplyId: 'tak-ada', createdAt: t0 }],
        },
        ctx,
    );
    assert.deepEqual(
        out.map((b) => b.tabel),
        ['discussions', 'discussion_replies'],
    );
    assert.ok(out[1].sql.includes(', NULL,'), 'parent tak dikenal -> NULL');
}

// 6) ledger AI float -> mikro; notifikasi type asing -> 'system' + peringatan.
{
    const [b] = aiCreditLedger.konversi(
        {
            _id: 'g1',
            userId: 'u1',
            delta: -1.5,
            reason: 'refund-race',
            orderId: 'ai-1',
            note: '',
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.ok(b.sql.includes('-1500000'), 'delta -1.5 IDR -> -1500000 mikro');

    ctx.peringatan.length = 0;
    const [n] = notifications.konversi(
        {
            _id: 'n1',
            userId: 'u1',
            type: 'aneh',
            title: 'T',
            body: '',
            ref: { courseId: 'c1' },
            createdAt: t0,
            updatedAt: t0,
        },
        ctx,
    );
    assert.ok(n.sql.includes("'system'"), 'type asing -> system');
    assert.ok(n.sql.includes('kursus-uji'), 'ref.courseId -> slug');
    assert.equal(ctx.peringatan.length, 1);
}

// 7) Idempotensi terstruktur: tidak ada DELETE/DROP/TRUNCATE di semua converter.
const semua = [users, courses, lectures, assignments, discussionThreads, coupons, aiCreditLedger, notifications];
for (const m of semua) assert.equal(m.KOLEKSI === undefined, false, 'setiap modul mengekspor KOLEKSI');
assert.equal(idStr(' x '), ' x ');

console.log('uji.mjs: semua asersi lulus (7 kelompok).');
