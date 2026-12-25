import { Link, router, useForm } from '@inertiajs/react';
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';

import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { CurrencyInput } from '../../components/ui/currency-input';
import { DataTable } from '../../components/ui/data-table';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import { UnggahMedia } from '../../components/ui/unggah-media';
import { toast } from '../../lib/toast';
import { selesaikanThumbnail, unggahBerkas } from '../../lib/unggah';
import { cn, formatTanggal } from '../../lib/utils';
import type { KategoriOpsi } from './Kursus';

/**
 * Port MentorCourseEditor lama (bagian katalog) ke props Inertia:
 * form detail, kurikulum (bab/sub-bab/materi), kuis, template sertifikat,
 * checklist kelengkapan, pesan selamat, dan tombol transisi status.
 * Tugas/peserta/ulasan milik gelombang belajar/sosial — tidak diport di sini.
 * Kunci form mengikuti struct input Rust (snake_case, `type` untuk lecture).
 */

export interface CertificateTemplate {
    imageKey: string;
    nameX: number;
    nameY: number;
    codeX: number;
    codeY: number;
    nameFontSize: number | null;
    codeFontSize: number | null;
}

export interface CourseBuilder {
    id: number;
    title: string;
    slug: string;
    summary: string;
    description: string;
    price: number;
    currency: string;
    status: string;
    difficulty: string;
    language: string;
    learnings: string[];
    requirements: string[];
    thumbnailKey: string;
    promoVideoKey: string;
    featured: boolean;
    studentsCount: number;
    ratingCount: number;
    ratingAvg: number;
    rejectionNote: string | null;
    categoryId: number | null;
    welcomeMessage: string;
    congratsMessage: string;
    certificateTemplate: CertificateTemplate | null;
    createdAt: string;
    updatedAt: string;
}

export interface LectureBuilder {
    id: number;
    title: string;
    lectureType: string;
    order: number;
    durationSec: number;
    hasVideo: boolean;
    subSectionId: number | null;
    isPreview: boolean;
    sectionId: number;
    courseId: number;
    contentBody: string | null;
    videoKey: string;
    materialKey: string;
    materialName: string | null;
    materialDownloadable: boolean;
}

export interface SubBabBuilder {
    id: number;
    title: string;
    order: number;
    lectures: LectureBuilder[];
}

export interface BabBuilder {
    id: number;
    title: string;
    order: number;
    lectures: LectureBuilder[];
    subsections: SubBabBuilder[];
}

export interface QuizData {
    lectureId: number;
    passScore: number;
    maxAttempts: number;
    showAnswers: boolean;
    questions: Array<{ prompt: string; questionType: string; options: string[] | null; answerIndex: number | null }>;
}

interface BuilderProps {
    course: CourseBuilder;
    curriculum: BabBuilder[];
    quizzes: QuizData[];
    completeness: { items: Array<{ key: string; label: string; done: boolean }>; ready: boolean };
    messages: { welcomeMessage: string; congratsMessage: string };
    categories: KategoriOpsi[];
}

const DIFFICULTY_OPTIONS = [
    { value: 'beginner', label: 'Pemula' },
    { value: 'intermediate', label: 'Menengah' },
    { value: 'advanced', label: 'Mahir' },
];
const LANGUAGE_OPTIONS = [
    { value: 'id', label: 'Bahasa Indonesia' },
    { value: 'en', label: 'English' },
];
const STATUS_LABELS: Record<string, string> = {
    draft: 'Draf',
    pending_review: 'Menunggu Peninjauan',
    published: 'Terbit',
    rejected: 'Ditolak',
    archived: 'Arsip',
};

/** Bagian halaman edit kursus, mengikuti tab UI lama + panel Kuis. */
const TAB_BUILDER = [
    { key: 'detail', label: 'Detail Kursus' },
    { key: 'kurikulum', label: 'Kurikulum & Kuis' },
    { key: 'tugas', label: 'Tugas' },
    { key: 'kuis', label: 'Kuis' },
    { key: 'sertifikat', label: 'Sertifikat' },
] as const;

type TabBuilder = (typeof TAB_BUILDER)[number]['key'];

