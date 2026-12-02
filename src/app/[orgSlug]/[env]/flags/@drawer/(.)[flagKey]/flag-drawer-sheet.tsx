"use client";

import { useRouter } from "next/navigation";
import { FlagEditorForm } from "@/shared/components/flag-editor-form";
import { Badge } from "@/shared/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shared/components/ui/sheet";
import type { Environment, OrgRole } from "@/shared/schemas/common";
import type { FeatureFlag } from "@/shared/schemas/flag";

type FlagDrawerSheetProps = {
  orgSlug: string;
  env: Environment;
  role: OrgRole;
  flag: FeatureFlag;
};

export function FlagDrawerSheet({ orgSlug, env, role, flag }: FlagDrawerSheetProps) {
  const router = useRouter();

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          router.back();
        }
      }}
    >
      <SheetContent className="w-full overflow-y-auto border-l border-zinc-800 bg-zinc-950 text-zinc-50 sm:max-w-lg">
        <SheetHeader className="space-y-2 pb-4">
          <div className="flex items-center gap-2">
            <Badge className="border-blue-500/40 bg-blue-500/15 font-mono text-[11px] text-blue-300">
              {env}
            </Badge>
            <span className="font-mono text-xs text-zinc-400">{flag.key}</span>
          </div>
          <SheetTitle className="text-lg text-white">{flag.name}</SheetTitle>
          <SheetDescription className="text-zinc-400">
            Configure kill-switch, rollout percentage, and targeting rules. Reloading opens the full
            page view.
          </SheetDescription>
        </SheetHeader>

        <div className="px-4 pb-6">
          <FlagEditorForm
            orgSlug={orgSlug}
            env={env}
            role={role}
            flag={flag}
            onSaved={() => router.back()}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
