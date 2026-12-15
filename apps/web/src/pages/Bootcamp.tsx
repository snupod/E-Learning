import { Clock } from 'lucide-react';
import { Header } from '../components/Header.js';

export function Bootcamp() {
  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col items-center justify-center px-5 py-20 text-center md:py-[100px]">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--chip)] text-[var(--accent)]">
          <Clock className="h-7 w-7" />
        </span>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
          Segera Hadir
        </p>
        <h1 className="mt-3 text-[clamp(30px,3.5vw,53px)] font-normal leading-[1.16] tracking-[-0.04em]">
          Bootcamp
        </h1>
        <p className="mt-5 max-w-[520px] text-[16px] leading-[1.9] text-[var(--fg-soft)]">
          Program bootcamp sedang dalam persiapan. Nantikan pembaruan dari kami — segera hadir.
        </p>
      </main>
    </>
  );
}
