import { Link, router, useForm } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { CurrencyInput } from '../../components/ui/currency-input';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import { UnggahMedia } from '../../components/ui/unggah-media';
import { selesaikanThumbnail, unggahBerkas } from '../../lib/unggah';
import { cn } from '../../lib/utils';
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
    pending_review: 'Menunggu Review',
    published: 'Terbit',
    rejected: 'Ditolak',
    archived: 'Diarsip',
};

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

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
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
                    {completeness.ready ? 'Siap diajukan review' : 'Belum lengkap — lengkapi item di atas'}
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
                        <Textarea rows={4} value={learningsText} onChange={(e) => setLearningsText(e.target.value)} />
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

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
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

                <form
                    className="rounded-[12px] border border-[#e6e3f1] bg-white p-6 shadow-sm"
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
            </div>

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
