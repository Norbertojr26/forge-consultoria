export function WorkoutDayThumb({ letter, size = "md" }: { letter: string; size?: "sm" | "md" | "lg" }) {
  const sizeClass = size === "sm" ? "h-14 w-14 text-2xl" : size === "lg" ? "h-24 w-24 text-5xl" : "h-20 w-20 text-4xl";
  return (
    <div
      className={`relative flex items-center justify-center rounded-xl overflow-hidden shrink-0 ${sizeClass}`}
      style={{
        backgroundImage:
          "linear-gradient(135deg, #ffb27a 0%, #ff8a3d 35%, #ff5b14 65%, #c73a00 100%)",
      }}
    >
      {/* grain overlay sutil pra textura industrial FORGE */}
      <div
        className="absolute inset-0 opacity-[0.12] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")",
        }}
      />
      <span
        className="relative font-black text-white tracking-tight leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
        style={{ fontFamily: '"Archivo Black", Archivo, sans-serif' }}
      >
        {letter.toUpperCase()}
      </span>
    </div>
  );
}
