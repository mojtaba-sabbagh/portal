'use client';

import { useEffect, useState } from 'react';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

const weekdayFormatter = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' });
const persianDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const gregorianDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function Colon() {
  return (
    <span aria-hidden="true" className="mx-1.5 flex flex-col items-center justify-center gap-[5px]">
      <span className="h-[3px] w-[3px] rounded-full bg-white/90" />
      <span className="h-[3px] w-[3px] rounded-full bg-white/90" />
    </span>
  );
}

function AnalogClock({ date }: { date: Date | null }) {
  const seconds = date?.getSeconds() ?? 0;
  const minutes = date?.getMinutes() ?? 0;
  const hours = (date?.getHours() ?? 0) % 12;

  const secondDeg = seconds * 6;
  const minuteDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;

  return (
    <svg viewBox="0 0 100 100" className="h-14 w-14 flex-shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id="clock-face" cx="35%" cy="30%" r="85%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#d9e3ee" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#clock-face)" stroke="#0b1f36" strokeWidth="2.5" />
      {Array.from({ length: 12 }, (_, i) => {
        const major = i % 3 === 0;
        return (
          <line
            key={i}
            x1="50"
            y1={major ? 6.5 : 8}
            x2="50"
            y2={major ? 13 : 11.5}
            stroke={major ? '#0b1f36' : '#7b8b9e'}
            strokeWidth={major ? 2.6 : 1.2}
            strokeLinecap="round"
            transform={`rotate(${i * 30} 50 50)`}
          />
        );
      })}
      <line
        x1="50"
        y1="55"
        x2="50"
        y2="27"
        stroke="#0b1f36"
        strokeWidth="4.5"
        strokeLinecap="round"
        transform={`rotate(${hourDeg} 50 50)`}
      />
      <line
        x1="50"
        y1="56"
        x2="50"
        y2="16"
        stroke="#0b1f36"
        strokeWidth="2.8"
        strokeLinecap="round"
        transform={`rotate(${minuteDeg} 50 50)`}
      />
      <line
        x1="50"
        y1="60"
        x2="50"
        y2="13"
        stroke="#ef4444"
        strokeWidth="1.4"
        strokeLinecap="round"
        transform={`rotate(${secondDeg} 50 50)`}
      />
      <circle cx="50" cy="50" r="2.6" fill="#ef4444" />
      <circle cx="50" cy="50" r="1.1" fill="#ffffff" />
    </svg>
  );
}

export default function Clock({ className = '' }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const hours = now ? pad(now.getHours()) : '00';
  const minutes = now ? pad(now.getMinutes()) : '00';

  return (
    <a
      href="https://www.time.ir"
      target="_blank"
      rel="noopener noreferrer"
      title="ساعت و تقویم — time.ir"
      aria-label="ساعت و تقویم امروز"
      dir="rtl"
      className={`flex items-center gap-3 rounded-xl bg-gradient-to-br from-[#102a47] via-[#0d2340] to-[#091a30] px-3 py-2 text-white shadow-md ring-1 ring-white/10 transition hover:ring-amber-300/50 ${className}`}
    >
      <AnalogClock date={now} />
      <div className="flex flex-col leading-tight">
        <span
          dir="ltr"
          className={`flex items-center text-xl font-bold tracking-wider text-white tabular-nums ${
            now ? '' : 'invisible'
          }`}
        >
          <span>{toPersianDigits(hours)}</span>
          <Colon />
          <span>{toPersianDigits(minutes)}</span>
        </span>
        <span className="mt-0.5 whitespace-nowrap text-[11px] text-amber-200/90">
          {now
            ? `${weekdayFormatter.format(now)} ${persianDateFormatter.format(now)}`
            : 'در حال بارگذاری…'}
        </span>
        <span dir="ltr" className="whitespace-nowrap text-left text-[10px] tracking-wide text-slate-300/80">
          {now ? gregorianDateFormatter.format(now) : ' '}
        </span>
      </div>
    </a>
  );
}
