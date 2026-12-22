import { useEffect, useRef, useState } from 'react';

import { VideoWatch } from '../lib/video-watch';

/**
 * Port `LessonYoutube` dari apps/web lama: pemutar YouTube tanpa kontrol
 * bawaan (iframe API), kecepatan selalu 1×, dan lompatan waktu ditolak selama
 * materi belum selesai.
 *
 * Skrip iframe API dimuat dari youtube.com tanpa dependensi npm. Bila skrip
 * gagal dimuat (offline/pemblokir), tampilkan pesan + tautan tonton langsung.
 * Pemeriksaan otoritatif tetap di server; komponen ini hanya melaporkan posisi
 * yang wajar ke pemanggil.
 */

interface PemutarYoutube {
    getCurrentTime(): number;
    getDuration(): number;
    getPlaybackRate(): number;
    setPlaybackRate(rate: number): void;
    seekTo(position: number, allow: boolean): void;
    playVideo(): void;
    pauseVideo(): void;
    loadModule?(module: string): void;
    unloadModule?(module: string): void;
    destroy(): void;
}

interface ApiYoutube {
    Player: new (element: HTMLElement, options: Record<string, unknown>) => PemutarYoutube;
}

type JendelaYoutube = typeof window & {
    YT?: ApiYoutube;
    onYouTubeIframeAPIReady?: () => void;
};

let pemuatan: Promise<ApiYoutube> | undefined;

function jendelaYoutube(): JendelaYoutube {
    return window as JendelaYoutube;
}

function muatYoutube(): Promise<ApiYoutube> {
    const jendela = jendelaYoutube();
    if (jendela.YT?.Player) return Promise.resolve(jendela.YT);
    return (pemuatan ??= new Promise<ApiYoutube>((resolve, reject) => {
        const sebelumnya = jendela.onYouTubeIframeAPIReady;
        jendela.onYouTubeIframeAPIReady = () => {
            sebelumnya?.();
            resolve(jendela.YT!);
        };
        const skrip = document.createElement('script');
        skrip.src = 'https://www.youtube.com/iframe_api';
        skrip.onerror = () => {
            pemuatan = undefined;
            reject(new Error('YouTube gagal dimuat'));
        };
        document.head.appendChild(skrip);
    }));
}

/** Tautan tonton biasa dari URL embed, untuk fallback bila skrip gagal. */
function tautanTonton(embedUrl: string): string {
    const id = embedUrl.split('/embed/')[1]?.split(/[?&/]/)[0] ?? '';
    return id ? `https://www.youtube.com/watch?v=${id}` : 'https://www.youtube.com';
}

