export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icon.png"
      alt="GORESQ"
      width={size}
      height={size}
      className="object-contain"
    />
  );
}
