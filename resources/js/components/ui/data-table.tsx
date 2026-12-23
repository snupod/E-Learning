import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { cn } from '../../lib/utils';
import { Input } from './input';
import { Select } from './select';

interface DataTableCol<T> {
    key: string;
    header: ReactNode;
    render: (row: T) => ReactNode;
    headerClassName?: string;
    cellClassName?: string;
    /** Nilai pembanding untuk sortir kolom (aktif saat prop `sortable` di-set pada tabel). */
    sortValue?: (row: T) => string | number;
    /** Teks yang dicocokkan saat pencarian (aktif saat prop `searchable` di-set pada tabel). */
    searchValue?: (row: T) => string;
}

interface DataTableProps<T> {
    columns: Array<DataTableCol<T>>;
    rows: T[];
    rowKey: (row: T) => string;
    minW?: string;
    zebra?: boolean;
    /** Border vertikal antar kolom ala tabel AdminLTE 3 (.table-bordered). */
    bordered?: boolean;
    footer?: ReactNode;
    /** Judul di kepala kartu (mode pro). */
    title?: ReactNode;
    /** Elemen kecil di samping judul, mis. jumlah baris. */
    headerExtra?: ReactNode;
    /** Aksi (mis. tombol) di kanan kotak pencarian pada kepala kartu. */
    headerActions?: ReactNode;
    /** Aktifkan sortir per kolom via `sortValue` (klik: asc → desc → netral). */
    sortable?: boolean;
    /** Aktifkan kotak pencarian klien (memakai `searchValue` tiap kolom). */
    searchable?: boolean;
    searchPlaceholder?: string;
    /** Aktifkan pagination klien: pilih jumlah entri + info + tombol halaman. */
    paginated?: boolean;
    pageSizes?: number[];
    /** Pagination server-side: strip footer ala DataTables (info entri kiri + pager kanan)
     *  memakai state halaman dari server — tabel hanya merender `rows` halaman aktif. */
    serverPagination?: ServerPagination;
    /** Pesan saat tabel tanpa baris sama sekali. */
    emptyMessage?: string;
}

interface ServerPagination {
    /** Halaman aktif (mulai 1). */
    page: number;
    /** Jumlah seluruh halaman. */
    totalPages: number;
    /** Total seluruh entri di server (untuk teks info footer). */
    totalRows: number;
    /** Jumlah entri per halaman yang diminta ke server. */
    pageSize: number;
    /** Dipanggil saat pengguna memilih halaman lain. */
    onPageChange: (page: number) => void;
}

const BASE_TH =
    'border-b border-[#e6e3f1] px-3 pb-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#556475]';
const BASE_TD = 'border-b border-[#e6e3f1] px-3 py-2.5 align-middle';

/* Mode pro ala tabel shadcn (dashboard-01) + fitur DataTables AdminLTE3. */
const PRO_TH =
    'border-b border-[#e6e3f1] bg-[#ebeffa]/60 px-4 py-3 text-left font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#556475] first:pl-5 last:pr-5';
const PRO_TD = 'border-b border-[#e6e3f1] px-4 py-3 align-middle first:pl-5 last:pr-5';

type SortState = { key: string; dir: 'asc' | 'desc' } | null;

function cmpValues(a: string | number, b: string | number): number {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' });
}

/** Nomor halaman ringkas: 1 … (c-1) c (c+1) … total (ala pager DataTables). */
function pageNumbers(current: number, total: number): Array<number | '…'> {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const nums = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total));
    const sorted = [...nums].sort((a, b) => a - b);
    const out: Array<number | '…'> = [];
    let prev = 0;
    for (const n of sorted) {
        if (n - prev > 1) out.push('…');
        out.push(n);
        prev = n;
    }
    return out;
}

function SortIcon({ dir }: { dir: 'asc' | 'desc' | null }) {
    if (dir === 'asc') return <ChevronUp aria-hidden className="size-3.5 text-[#2f57ef]" />;
    if (dir === 'desc') return <ChevronDown aria-hidden className="size-3.5 text-[#2f57ef]" />;
    return <ChevronsUpDown aria-hidden className="size-3.5 opacity-60" />;
}

