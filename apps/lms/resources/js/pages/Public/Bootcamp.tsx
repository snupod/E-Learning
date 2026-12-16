import { Clock } from 'lucide-react';

/** Port Bootcamp.tsx lama (statis "Segera Hadir"); Header kini dari AppLayout. */
export default function Bootcamp() {
    return (
        <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col items-center justify-center px-5 py-20 text-center md:py-[100px]">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-[#eef2ff] text-[#2f57ef]">
                <Clock className="h-7 w-7" />
            </span>
            <p className="mt-8 text-xs font-bold tracking-[0.18em] text-[#2f57ef] uppercase">Segera Hadir</p>
            <h1 className="mt-3 text-[clamp(30px,3.5vw,53px)] leading-[1.16] font-normal tracking-[-0.04em]">
                Bootcamp
            </h1>
            <p className="mt-5 max-w-[520px] text-[16px] leading-[1.9] text-[#556475]">
                Program bootcamp sedang dalam persiapan. Nantikan pembaruan dari kami — segera hadir.
            </p>
        </main>
    );
}
