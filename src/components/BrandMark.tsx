import React from "react";

export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kinetixGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="10"
        fill="url(#kinetixGrad)"
        fillOpacity="0.14"
        stroke="url(#kinetixGrad)"
        strokeWidth="1.5"
      />
      <path
        d="M14 11.2C14 10.35 14.95 9.85 15.65 10.32L25.25 16.72C25.88 17.14 25.88 18.06 25.25 18.48L15.65 24.88C14.95 25.35 14 24.85 14 24V11.2Z"
        fill="url(#kinetixGrad)"
      />
      <path
        d="M11 12.5V22.7"
        stroke="#E4E4E7"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
    </svg>
  );
}