function PageBtn({
    children,
    onClick,
    disabled,
    active,
    ariaLabel,
    wide,
}: {
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    active?: boolean;
    ariaLabel: string;
    wide?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={ariaLabel}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'inline-flex h-8 items-center justify-center gap-1 rounded-lg text-sm whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-[#2f57ef]',
                wide ? 'border border-[#d4dced] px-3' : 'min-w-8 px-2',
                active
                    ? 'bg-[#2f57ef]/15 font-bold text-[#2443c8]'
                    : 'text-[#556475] hover:bg-[#ebeffa] hover:text-[#192335]',
                disabled && 'pointer-events-none opacity-40',
            )}
        >
            {children}
        </button>
    );
}

/**
 * Port `DataTable` dari apps/web/src/components/ui/DataTable.tsx dengan palet
 * heks repo ini. Kulit `adminlte` lama tidak diport (tidak dipakai halaman
 * Inertia); mode polos dan mode kartu (cari/sortir/paginasi) tetap sama.
 */
export function DataTable<T>({
    columns,
    rows,
    rowKey,
    minW = 'min-w-[560px]',
    zebra,
    bordered,
    footer,
    title,
    headerExtra,
    headerActions,
    sortable,
    searchable,
    searchPlaceholder = 'Cari…',
    paginated,
    pageSizes = [10, 25, 50, 100],
    serverPagination,
    emptyMessage = 'Tidak ada data.',
}: DataTableProps<T>) {
    /* Mode kartu (kepala kontrol + kaki info/pagination) hanya bila perlu fitur itu;
       `sortable` sendirian tetap jalur lama agar tabel polos bisa ikut diurutkan. */
    const pro = Boolean(searchable || paginated || serverPagination);
    const [sort, setSort] = useState<SortState>(null);
    const [query, setQuery] = useState('');
    const [pageSize, setPageSize] = useState(pageSizes[0] ?? 10);
    const [page, setPage] = useState(1);

    const processed = useMemo(() => {
        let out = rows;
        if (searchable) {
            const q = query.trim().toLowerCase();
            if (q) {
                out = out.filter((row) => columns.some((c) => (c.searchValue?.(row) ?? '').toLowerCase().includes(q)));
            }
        }
        if (sort) {
            const col = columns.find((c) => c.key === sort.key && c.sortValue);
            if (col?.sortValue) {
                const sv = col.sortValue;
                const dir = sort.dir === 'asc' ? 1 : -1;
                out = [...out].sort((r1, r2) => dir * cmpValues(sv(r1), sv(r2)));
            }
        }
        return out;
    }, [rows, columns, query, sort, searchable]);

    const total = processed.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const view = paginated ? processed.slice((safePage - 1) * pageSize, safePage * pageSize) : processed;

    function toggleSort(key: string) {
        setSort((s) => (s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null));
        setPage(1);
    }

    /* Strip pagination server-side (mode polos). */
    const sp = serverPagination;

    if (!pro) {
        /* Jalur lama: tabel polos tanpa kartu (dipakai tabel-tabel lain). */
        return (
            <div className="max-w-full min-w-0">
                <div
                    className="scroll-thin relative max-w-full overflow-x-auto overscroll-x-contain"
                    tabIndex={0}
                    role="region"
                    aria-label="Tabel data, geser untuk melihat kolom lainnya"
                >
                    <table className={cn('w-full text-left text-sm', minW)}>
                        <thead>
                            <tr>
                                {columns.map((c) => {
                                    const canSort = sortable && Boolean(c.sortValue);
                                    const dir = sort?.key === c.key ? sort.dir : null;
                                    return (
                                        <th
                                            key={c.key}
                                            scope="col"
                                            aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                                            className={cn(
                                                BASE_TH,
                                                bordered && 'border-r last:border-r-0',
                                                c.headerClassName,
                                                canSort && 'select-none',
                                                c.headerClassName?.includes('text-right') &&
                                                    '[&>button]:flex-row-reverse',
                                            )}
                                        >
                                            {canSort ? (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSort(c.key)}
                                                    title="Klik untuk mengurutkan"
                                                    className="flex w-full items-center justify-between gap-2 transition-colors hover:text-[#192335] focus-visible:text-[#192335] focus-visible:outline-none"
                                                >
                                                    {c.header}
                                                    <SortIcon dir={dir} />
                                                </button>
                                            ) : (
                                                c.header
                                            )}
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {processed.map((row) => (
                                <tr
                                    key={rowKey(row)}
                                    className={cn(
                                        'border-b border-[#e6e3f1] transition-colors last:border-b-0 hover:bg-[#ebeffa]',
                                        zebra && 'even:bg-[#ebeffa]/55',
                                    )}
                                >
                                    {columns.map((c) => (
                                        <td
                                            key={c.key}
                                            className={cn(
                                                BASE_TD,
                                                bordered && 'border-r last:border-r-0',
                                                c.cellClassName,
                                            )}
                                        >
                                            {c.render(row)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {processed.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={columns.length}
                                        className="px-5 py-10 text-center font-mono text-xs text-[#556475]"
                                    >
                                        {rows.length > 0 && total === 0
                                            ? 'Tidak ada data yang cocok dengan pencarian.'
                                            : emptyMessage}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Strip pagination server-side ala DataTables: info entri kiri + pager kanan,
                    tanpa duplikasi header tabel (tanpa tfoot). */}
                {sp && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#e6e3f1] px-3 py-3">
                        <nav aria-label="Navigasi halaman tabel" className="ml-auto flex flex-wrap items-center gap-1">
                            <PageBtn
                                wide
                                disabled={sp.page <= 1}
                                onClick={() => sp.onPageChange(sp.page - 1)}
                                ariaLabel="Halaman sebelumnya"
                            >
                                <ChevronLeft aria-hidden className="size-4" /> Sebelumnya
                            </PageBtn>
                            {pageNumbers(sp.page, sp.totalPages).map((n, i) =>
                                n === '…' ? (
                                    <span key={`e${i}`} className="px-1 text-sm text-[#556475]">
                                        …
                                    </span>
                                ) : (
                                    <PageBtn
                                        key={n}
                                        active={n === sp.page}
                                        onClick={() => sp.onPageChange(n)}
                                        ariaLabel={`Halaman ${n}`}
                                    >
                                        {n}
                                    </PageBtn>
                                ),
                            )}
                            <PageBtn
                                wide
                                disabled={sp.page >= sp.totalPages}
                                onClick={() => sp.onPageChange(sp.page + 1)}
                                ariaLabel="Halaman berikutnya"
                            >
                                Berikutnya <ChevronRight aria-hidden className="size-4" />
                            </PageBtn>
                        </nav>
                    </div>
                )}

                {footer && <div className="border-t border-dashed border-[#e6e3f1] pt-3">{footer}</div>}
            </div>
        );
    }

    const noMatch = rows.length > 0 && total === 0;

    return (
        <div className="max-w-full min-w-0 overflow-hidden rounded-xl border border-[#e6e3f1] bg-white shadow-sm">
            {/* Kepala kartu: judul + kontrol entri & pencarian */}
            {(title || headerExtra || searchable || paginated) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[#e6e3f1] px-4 py-3.5 sm:px-5">
                    {title && <h3 className="text-base font-extrabold">{title}</h3>}
                    {headerExtra && <span className="font-mono text-[11px] text-[#556475]">{headerExtra}</span>}
                    <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
                        {paginated && (
                            <Select
                                value={String(pageSize)}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setPage(1);
                                }}
                                aria-label="Jumlah entri per halaman"
                                className="w-[4.5rem]"
                            >
                                {pageSizes.map((n) => (
                                    <option key={n} value={n} className="bg-white text-[#192335]">
                                        {n}
                                    </option>
                                ))}
                            </Select>
                        )}
                        {searchable && (
                            <div className="relative min-w-40 max-w-56 flex-1 sm:w-56 sm:flex-none">
                                <Search
                                    aria-hidden
                                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#556475]"
                                />
                                <Input
                                    value={query}
                                    onChange={(e) => {
                                        setQuery(e.target.value);
                                        setPage(1);
                                    }}
                                    placeholder={searchPlaceholder}
                                    aria-label="Cari data pada tabel"
                                    className="pl-9"
                                />
                            </div>
                        )}
                        {headerActions}
                    </div>
                </div>
            )}

            {/* Tabel */}
            <div
                className="scroll-thin relative max-w-full overflow-x-auto overscroll-x-contain"
                tabIndex={0}
                role="region"
                aria-label="Tabel data, geser untuk melihat kolom lainnya"
            >
                <table className={cn('w-full text-left text-sm', minW)}>
                    <thead>
                        <tr>
                            {columns.map((c) => {
                                const canSort = sortable && Boolean(c.sortValue);
                                const dir = sort?.key === c.key ? sort.dir : null;
                                return (
                                    <th
                                        key={c.key}
                                        scope="col"
                                        aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                                        className={cn(
                                            PRO_TH,
                                            c.headerClassName,
                                            canSort && 'select-none',
                                            c.headerClassName?.includes('text-right') && '[&>button]:flex-row-reverse',
                                        )}
                                    >
                                        {canSort ? (
                                            <button
                                                type="button"
                                                onClick={() => toggleSort(c.key)}
                                                title="Klik untuk mengurutkan"
                                                className="inline-flex items-center gap-1.5 transition-colors hover:text-[#192335] focus-visible:text-[#192335] focus-visible:outline-none"
                                            >
                                                {c.header}
                                                <SortIcon dir={dir} />
                                            </button>
                                        ) : (
                                            c.header
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {view.map((row) => (
                            <tr
                                key={rowKey(row)}
                                className={cn(
                                    'border-b border-[#e6e3f1] transition-colors last:border-b-0 hover:bg-[#ebeffa]',
                                    zebra && 'even:bg-[#ebeffa]/55',
                                )}
                            >
                                {columns.map((c) => (
                                    <td key={c.key} className={cn(PRO_TD, c.cellClassName)}>
                                        {c.render(row)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                        {view.length === 0 && (
                            <tr>
                                <td
                                    colSpan={columns.length}
                                    className="px-5 py-10 text-center font-mono text-xs text-[#556475]"
                                >
                                    {noMatch ? 'Tidak ada data yang cocok dengan pencarian.' : emptyMessage}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Kaki kartu: info entri + pagination */}
            {(paginated || sp || footer) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#e6e3f1] px-4 py-3 sm:px-5">
                    {sp ? (
                        <nav aria-label="Navigasi halaman tabel" className="ml-auto flex flex-wrap items-center gap-1">
                            <PageBtn
                                wide
                                disabled={sp.page <= 1}
                                onClick={() => sp.onPageChange(sp.page - 1)}
                                ariaLabel="Halaman sebelumnya"
                            >
                                <ChevronLeft aria-hidden className="size-4" /> Sebelumnya
                            </PageBtn>
                            {pageNumbers(sp.page, sp.totalPages).map((n, i) =>
                                n === '…' ? (
                                    <span key={`e${i}`} className="px-1 text-sm text-[#556475]">
                                        …
                                    </span>
                                ) : (
                                    <PageBtn
                                        key={n}
                                        active={n === sp.page}
                                        onClick={() => sp.onPageChange(n)}
                                        ariaLabel={`Halaman ${n}`}
                                    >
                                        {n}
                                    </PageBtn>
                                ),
                            )}
                            <PageBtn
                                wide
                                disabled={sp.page >= sp.totalPages}
                                onClick={() => sp.onPageChange(sp.page + 1)}
                                ariaLabel="Halaman berikutnya"
                            >
                                Berikutnya <ChevronRight aria-hidden className="size-4" />
                            </PageBtn>
                        </nav>
                    ) : (
                        footer && !paginated && <div className="min-w-0">{footer}</div>
                    )}
                    {!sp && paginated && (
                        <nav aria-label="Navigasi halaman tabel" className="ml-auto flex flex-wrap items-center gap-1">
                            <PageBtn
                                wide
                                disabled={safePage <= 1}
                                onClick={() => setPage(safePage - 1)}
                                ariaLabel="Halaman sebelumnya"
                            >
                                <ChevronLeft aria-hidden className="size-4" /> Sebelumnya
                            </PageBtn>
                            {pageNumbers(safePage, totalPages).map((n, i) =>
                                n === '…' ? (
                                    <span key={`e${i}`} className="px-1 text-sm text-[#556475]">
                                        …
                                    </span>
                                ) : (
                                    <PageBtn
                                        key={n}
                                        active={n === safePage}
                                        onClick={() => setPage(n)}
                                        ariaLabel={`Halaman ${n}`}
                                    >
                                        {n}
                                    </PageBtn>
                                ),
                            )}
                            <PageBtn
                                wide
                                disabled={safePage >= totalPages}
                                onClick={() => setPage(safePage + 1)}
                                ariaLabel="Halaman berikutnya"
                            >
                                Berikutnya <ChevronRight aria-hidden className="size-4" />
                            </PageBtn>
                        </nav>
                    )}
                </div>
            )}
        </div>
    );
}
