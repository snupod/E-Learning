import { useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Search,
} from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { Input, Select } from './inputs.js';

/** Kulit tampilan tabel pro. */
type DataTableSkin = 'default' | 'adminlte';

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
  /** Kulit kartu pro: 'adminlte' = bentuk klasik AdminLTE 3 (border per kolom,
   *  header balak, pager menyatu) dengan warna token tema aplikasi. */
  skin?: DataTableSkin;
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
  'border-b border-[var(--line)] px-3 pb-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)]';
const BASE_TD = 'border-b border-[var(--line)] px-3 py-2.5 align-middle';

/* Mode pro ala tabel shadcn (dashboard-01) + fitur DataTables AdminLTE3. */
const PRO_TH =
  'border-b border-[var(--line)] bg-[var(--bg-soft)]/60 px-4 py-3 text-left font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fg-soft)] first:pl-5 last:pr-5';
const PRO_TD = 'border-b border-[var(--line)] px-4 py-3 align-middle first:pl-5 last:pr-5';

/* Kulit AdminLTE 3: bentuk klasik DataTables (border per kolom, header balak,
   pager menyatu) tapi warna tetap memakai token tema aplikasi. */
const LTE_TH =
  'border-r border-b-2 border-[var(--line)] bg-[var(--bg-soft)] px-4 py-3 text-left align-bottom text-sm font-bold text-[var(--fg)] last:border-r-0';
const LTE_TD =
  'border-r border-[var(--line)] px-4 py-3 align-middle text-sm text-[var(--fg)] last:border-r-0';

type SortState = { key: string; dir: 'asc' | 'desc' } | null;

function cmpValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' });
}

