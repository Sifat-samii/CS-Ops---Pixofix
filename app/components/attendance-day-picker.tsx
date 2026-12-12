"use client";

import { CalendarDays, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function AttendanceDayPicker({ initialDate }: { initialDate: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const inputRef = useRef<HTMLInputElement>(null);

  function chooseDate(value: string) {
    setSelectedDate(value);
    if (!value) return;
    setOpen(false);
    router.push(`/attendance?date=${value}`);
  }

  return (
    <div className="relative">
      <button aria-expanded={open} aria-haspopup="dialog" className="ui-btn px-3 py-2 text-xs" onClick={() => setOpen((value) => !value)} type="button">
        <CalendarDays aria-hidden size={14} />
        Day board
      </button>
      {open ? (
        <div aria-label="Choose attendance date" className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-border bg-card p-4 shadow-xl shadow-black/10" role="dialog">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-sm font-semibold text-text-primary">Choose attendance date</p><p className="mt-1 text-xs leading-5 text-muted">Choose a date to view its attendance board.</p></div>
            <button aria-label="Close date picker" className="ui-icon-btn h-7 w-7" onClick={() => setOpen(false)} type="button"><X aria-hidden size={14} /></button>
          </div>
          <label className="mt-4 block text-xs font-semibold text-text-primary" htmlFor="attendance-board-date">Attendance date</label>
          <input className="mt-2 w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm text-text-primary outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20" id="attendance-board-date" max={initialDate} onChange={(event) => chooseDate(event.target.value)} ref={inputRef} type="date" value={selectedDate} />
          <button className="mt-3 text-xs font-semibold text-accent hover:underline" onClick={() => { setSelectedDate(initialDate); chooseDate(initialDate); }} type="button">Go to today</button>
        </div>
      ) : null}
    </div>
  );
}

