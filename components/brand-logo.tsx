import Image from "next/image";

import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
  size?: "sm" | "md" | "lg";
};

const sizes = {
  sm: { icon: 28, text: "text-lg" },
  md: { icon: 36, text: "text-[1.4rem]" },
  lg: { icon: 44, text: "text-[1.75rem]" },
} as const;

/** The owl mark plus the wordmark. The tagline is left off: it can't be read at UI sizes. */
export function BrandLogo({ className, priority = false, size = "md" }: BrandLogoProps) {
  const { icon, text } = sizes[size];

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Image alt="" height={icon} priority={priority} src="/brand/owlswipe-icon.svg" width={icon} />
      <span className={cn("font-extrabold leading-none tracking-[-0.03em]", text)}>
        <span className="text-primary">Owl</span>
        <span className="text-foreground">Swipe</span>
      </span>
    </span>
  );
}
