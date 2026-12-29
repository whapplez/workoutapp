import { useState } from 'react';
import { getAdminSignInUrl } from '../services/api';
import { CloseIcon } from '../data/icons';

export function DemoBanner() {
  const [explainerOpen, setExplainerOpen] = useState(false);

  return (
    <>
      <div className="safe-top px-4 pt-2 pb-2 bg-[#F5F1E9]/90 border-b border-[#E3DDD2] flex items-center justify-between gap-2 relative z-20">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-num text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAE4D9] text-[#171615] shrink-0">
            Demo
          </span>
          <button
            type="button"
            onClick={() => setExplainerOpen(true)}
            className="text-[12.5px] font-medium text-[#6E685F] hover:text-[#171615] truncate cursor-pointer"
          >
            About this project
          </button>
        </div>

        <a
          href={getAdminSignInUrl()}
          className="px-3 py-1.5 rounded-full bg-[#171615] text-[#FBF9F4] text-[12px] font-semibold shrink-0 no-underline"
        >
          Admin Sign In
        </a>
      </div>

      {explainerOpen && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end sm:items-center justify-center p-4"
          onClick={() => setExplainerOpen(false)}
        >
          <div
            className="anim-sheet-up w-full max-w-[420px] bg-[#FBF9F4] border border-[#E3DDD2] rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E685F]">
                  whapplez.com
                </div>
                <h2 className="font-serif-display text-[22px] font-semibold text-[#171615] mt-0.5">
                  Workout
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExplainerOpen(false)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center text-[#171615] cursor-pointer"
                aria-label="Close"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            <p className="text-[13.5px] leading-relaxed text-[#4E4A44]">
              A personal, offline-first workout calendar, logger, and records app inspired by
              Shanshui ink-wash paintings (featuring Huang Gongwang and Giuseppe Castiglione).
              You are viewing interactive sample data — no real account data is loaded until signed in.
            </p>

            <div className="border-t border-[#E3DDD2] pt-3 space-y-2 text-[13px] text-[#6E685F]">
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-[#171615]">Split</span>
                <span className="text-right">4-day athletic full-body + drop-in routines</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-[#171615]">Storage</span>
                <span className="text-right">IndexedDB offline + PostgreSQL sync</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-[#171615]">Auth</span>
                <span className="text-right">Single-user Argon2id + TOTP 2FA</span>
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <a
                href={getAdminSignInUrl()}
                className="flex-1 h-11 rounded-full bg-[#171615] text-[#FBF9F4] text-[13.5px] font-semibold flex items-center justify-center no-underline"
              >
                Admin Sign In
              </a>
              <button
                type="button"
                onClick={() => setExplainerOpen(false)}
                className="px-4 h-11 rounded-full bg-[#EAE4D9] text-[#171615] text-[13.5px] font-semibold cursor-pointer"
              >
                Keep exploring
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