export default function KursusBuilder({
    course,
    curriculum,
    quizzes,
    completeness,
    messages,
    categories,
}: BuilderProps) {
    const [learningsText, setLearningsText] = useState(course.learnings.join('\n'));
    const [reqsText, setReqsText] = useState(course.requirements.join('\n'));

    const detailForm = useForm({
        title: course.title,
        category_id: course.categoryId ?? categories[0]?.id ?? 0,
        summary: course.summary,
        description: course.description,
        price: course.price,
        difficulty: course.difficulty || 'beginner',
        language: course.language || 'id',
        learnings: course.learnings,
        requirements: course.requirements,
        thumbnail_key: course.thumbnailKey,
        promo_video_key: course.promoVideoKey,
    });
    detailForm.transform((data) => ({
        ...data,
        learnings: learningsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        requirements: reqsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
    }));

    const messagesForm = useForm({
        welcome_message: messages.welcomeMessage,
        congrats_message: messages.congratsMessage,
    });

    const certForm = useForm({
        image_key: course.certificateTemplate?.imageKey ?? '',
        name_x: course.certificateTemplate?.nameX ?? 50,
        name_y: course.certificateTemplate?.nameY ?? 40,
        code_x: course.certificateTemplate?.codeX ?? 50,
        code_y: course.certificateTemplate?.codeY ?? 70,
        name_font_size: course.certificateTemplate?.nameFontSize ?? (null as number | null),
        code_font_size: course.certificateTemplate?.codeFontSize ?? (null as number | null),
    });

    const newSectionForm = useForm({ title: '', order: null as number | null });
    newSectionForm.transform((data) => ({ title: data.title, order: data.order }));

    const post = (path: string) => router.post(path, {}, { preserveScroll: true });
    const canSubmit = course.status === 'draft' || course.status === 'rejected';
    const [tab, setTab] = useState<TabBuilder>('detail');

    return (
        <main className="w-full px-4 py-8 xl:px-6">
            <Link
                href="/mentor/kursus"
                className="font-mono text-[11px] tracking-widest text-[#556475] uppercase hover:text-[#2f57ef]"
            >
                ← Kursus Saya
            </Link>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="truncate text-2xl font-extrabold tracking-tight">{course.title}</h1>
                    <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                        {STATUS_LABELS[course.status] ?? course.status} · /courses/{course.slug} ·{' '}
                        {course.studentsCount} siswa
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={!canSubmit}
                        onClick={() => post(`/mentor/courses/${course.id}/submit`)}
                    >
                        Ajukan Review
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={course.status !== 'published'}
                        onClick={() => post(`/mentor/courses/${course.id}/unpublish`)}
                    >
                        Tarik Terbit
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={course.status === 'archived' || course.status === 'pending_review'}
                        onClick={() => post(`/mentor/courses/${course.id}/archive`)}
                    >
                        Arsipkan
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={course.status !== 'archived'}
                        onClick={() => post(`/mentor/courses/${course.id}/unarchive`)}
                    >
                        Batal Arsip
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs"
                        onClick={() => post(`/mentor/courses/${course.id}/duplicate`)}
                    >
                        Duplikat
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs text-rose-600"
                        onClick={() => {
                            void confirmDialog({
                                title: 'Hapus kursus?',
                                message: `Hapus kursus "${course.title}"?`,
                                confirmText: 'Hapus',
                                danger: true,
                            }).then((ok) => {
                                if (ok) router.delete(`/mentor/courses/${course.id}`);
                            });
                        }}
                    >
                        Hapus
                    </Button>
                </div>
            </div>

            {course.rejectionNote && (
                <p className="mt-4 rounded-lg border border-rose-300/50 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    Catatan penolakan: {course.rejectionNote}
                </p>
            )}

            <nav aria-label="Bagian kursus" className="mt-5 flex flex-wrap gap-2">
                {TAB_BUILDER.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setTab(t.key)}
                        aria-current={tab === t.key ? 'page' : undefined}
                        className={cn(
                            'rounded-lg border px-4 py-2 font-mono text-[11px] font-bold tracking-[0.14em] uppercase transition',
                            tab === t.key
                                ? 'border-[#2f57ef] bg-[#2f57ef]/10 text-[#2f57ef]'
                                : 'border-[#d4dced] text-[#556475] hover:border-[#2f57ef] hover:text-[#2f57ef]',
                        )}
                    >
                        {t.label}
                    </button>
                ))}
            </nav>

            {tab === 'detail' && (
                <>
                    <section className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-extrabold">Kelengkapan Kursus</h2>
                        <ul className="mt-3 space-y-2">
                            {completeness.items.map((i) => (
                                <li key={i.key} className="flex items-start gap-2.5 text-sm">
                                    <span
                                        className={cn(
                                            'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold',
                                            i.done ? 'bg-emerald-100 text-emerald-600' : 'bg-[#ebeffa] text-[#556475]',
                                        )}
                                    >
                                        {i.done ? '✓' : '•'}
                                    </span>
                                    <span className={i.done ? '' : 'text-[#556475]'}>{i.label}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-3 font-mono text-[11px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                            {completeness.ready
                                ? 'Siap diajukan review'
                                : course.status === 'published'
                                  ? 'Kursus sudah terbit — lengkapi item di atas sebagai rekomendasi'
                                  : 'Belum lengkap — lengkapi item di atas'}
                        </p>
                    </section>

                    <form
                        className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm"
                        onSubmit={(e) => {
                            e.preventDefault();
                            detailForm.patch(`/mentor/courses/${course.id}`, { preserveScroll: true });
                        }}
                    >
                        <h2 className="mb-4 text-lg font-extrabold">Detail Kursus</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Judul" error={detailForm.errors.title}>
                                <Input
                                    value={detailForm.data.title}
                                    onChange={(e) => detailForm.setData('title', e.target.value)}
                                />
                            </Field>
                            <Field label="Kategori" error={detailForm.errors.category_id}>
                                <Select
                                    value={detailForm.data.category_id}
                                    onChange={(e) => detailForm.setData('category_id', Number(e.target.value))}
                                >
                                    {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label="Harga (0 gratis)" error={detailForm.errors.price}>
                                <CurrencyInput
                                    value={detailForm.data.price}
                                    onChange={(value) => detailForm.setData('price', value)}
                                />
                            </Field>
                            <Field label="Tingkat" error={detailForm.errors.difficulty}>
                                <Select
                                    value={detailForm.data.difficulty}
                                    onChange={(e) => detailForm.setData('difficulty', e.target.value)}
                                >
                                    {DIFFICULTY_OPTIONS.map((d) => (
                                        <option key={d.value} value={d.value}>
                                            {d.label}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label="Bahasa" error={detailForm.errors.language}>
                                <Select
                                    value={detailForm.data.language}
                                    onChange={(e) => detailForm.setData('language', e.target.value)}
                                >
                                    {LANGUAGE_OPTIONS.map((l) => (
                                        <option key={l.value} value={l.value}>
                                            {l.label}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label="Ringkasan (10–300 karakter)" error={detailForm.errors.summary}>
                                <Input
                                    value={detailForm.data.summary}
                                    onChange={(e) => detailForm.setData('summary', e.target.value)}
                                />
                            </Field>
                            <Field
                                label={`Deskripsi (min 100 — ${detailForm.data.description.trim().length}/100)`}
                                error={detailForm.errors.description}
                                full
                            >
                                <Textarea
                                    rows={5}
                                    value={detailForm.data.description}
                                    onChange={(e) => detailForm.setData('description', e.target.value)}
                                />
                            </Field>
                            <Field label="Yang dipelajari (1 poin per baris)">
                                <Textarea
                                    rows={4}
                                    value={learningsText}
                                    onChange={(e) => setLearningsText(e.target.value)}
                                />
                            </Field>
                            <Field label="Prasyarat (1 poin per baris)">
                                <Textarea rows={4} value={reqsText} onChange={(e) => setReqsText(e.target.value)} />
                            </Field>
                            <Field label="Thumbnail">
                                <UnggahMedia
                                    label="Unggah thumbnail"
                                    accept="image/jpeg,image/png,image/webp"
                                    value={detailForm.data.thumbnail_key}
                                    onChange={(value) => detailForm.setData('thumbnail_key', value)}
                                    unggah={async (file) => selesaikanThumbnail(await unggahBerkas('thumbnail', file))}
                                    hint="JPG/PNG/WEBP · maks 5 MB"
                                />
                            </Field>
                            <Field label="Video promo">
                                <UnggahMedia
                                    label="Unggah video promo"
                                    accept="video/mp4,video/webm,video/quicktime"
                                    value={detailForm.data.promo_video_key}
                                    onChange={(value) => detailForm.setData('promo_video_key', value)}
                                    unggah={(file) => unggahBerkas('video', file)}
                                    hint="MP4/WEBM/MOV · maks 600 MB"
                                    pratinjau={false}
                                />
                            </Field>
                        </div>
                        <Button type="submit" disabled={detailForm.processing} className="mt-5">
                            {detailForm.processing ? 'Menyimpan…' : 'Simpan Detail'}
                        </Button>
                    </form>

                    <div className="mt-6">
                        <form
                            className="rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm"
                            onSubmit={(e) => {
                                e.preventDefault();
                                messagesForm.patch(`/mentor/courses/${course.id}/messages`, { preserveScroll: true });
                            }}
                        >
                            <h2 className="mb-4 text-lg font-extrabold">Pesan Selamat</h2>
                            <div className="space-y-4">
                                <Field label="Pesan selamat datang" error={messagesForm.errors.welcome_message}>
                                    <Textarea
                                        rows={3}
                                        value={messagesForm.data.welcome_message}
                                        onChange={(e) => messagesForm.setData('welcome_message', e.target.value)}
                                    />
                                </Field>
                                <Field label="Pesan selesai kursus" error={messagesForm.errors.congrats_message}>
                                    <Textarea
                                        rows={3}
                                        value={messagesForm.data.congrats_message}
                                        onChange={(e) => messagesForm.setData('congrats_message', e.target.value)}
                                    />
                                </Field>
                            </div>
                            <Button type="submit" disabled={messagesForm.processing} className="mt-4">
                                Simpan Pesan
                            </Button>
                        </form>
                    </div>
                </>
            )}

            {tab === 'sertifikat' && (
                <form
                    className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm"
                    onSubmit={(e) => {
                        e.preventDefault();
                        certForm.put(`/mentor/courses/${course.id}/certificate-template`, { preserveScroll: true });
                    }}
                >
                    <h2 className="mb-4 text-lg font-extrabold">Template Sertifikat</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Gambar sertifikat" error={certForm.errors.image_key} full>
                            <UnggahMedia
                                label="Unggah desain sertifikat"
                                accept="image/jpeg,image/png,image/webp"
                                value={certForm.data.image_key}
                                onChange={(value) => certForm.setData('image_key', value)}
                                unggah={(file) => unggahBerkas('thumbnail', file)}
                                hint="JPG/PNG/WEBP · maks 5 MB"
                            />
                        </Field>
                        <Field label="Posisi nama X (%)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.name_x}
                                onChange={(e) => certForm.setData('name_x', Number(e.target.value))}
                            />
                        </Field>
                        <Field label="Posisi nama Y (%)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.name_y}
                                onChange={(e) => certForm.setData('name_y', Number(e.target.value))}
                            />
                        </Field>
                        <Field label="Posisi kode X (%)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.code_x}
                                onChange={(e) => certForm.setData('code_x', Number(e.target.value))}
                            />
                        </Field>
                        <Field label="Posisi kode Y (%)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.code_y}
                                onChange={(e) => certForm.setData('code_y', Number(e.target.value))}
                            />
                        </Field>
                        <Field label="Ukuran huruf nama (opsional)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.name_font_size ?? ''}
                                onChange={(e) =>
                                    certForm.setData(
                                        'name_font_size',
                                        e.target.value === '' ? null : Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                        <Field label="Ukuran huruf kode (opsional)">
                            <Input
                                type="number"
                                step="any"
                                value={certForm.data.code_font_size ?? ''}
                                onChange={(e) =>
                                    certForm.setData(
                                        'code_font_size',
                                        e.target.value === '' ? null : Number(e.target.value),
                                    )
                                }
                            />
                        </Field>
                    </div>
                    <div className="mt-4 flex gap-2">
                        <Button type="submit" disabled={certForm.processing}>
                            Simpan Template
                        </Button>
                        {course.certificateTemplate && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                    router.delete(`/mentor/courses/${course.id}/certificate-template`, {
                                        preserveScroll: true,
                                    })
                                }
                            >
                                Hapus Template
                            </Button>
                        )}
                    </div>
                </form>
            )}

            {tab === 'kurikulum' && (
                <section className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-extrabold">Kurikulum</h2>
                    <form
                        className="mt-4 flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            newSectionForm.post(`/mentor/courses/${course.id}/sections`, {
                                preserveScroll: true,
                                onSuccess: () => newSectionForm.reset(),
                            });
                        }}
                    >
                        <div className="min-w-52 flex-1">
                            <Label htmlFor="new-section">Bab baru</Label>
                            <Input
                                id="new-section"
                                placeholder="Nama bab"
                                value={newSectionForm.data.title}
                                onChange={(e) => newSectionForm.setData('title', e.target.value)}
                            />
                        </div>
                        <Button type="submit" disabled={newSectionForm.processing || !newSectionForm.data.title.trim()}>
                            + Bab
                        </Button>
                    </form>
                    {newSectionForm.errors.title && (
                        <p className="mt-1 text-xs text-rose-600">{newSectionForm.errors.title}</p>
                    )}

                    <div className="mt-5 space-y-5">
                        {curriculum.map((section, si) => (
                            <SectionEditor key={section.id} index={si + 1} section={section} quizzes={quizzes} />
                        ))}
                        {curriculum.length === 0 && (
                            <p className="text-sm text-[#556475]">Belum ada bab. Tambahkan bab pertama di atas.</p>
                        )}
                    </div>
                </section>
            )}

            {tab === 'tugas' && <TugasPanel courseId={course.id} curriculum={curriculum} />}
            {tab === 'kuis' && <KuisPanel courseId={course.id} />}
        </main>
    );
}

function SectionEditor({ index, section, quizzes }: { index: number; section: BabBuilder; quizzes: QuizData[] }) {
    const editForm = useForm({ title: section.title, order: section.order });
    const subForm = useForm({ title: '', order: null as number | null });
    const lectureForm = useForm({
        title: '',
        type: 'video',
        sub_section_id: null as number | null,
        content_body: '',
        video_key: '',
        material_key: '',
        material_name: '',
        material_downloadable: false,
        duration_sec: 0,
        is_preview: false,
        order: null as number | null,
    });

    return (
        <div className="rounded-[12px] border border-[#e6e3f1]">
            <div className="flex flex-wrap items-center gap-2 bg-[#ebeffa]/50 px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef2ff] font-mono text-xs font-bold text-[#2f57ef]">
                    S{index}
                </span>
                <form
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        editForm.patch(`/mentor/courses/sections/${section.id}`, { preserveScroll: true });
                    }}
                >
                    <Input
                        aria-label="Judul bab"
                        value={editForm.data.title}
                        onChange={(e) => editForm.setData('title', e.target.value)}
                        className="h-9 min-w-40 flex-1"
                    />
                    <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={editForm.processing}
                    >
                        Simpan Bab
                    </Button>
                </form>
                <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs text-rose-600"
                    onClick={() => {
                        void confirmDialog({
                            title: 'Hapus bab?',
                            message: `Hapus bab "${section.title}" beserta materinya?`,
                            confirmText: 'Hapus',
                            danger: true,
                        }).then((ok) => {
                            if (ok)
                                router.delete(`/mentor/courses/sections/${section.id}`, {
                                    preserveScroll: true,
                                });
                        });
                    }}
                >
                    Hapus Bab
                </Button>
            </div>

            <div className="space-y-4 px-4 py-4">
                <ul className="divide-y divide-[#e6e3f1]">
                    {section.lectures.map((l) => (
                        <LectureEditor
                            key={l.id}
                            lecture={l}
                            subsections={section.subsections}
                            quiz={quizzes.find((q) => q.lectureId === l.id)}
                        />
                    ))}
                </ul>

                {section.subsections.map((sub) => (
                    <SubSectionEditor key={sub.id} sub={sub} quizzes={quizzes} />
                ))}

                <form
                    className="rounded-lg border border-dashed border-[#d4dced] p-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        lectureForm.post(`/mentor/courses/sections/${section.id}/lectures`, {
                            preserveScroll: true,
                            onSuccess: () => lectureForm.reset(),
                        });
                    }}
                >
                    <p className="mb-3 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Tambah materi ke bab ini
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Judul materi" error={lectureForm.errors.title}>
                            <Input
                                value={lectureForm.data.title}
                                onChange={(e) => lectureForm.setData('title', e.target.value)}
                            />
                        </Field>
                        <Field label="Tipe" error={lectureForm.errors.type}>
                            <Select
                                value={lectureForm.data.type}
                                onChange={(e) => lectureForm.setData('type', e.target.value)}
                            >
                                <option value="video">Video</option>
                                <option value="article">Artikel</option>
                                <option value="quiz">Kuis</option>
                                <option value="file">File</option>
                                <option value="discussion">Diskusi</option>
                            </Select>
                        </Field>
                        <Field label="Di sub-bab (opsional)">
                            <Select
                                value={lectureForm.data.sub_section_id ?? ''}
                                onChange={(e) =>
                                    lectureForm.setData(
                                        'sub_section_id',
                                        e.target.value === '' ? null : Number(e.target.value),
                                    )
                                }
                            >
                                <option value="">Langsung di bab</option>
                                {section.subsections.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.title}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Video materi (tipe video)">
                            <UnggahMedia
                                label="Unggah video"
                                accept="video/mp4,video/webm,video/quicktime"
                                value={lectureForm.data.video_key}
                                onChange={(value) => lectureForm.setData('video_key', value)}
                                unggah={(file) => unggahBerkas('video', file)}
                                hint="MP4/WEBM/MOV · maks 600 MB"
                                pratinjau={false}
                            />
                        </Field>
                        <Field label="Isi artikel (tipe artikel)" full>
                            <Textarea
                                rows={3}
                                value={lectureForm.data.content_body}
                                onChange={(e) => lectureForm.setData('content_body', e.target.value)}
                            />
                        </Field>
                        <Field label="Berkas materi (tipe file)">
                            <UnggahMedia
                                label="Unggah berkas"
                                accept="application/pdf,application/zip"
                                value={lectureForm.data.material_key}
                                onChange={(value) => lectureForm.setData('material_key', value)}
                                unggah={(file) => unggahBerkas('material', file)}
                                onBerkas={(file) => lectureForm.setData('material_name', file.name)}
                                hint="PDF/ZIP · maks 30 MB"
                                pratinjau={false}
                            />
                        </Field>
                        <Field label="Nama file">
                            <Input
                                value={lectureForm.data.material_name}
                                onChange={(e) => lectureForm.setData('material_name', e.target.value)}
                            />
                        </Field>
                        <Field label="Durasi (detik)">
                            <Input
                                type="number"
                                min={0}
                                value={lectureForm.data.duration_sec}
                                onChange={(e) => lectureForm.setData('duration_sec', Number(e.target.value))}
                            />
                        </Field>
                        <label className="flex items-center gap-2 self-end pb-2 text-sm">
                            <input
                                type="checkbox"
                                checked={lectureForm.data.is_preview}
                                onChange={(e) => lectureForm.setData('is_preview', e.target.checked)}
                            />
                            Pratinjau gratis
                        </label>
                        <label className="flex items-center gap-2 self-end pb-2 text-sm">
                            <input
                                type="checkbox"
                                checked={lectureForm.data.material_downloadable}
                                onChange={(e) => lectureForm.setData('material_downloadable', e.target.checked)}
                            />
                            Boleh unduh file
                        </label>
                    </div>
                    <Button type="submit" size="sm" className="mt-3 text-xs" disabled={lectureForm.processing}>
                        + Materi
                    </Button>
                </form>

                <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        subForm.post(`/mentor/courses/sections/${section.id}/subsections`, {
                            preserveScroll: true,
                            onSuccess: () => subForm.reset(),
                        });
                    }}
                >
                    <div className="min-w-52 flex-1">
                        <Label htmlFor={`sub-${section.id}`}>Sub-bab baru</Label>
                        <Input
                            id={`sub-${section.id}`}
                            placeholder="Nama sub-bab"
                            value={subForm.data.title}
                            onChange={(e) => subForm.setData('title', e.target.value)}
                        />
                    </div>
                    <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={subForm.processing || !subForm.data.title.trim()}
                    >
                        + Sub-bab
                    </Button>
                </form>
            </div>
        </div>
    );
}

