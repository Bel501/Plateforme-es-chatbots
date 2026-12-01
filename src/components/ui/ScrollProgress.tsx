interface ScrollProgressProps {
  progress: number;
}

export default function ScrollProgress({ progress }: ScrollProgressProps) {
  const pct = Math.min(100, Math.max(0, progress * 100));

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-slate-200/80 dark:bg-slate-900/70"
    >
      <div
        className="h-full bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 dark:from-violet-500 dark:via-blue-500 dark:to-cyan-400 transition-[width] duration-75"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
