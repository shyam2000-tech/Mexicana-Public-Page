interface YearSelectorProps {
  years: number[];
  selectedYear: number | null;
  onChange: (year: number | null) => void;
}

export function YearSelector({
  years,
  selectedYear,
  onChange,
}: YearSelectorProps) {
  return (
    <div
      role="group"
      aria-label="Filter memories by year"
      className="no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-[#292929] bg-[#181818] p-1"
    >
      <button
        type="button"
        aria-pressed={selectedYear === null}
        onClick={() => onChange(null)}
        className={[
          'min-h-[36px] rounded px-3 py-1.5 text-xs sm:text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
          selectedYear === null
            ? 'bg-[#E64C36] text-[#F5F3EC]'
            : 'text-[#A3A3A3] hover:text-[#F5F3EC] hover:bg-[#202020]',
        ].join(' ')}
      >
        All Years
      </button>

      {years.map((year) => {
        const active = selectedYear === year;
        return (
          <button
            key={year}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(year)}
            className={[
              'min-h-[36px] rounded px-3 py-1.5 font-mono text-xs sm:text-[13px] font-medium tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
              active
                ? 'bg-[#E64C36] text-[#F5F3EC]'
                : 'text-[#A3A3A3] hover:text-[#F5F3EC] hover:bg-[#202020]',
            ].join(' ')}
          >
            {year}
          </button>
        );
      })}
    </div>
  );
}
