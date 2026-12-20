/** OVERTHROWN logo: the owner's own artwork (public/assets/brand/overthrown-logo.webp), shown exactly as supplied. */
const LOGO_URL = `${import.meta.env.BASE_URL}assets/brand/overthrown-logo.webp`;

export function Logo({ size = 1 }: { size?: number; tagline?: boolean }) {
  return (
    <div className="logo" style={{ transform: `scale(${size})` }}>
      <img src={LOGO_URL} width={900} height={399} alt="Overthrown" draggable={false} />
    </div>
  );
}
