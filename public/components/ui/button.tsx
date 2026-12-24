import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] text-sm font-bold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF863E] cursor-pointer min-h-[40px]",
  {
    variants: {
      variant: {
        default:
          "bg-[#EF863E] text-[#14265B] hover:bg-[#D9702A] shadow-sm",
        primaryDark:
          "bg-[#14265B] text-white hover:bg-[#0E1B42] shadow-sm",
        secondary:
          "border-2 border-[#14265B] bg-transparent text-[#14265B] hover:bg-[#E6EAF4]",
        secondaryLight:
          "border-2 border-white bg-transparent text-white hover:bg-white/10",
        outline:
          "border border-[#E5E7EB] bg-white text-[#1E293B] hover:bg-[#F5F6FA]",
        ghost: "bg-transparent text-[#14265B] hover:bg-[#E6EAF4]",
        destructive:
          "bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-sm",
        link: "text-[#14265B] underline decoration-[#EF863E] decoration-2 underline-offset-4 hover:text-[#1F3A7A] p-0 h-auto min-h-0",
      },
      size: {
        default: "px-4 py-2",
        sm: "min-h-[36px] pointer-coarse:min-h-10 px-3 text-xs",
        lg: "min-h-[46px] px-6 text-base",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
