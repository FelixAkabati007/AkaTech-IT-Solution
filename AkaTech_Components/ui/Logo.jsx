import React from "react";
import { cn } from "@lib/utils";

export const Logo = ({ className, ...props }) => (
  <div
    className={cn("flex items-center justify-center relative", className)}
    {...props}
  >
    <picture className="w-full h-full">
      <source
        srcSet="/logo.webp 1x, /logo-2x.webp 2x"
        type="image/webp"
      />
      <img
        src="/logo.png"
        srcSet="/logo.png 1x, /logo-2x.png 2x"
        alt="AkaTech Logo"
        width="64"
        height="64"
        className="w-full h-full object-contain"
        loading="eager"
        decoding="async"
      />
    </picture>
  </div>
);