function SubSectionEditor({ sub, quizzes }: { sub: SubBabBuilder; quizzes: QuizData[] }) {
    const editForm = useForm({ title: sub.title, order: sub.order });
    return (
        <div className="rounded-lg border border-[#e6e3f1]">
            <div className="flex flex-wrap items-center gap-2 bg-[#ebeffa]/30 px-4 py-2.5">
                <span aria-hidden className="text-[#556475]">
                    ↳
                </span>
                <form
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        editForm.patch(`/mentor/courses/subsections/${sub.id}`, { preserveScroll: true });
                    }}
                >
                    <Input
                        aria-label="Judul sub-bab"
                        value={editForm.data.title}
                        onChange={(e) => editForm.setData('title', e.target.value)}
                        className="h-9 min-w-40 flex-1"
                    />
                    <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={editForm.processing}
                    >
                        Simpan
                    </Button>
                </form>
                <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs text-rose-600"
                    onClick={() => {
                        void confirmDialog({
                            title: 'Hapus sub-bab?',
                            message: `Hapus sub-bab "${sub.title}"? Materi tetap ada di bab.`,
                            confirmText: 'Hapus',
                            danger: true,
                        }).then((ok) => {
                            if (ok)
                                router.delete(`/mentor/courses/subsections/${sub.id}`, {
                                    preserveScroll: true,
                                });
                        });
                    }}
                >
                    Hapus
                </Button>
            </div>
            <ul className="divide-y divide-[#e6e3f1] px-4">
                {sub.lectures.map((l) => (
                    <LectureEditor
                        key={l.id}
                        lecture={l}
                        subsections={[]}
                        quiz={quizzes.find((q) => q.lectureId === l.id)}
                    />
                ))}
            </ul>
        </div>
    );
}

