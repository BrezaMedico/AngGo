"use client";

import { CircleNotch } from "@phosphor-icons/react";
import React from "react";

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <CircleNotch
      size={size}
      weight="bold"
      className="animate-spin text-current"
      aria-hidden="true"
    />
  );
}