export function LessonYoutube({
    url,
    title,
    onProgress,
    onFinished,
    allowSeeking = false,
    startAt = 0,
}: {
    allowSeeking?: boolean;
    /** Posisi tonton tersimpan: pemutar dilanjutkan dari sini, bukan dari 0. */
    startAt?: number;
    url: string;
    title: string;
    onProgress: (position: number, duration: number) => void;
    onFinished: (position: number, duration: number) => void;
}) {
    const bolehLompat = useRef(allowSeeking);
    bolehLompat.current = allowSeeking;
    const mulaiRef = useRef(startAt);
    mulaiRef.current = startAt;
    const [posisi, setPosisi] = useState(0);
    const [durasi, setDurasi] = useState(0);
    const [bermain, setBermain] = useState(false);
    const [siap, setSiap] = useState(false);
    const [galat, setGalat] = useState(false);
    const [teksCC, setTeksCC] = useState(false);
    const host = useRef<HTMLDivElement>(null);
    const pemutar = useRef<PemutarYoutube | null>(null);
    const panggilan = useRef({ onProgress, onFinished });
    useEffect(() => {
        panggilan.current = { onProgress, onFinished };
    }, [onProgress, onFinished]);

    useEffect(() => {
        let batal = false;
        let pengatur: ReturnType<typeof setInterval> | undefined;
        let berjalan = false;
        let tuntas = false;
        const pantau = new VideoWatch();
        const contoh = (player: PemutarYoutube, akhir = false) => {
            if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1);
            const posisiKini = player.getCurrentTime();
            setPosisi(posisiKini);
            setDurasi(player.getDuration());
            if (!bolehLompat.current && !pantau.update(posisiKini, berjalan || akhir)) {
                player.seekTo(pantau.position, true);
                return false;
            }
            panggilan.current.onProgress(posisiKini, player.getDuration());
            return true;
        };
        void muatYoutube()
            .then((api) => {
                if (batal || !host.current) return;
                const wadah = document.createElement('div');
                host.current.appendChild(wadah);
                const player = new api.Player(wadah, {
                    videoId: new URL(url).pathname.split('/').pop(),
                    width: '100%',
                    height: '100%',
                    playerVars: {
                        controls: 0,
                        disablekb: 1,
                        fs: 0,
                        playsinline: 1,
                        origin: location.origin,
                    },
                    events: {
                        onReady: () => {
                            if (batal) return;
                            player.setPlaybackRate(1);
                            const durasiVideo = player.getDuration();
                            const mulai =
                                mulaiRef.current > 0 && mulaiRef.current < durasiVideo - 2
                                    ? Math.floor(mulaiRef.current)
                                    : 0;
                            if (mulai > 0) {
                                pantau.position = mulai;
                                player.seekTo(mulai, true);
                            }
                            setSiap(true);
                            setPosisi(mulai);
                            setDurasi(durasiVideo);
                            panggilan.current.onProgress(mulai, durasiVideo);
                            pengatur = setInterval(() => {
                                if (berjalan) contoh(player);
                            }, 200);
                        },
                        onStateChange: ({ data }: { data: number }) => {
                            if (batal) return;
                            if (data === 1) {
                                pantau.playing();
                                berjalan = true;
                                setBermain(true);
                            } else if (data === 0) {
                                const sah = contoh(player, true);
                                berjalan = false;
                                setBermain(false);
                                if (sah && (bolehLompat.current || pantau.finished(player.getDuration())) && !tuntas) {
                                    tuntas = true;
                                    panggilan.current.onFinished(pantau.position, player.getDuration());
                                }
                            } else {
                                if (berjalan) contoh(player);
                                berjalan = false;
                                setBermain(false);
                            }
                        },
                        onPlaybackRateChange: () => {
                            if (player.getPlaybackRate() !== 1) player.setPlaybackRate(1);
                        },
                        onError: () => setGalat(true),
                    },
                });
                pemutar.current = player;
            })
            .catch(() => {
                if (!batal) setGalat(true);
            });
        return () => {
            batal = true;
            clearInterval(pengatur);
            pemutar.current?.destroy();
            pemutar.current = null;
        };
    }, [url]);

    return (
        <div className="overflow-hidden rounded-xl bg-black">
            <div
                ref={host}
                aria-label={title}
                className="pointer-events-none aspect-video max-h-[68vh] min-h-[200px] w-full [&_iframe]:h-full [&_iframe]:w-full"
                inert
            />
            {allowSeeking && (
                <input
                    type="range"
                    aria-label="Posisi video YouTube"
                    min={0}
                    max={durasi}
                    step={0.1}
                    value={posisi}
                    className="w-full"
                    onChange={(e) => {
                        const next = Number(e.target.value);
                        pemutar.current?.seekTo(next, true);
                        setPosisi(next);
                    }}
                />
            )}
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm text-white">
                {galat ? (
                    <p className="text-xs text-white/80">
                        Video gagal dimuat.{' '}
                        <a href={tautanTonton(url)} target="_blank" rel="noopener noreferrer" className="underline">
                            Tonton langsung di YouTube
                        </a>{' '}
                        atau muat ulang halaman.
                    </p>
                ) : (
                    <>
                        <button
                            type="button"
                            disabled={!siap}
                            onClick={() => (bermain ? pemutar.current?.pauseVideo() : pemutar.current?.playVideo())}
                            className="rounded border border-white/40 px-3 py-1 text-xs disabled:opacity-50"
                        >
                            {bermain ? 'Jeda video' : 'Putar video'}
                        </button>
                        <button
                            type="button"
                            disabled={!siap}
                            aria-pressed={teksCC}
                            aria-label={teksCC ? 'Matikan teks terjemahan' : 'Aktifkan teks terjemahan'}
                            onClick={() => {
                                const aktif = !teksCC;
                                setTeksCC(aktif);
                                try {
                                    if (aktif) pemutar.current?.loadModule?.('captions');
                                    else pemutar.current?.unloadModule?.('captions');
                                } catch {
                                    // Modul teks tidak tersedia untuk video ini.
                                }
                            }}
                            className={
                                teksCC
                                    ? 'rounded bg-white px-2 py-1 font-mono text-[11px] font-bold text-black'
                                    : 'rounded border border-white/40 px-2 py-1 font-mono text-[11px] disabled:opacity-50'
                            }
                        >
                            CC
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