function LectureEditor({
    lecture,
    subsections,
    quiz,
}: {
    lecture: LectureBuilder;
    subsections: SubBabBuilder[];
    quiz?: QuizData;
}) {
    const [open, setOpen] = useState(false);
    const form = useForm({
        title: lecture.title,
        sub_section_id: lecture.subSectionId as number | null,
        content_body: lecture.contentBody ?? '',
        video_key: lecture.videoKey,
        material_key: lecture.materialKey,
        material_name: lecture.materialName ?? '',
        material_downloadable: lecture.materialDownloadable,
        duration_sec: lecture.durationSec,
        is_preview: lecture.isPreview,
        order: lecture.order,
    });

    return (
        <li className="py-3">
            <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={lecture.title}>
                    {lecture.title}
                </span>
                {lecture.isPreview && (
                    <span className="rounded-full bg-[#eef2ff] px-2 py-0.5 text-[10px] font-bold text-[#2f57ef]">
                        PRATINJAU
                    </span>
                )}
                <span className="rounded-full bg-[#ebeffa] px-2 py-0.5 font-mono text-[10px] font-bold text-[#556475] uppercase">
                    {lecture.lectureType}
                </span>
                <Button size="sm" variant="outline" className="text-xs" onClick={() => setOpen((v) => !v)}>
                    {open ? 'Tutup' : 'Ubah'}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs text-rose-600"
                    onClick={() => {
                        void confirmDialog({
                            title: 'Hapus materi?',
                            message: `Hapus materi "${lecture.title}"?`,
                            confirmText: 'Hapus',
                            danger: true,
                        }).then((ok) => {
                            if (ok)
                                router.delete(`/mentor/courses/lectures/${lecture.id}`, {
                                    preserveScroll: true,
                                });
                        });
                    }}
                >
                    Hapus
                </Button>
            </div>

            {open && (
                <form
                    className="mt-3 grid gap-3 rounded-lg border border-[#e6e3f1] p-4 sm:grid-cols-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.patch(`/mentor/courses/lectures/${lecture.id}`, { preserveScroll: true });
                    }}
                >
                    <Field label="Judul" error={form.errors.title}>
                        <Input value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
                    </Field>
                    {subsections.length > 0 && (
                        <Field label="Sub-bab">
                            <Select
                                value={form.data.sub_section_id ?? ''}
                                onChange={(e) =>
                                    form.setData(
                                        'sub_section_id',
                                        e.target.value === '' ? null : Number(e.target.value),
                                    )
                                }
                            >
                                <option value="">Langsung di bab</option>
                                {subsections.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.title}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    )}
                    <Field label="Video materi">
                        <UnggahMedia
                            label="Unggah video"
                            accept="video/mp4,video/webm,video/quicktime"
                            value={form.data.video_key}
                            onChange={(value) => form.setData('video_key', value)}
                            unggah={(file) => unggahBerkas('video', file)}
                            hint="MP4/WEBM/MOV · maks 600 MB"
                            pratinjau={false}
                        />
                    </Field>
                    <Field label="Isi artikel" full>
                        <Textarea
                            rows={3}
                            value={form.data.content_body}
                            onChange={(e) => form.setData('content_body', e.target.value)}
                        />
                    </Field>
                    <Field label="Berkas materi">
                        <UnggahMedia
                            label="Unggah berkas"
                            accept="application/pdf,application/zip"
                            value={form.data.material_key}
                            onChange={(value) => form.setData('material_key', value)}
                            unggah={(file) => unggahBerkas('material', file)}
                            onBerkas={(file) => form.setData('material_name', file.name)}
                            hint="PDF/ZIP · maks 30 MB"
                            pratinjau={false}
                        />
                    </Field>
                    <Field label="Nama file">
                        <Input
                            value={form.data.material_name}
                            onChange={(e) => form.setData('material_name', e.target.value)}
                        />
                    </Field>
                    <Field label="Durasi (detik)">
                        <Input
                            type="number"
                            min={0}
                            value={form.data.duration_sec}
                            onChange={(e) => form.setData('duration_sec', Number(e.target.value))}
                        />
                    </Field>
                    <Field label="Urutan">
                        <Input
                            type="number"
                            min={0}
                            value={form.data.order}
                            onChange={(e) => form.setData('order', Number(e.target.value))}
                        />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={form.data.is_preview}
                            onChange={(e) => form.setData('is_preview', e.target.checked)}
                        />
                        Pratinjau gratis
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={form.data.material_downloadable}
                            onChange={(e) => form.setData('material_downloadable', e.target.checked)}
                        />
                        Boleh unduh file
                    </label>
                    <div className="sm:col-span-2">
                        <Button type="submit" size="sm" className="text-xs" disabled={form.processing}>
                            Simpan Materi
                        </Button>
                    </div>
                </form>
            )}

            {lecture.lectureType === 'quiz' && <QuizForm lectureId={lecture.id} quiz={quiz} />}
        </li>
    );
}

interface SoalDraft {
    prompt: string;
    type: string;
    optionsText: string;
    answer_index: number;
}

