import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  // Whitespace-nowrap: Badges should never wrap.
  // hover-elevate: adds subtle dark overlay on hover for interactive feedback
  "whitespace-nowrap inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium hover-elevate",
  {
    variants: {
      variant: {
        default:
          // M3 容器色标签（primary container）
          "border-transparent bg-md-primary-container text-md-on-primary-container",
        secondary:
          // Subtle filled badge for secondary information
          "border-transparent bg-md-secondary-container text-md-on-secondary-container",
        destructive:
          // M3 error container
          "border-transparent bg-md-error-container text-md-on-error-container",
        // Outline uses badge-outline variable to blend with parent background
        outline: "border-md-outline-variant bg-transparent text-md-on-surface-variant",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants }
