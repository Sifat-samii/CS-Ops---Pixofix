import Image from "next/image";

const SIZES = {
  sm: 32,
  md: 40,
  lg: 88,
} as const;

export function BrandLogo({
  priority = false,
  size = "md",
}: {
  priority?: boolean;
  size?: keyof typeof SIZES;
}) {
  const px = SIZES[size];
  return (
    <Image
      alt="TUUO"
      className="object-contain"
      height={px}
      priority={priority}
      src="/tuuo-logo.png"
      width={px}
    />
  );
}
