"use client";

import { CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { verifyAuditChainAction } from "@/server/actions/audit";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import type { AuditEntry, AuditVerificationResult } from "@/shared/schemas/audit";

type AuditInspectorProps = {
  orgSlug: string;
  initialEntries: AuditEntry[];
  initialVerification: AuditVerificationResult;
};

export function AuditInspector({
  orgSlug,
  initialEntries,
  initialVerification,
}: AuditInspectorProps) {
  const [verification, setVerification] = useState(initialVerification);
  const [isPending, startTransition] = useTransition();

  function handleReverify() {
    startTransition(async () => {
      const result = await verifyAuditChainAction({ orgSlug });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }

      setVerification(result.data);
      if (result.data.valid) {
        toast.success(
          `SHA-256 chain verified across ${result.data.checkedCount} append-only records.`,
        );
      } else {
        toast.error(result.data.reason ?? "Audit chain tamper detected!");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Tamper-Evident Audit Log
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Append-only ledger where every mutation and RBAC rejection is cryptographically chained
            via SHA-256.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {verification.valid ? (
            <Badge
              data-testid="chain-integrity-badge"
              className="border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-300"
            >
              <ShieldCheck className="mr-1.5 size-4" aria-hidden="true" />
              Chain Integrity: Verified (SHA-256)
            </Badge>
          ) : (
            <Badge
              data-testid="chain-integrity-badge"
              className="border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs text-red-300"
            >
              <ShieldAlert className="mr-1.5 size-4" aria-hidden="true" />
              Chain Integrity: Tamper Detected
            </Badge>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handleReverify}
            disabled={isPending}
            className="border-zinc-800 bg-zinc-950 text-zinc-100 hover:bg-zinc-900"
          >
            <RefreshCw
              className={`mr-1.5 size-3.5 ${isPending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Re-verify Hashes
          </Button>
        </div>
      </div>

      <Card className="border-zinc-800 bg-zinc-950">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm text-white">
            <CheckCircle2
              className={`size-4 ${verification.valid ? "text-emerald-400" : "text-red-400"}`}
              aria-hidden="true"
            />
            Cryptographic Chain Summary
          </CardTitle>
          <CardDescription className="text-xs text-zinc-400">
            Formula:{" "}
            <code className="font-mono text-zinc-300">
              SHA256(previousHash + orgId + env + actorId + action + resourceKey +
              JSON.stringify(diff) + timestamp)
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-800 bg-black p-3">
            <span className="block text-zinc-500">Entries Verified</span>
            <span className="mt-1 block font-mono text-sm font-semibold text-white">
              {verification.checkedCount}
            </span>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-black p-3 sm:col-span-2">
            <span className="block text-zinc-500">Head SHA-256 Hash</span>
            <code className="mt-1 block truncate font-mono text-xs text-blue-400">
              {verification.headHash ?? "GENESIS"}
            </code>
          </div>
          {!verification.valid && verification.reason ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200 sm:col-span-3">
              {verification.reason}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-zinc-800 bg-zinc-950">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-zinc-800 hover:bg-transparent">
                <TableHead scope="col" className="text-zinc-400">
                  Timestamp
                </TableHead>
                <TableHead scope="col" className="text-zinc-400">
                  Actor &amp; Role
                </TableHead>
                <TableHead scope="col" className="text-zinc-400">
                  Action
                </TableHead>
                <TableHead scope="col" className="text-zinc-400">
                  Resource
                </TableHead>
                <TableHead scope="col" className="text-zinc-400">
                  Diff
                </TableHead>
                <TableHead scope="col" className="text-zinc-400">
                  Chain Link (prev → hash)
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {initialEntries.length === 0 ? (
                <TableRow className="border-zinc-800">
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-zinc-500">
                    No audit entries recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                initialEntries.map((entry) => (
                  <TableRow key={entry.id} className="border-zinc-800/80">
                    <TableCell className="font-mono text-xs text-zinc-400">
                      {new Date(entry.timestamp).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <span className="block text-xs text-zinc-100">{entry.actorEmail}</span>
                        <Badge
                          variant="outline"
                          className="border-zinc-700 bg-black font-mono text-[10px] text-zinc-300"
                        >
                          {entry.actorRole}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          entry.action === "authz.denied"
                            ? "border-red-500/40 bg-red-500/15 font-mono text-[11px] text-red-300"
                            : "border-blue-500/40 bg-blue-500/10 font-mono text-[11px] text-blue-300"
                        }
                      >
                        {entry.action}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <code className="block font-mono text-xs text-white">
                          {entry.resourceKey}
                        </code>
                        <span className="font-mono text-[10px] text-zinc-500">{entry.env}</span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <code className="block truncate font-mono text-[11px] text-zinc-300">
                        {JSON.stringify(entry.diff)}
                      </code>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-zinc-400">
                      <span className="text-zinc-500">{entry.previousHash.slice(0, 8)}</span>
                      <span aria-hidden="true" className="mx-1 text-zinc-600">
                        →
                      </span>
                      <span className="text-blue-400">{entry.hash.slice(0, 12)}</span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
