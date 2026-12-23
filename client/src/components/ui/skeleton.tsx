import React from "react";

export interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = "" }) => (
  <div
    className={`animate-pulse rounded bg-muted-foreground/20 ${className}`}
    aria-hidden="true"
  />
);

export default Skeleton;