function QuizForm({ lectureId, quiz }: { lectureId: number; quiz?: QuizData }) {
    const [questions, setQuestions] = useState<SoalDraft[]>(
        quiz && quiz.questions.length > 0
            ? quiz.questions.map((q) => ({
                  prompt: q.prompt,
                  type: q.questionType || 'mcq',
                  optionsText: (q.options ?? []).join('\n'),
                  answer_index: q.answerIndex ?? 0,
              }))
            : [{ prompt: '', type: 'mcq', optionsText: 'Pilihan A\nPilihan B', answer_index: 0 }],
    );
    const form = useForm({
        pass_score: quiz?.passScore ?? 70,
        max_attempts: quiz?.maxAttempts ?? 3,
        show_answers: quiz?.showAnswers ?? false,
        questions: [] as Array<{ prompt: string; type: string; options: string[]; answer_index: number }>,
    });
    form.transform((data) => ({
        ...data,
        questions: questions.map((q) => ({
            prompt: q.prompt,
            type: q.type,
            options: q.optionsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            answer_index: q.answer_index,
        })),
    }));

    const setQ = (i: number, patch: Partial<SoalDraft>) =>
        setQuestions((prev) => prev.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));

    return (
        <form
            className="mt-3 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/30 p-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/mentor/courses/lectures/${lectureId}/quiz`, { preserveScroll: true });
            }}
        >
            <p className="mb-3 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                Konfigurasi Kuis
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Nilai lulus (10–100)">
                    <Input
                        type="number"
                        min={10}
                        max={100}
                        value={form.data.pass_score}
                        onChange={(e) => form.setData('pass_score', Number(e.target.value))}
                    />
                </Field>
                <Field label="Maks. percobaan (1–10)">
                    <Input
                        type="number"
                        min={1}
                        max={10}
                        value={form.data.max_attempts}
                        onChange={(e) => form.setData('max_attempts', Number(e.target.value))}
                    />
                </Field>
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                    <input
                        type="checkbox"
                        checked={form.data.show_answers}
                        onChange={(e) => form.setData('show_answers', e.target.checked)}
                    />
                    Tampilkan kunci
                </label>
            </div>

            <div className="mt-4 space-y-3">
                {questions.map((q, i) => (
                    <div key={i} className="rounded-lg border border-[#e6e3f1] bg-white p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                Soal {i + 1}
                            </span>
                            <div className="flex gap-2">
                                <Select
                                    variant="sm"
                                    className="w-28"
                                    value={q.type}
                                    onChange={(e) => setQ(i, { type: e.target.value })}
                                    aria-label="Tipe soal"
                                >
                                    <option value="mcq">Pilihan Ganda</option>
                                    <option value="essay">Esai</option>
                                </Select>
                                {questions.length > 1 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="text-xs text-rose-600"
                                        onClick={() => setQuestions((p) => p.filter((_, x) => x !== i))}
                                    >
                                        Hapus soal
                                    </Button>
                                )}
                            </div>
                        </div>
                        <Textarea
                            rows={2}
                            value={q.prompt}
                            onChange={(e) => setQ(i, { prompt: e.target.value })}
                            placeholder="Pertanyaan (3–500 karakter)"
                        />
                        {q.type === 'mcq' && (
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                <Field label="Opsi (1 per baris, 2–6)">
                                    <Textarea
                                        rows={3}
                                        value={q.optionsText}
                                        onChange={(e) => setQ(i, { optionsText: e.target.value })}
                                    />
                                </Field>
                                <Field label="Indeks jawaban benar (0-based)">
                                    <Input
                                        type="number"
                                        min={0}
                                        value={q.answer_index}
                                        onChange={(e) => setQ(i, { answer_index: Number(e.target.value) })}
                                    />
                                </Field>
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs"
                    onClick={() =>
                        setQuestions((p) => [
                            ...p,
                            { prompt: '', type: 'mcq', optionsText: 'Pilihan A\nPilihan B', answer_index: 0 },
                        ])
                    }
                >
                    + Soal
                </Button>
                <Button type="submit" size="sm" className="text-xs" disabled={form.processing}>
                    {form.processing ? 'Menyimpan…' : 'Simpan Kuis'}
                </Button>
                {form.errors.questions && <span className="text-xs text-rose-600">{form.errors.questions}</span>}
            </div>
        </form>
    );
}

function Field({
    label,
    error,
    full,
    children,
}: {
    label: string;
    error?: string;
    full?: boolean;
    children: ReactNode;
}) {
    return (
        <div className={cn(full && 'sm:col-span-2')}>
            <Label>{label}</Label>
            {children}
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Panel Tugas & Kuis
//
// Endpoint JSON milik modul belajar (batas modul melarang katalog mengimpor
// belajar), jadi data diambil lewat fetch dari klien seperti panel diskusi di
// halaman Learn. Halaman ini hanya dirender untuk mentor pemilik kursus dan
// endpoint /api/mentor juga menjaga peran + kepemilikan di server.
// ---------------------------------------------------------------------------

async function jSon<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...init,
    });
    if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(data?.message ?? `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
}

function pesanGalat(e: unknown): string {
    return e instanceof Error ? e.message : 'Terjadi kesalahan';
}

interface SoalTugas {
    prompt: string;
    options: string[];
    correct_index: number | null;
    is_multi: boolean;
    correct_indexes: number[] | null;
}

interface TugasMentor {
    id: number;
    course_id: number;
    sub_section_id: number | null;
    section_id: number | null;
    order: number;
    title: string;
    instructions: string;
    assignment_type: string;
    questions: SoalTugas[];
    is_preview: boolean;
    due_at: string | null;
    max_score: number;
    pass_score: number | null;
    max_attempts: number | null;
    show_answers: boolean | null;
    created_at: string;
    submissions_count: number;
}

interface PengumpulanTugas {
    id: number;
    assignment_id: number;
    assignment_title: string;
    max_score: number;
    student_id: number;
    student_name: string;
    student_email: string;
    text: string;
    file_key: string | null;
    file_name: string | null;
    answers: unknown[];
    status: string;
    score: number | null;
    feedback: string | null;
    submitted_at: string;
    graded_at: string | null;
}

interface EsaiMenunggu {
    attempt_id: number;
    course_id: number;
    course_title: string;
    lecture_id: number;
    lecture_title: string;
    user_id: number;
    student_name: string;
    created_at: string;
    mcq_score: number;
    essays: Array<{ prompt: string; answer: string }>;
}

interface StatistikItemKuis {
    lecture_id: number;
    title: string;
    pass_score: number;
    attempts: number;
    passed: number;
    pass_rate: number;
    avg_score: number;
    pending_essays: number;
}

interface StatistikKuis {
    course: { id: number; title: string };
    summary: { total_attempts: number; total_passed: number; overall_pass_rate: number; avg_score: number };
    items: StatistikItemKuis[];
}

function Lencana({ children, tone = 'netral' }: { children: ReactNode; tone?: 'netral' | 'lulus' | 'tunggu' }) {
    return (
        <span
            className={cn(
                'rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest uppercase',
                tone === 'netral' && 'bg-[#eef2ff] text-[#2f57ef]',
                tone === 'lulus' && 'bg-[#e9f9ee] text-[#146c2e]',
                tone === 'tunggu' && 'bg-[#fff4e0] text-[#8a6100]',
            )}
        >
            {children}
        </span>
    );
}

function labelPenempatan(tugas: TugasMentor, curriculum: BabBuilder[]): string {
    if (tugas.sub_section_id) {
        for (const bab of curriculum) {
            const sub = bab.subsections.find((s) => s.id === tugas.sub_section_id);
            if (sub) return `${bab.title} › ${sub.title}`;
        }
        return 'Sub-bab';
    }
    if (tugas.section_id) {
        return curriculum.find((b) => b.id === tugas.section_id)?.title ?? 'Bab';
    }
    return 'Akhir kursus';
}

/** datetime-local ← ISO; kosong bila tidak ada / tidak valid. */
function keLokal(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** ISO UTC ← datetime-local; string kosong = hapus tenggat. */
function keIso(lokal: string): string {
    if (!lokal) return '';
    const d = new Date(lokal);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

function TugasPanel({ courseId, curriculum }: { courseId: number; curriculum: BabBuilder[] }) {
    const [items, setItems] = useState<TugasMentor[] | null>(null);
    const [galat, setGalat] = useState('');
    const [membuat, setMembuat] = useState(false);

    const muat = useCallback(async () => {
        try {
            const data = await jSon<{ items: TugasMentor[] }>(`/api/mentor/courses/${courseId}/assignments`);
            setItems(data.items);
            setGalat('');
        } catch (e) {
            setItems([]);
            setGalat(pesanGalat(e));
        }
    }, [courseId]);

    useEffect(() => {
        void muat();
    }, [muat]);

    return (
        <section className="mt-6 space-y-4">
            <div className="rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-extrabold">Tugas</h2>
                        <p className="mt-1 max-w-3xl text-sm text-[#556475]">
                            Tugas dikumpulkan siswa lewat halaman belajar. Buat tugas, pasang ke bab/sub-bab, lalu nilai
                            pengumpulan dan beri umpan balik di bawah.
                        </p>
                    </div>
                    <Button size="sm" className="text-xs" onClick={() => setMembuat((v) => !v)}>
                        {membuat ? 'Tutup Form' : '+ Tugas Baru'}
                    </Button>
                </div>
                {membuat && (
                    <FormTugas
                        courseId={courseId}
                        curriculum={curriculum}
                        onSelesai={() => {
                            setMembuat(false);
                            void muat();
                        }}
                        onBatal={() => setMembuat(false)}
                    />
                )}
            </div>

            {galat && (
                <Alert variant="destructive">
                    <AlertDescription>{galat}</AlertDescription>
                </Alert>
            )}

            {items === null ? (
                <div className="h-32 animate-pulse rounded-[12px] bg-[#ebeffa]" />
            ) : items.length === 0 ? (
                <p className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-10 text-center font-mono text-xs text-[#556475]">
                    Belum ada tugas. Buat lewat tombol “+ Tugas Baru”.
                </p>
            ) : (
                items.map((tugas) => (
                    <BarisTugas key={tugas.id} tugas={tugas} curriculum={curriculum} onBerubah={() => void muat()} />
                ))
            )}
        </section>
    );
}

function BarisTugas({
    tugas,
    curriculum,
    onBerubah,
}: {
    tugas: TugasMentor;
    curriculum: BabBuilder[];
    onBerubah: () => void;
}) {
    const [mode, setMode] = useState<'lihat' | 'ubah'>('lihat');
    const [bukaPengumpulan, setBukaPengumpulan] = useState(false);
    const [menghapus, setMenghapus] = useState(false);

    const hapus = () => {
        void confirmDialog({
            title: 'Hapus tugas ini?',
            message: `${tugas.title} beserta semua pengumpulannya akan terhapus.`,
            confirmText: 'Hapus',
            danger: true,
        }).then(async (ok) => {
            if (!ok) return;
            setMenghapus(true);
            try {
                await jSon(`/api/mentor/assignments/${tugas.id}`, { method: 'DELETE' });
                toast.success('Tugas dihapus.');
                onBerubah();
            } catch (e) {
                toast.error(pesanGalat(e));
            } finally {
                setMenghapus(false);
            }
        });
    };

    return (
        <article className="rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
            <div className="flex flex-wrap items-start gap-2 px-6 py-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-bold">{tugas.title}</h3>
                        <Lencana tone={tugas.assignment_type === 'mcq' ? 'netral' : 'tunggu'}>
                            {tugas.assignment_type === 'mcq' ? 'Pilihan Ganda' : 'Esai'}
                        </Lencana>
                        {tugas.is_preview && <Lencana>Pratinjau</Lencana>}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#556475]">
                        {labelPenempatan(tugas, curriculum)} · maks {tugas.max_score}
                        {tugas.due_at ? ` · tenggat ${formatTanggal(tugas.due_at)}` : ''} · {tugas.submissions_count}{' '}
                        pengumpulan
                    </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => setMode(mode === 'ubah' ? 'lihat' : 'ubah')}
                    >
                        {mode === 'ubah' ? 'Tutup' : 'Ubah'}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => setBukaPengumpulan((v) => !v)}
                    >
                        {bukaPengumpulan ? 'Tutup Pengumpulan' : 'Pengumpulan'}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs text-rose-600"
                        disabled={menghapus}
                        onClick={hapus}
                    >
                        Hapus
                    </Button>
                </div>
            </div>
            <div className="border-t border-[#e6e3f1] px-6 py-4">
                <p className="line-clamp-3 text-sm whitespace-pre-line text-[#556475]">{tugas.instructions}</p>
            </div>
            {mode === 'ubah' && (
                <div className="border-t border-[#e6e3f1] px-6 py-4">
                    <FormTugas
                        courseId={tugas.course_id}
                        curriculum={curriculum}
                        awal={tugas}
                        onSelesai={() => {
                            setMode('lihat');
                            onBerubah();
                        }}
                        onBatal={() => setMode('lihat')}
                    />
                </div>
            )}
            {bukaPengumpulan && (
                <div className="border-t border-[#e6e3f1] px-6 py-4">
                    <PengumpulanTugasTabel tugas={tugas} />
                </div>
            )}
        </article>
    );
}

interface SoalTugasDraft {
    prompt: string;
    opsi: string[];
    multi: boolean;
    correctIndex: number;
    correctIndexes: number[];
}

function soalKeDraft(s: SoalTugas): SoalTugasDraft {
    return {
        prompt: s.prompt,
        opsi: s.options.length > 0 ? s.options : ['', ''],
        multi: s.is_multi,
        correctIndex: s.correct_index ?? 0,
        correctIndexes: s.correct_indexes ?? (s.is_multi ? [0] : []),
    };
}

function soalKosong(): SoalTugasDraft {
    return { prompt: '', opsi: ['', ''], multi: false, correctIndex: 0, correctIndexes: [] };
}

function soalValid(q: SoalTugasDraft): boolean {
    if (q.prompt.trim().length < 3 || q.prompt.trim().length > 500) return false;
    if (q.opsi.length < 2 || q.opsi.length > 6) return false;
    if (q.opsi.some((o) => o.trim().length === 0 || o.trim().length > 200)) return false;
    if (q.multi) {
        const kunci = [...new Set(q.correctIndexes)];
        return (
            kunci.length > 0 &&
            kunci.length === q.correctIndexes.length &&
            kunci.every((i) => i >= 0 && i < q.opsi.length)
        );
    }
    return q.correctIndex >= 0 && q.correctIndex < q.opsi.length;
}

function FormTugas({
    courseId,
    curriculum,
    awal,
    onSelesai,
    onBatal,
}: {
    courseId: number;
    curriculum: BabBuilder[];
    awal?: TugasMentor;
    onSelesai: () => void;
    onBatal: () => void;
}) {
    const [judul, setJudul] = useState(awal?.title ?? '');
    const [instruksi, setInstruksi] = useState(awal?.instructions ?? '');
    const [jenis, setJenis] = useState<'essay' | 'mcq'>(awal?.assignment_type === 'mcq' ? 'mcq' : 'essay');
    const [penempatan, setPenempatan] = useState(
        awal?.sub_section_id ? `sub:${awal.sub_section_id}` : awal?.section_id ? `section:${awal.section_id}` : '',
    );
    const [nilaiMaks, setNilaiMaks] = useState(awal?.max_score ?? 100);
    const [nilaiLulus, setNilaiLulus] = useState(awal?.pass_score ?? 70);
    // DTO tugas esai menyembunyikan pass_score; jangan menimpa nilai tersimpan
    // bila mentor tidak menyentuh field ini (kecuali saat membuat tugas baru).
    const [nilaiLulusDiubah, setNilaiLulusDiubah] = useState(false);
    const [maksPercobaan, setMaksPercobaan] = useState(
        awal?.max_attempts && awal.max_attempts > 0 ? awal.max_attempts : 3,
    );
    const [tanpaBatas, setTanpaBatas] = useState((awal?.max_attempts ?? 3) === 0);
    const [tampilkanKunci, setTampilkanKunci] = useState(awal?.show_answers ?? false);
    const [pratinjau, setPratinjau] = useState(awal?.is_preview ?? false);
    const [tenggat, setTenggat] = useState(keLokal(awal?.due_at ?? null));
    const [soal, setSoal] = useState<SoalTugasDraft[]>(awal?.questions.map(soalKeDraft) ?? []);
    const [sibuk, setSibuk] = useState(false);
    const [galat, setGalat] = useState('');
    const namaKunci = useId();

    const ubahSoal = (i: number, tambal: Partial<SoalTugasDraft>) =>
        setSoal((prev) => prev.map((q, idx) => (idx === i ? { ...q, ...tambal } : q)));

    const bisaSimpan =
        judul.trim().length >= 3 &&
        instruksi.trim().length >= 10 &&
        nilaiMaks >= 1 &&
        nilaiMaks <= 100 &&
        nilaiLulus >= 0 &&
        nilaiLulus <= 100 &&
        (jenis !== 'mcq' || (soal.length > 0 && soal.every(soalValid)));

    const simpan = async () => {
        setSibuk(true);
        setGalat('');
        const soalBersih = soal.map((q) => ({
            prompt: q.prompt.trim(),
            options: q.opsi.map((o) => o.trim()),
            ...(q.multi
                ? {
                      multi: true,
                      correct_index: q.correctIndexes[0] ?? 0,
                      correct_indexes: [...new Set(q.correctIndexes)],
                  }
                : { correct_index: q.correctIndex }),
        }));
        const body = {
            title: judul.trim(),
            instructions: instruksi.trim(),
            type: jenis,
            sub_section_id: penempatan.startsWith('sub:') ? Number(penempatan.slice(4)) : null,
            section_id: penempatan.startsWith('section:') ? Number(penempatan.slice(8)) : null,
            is_preview: pratinjau,
            due_at: keIso(tenggat),
            max_score: nilaiMaks,
            ...(awal && jenis === 'essay' && awal.pass_score == null && !nilaiLulusDiubah
                ? {}
                : { pass_score: nilaiLulus }),
            ...(jenis === 'mcq'
                ? {
                      max_attempts: tanpaBatas ? 0 : maksPercobaan,
                      show_answers: tampilkanKunci,
                      questions: soalBersih,
                  }
                : {}),
        };
        try {
            if (awal) {
                await jSon(`/api/mentor/assignments/${awal.id}`, { method: 'PATCH', body: JSON.stringify(body) });
            } else {
                await jSon(`/api/mentor/courses/${courseId}/assignments`, {
                    method: 'POST',
                    body: JSON.stringify(body),
                });
            }
            toast.success(awal ? 'Tugas diperbarui.' : 'Tugas dibuat.');
            onSelesai();
        } catch (e) {
            setGalat(pesanGalat(e));
            toast.error(pesanGalat(e));
        } finally {
            setSibuk(false);
        }
    };

    return (
        <div className="mt-4 space-y-3 rounded-lg border border-dashed border-[#d4dced] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Judul">
                    <Input
                        value={judul}
                        onChange={(e) => setJudul(e.target.value)}
                        placeholder="Contoh: Laporan Kasus 1"
                    />
                </Field>
                <Field label="Jenis">
                    <Select value={jenis} onChange={(e) => setJenis(e.target.value === 'mcq' ? 'mcq' : 'essay')}>
                        <option value="essay">Esai (dinilai manual)</option>
                        <option value="mcq">Pilihan Ganda (dinilai otomatis)</option>
                    </Select>
                </Field>
                <Field label="Penempatan di kurikulum">
                    <Select value={penempatan} onChange={(e) => setPenempatan(e.target.value)}>
                        <option value="">Akhir kursus</option>
                        {curriculum.map((bab) => (
                            <optgroup key={bab.id} label={bab.title}>
                                <option value={`section:${bab.id}`}>{bab.title} (akhir bab)</option>
                                {bab.subsections.map((sub) => (
                                    <option key={sub.id} value={`sub:${sub.id}`}>
                                        {sub.title}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                    </Select>
                </Field>
                <Field label="Tenggat (opsional)">
                    <Input type="datetime-local" value={tenggat} onChange={(e) => setTenggat(e.target.value)} />
                </Field>
                <Field label="Nilai maksimal (1–100)">
                    <Input
                        type="number"
                        min={1}
                        max={100}
                        value={nilaiMaks}
                        onChange={(e) => setNilaiMaks(Number(e.target.value))}
                    />
                </Field>
                <Field label="Nilai lulus (0–100)">
                    <Input
                        type="number"
                        min={0}
                        max={100}
                        value={nilaiLulus}
                        onChange={(e) => {
                            setNilaiLulus(Number(e.target.value));
                            setNilaiLulusDiubah(true);
                        }}
                    />
                </Field>
                {jenis === 'mcq' && (
                    <>
                        <Field label="Maks. percobaan (1–20)">
                            <Input
                                type="number"
                                min={1}
                                max={20}
                                disabled={tanpaBatas}
                                value={tanpaBatas ? '' : maksPercobaan}
                                placeholder={tanpaBatas ? '∞' : undefined}
                                onChange={(e) => setMaksPercobaan(Number(e.target.value))}
                            />
                        </Field>
                        <div className="flex flex-wrap items-center gap-4 self-end pb-2">
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={tanpaBatas}
                                    onChange={(e) => setTanpaBatas(e.target.checked)}
                                />
                                Percobaan tanpa batas
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={tampilkanKunci}
                                    onChange={(e) => setTampilkanKunci(e.target.checked)}
                                />
                                Tampilkan kunci
                            </label>
                        </div>
                    </>
                )}
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                    <input type="checkbox" checked={pratinjau} onChange={(e) => setPratinjau(e.target.checked)} />
                    Pratinjau gratis
                </label>
                <Field label={`Instruksi (min 10 — ${instruksi.trim().length}/10)`} full>
                    <Textarea rows={4} value={instruksi} onChange={(e) => setInstruksi(e.target.value)} />
                </Field>
            </div>

            {jenis === 'mcq' && (
                <div className="space-y-3 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/30 p-4">
                    <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                            Soal pilihan ganda
                        </p>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="text-xs"
                            onClick={() => setSoal((prev) => [...prev, soalKosong()])}
                        >
                            + Soal
                        </Button>
                    </div>
                    {soal.length === 0 && (
                        <p className="text-xs text-[#556475]">Tugas pilihan ganda wajib punya minimal satu soal.</p>
                    )}
                    {soal.map((q, i) => (
                        <KartuSoal
                            key={i}
                            nomor={i + 1}
                            namaKunci={namaKunci}
                            soal={q}
                            onChange={(tambal) => ubahSoal(i, tambal)}
                            onHapus={
                                soal.length > 1 ? () => setSoal((prev) => prev.filter((_, x) => x !== i)) : undefined
                            }
                        />
                    ))}
                </div>
            )}

            {galat && (
                <Alert variant="destructive">
                    <AlertDescription>{galat}</AlertDescription>
                </Alert>
            )}

            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    size="sm"
                    className="text-xs"
                    disabled={sibuk || !bisaSimpan}
                    onClick={() => void simpan()}
                >
                    {sibuk ? 'Menyimpan…' : awal ? 'Simpan Perubahan' : 'Simpan Tugas'}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="text-xs" onClick={onBatal}>
                    Batal
                </Button>
            </div>
        </div>
    );
}

function KartuSoal({
    nomor,
    namaKunci,
    soal,
    onChange,
    onHapus,
}: {
    nomor: number;
    namaKunci: string;
    soal: SoalTugasDraft;
    onChange: (tambal: Partial<SoalTugasDraft>) => void;
    onHapus?: () => void;
}) {
    return (
        <div className="rounded-lg border border-[#e6e3f1] bg-white p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold text-[#556475]">SOAL {nomor}</span>
                <div className="flex items-center gap-2">
                    <Select
                        variant="sm"
                        className="w-36"
                        value={soal.multi ? 'multi' : 'single'}
                        onChange={(e) => onChange({ multi: e.target.value === 'multi' })}
                        aria-label="Jenis kunci jawaban"
                    >
                        <option value="single">Pilihan Tunggal</option>
                        <option value="multi">Pilihan Jamak</option>
                    </Select>
                    {onHapus && (
                        <button
                            type="button"
                            onClick={onHapus}
                            className="font-mono text-[10px] text-rose-600 underline"
                        >
                            hapus
                        </button>
                    )}
                </div>
            </div>
            <Input
                value={soal.prompt}
                onChange={(e) => onChange({ prompt: e.target.value })}
                placeholder="Tulis pertanyaan (3–500 karakter)…"
                className="mb-2"
            />
            <div className="space-y-1.5">
                {soal.opsi.map((opsi, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                        <input
                            type={soal.multi ? 'checkbox' : 'radio'}
                            name={soal.multi ? undefined : `${namaKunci}-kunci-${nomor}`}
                            checked={soal.multi ? soal.correctIndexes.includes(oi) : soal.correctIndex === oi}
                            onChange={() => {
                                if (soal.multi) {
                                    onChange({
                                        correctIndexes: soal.correctIndexes.includes(oi)
                                            ? soal.correctIndexes.filter((v) => v !== oi)
                                            : [...soal.correctIndexes, oi],
                                    });
                                } else {
                                    onChange({ correctIndex: oi });
                                }
                            }}
                            title="Tandai sebagai jawaban benar"
                        />
                        <Input
                            value={opsi}
                            onChange={(e) =>
                                onChange({ opsi: soal.opsi.map((o, x) => (x === oi ? e.target.value : o)) })
                            }
                            placeholder={`Opsi ${String.fromCharCode(65 + oi)}`}
                            className="text-sm"
                        />
                        {soal.opsi.length > 2 && (
                            <button
                                type="button"
                                onClick={() =>
                                    onChange({
                                        opsi: soal.opsi.filter((_, x) => x !== oi),
                                        correctIndex:
                                            soal.correctIndex === oi
                                                ? 0
                                                : soal.correctIndex > oi
                                                  ? soal.correctIndex - 1
                                                  : soal.correctIndex,
                                        correctIndexes: soal.correctIndexes
                                            .filter((v) => v !== oi)
                                            .map((v) => (v > oi ? v - 1 : v)),
                                    })
                                }
                                className="font-mono text-[10px] text-rose-600"
                                aria-label={`Hapus opsi ${String.fromCharCode(65 + oi)}`}
                            >
                                ✕
                            </button>
                        )}
                    </div>
                ))}
            </div>
            {soal.opsi.length < 6 && (
                <button
                    type="button"
                    onClick={() => onChange({ opsi: [...soal.opsi, ''] })}
                    className="mt-2 font-mono text-[10px] text-[#2f57ef] underline"
                >
                    + opsi
                </button>
            )}
            <p className="mt-1 font-mono text-[10px] text-[#556475]">
                {soal.multi
                    ? 'Centang semua opsi yang merupakan jawaban benar.'
                    : 'Pilih bulatan untuk menandai jawaban benar.'}
            </p>
        </div>
    );
}

function PengumpulanTugasTabel({ tugas }: { tugas: TugasMentor }) {
    const [items, setItems] = useState<PengumpulanTugas[] | null>(null);
    const [galat, setGalat] = useState('');

    const muat = useCallback(async () => {
        try {
            const data = await jSon<{ items: PengumpulanTugas[] }>(`/api/mentor/assignments/${tugas.id}/submissions`);
            setItems(data.items);
            setGalat('');
        } catch (e) {
            setItems([]);
            setGalat(pesanGalat(e));
        }
    }, [tugas.id]);

    useEffect(() => {
        void muat();
    }, [muat]);

    const perbarui = (row: PengumpulanTugas) =>
        setItems((prev) => prev?.map((r) => (r.id === row.id ? row : r)) ?? null);

    if (galat) {
        return (
            <Alert variant="destructive">
                <AlertDescription>{galat}</AlertDescription>
            </Alert>
        );
    }
    if (items === null) return <div className="h-20 animate-pulse rounded-lg bg-[#ebeffa]" />;
    if (items.length === 0) return <p className="font-mono text-xs text-[#556475]">Belum ada pengumpulan.</p>;

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                    <tr className="border-b border-[#e6e3f1] font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                        <th className="px-2 py-2">Siswa</th>
                        <th className="px-2 py-2">Dikumpul</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Nilai</th>
                        <th className="px-2 py-2 text-right">Aksi</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e3f1]">
                    {items.map((row) => (
                        <BarisPengumpulan key={row.id} tugas={tugas} row={row} onBerubah={perbarui} />
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function jawabanMcq(tugas: TugasMentor, answers: unknown[]): string {
    return answers
        .map((v, i) => {
            const indeks = Array.isArray(v)
                ? v.filter((x): x is number => typeof x === 'number')
                : typeof v === 'number'
                  ? [v]
                  : [];
            const opsi = indeks.map((x) => tugas.questions[i]?.options[x] ?? `#${x}`).join(', ');
            return `Soal ${i + 1}: ${opsi || '—'}`;
        })
        .join('\n');
}

