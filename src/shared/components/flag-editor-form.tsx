"use client";

import { Loader2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateFlagAction } from "@/server/actions/flags";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Separator } from "@/shared/components/ui/separator";
import { Slider } from "@/shared/components/ui/slider";
import { Switch } from "@/shared/components/ui/switch";
import type { Environment, OrgRole } from "@/shared/schemas/common";
import type {
  FeatureFlag,
  TargetingAttribute,
  TargetingOperator,
  TargetingRule,
} from "@/shared/schemas/flag";

type FlagEditorFormProps = {
  orgSlug: string;
  env: Environment;
  role: OrgRole;
  flag: FeatureFlag;
  onSaved?: () => void;
};

export function FlagEditorForm({ orgSlug, env, role, flag, onSaved }: FlagEditorFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [name, setName] = useState(flag.name);
  const [description, setDescription] = useState(flag.description);
  const [enabled, setEnabled] = useState(flag.enabled);
  const [rolloutPercentage, setRolloutPercentage] = useState(flag.rolloutPercentage);
  const [rules, setRules] = useState<TargetingRule[]>(flag.rules);

  const canMutate = role === "owner" || (role === "developer" && env === "staging");

  function handleAddRule() {
    const newRule: TargetingRule = {
      id: `rule-${Date.now().toString(36)}`,
      attribute: "plan",
      operator: "eq",
      values: ["enterprise"],
      serve: true,
    };
    setRules((prev) => [...prev, newRule]);
  }

  function handleRemoveRule(ruleId: string) {
    setRules((prev) => prev.filter((item) => item.id !== ruleId));
  }

  function handleUpdateRule(ruleId: string, patch: Partial<TargetingRule>) {
    setRules((prev) => prev.map((item) => (item.id === ruleId ? { ...item, ...patch } : item)));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateFlagAction({
        orgSlug,
        env,
        flagKey: flag.key,
        name,
        description,
        enabled,
        rolloutPercentage,
        rules,
      });

      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      toast.success(`Updated "${flag.key}" in ${env} and invalidated cache.`);
      router.refresh();
      onSaved?.();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {!canMutate ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden="true" />
          <div>
            <p className="font-medium">Read-only RBAC mode ({role})</p>
            <p className="text-amber-200/80">
              Submitting changes will be rejected by the DAL security guard and recorded in the
              Audit Log.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-black p-4">
        <div className="space-y-0.5">
          <Label htmlFor="editor-kill-switch" className="text-sm font-medium text-white">
            Master Kill-Switch
          </Label>
          <p className="text-xs text-zinc-400">
            When disabled, all SDK evaluations immediately return false.
          </p>
        </div>
        <Switch
          id="editor-kill-switch"
          checked={enabled}
          onCheckedChange={setEnabled}
          aria-label="Master kill-switch"
        />
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="editor-flag-name" className="text-zinc-200">
            Display Name
          </Label>
          <Input
            id="editor-flag-name"
            name="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="border-zinc-800 bg-black text-white"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="editor-flag-description" className="text-zinc-200">
            Description
          </Label>
          <Input
            id="editor-flag-description"
            name="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="border-zinc-800 bg-black text-white"
          />
        </div>
      </div>

      <Separator className="bg-zinc-800" />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-medium text-white">Progressive Rollout Percentage</Label>
          <Badge className="border-blue-500/40 bg-blue-500/15 font-mono text-blue-300">
            {rolloutPercentage}%
          </Badge>
        </div>
        <Slider
          min={0}
          max={100}
          step={1}
          value={[rolloutPercentage]}
          onValueChange={(values) => setRolloutPercentage(values[0] ?? 0)}
          aria-label="Rollout percentage"
        />
        <p className="text-xs text-zinc-400">
          Deterministic FNV-1a bucketing:{" "}
          <code className="font-mono">bucket(key:userId) &lt; {rolloutPercentage}</code>
        </p>
      </div>

      <Separator className="bg-zinc-800" />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-white">Attribute Targeting Rules</h3>
            <p className="text-xs text-zinc-400">
              Evaluated top-to-bottom before rollout bucketing.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddRule}
            className="border-zinc-800 bg-black text-zinc-200 hover:bg-zinc-900"
          >
            <Plus className="mr-1 size-3.5" aria-hidden="true" />
            Add Rule
          </Button>
        </div>

        {rules.length === 0 ? (
          <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            No attribute rules configured. Traffic falls through to percentage rollout.
          </p>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="space-y-3 rounded-lg border border-zinc-800 bg-black p-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={rule.attribute}
                    onValueChange={(value) =>
                      handleUpdateRule(rule.id, { attribute: value as TargetingAttribute })
                    }
                  >
                    <SelectTrigger className="border-zinc-800 bg-zinc-950 text-xs text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-100">
                      <SelectItem value="country">country</SelectItem>
                      <SelectItem value="plan">plan</SelectItem>
                      <SelectItem value="emailDomain">emailDomain</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={rule.operator}
                    onValueChange={(value) =>
                      handleUpdateRule(rule.id, { operator: value as TargetingOperator })
                    }
                  >
                    <SelectTrigger className="border-zinc-800 bg-zinc-950 text-xs text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-100">
                      <SelectItem value="eq">equals</SelectItem>
                      <SelectItem value="neq">not equals</SelectItem>
                      <SelectItem value="in">in list</SelectItem>
                      <SelectItem value="endsWith">endsWith</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    aria-label="Rule values (comma-separated)"
                    value={rule.values.join(", ")}
                    onChange={(event) => {
                      const nextValues = event.target.value
                        .split(",")
                        .map((part) => part.trim())
                        .filter(Boolean);
                      handleUpdateRule(rule.id, {
                        values: nextValues.length > 0 ? nextValues : [""],
                      });
                    }}
                    placeholder="US, CA"
                    className="border-zinc-800 bg-zinc-950 font-mono text-xs text-white"
                  />

                  <Select
                    value={rule.serve ? "true" : "false"}
                    onValueChange={(value) =>
                      handleUpdateRule(rule.id, { serve: value === "true" })
                    }
                  >
                    <SelectTrigger className="w-24 border-zinc-800 bg-zinc-950 text-xs text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-100">
                      <SelectItem value="true">Serve ON</SelectItem>
                      <SelectItem value="false">Serve OFF</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove targeting rule"
                    onClick={() => handleRemoveRule(rule.id)}
                    className="text-zinc-400 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        <Button
          type="submit"
          disabled={isPending}
          className="bg-blue-600 text-white hover:bg-blue-500"
        >
          {isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              Saving &amp; Invalidating Cache...
            </>
          ) : canMutate ? (
            "Save Changes"
          ) : (
            "Attempt Save (Test RBAC Guard)"
          )}
        </Button>
      </div>
    </form>
  );
}
