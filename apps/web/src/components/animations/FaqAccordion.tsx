import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface FaqItem {
  question: string;
  answer: string;
}

interface FaqAccordionProps {
  items: FaqItem[];
  className?: string;
}

export const FaqAccordion: React.FC<FaqAccordionProps> = ({ items, className = '' }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className={`w-full max-w-3xl mx-auto space-y-3 ${className}`}>
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={item.question}
            className="rounded-[15px] border border-[var(--lp-card-line)] bg-[linear-gradient(150deg,var(--lp-card-1),var(--lp-card-2))] overflow-hidden transition-all duration-200 hover:border-[var(--lp-accent)]/40"
          >
            <button
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full p-5 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-[var(--lp-fg)] cursor-pointer hover:text-[var(--lp-accent)] transition-colors"
            >
              <span>{item.question}</span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--lp-muted)] transition-transform duration-200 flex-shrink-0 ${
                  isOpen ? 'rotate-180 text-[var(--lp-accent)]' : ''
                }`}
              />
            </button>

            {isOpen && (
              <div className="px-5 pb-5 text-xs sm:text-sm text-[var(--lp-muted)] leading-relaxed border-t border-[var(--lp-card-line)] pt-3">
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
