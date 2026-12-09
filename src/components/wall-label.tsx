import type { ReactNode } from "react";

/**
 * A museum wall label: kicker, title, an italic meta line, then the body.
 * Server component; used on the entrance, the permalinks and the dialogs.
 */
export function WallLabel({
  as: Tag = "section",
  id,
  kicker,
  title,
  meta,
  children,
  heading = "h2",
  className = "",
}: {
  as?: "section" | "main" | "div" | "article";
  id?: string;
  kicker?: string;
  title?: string;
  meta?: string;
  children?: ReactNode;
  heading?: "h1" | "h2";
  className?: string;
}) {
  const Heading = heading;
  return (
    <Tag id={id} className={`wall-label ${className}`.trim()} aria-labelledby={title && id ? `${id}-title` : undefined}>
      {kicker ? <p className="caption">{kicker}</p> : null}
      {title ? <Heading id={id ? `${id}-title` : undefined}>{title}</Heading> : null}
      {meta ? <p className="meta">{meta}</p> : null}
      {children}
    </Tag>
  );
}
