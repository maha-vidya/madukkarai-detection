export function Footer() {
  return (
    <footer className="border-t border-border/60 bg-card/40 px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-[1440px] gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
        <p className="font-medium text-foreground">ASTROX AI Drone Detection Dashboard</p>
        <p className="font-mono">Version 1.0 · Powered by YOLO11</p>
        <p>Built with React + Tailwind CSS</p>
      </div>
    </footer>
  );
}