function BarisPengumpulan({
    tugas,
    row,
    onBerubah,
}: {
    tugas: TugasMentor;
    row: PengumpulanTugas;
    onBerubah: (row: PengumpulanTugas) => void;
}) {
    const [menilai, setMenilai] = useState(false);
    const [nilai, setNilai] = useState<number | ''>(row.score ?? '');
    const [umpan, setUmpan] = useState(row.feedback ?? '');
    const [sibuk, setSibuk] = useState(false);

    const simpan = async () => {
        if (nilai === '') return;
        setSibuk(true);
        try {
            const data = await jSon<{ submission: PengumpulanTugas }>(
                `/api/mentor/assignments/${tugas.id}/submissions/${row.id}/grade`,
                { method: 'POST', body: JSON.stringify({ score: Number(nilai), feedback: umpan.trim() }) },
            );
            onBerubah(data.submission);
            setMenilai(false);
            toast.success('Nilai tersimpan.');
        } catch (e) {
            toast.error(pesanGalat(e));
        } finally {
            setSibuk(false);
        }
    };

    return (
        <>
            <tr>
                <td className="px-2 py-2.5">
                    <span className="block font-semibold">{row.student_name}</span>
                    <span className="block font-mono text-[10px] text-[#556475]">{row.student_email}</span>
                </td>
                <td className="px-2 py-2.5 font-mono text-[11px]">{formatTanggal(row.submitted_at)}</td>
                <td className="px-2 py-2.5">
                    <Lencana tone={row.status === 'graded' ? 'lulus' : 'tunggu'}>
                        {row.status === 'graded' ? 'Dinilai' : 'Menunggu'}
                    </Lencana>
                </td>
                <td className="px-2 py-2.5 font-mono text-xs">
                    {row.score ?? '—'} / {row.max_score}
                </td>
                <td className="px-2 py-2.5 text-right">
                    <Button size="sm" variant="outline" className="text-xs" onClick={() => setMenilai((v) => !v)}>
                        {menilai ? 'Tutup' : row.status === 'graded' ? 'Ubah Nilai' : 'Nilai'}
                    </Button>
                </td>
            </tr>
            <tr>
                <td colSpan={5} className="px-2 pb-3">
                    <div className="rounded-lg bg-[#ebeffa]/40 px-3 py-2 text-xs">
                        {row.text ? (
                            <p className="whitespace-pre-line">{row.text}</p>
                        ) : (
                            <p className="text-[#556475] italic">(tanpa teks jawaban)</p>
                        )}
                        {row.file_name && (
                            <p className="mt-1 font-mono text-[10px] text-[#556475]">Berkas: {row.file_name}</p>
                        )}
                        {tugas.assignment_type === 'mcq' && row.answers.length > 0 && (
                            <p className="mt-1 font-mono text-[10px] whitespace-pre-line text-[#556475]">
                                {jawabanMcq(tugas, row.answers)}
                            </p>
                        )}
                        {row.feedback && (
                            <p className="mt-1">
                                <span className="font-semibold">Umpan balik:</span> {row.feedback}
                            </p>
                        )}
                    </div>
                    {menilai && (
                        <div className="mt-2 flex flex-wrap items-end gap-2">
                            <Field label={`Nilai (0–${row.max_score})`}>
                                <Input
                                    type="number"
                                    min={0}
                                    max={row.max_score}
                                    className="w-24"
                                    value={nilai}
                                    onChange={(e) => setNilai(e.target.value === '' ? '' : Number(e.target.value))}
                                />
                            </Field>
                            <div className="min-w-52 flex-1">
                                <Field label="Umpan balik (opsional)">
                                    <Input
                                        value={umpan}
                                        onChange={(e) => setUmpan(e.target.value)}
                                        placeholder="Masukan untuk siswa…"
                                    />
                                </Field>
                            </div>
                            <Button
                                size="sm"
                                className="text-xs"
                                disabled={sibuk || nilai === ''}
                                onClick={() => void simpan()}
                            >
                                {sibuk ? 'Menyimpan…' : 'Simpan Nilai'}
                            </Button>
                        </div>
                    )}
                </td>
            </tr>
        </>
    );
}