/** Nomor halaman ringkas: 1 … (c-1) c (c+1) … total (ala pager DataTables). */
function pageNumbers(current: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const nums = new Set(
    [1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total),
  );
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
  if (dir === 'asc') return <ChevronUp aria-hidden className="size-3.5 text-[var(--accent)]" />;
  if (dir === 'desc') return <ChevronDown aria-hidden className="size-3.5 text-[var(--accent)]" />;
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
        'inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg text-sm transition outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
        // Sebelumnya/Berikutnya diberi border agar terbaca sebagai tombol
        wide ? 'border border-[var(--line-strong)] px-3' : 'min-w-8 px-2',
        active
          ? 'bg-[var(--accent)]/15 font-bold text-[var(--accent-hard)]'
          : 'text-[var(--fg-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]',
        disabled && 'pointer-events-none opacity-40',
      )}
    >
      {children}
    </button>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  minW = 'min-w-[560px]',
  zebra,
  bordered,
  skin,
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
  const pro = Boolean(searchable || paginated);
  const [sort, setSort] = useState<SortState>(null);
  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState(pageSizes[0] ?? 10);
  const [page, setPage] = useState(1);

  const processed = useMemo(() => {
    let out = rows;
    if (searchable) {
      const q = query.trim().toLowerCase();
      if (q) {
        out = out.filter((row) =>
          columns.some((c) => (c.searchValue?.(row) ?? '').toLowerCase().includes(q)),
        );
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
  const view = paginated
    ? processed.slice((safePage - 1) * pageSize, safePage * pageSize)
    : processed;

  function toggleSort(key: string) {
    setSort((s) =>
      s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null,
    );
    setPage(1);
  }

  /* Strip pagination server-side (mode polos). */
  const sp = serverPagination;

  if (!pro) {
    /* Jalur lama: tabel polos tanpa kartu (dipakai tabel-tabel lain). */
    return (
      <div className="min-w-0 max-w-full">
        <div
          className="relative max-w-full overflow-x-auto overscroll-x-contain"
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
                        c.headerClassName?.includes('text-right') && '[&>button]:flex-row-reverse',
                      )}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          title="Klik untuk mengurutkan"
                          className="flex w-full items-center justify-between gap-2 transition-colors hover:text-[var(--fg)] focus-visible:outline-none focus-visible:text-[var(--fg)]"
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
                    'border-b border-[var(--line)] transition-colors last:border-b-0 hover:bg-[var(--bg-soft)]',
                    zebra && 'even:bg-[var(--bg-soft)]/55',
                  )}
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={cn(BASE_TD, bordered && 'border-r last:border-r-0', c.cellClassName)}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
        </table>
      </div>

      {/* Strip pagination server-side ala DataTables: info entri kiri + pager kanan,
          tanpa duplikasi header tabel (tanpa tfoot). */}
      {sp && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[var(--line)] px-3 py-3">
          <nav
            aria-label="Navigasi halaman tabel"
            className="ml-auto flex flex-wrap items-center gap-1"
          >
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
                <span key={`e${i}`} className="px-1 text-sm text-[var(--fg-soft)]">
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

      {footer && <div className="border-t border-dashed border-[var(--line)] pt-3">{footer}</div>}
      </div>
    );
  }

  const noMatch = rows.length > 0 && total === 0;

  const lte = skin === 'adminlte';
  return (
    <div
      className={cn(
        'min-w-0 max-w-full overflow-hidden border',
        lte
          ? 'rounded-xl border-[var(--line)] bg-[var(--card)]'
          : 'rounded-xl border-[var(--line)] bg-[var(--card)] shadow-[var(--shadow-card)]',
      )}
    >
      {/* Kepala kartu: judul + kontrol entri & pencarian */}
      {(title || headerExtra || searchable || paginated) && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3.5 sm:px-5',
            lte ? 'border-[var(--line)]' : 'border-[var(--line)]',
          )}
        >
          {title && (
            <h3 className={cn('text-base', lte ? 'font-bold' : 'font-extrabold')}>{title}</h3>
          )}
          {headerExtra && <span className="font-mono text-[11px] text-[var(--fg-soft)]">{headerExtra}</span>}
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Skin AdminLTE: pemilih jumlah entri dipindah ke kaki kartu,
                di samping info entri — kepala kartu hanya judul + pencarian. */}
            {paginated && !lte && (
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
                  <option key={n} value={n} className="bg-[var(--card)] text-[var(--fg)]">
                    {n}
                  </option>
                ))}
              </Select>
            )}
            {searchable && (
              <div className="relative min-w-40 flex-1 max-w-56 sm:flex-none sm:w-56">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-soft)]"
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
        className="relative max-w-full overflow-x-auto overscroll-x-contain"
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
                      lte ? LTE_TH : PRO_TH,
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
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--fg)] focus-visible:outline-none focus-visible:text-[var(--fg)]"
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
                  'transition-colors last:border-b-0',
                  lte
                    ? 'border-b border-[var(--line)] hover:bg-[var(--bg-soft)]'
                    : 'border-b border-[var(--line)] hover:bg-[var(--bg-soft)]',
                  zebra && (lte ? 'even:bg-[var(--bg-soft)]/55' : 'even:bg-[var(--bg-soft)]/55'),
                )}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn(lte ? LTE_TD : PRO_TD, c.cellClassName)}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
            {view.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length}
                  className={cn(
                    'py-10 text-center',
                    lte ? 'px-4 text-sm' : 'px-5 font-mono text-xs',
                    'text-[var(--fg-soft)]',
                  )}
                >
                  {noMatch ? 'Tidak ada data yang cocok dengan pencarian.' : emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Kaki kartu: info entri + pagination */}
      {(paginated || footer) && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-4 py-3 sm:px-5',
            lte ? 'border-[var(--line)]' : 'border-[var(--line)]',
          )}
        >
          {/* Skin AdminLTE: pemilih jumlah entri di kaki kartu, di samping pager.
              Lebar w-24 agar opsi "100" tidak terpotong. */}
          {paginated && lte && (
            <Select
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Jumlah entri per halaman"
              className="w-24"
            >
              {pageSizes.map((n) => (
                <option key={n} value={n} className="bg-[var(--card)] text-[var(--fg)]">
                  {n}
                </option>
              ))}
            </Select>
          )}
          {footer && !paginated && <div className="min-w-0">{footer}</div>}
          {paginated && (
            <nav
              aria-label="Navigasi halaman tabel"
              className="ml-auto flex flex-wrap items-center gap-1"
            >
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
                  <span key={`e${i}`} className="px-1 text-sm text-[var(--fg-soft)]">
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
