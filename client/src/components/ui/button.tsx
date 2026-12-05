import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[14px] leading-[18px] font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-line-subtle disabled:text-ink-faint disabled:border-line-subtle [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-[18px] shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface aria-invalid:border-danger aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        default:
          "bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-active",
        destructive:
          "bg-danger-fill text-white hover:bg-danger-fill-hover active:bg-danger-fill-hover",
        destructiveSoft:
          "border border-danger-line bg-surface text-danger hover:bg-danger-bg active:bg-danger-bg",
        outline:
          "border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2 active:bg-surface-3",
        secondary:
          "border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2 active:bg-surface-3",
        tertiary:
          "bg-transparent text-brand-ink hover:bg-brand-soft active:bg-brand-soft-2 disabled:bg-transparent",
        ghost:
          "bg-transparent text-ink-2 hover:bg-surface-2 hover:text-ink active:bg-surface-3 disabled:bg-transparent",
        link: "h-auto bg-transparent px-0 text-brand-ink underline-offset-4 hover:underline disabled:bg-transparent",
      },
      size: {
        default: "h-10 px-4 has-[>svg]:px-3.5",
        sm: "h-9 gap-1.5 px-3.5 text-xs leading-4 has-[>svg]:px-2.5 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-11 px-5 text-[15px] leading-5",
        icon: "size-10",
        "icon-sm": "size-9 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
