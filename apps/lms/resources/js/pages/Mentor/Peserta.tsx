import { formatTanggal } from '../../lib/utils';

interface Peserta {
    enrollment_id: number;
    course_id: number;
    course_title: string;
    user_id: number;
    user_name: string;
    percent: number;
    completed_at: string | null;
    enrolled_at: string;
}

function LencanaStatus({ peserta }: { peserta: Peserta }) {
    const label = peserta.completed_at ? 'LULUS' : peserta.percent > 0 ? 'BERJALAN' : 'BELUM MULAI';
    const kelas = peserta.completed_at
        ? 'bg-[#e9f9ee] text-[#146c2e]'
        : peserta.percent > 0
          ? 'bg-[#fff4e0] text-[#8a6100]'
          : 'bg-[#eef2ff] text-[#2f57ef]';
    return (
        <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest ${kelas}`}>
            {label}
        </span>
    );
}

export default function Peserta({ peserta, total }: { peserta: Peserta[]; total: number }) {
    const perKursus = new Map<number, { title: string; items: Peserta[] }>();
    for (const p of peserta) {
        const kini = perKursus.get(p.course_id) ?? { title: p.course_title, items: [] };
        kini.items.push(p);
        perKursus.set(p.course_id, kini);
    }
    for (const grup of perKursus.values()) {
        grup.items.sort((a, b) => b.percent - a.percent);
    }

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Peserta</h1>
            <p className="mt-1 font-mono text-[11px] text-[#556475]">{total} peserta terdaftar pada kursus Anda</p>

            {perKursus.size === 0 ? (
                <p className="mt-8 rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-10 text-center font-mono text-xs text-[#556475]">
                    Belum ada siswa terdaftar di kursus Anda.
                </p>
            ) : (
                <div className="mt-8 space-y-8">
                    {[...perKursus.entries()].map(([courseId, grup]) => (
                        <section key={courseId} className="rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                            <div className="border-b border-[#e6e3f1] px-6 py-4">
                                <h2 className="font-extrabold">{grup.title}</h2>
                                <p className="font-mono text-[11px] text-[#556475]">
                                    {grup.items.length} peserta terdaftar
                                </p>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[640px] text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-[#e6e3f1] font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                            <th className="px-6 py-3 font-bold">Nama Siswa</th>
                                            <th className="px-6 py-3 font-bold">Progres</th>
                                            <th className="px-6 py-3 font-bold">Status</th>
                                            <th className="px-6 py-3 font-bold">Tanggal Daftar</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#e6e3f1]">
                                        {grup.items.map((p) => (
                                            <tr key={p.enrollment_id}>
                                                <td className="px-6 py-3.5 font-semibold">{p.user_name}</td>
                                                <td className="px-6 py-3.5">
                                                    <span className="flex min-w-[140px] items-center gap-2">
                                                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#e6e3f1]">
                                                            <span
                                                                className="block h-full rounded-full bg-[#2f57ef]"
                                                                style={{ width: `${p.percent}%` }}
                                                            />
                                                        </span>
                                                        <span className="font-mono text-xs">{p.percent}%</span>
                                                    </span>
                                                </td>
                                                <td className="px-6 py-3.5">
                                                    <LencanaStatus peserta={p} />
                                                </td>
                                                <td className="px-6 py-3.5 font-mono text-xs text-[#556475]">
                                                    {formatTanggal(p.enrolled_at)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
