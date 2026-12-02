"use client";

import { ChevronRight, Lock, Plus, Search, SlidersHorizontal, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { createFlagAction, toggleFlagAction } from "@/server/actions/flags";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Slider } from "@/shared/components/ui/slider";
import { Switch } from "@/shared/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import type { Environment, OrgRole } from "@/shared/schemas/common";
import type { FeatureFlag } from "@/shared/schemas/flag";

type FlagsWorkspaceProps = {
  orgSlug: string;
  env: Environment;
  role: OrgRole;
  initialFlags: FeatureFlag[];
  playgroundSlot?: React.ReactNode;
};

type OptimisticFlagAction = {
  flagKey: string;
  enabled: boolean;
};

export function FlagsWorkspace({
  orgSlug,
  env,
  role,
  initialFlags,
  playgroundSlot,
}: FlagsWorkspaceProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newRollout, setNewRollout] = useState(25);
  const [isMutating, startTransition] = useTransition();

  const [optimisticFlags, applyOptimisticToggle] = useOptimistic<
    FeatureFlag[],
    OptimisticFlagAction
  >(initialFlags, (currentFlags, action) =>
    currentFlags.map((flag) =>
      flag.key === action.flagKey ? { ...flag, enabled: action.enabled } : flag,
    ),
  );

  const canMutate = role === "owner" || (role === "developer" && env === "staging");

  const filteredFlags = optimisticFlags.filter((flag) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return true;
    }
    return (
      flag.key.toLowerCase().includes(query) ||
      flag.name.toLowerCase().includes(query) ||
      flag.description.toLowerCase().includes(query)
    );
  });

  function handleOptimisticToggle(flag: FeatureFlag, nextEnabled: boolean) {
    startTransition(async () => {
      applyOptimisticToggle({ flagKey: flag.key, enabled: nextEnabled });

      const result = await toggleFlagAction({
        orgSlug,
        env,
        flagKey: flag.key,
        enabled: nextEnabled,
      });

      if (!result.ok) {
        toast.error(result.error.message);
        router.refresh();
        return;
      }

      toast.success(
        `${flag.key} (${env}) ${nextEnabled ? "enabled" : "killed"} · Cache invalidated`,
      );
      router.refresh();
    });
  }

  function handleCreateFlag(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createFlagAction({
        orgSlug,
        env,
        key: newKey.trim().toLowerCase(),
        name: newName.trim(),
        description: newDescription.trim(),
        enabled: false,
        rolloutPercentage: newRollout,
        rules: [],
      });

      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      toast.success(`Created flag "${result.data.key}" in ${env}.`);
      setCreateOpen(false);
      setNewKey("");
      setNewName("");
      setNewDescription("");
      setNewRollout(25);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Feature Flags</h1>
            <Badge className="border-blue-500/40 bg-blue-500/15 font-mono text-xs text-blue-300">
              {env}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            0ms optimistic kill-switches backed by{" "}
            <code className="font-mono text-zinc-300">&apos;use cache&apos;</code>,{" "}
            <code className="font-mono text-zinc-300">updateTag()</code>, and SHA-256 audit logging.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!canMutate ? (
            <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300">
              <Lock className="mr-1.5 size-3" aria-hidden="true" />
              {role} · Read-Only in {env}
            </Badge>
          ) : null}

          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button type="button" className="bg-blue-600 text-white hover:bg-blue-500">
                <Plus className="mr-1.5 size-4" aria-hidden="true" />
                New Flag
              </Button>
            </DialogTrigger>
            <DialogContent className="border-zinc-800 bg-zinc-950 text-zinc-50">
              <DialogHeader>
                <DialogTitle className="text-white">Create Feature Flag</DialogTitle>
                <DialogDescription className="text-zinc-400">
                  Creates a scoped flag in <code className="font-mono text-blue-400">{env}</code>.
                  Default kill-switch starts OFF.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateFlag} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="create-flag-key" className="text-zinc-200">
                    Flag Key
                  </Label>
                  <Input
                    id="create-flag-key"
                    name="key"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="streaming-search-v2"
                    value={newKey}
                    onChange={(event) => setNewKey(event.target.value)}
                    className="border-zinc-800 bg-black font-mono text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="create-flag-name" className="text-zinc-200">
                    Display Name
                  </Label>
                  <Input
                    id="create-flag-name"
                    name="name"
                    required
                    placeholder="Streaming Search v2"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    className="border-zinc-800 bg-black text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="create-flag-desc" className="text-zinc-200">
                    Description
                  </Label>
                  <Input
                    id="create-flag-desc"
                    name="description"
                    placeholder="Enables incremental search results."
                    value={newDescription}
                    onChange={(event) => setNewDescription(event.target.value)}
                    className="border-zinc-800 bg-black text-white"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-zinc-200">Initial Rollout</Label>
                    <span className="font-mono text-xs text-blue-400">{newRollout}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    step={5}
                    value={[newRollout]}
                    onValueChange={(values) => setNewRollout(values[0] ?? 0)}
                    aria-label="Initial rollout percentage"
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateOpen(false)}
                    className="border-zinc-800 bg-black text-zinc-300"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isMutating}
                    className="bg-blue-600 text-white hover:bg-blue-500"
                  >
                    Create Flag
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <search>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Filter flags by key or name"
                placeholder="Filter flags by key, name, or description..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="border-zinc-800 bg-zinc-950 pl-9 text-white placeholder:text-zinc-500"
              />
            </div>
          </search>

          <Card className="overflow-hidden border-zinc-800 bg-zinc-950">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-zinc-800 hover:bg-transparent">
                    <TableHead scope="col" className="text-zinc-400">
                      Flag
                    </TableHead>
                    <TableHead scope="col" className="text-zinc-400">
                      Kill-Switch
                    </TableHead>
                    <TableHead scope="col" className="text-zinc-400">
                      Rollout
                    </TableHead>
                    <TableHead scope="col" className="text-zinc-400">
                      Rules
                    </TableHead>
                    <TableHead scope="col" className="text-right text-zinc-400">
                      Inspect
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFlags.length === 0 ? (
                    <TableRow className="border-zinc-800">
                      <TableCell colSpan={5} className="py-10 text-center text-sm text-zinc-500">
                        No feature flags match your filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredFlags.map((flag) => (
                      <TableRow
                        key={flag.key}
                        className="border-zinc-800/80 transition-colors hover:bg-zinc-900/50"
                      >
                        <TableCell className="py-3.5">
                          <Link
                            href={`/${orgSlug}/${env}/flags/${flag.key}`}
                            className="group block space-y-0.5"
                          >
                            <span className="flex items-center gap-2 font-medium text-white group-hover:text-blue-400">
                              {flag.name}
                            </span>
                            <code className="block font-mono text-xs text-zinc-400">
                              {flag.key}
                            </code>
                          </Link>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <Switch
                              data-testid={`toggle-${flag.key}`}
                              checked={flag.enabled}
                              aria-label={`Toggle ${flag.key}`}
                              onCheckedChange={(checked) => handleOptimisticToggle(flag, checked)}
                            />
                            <Badge
                              variant="outline"
                              className={
                                flag.enabled
                                  ? "border-blue-500/40 bg-blue-500/10 font-mono text-[11px] text-blue-300"
                                  : "border-zinc-800 bg-black font-mono text-[11px] text-zinc-500"
                              }
                            >
                              {flag.enabled ? "ON" : "OFF"}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-blue-500 transition-all"
                                style={{ width: `${flag.rolloutPercentage}%` }}
                              />
                            </div>
                            <span className="font-mono text-xs text-zinc-300">
                              {flag.rolloutPercentage}%
                            </span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <Badge
                            variant="outline"
                            className="border-zinc-800 bg-black font-mono text-[11px] text-zinc-300"
                          >
                            <SlidersHorizontal
                              className="mr-1 size-3 text-zinc-500"
                              aria-hidden="true"
                            />
                            {flag.rules.length}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          <Link
                            href={`/${orgSlug}/${env}/flags/${flag.key}`}
                            aria-label={`Inspect ${flag.key}`}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-black px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-blue-500/40 hover:text-white"
                          >
                            Configure
                            <ChevronRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <aside aria-label="Live Evaluation Playground" className="lg:col-span-4">
          {playgroundSlot ?? (
            <Card className="border-zinc-800 bg-zinc-950">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-white">
                  <Zap className="size-4 text-blue-400" aria-hidden="true" />
                  Live Evaluation Playground
                </CardTitle>
                <CardDescription className="text-zinc-400">
                  Wired to <code className="font-mono text-zinc-300">GET /api/v1/evaluate</code> in
                  Phase 4.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
