import React from "react";

/** Station-sign page heading: a thick rule in the role's colour, plain words. */
export default function PageHeader({
  title,
  description,
  accent = "border-brand",
  children,
}: {
  title: string;
  description: string;
  accent?: string;
  children?: React.ReactNode;
}) {
  return (
    <header
      className={`flex flex-wrap items-end justify-between gap-4 border-b-4 ${accent} pb-3`}
    >
      <div>
        <h1 className="text-3xl font-bold leading-tight text-ink sm:text-4xl">
          {title}
        </h1>
        <p className="mt-0.5 max-w-xl text-sm text-muted">{description}</p>
      </div>
      {children}
    </header>
  );
}
