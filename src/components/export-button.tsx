interface ExportButtonProps {
  meetingId: string;
}

export function ExportButton({ meetingId }: ExportButtonProps) {
  const href = `/api/export/${encodeURIComponent(meetingId)}`;

  return (
    <a
      href={href}
      download
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-muted hover:bg-line/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
    >
      <svg
        width={14}
        height={14}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M4 19h16" />
      </svg>
      <span>Export Markdown</span>
    </a>
  );
}
