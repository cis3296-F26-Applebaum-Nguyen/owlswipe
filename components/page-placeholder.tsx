import type { ReactNode } from "react";

import { BrandLogo } from "@/components/brand-logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type PagePlaceholderProps = {
  title: string;
  description: string;
  children?: ReactNode;
};

export function PagePlaceholder({
  title,
  description,
  children,
}: PagePlaceholderProps) {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <BrandLogo />
        <h1 className="text-4xl font-extrabold tracking-[-0.035em]">{title}</h1>
        <p className="max-w-2xl text-muted-foreground">{description}</p>
      </div>
      <Card className="border-dashed">
        <CardHeader>
          <CardTitle>Ready for implementation</CardTitle>
          <CardDescription>
            This route and its shared layout are in place for the page-specific ticket.
          </CardDescription>
        </CardHeader>
        {children ? <CardContent>{children}</CardContent> : null}
      </Card>
    </section>
  );
}
