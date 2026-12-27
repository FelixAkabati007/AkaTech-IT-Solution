import React from "react";
import { cn } from "@lib/utils";

export const Logo = ({ className }) => (
  <div className={cn("flex items-center justify-center relative", className)}>
    <picture className="w-full h-full">
      <source srcSet="/logo.webp" type="image/webp" />
      <img
        src="/logo.png"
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
