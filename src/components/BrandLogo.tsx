import ArticleFlowLogo from "./ArticleFlowLogo";

interface BrandLogoProps {
  className?: string;
  forceLight?: boolean;
  collapsed?: boolean;
  decorative?: boolean;
}

export default function BrandLogo({
  className = "",
  forceLight = false,
  collapsed = false,
  decorative = false,
}: BrandLogoProps) {
  return (
    <ArticleFlowLogo
      collapsed={collapsed}
      forceTheme={forceLight ? "light" : undefined}
      decorative={decorative}
      className={className}
    />
  );
}
