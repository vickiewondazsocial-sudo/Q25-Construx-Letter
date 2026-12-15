import React, { useState } from 'react';
import { Moon, Sun, ArrowRight, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { COMPANY_INFO } from '../types/letter';

interface AuthGateProps {
  dark: boolean;
  onToggleDark: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ dark, onToggleDark }) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in. Please try again.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B0B0C] text-[#181615] dark:text-[#F4F1EA] flex flex-col justify-between transition-colors">
      {/* Subtle Top Utility Strip */}
      <header className="w-full max-w-7xl mx-auto px-6 md:px-10 py-6 flex items-center justify-between border-b border-black/8 dark:border-white/8">
        <span className="font-display text-xl font-semibold tracking-tight whitespace-nowrap shrink-0">
          Q25 Construx Letter
        </span>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="h-10 px-3 flex items-center gap-2 text-xs font-medium text-[#57524C] dark:text-[#A8A29A] hover:text-[#181615] dark:hover:text-[#F4F1EA] border border-black/10 dark:border-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{dark ? 'Light Studio' : 'Dark Studio'}</span>
        </button>
      </header>

      {/* Main Split Architectural Entrance */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 md:px-10 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        <div className="lg:col-span-6 space-y-8">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-white border border-black/10 dark:border-white/15 p-2 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Q25 Luxury Construx crest"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="text-xs tracking-[0.18em] uppercase text-[#6B655E] dark:text-[#9E978E] leading-relaxed">
              <div>{COMPANY_INFO.name}</div>
              <div className="font-mono-tabular text-[#8E6B10] dark:text-[#D4AF37] font-medium">
                {COMPANY_INFO.rc}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.25rem] font-semibold leading-[1.12] tracking-tight text-balance">
              Official Correspondence Studio
            </h1>
            <p className="text-base sm:text-lg text-[#57524C] dark:text-[#A8A29A] max-w-xl leading-relaxed">
              Draft executive letters, structure Bills of Quantities, preview directly on authentic Q25 stationery, and export print-ready A4 PDFs with verified CEO authorization.
            </p>
          </div>

          <div className="pt-2 space-y-4 max-w-md">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full h-12 px-6 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] font-semibold text-sm flex items-center justify-between transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Authenticating session...' : 'Sign in with Google'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            {errorMsg && (
              <div className="p-3.5 border border-red-300 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 leading-relaxed">
                {errorMsg}
              </div>
            )}

            <div className="flex items-start gap-2.5 text-xs text-[#6B655E] dark:text-[#9E978E] pt-1">
              <ShieldCheck className="w-4 h-4 text-[#8E6B10] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <span>
                Executive sign-off and final seal privileges are gated to verified CEO accounts; staff members can compose drafts and export previews.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-black/10 dark:border-white/10 max-w-lg text-xs">
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[#181615] dark:text-[#F4F1EA]">
                A4 · 794×1123
              </div>
              <div className="text-[#6B655E] dark:text-[#9E978E] mt-1">Authentic letterhead</div>
            </div>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[#181615] dark:text-[#F4F1EA]">
                BOQ & OCR
              </div>
              <div className="text-[#6B655E] dark:text-[#9E978E] mt-1">Smart table import</div>
            </div>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[#181615] dark:text-[#F4F1EA]">
                Q25/YYYY/NNN
              </div>
              <div className="text-[#6B655E] dark:text-[#9E978E] mt-1">Indexed archive</div>
            </div>
          </div>
        </div>

        {/* Right Architectural Stationery Preview */}
        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <div className="w-full max-w-[440px] bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.08)]">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#6B655E] dark:text-[#9E978E] pb-3 mb-4 border-b border-black/8 dark:border-white/8">
              <span>STATIONERY SPECIMEN · PAGE 01</span>
              <span>210 × 297 MM</span>
            </div>
            <div className="relative aspect-[794/1123] w-full bg-white overflow-hidden border border-black/8">
              <img
                src="/letter1.png"
                alt="Q25 Luxury Construx official page 1 letterhead"
                className="w-full h-full object-cover object-top"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-x-[9%] top-[16%] text-[#181615] text-[10px] leading-[1.6] pointer-events-none select-none">
                <div className="flex justify-between font-mono-tabular text-[9px] text-[#555] pb-2 mb-3 border-b border-black/10">
                  <span>Ref: Q25/2026/001</span>
                  <span>15 December 2026</span>
                </div>
                <div className="font-semibold text-[10.5px] uppercase tracking-wide mb-2">
                  Project Commencement & Architectural Mandate
                </div>
                <p className="text-[#333] mb-2">
                  Following executive review of the structural drawings and approved Bill of Quantities, Q25 Luxury Construx confirms readiness to mobilize on site.
                </p>
                <div className="mt-6">
                  <div className="text-[9.5px] text-[#444]">Yours sincerely,</div>
                  <img
                    src="/sign.png"
                    alt="CEO Signature Specimen"
                    className="h-9 object-contain my-1.5"
                    referrerPolicy="no-referrer"
                  />
                  <div className="font-bold text-[10px]">Olalekan Sanusi</div>
                  <div className="text-[9px] text-[#555]">Chief Executive Officer</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full max-w-7xl mx-auto px-6 md:px-10 py-5 border-t border-black/8 dark:border-white/8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B655E] dark:text-[#9E978E]">
        <span>{COMPANY_INFO.address}</span>
        <span>{COMPANY_INFO.phone} · {COMPANY_INFO.email}</span>
      </footer>
    </div>
  );
};
