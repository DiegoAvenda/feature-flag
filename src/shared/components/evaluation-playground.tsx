"use client";

import { Check, Copy, Play, RefreshCw, RotateCw, Zap } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { rotateApiKeyAction } from "@/server/actions/flags";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Separator } from "@/shared/components/ui/separator";
import type { FlagEvaluationResult } from "@/shared/evaluator/evaluate-flag";
import type { Environment, OrgRole } from "@/shared/schemas/common";

type EvaluationPlaygroundProps = {
  orgSlug: string;
  env: Environment;
  role: OrgRole;
  initialApiKey: string | null;
  flagsSignature: string;
};

type EvaluateApiResponse = {
  env: Environment;
  cache: {
    status: "HIT" | "MISS";
    tag: string;
    cachedAt: string;
    latencyMs: number;
  };
  evaluations: FlagEvaluationResult[];
};

export function EvaluationPlayground({
  orgSlug,
  env,
  role,
  initialApiKey,
  flagsSignature,
}: EvaluationPlaygroundProps) {
  const [apiKey, setApiKey] = useState(initialApiKey ?? "");
  const [userId, setUserId] = useState("user-1042");
  const [country, setCountry] = useState("US");
  const [plan, setPlan] = useState("pro");
  const [emailDomain, setEmailDomain] = useState("acme.dev");
  const [result, setResult] = useState<EvaluateApiResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [isRotating, startRotateTransition] = useTransition();

  const runEvaluation = useCallback(async () => {
    if (!apiKey.trim()) {
      setErrorMessage("No SDK API key found for this environment.");
      return;
    }

    setIsEvaluating(true);
    setErrorMessage(null);

    try {
      const params = new URLSearchParams({
        userId: userId.trim() || "anonymous",
      });
      if (country.trim()) params.set("country", country.trim());
      if (plan.trim()) params.set("plan", plan.trim());
      if (emailDomain.trim()) params.set("emailDomain", emailDomain.trim());

      const response = await fetch(`/api/v1/evaluate?${params.toString()}`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey.trim(),
        },
        cache: "no-store",
      });

      const body = (await response.json()) as EvaluateApiResponse & { error?: string };
      if (!response.ok) {
        setErrorMessage(body.error ?? `Evaluation failed (${response.status})`);
        return;
      }

      setResult(body);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Network error during evaluation.");
    } finally {
      setIsEvaluating(false);
    }
  }, [apiKey, userId, country, plan, emailDomain]);

  useEffect(() => {
    if (apiKey && flagsSignature !== undefined) {
      void runEvaluation();
    }
  }, [apiKey, flagsSignature, runEvaluation]);

  async function handleCopyKey() {
    if (!apiKey) return;
    await navigator.clipboard.writeText(apiKey);
    setCopiedKey(true);
    toast.success("Copied SDK API key.");
    setTimeout(() => setCopiedKey(false), 1800);
  }

  function handleRotateKey() {
    startRotateTransition(async () => {
      const response = await rotateApiKeyAction({ orgSlug, env });
      if (!response.ok) {
        toast.error(response.error.message);
        return;
      }
      setApiKey(response.data.rawKey);
      toast.success(`Rotated ${env} SDK API key and logged to Audit Trail.`);
    });
  }

  return (
    <Card className="border-zinc-800 bg-zinc-950">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <Zap className="size-4 text-blue-400" aria-hidden="true" />
            Live Evaluation Playground
          </CardTitle>
          {result ? (
            <Badge
              data-testid="playground-cache-status"
              variant="outline"
              className={
                result.cache.status === "HIT"
                  ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-300"
                  : "border-blue-500/40 bg-blue-500/10 font-mono text-[11px] text-blue-300"
              }
            >
              CACHE {result.cache.status} · {result.cache.latencyMs}ms
            </Badge>
          ) : null}
        </div>
        <CardDescription className="text-xs text-zinc-400">
          Calls <code className="font-mono text-zinc-300">GET /api/v1/evaluate</code> with scoped{" "}
          <code className="font-mono text-zinc-300">x-api-key</code>.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-1.5 rounded-lg border border-zinc-800 bg-black p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {env} SDK Key
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleCopyKey}
                disabled={!apiKey}
                className="text-zinc-300 hover:bg-zinc-900 hover:text-white"
              >
                {copiedKey ? (
                  <Check className="mr-1 size-3 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="mr-1 size-3" aria-hidden="true" />
                )}
                Copy
              </Button>
              {role === "owner" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleRotateKey}
                  disabled={isRotating}
                  className="text-zinc-300 hover:bg-zinc-900 hover:text-white"
                >
                  <RotateCw
                    className={`mr-1 size-3 ${isRotating ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Rotate
                </Button>
              ) : null}
            </div>
          </div>
          <code className="block truncate font-mono text-xs text-blue-400">
            {apiKey || "No key seeded"}
          </code>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void runEvaluation();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="pg-userId" className="text-xs text-zinc-300">
                userId
              </Label>
              <Input
                id="pg-userId"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                className="h-8 border-zinc-800 bg-black font-mono text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pg-country" className="text-xs text-zinc-300">
                country
              </Label>
              <Input
                id="pg-country"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                className="h-8 border-zinc-800 bg-black font-mono text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pg-plan" className="text-xs text-zinc-300">
                plan
              </Label>
              <Input
                id="pg-plan"
                value={plan}
                onChange={(event) => setPlan(event.target.value)}
                className="h-8 border-zinc-800 bg-black font-mono text-xs text-white"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="pg-emailDomain" className="text-xs text-zinc-300">
                emailDomain
              </Label>
              <Input
                id="pg-emailDomain"
                value={emailDomain}
                onChange={(event) => setEmailDomain(event.target.value)}
                className="h-8 border-zinc-800 bg-black font-mono text-xs text-white"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={isEvaluating}
            className="w-full bg-blue-600 text-white hover:bg-blue-500"
          >
            {isEvaluating ? (
              <>
                <RefreshCw className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                Evaluating...
              </>
            ) : (
              <>
                <Play className="mr-1.5 size-3.5" aria-hidden="true" />
                Evaluate Context
              </>
            )}
          </Button>
        </form>

        <Separator className="bg-zinc-800" />

        {errorMessage ? (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {errorMessage}
          </p>
        ) : null}

        <div className="space-y-2" data-testid="playground-results">
          {result?.evaluations.map((item) => (
            <div key={item.key} className="rounded-lg border border-zinc-800 bg-black p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono font-medium text-white">{item.key}</code>
                <Badge
                  className={
                    item.value
                      ? "border-blue-500/40 bg-blue-500/15 font-mono text-[11px] text-blue-300"
                      : "border-zinc-700 bg-zinc-900 font-mono text-[11px] text-zinc-400"
                  }
                >
                  {item.value ? "ON" : "OFF"}
                </Badge>
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
                {item.reason === "KILL_SWITCH_OFF"
                  ? "Master kill-switch OFF -> false"
                  : item.reason === "RULE_MATCH"
                    ? `Matched rule (${item.matchedRuleId}) -> ${item.value ? "ON" : "OFF"}`
                    : `bucket ${item.bucket} ${item.value ? "<" : ">="} ${item.rolloutPercentage}% -> ${
                        item.value ? "ON" : "OFF"
                      }`}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
