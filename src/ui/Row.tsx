interface RowProps {
  label: string;
  value: string;
}

/** One labelled figure in a dossier. Shared by every panel so they read alike. */
export function Row({ label, value }: RowProps) {
  return (
    <div className="flex items-baseline justify-between gap-5 border-b border-white/[0.06] py-2 last:border-b-0">
      <dt className="text-[11px] font-normal tracking-wide text-white/48">{label}</dt>
      <dd className="text-right text-[12.5px] font-medium tabular-nums text-white/90">{value}</dd>
    </div>
  );
}