function KotakStatistik({ label, nilai }: { label: string; nilai: number | string }) {
    return (
        <div className="rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/40 px-4 py-3">
            <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">{label}</p>
            <p className="mt-1 font-mono text-lg font-bold">{nilai}</p>
        </div>
    );
}

function KuisPanel({ courseId }: { courseId: number }) {
    const [esai, setEsai] = useState<EsaiMenunggu[] | null>(null);
    const [statistik, setStatistik] = useState<StatistikKuis | null>(null);
    const [galat, setGalat] = useState('');

    const muat = useCallback(async () => {
        try {
            const [daftar, stat] = await Promise.all([
                jSon<{ items: EsaiMenunggu[] }>(`/api/mentor/courses/${courseId}/quiz-grading`),
                jSon<StatistikKuis>(`/api/mentor/courses/${courseId}/quiz-stats`),
            ]);
            setEsai(daftar.items);
            setStatistik(stat);
            setGalat('');
        } catch (e) {
            setEsai([]);
            setGalat(pesanGalat(e));
        }
    }, [courseId]);

    useEffect(() => {
        void muat();
    }, [muat]);

    return (
        <section className="mt-6 space-y-5">
            {galat && (
                <Alert variant="destructive">
                    <AlertDescription>{galat}</AlertDescription>
                </Alert>
            )}

            <div className="rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm">
                <h2 className="text-lg font-extrabold">Statistik Kuis</h2>
                <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                    Percobaan kuis di kursus ini
                </p>
                {statistik === null ? (
                    <div className="mt-4 h-24 animate-pulse rounded-lg bg-[#ebeffa]" />
                ) : (
                    <>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <KotakStatistik label="Total Percobaan" nilai={statistik.summary.total_attempts} />
                            <KotakStatistik
                                label="Lulus"
                                nilai={`${statistik.summary.total_passed} (${statistik.summary.overall_pass_rate}%)`}
                            />
                            <KotakStatistik label="Rata-rata Skor" nilai={statistik.summary.avg_score} />
                            <KotakStatistik label="Esai Menunggu" nilai={esai?.length ?? 0} />
                        </div>
                        {statistik.items.length === 0 ? (
                            <p className="mt-4 font-mono text-xs text-[#556475]">Belum ada data kuis.</p>
                        ) : (
                            <div className="mt-5">
                                <DataTable
                                    rows={statistik.items}
                                    rowKey={(r) => String(r.lecture_id)}
                                    searchable
                                    paginated
                                    pageSizes={[5, 10, 20]}
                                    minW="min-w-[640px]"
                                    emptyMessage="Belum ada data kuis."
                                    columns={[
                                        {
                                            key: 'title',
                                            header: 'Kuis',
                                            searchValue: (r) => r.title,
                                            render: (r) => <span className="font-semibold">{r.title}</span>,
                                        },
                                        {
                                            key: 'attempts',
                                            header: 'Percobaan',
                                            headerClassName: 'text-center',
                                            cellClassName: 'text-center',
                                            render: (r) => <span className="font-mono text-xs">{r.attempts}</span>,
                                        },
                                        {
                                            key: 'passed',
                                            header: 'Lulus',
                                            headerClassName: 'text-center',
                                            cellClassName: 'text-center',
                                            render: (r) => <span className="font-mono text-xs">{r.passed}</span>,
                                        },
                                        {
                                            key: 'passRate',
                                            header: 'Rata-rata Lulus',
                                            headerClassName: 'text-center',
                                            cellClassName: 'text-center',
                                            render: (r) => (
                                                <div className="flex items-center justify-center gap-2">
                                                    <div className="h-2 w-20 overflow-hidden rounded-full bg-[#ebeffa]">
                                                        <div
                                                            className="h-full rounded-full bg-[#2f57ef]"
                                                            style={{ width: `${r.pass_rate}%` }}
                                                        />
                                                    </div>
                                                    <span className="font-mono text-xs">{r.pass_rate}%</span>
                                                </div>
                                            ),
                                        },
                                        {
                                            key: 'avgScore',
                                            header: 'Rata-rata Skor',
                                            headerClassName: 'text-center',
                                            cellClassName: 'text-center',
                                            render: (r) => <span className="font-mono text-xs">{r.avg_score}</span>,
                                        },
                                        {
                                            key: 'pending',
                                            header: 'Esai Menunggu',
                                            headerClassName: 'text-center',
                                            cellClassName: 'text-center',
                                            render: (r) => (
                                                <span
                                                    className={cn(
                                                        'font-mono text-xs',
                                                        r.pending_essays > 0 && 'text-amber-500',
                                                    )}
                                                >
                                                    {r.pending_essays}
                                                </span>
                                            ),
                                        },
                                    ]}
                                />
                            </div>
                        )}
                    </>
                )}
            </div>

            <div className="rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm">
                <h2 className="text-lg font-extrabold">Koreksi Esai</h2>
                <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                    Jawaban esai yang menunggu penilaian
                </p>
                {esai === null ? (
                    <div className="mt-4 h-24 animate-pulse rounded-lg bg-[#ebeffa]" />
                ) : esai.length === 0 ? (
                    <p className="mt-4 font-mono text-xs text-[#556475]">Tidak ada esai yang menunggu penilaian. 🎉</p>
                ) : (
                    <div className="mt-4 space-y-4">
                        {esai.map((item) => (
                            <BarisEsai
                                key={item.attempt_id}
                                courseId={courseId}
                                item={item}
                                onDinilai={() => void muat()}
                            />
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function BarisEsai({ courseId, item, onDinilai }: { courseId: number; item: EsaiMenunggu; onDinilai: () => void }) {
    const [nilai, setNilai] = useState<number | ''>(item.mcq_score);
    const [umpan, setUmpan] = useState('');
    const [sibuk, setSibuk] = useState(false);
    const [galat, setGalat] = useState('');

    const simpan = async () => {
        if (nilai === '') return;
        setSibuk(true);
        setGalat('');
        try {
            await jSon(`/api/mentor/courses/${courseId}/quiz-grading/${item.attempt_id}/grade`, {
                method: 'POST',
                body: JSON.stringify({ score: Number(nilai), feedback: umpan.trim() || undefined }),
            });
            toast.success('Nilai esai tersimpan.');
            onDinilai();
        } catch (e) {
            setGalat(pesanGalat(e));
            toast.error(pesanGalat(e));
        } finally {
            setSibuk(false);
        }
    };

    return (
        <div className="rounded-lg border border-[#e6e3f1] p-4">
            <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{item.student_name}</p>
                <span className="font-mono text-[10px] tracking-[0.1em] text-[#556475] uppercase">
                    kuis: {item.lecture_title}
                </span>
                <span className="font-mono text-[10px] text-[#556475]">
                    skor pilihan ganda otomatis: {item.mcq_score}
                </span>
                <span className="font-mono text-[10px] text-[#556475]">{formatTanggal(item.created_at)}</span>
            </div>
            <div className="mt-2 space-y-2">
                {item.essays.map((es, i) => (
                    <div key={i} className="rounded-lg bg-[#ebeffa]/50 px-3 py-2">
                        <p className="text-xs font-semibold text-[#556475]">{es.prompt}</p>
                        <p className="mt-1 text-sm leading-relaxed whitespace-pre-line">
                            {es.answer || <i className="text-[#556475]">(kosong)</i>}
                        </p>
                    </div>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Nilai akhir (0–100)">
                    <Input
                        type="number"
                        min={0}
                        max={100}
                        className="w-24"
                        value={nilai}
                        onChange={(e) => setNilai(e.target.value === '' ? '' : Number(e.target.value))}
                    />
                </Field>
                <div className="min-w-52 flex-1">
                    <Field label="Umpan balik (opsional)">
                        <Input
                            value={umpan}
                            onChange={(e) => setUmpan(e.target.value)}
                            placeholder="Masukan untuk siswa…"
                        />
                    </Field>
                </div>
                <Button size="sm" className="text-xs" disabled={sibuk || nilai === ''} onClick={() => void simpan()}>
                    {sibuk ? 'Menyimpan…' : 'Nilai Esai'}
                </Button>
            </div>
            <p className="mt-2 font-mono text-[10px] text-[#556475]">
                Lulus bila nilai ≥ batas nilai kuis; progres materi kuis tercentang otomatis.
            </p>
            {galat && (
                <Alert variant="destructive" className="mt-1">
                    <AlertDescription>{galat}</AlertDescription>
                </Alert>
            )}
        </div>
    );
}
