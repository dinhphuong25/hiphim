export default function RootLoading() {
  return (
    <>
      <div className="fixed top-0 left-0 right-0 h-[2.5px] bg-brand-green shadow-[0_0_12px_rgba(34,197,94,0.9)] z-[999] animate-pulse pointer-events-none" />
      {/* Reserve full viewport height during SSR streaming so Footer never shifts into viewport (CLS = 0) */}
      <div className="min-h-screen w-full" aria-hidden="true" />
    </>
  );
}
