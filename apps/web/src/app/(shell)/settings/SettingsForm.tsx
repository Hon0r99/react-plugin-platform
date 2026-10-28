"use client";

import { useState, useTransition } from "react";
import type { SettingsField, SettingsValues } from "@repo/plugin-contract";
import type { SettingsScope } from "@repo/core-plugins";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { resetSettings, saveSettings, type SettingsActionResult } from "./actions";

type Draft = Record<string, string | boolean>;

/** Inputs hold strings; convert back to the field's type on submit. */
function toDraft(fields: SettingsField[], values: SettingsValues): Draft {
  return Object.fromEntries(
    fields.map(f => {
      const v = values[f.key];
      return [f.key, f.type === "boolean" ? v === true : String(v ?? "")];
    })
  );
}

function fromDraft(fields: SettingsField[], draft: Draft): SettingsValues {
  return Object.fromEntries(
    fields.map(f => {
      const v = draft[f.key];
      if (f.type === "number" || f.type === "integer") {
        // "" -> NaN on purpose: the schema rejects it with a clear message.
        return [f.key, v === "" ? Number.NaN : Number(v)];
      }
      return [f.key, v];
    })
  );
}

export function SettingsForm({
  pluginId,
  scope,
  title,
  fields,
  values,
  hasStored,
  resetLabel,
}: {
  pluginId: string;
  scope: SettingsScope;
  title: string;
  fields: SettingsField[];
  values: SettingsValues;
  hasStored: boolean;
  resetLabel: string;
}) {
  const [draft, setDraft] = useState(() => toDraft(fields, values));
  // After a save or reset the server re-renders with new `values`; adopt
  // them without remounting, so the "Saved." message survives.
  const valuesKey = JSON.stringify(values);
  const [syncedKey, setSyncedKey] = useState(valuesKey);
  if (syncedKey !== valuesKey) {
    setSyncedKey(valuesKey);
    setDraft(toDraft(fields, values));
  }
  const [result, setResult] = useState<SettingsActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const fieldErrors = result && !result.ok && "fieldErrors" in result ? result.fieldErrors : {};
  const formError = result && !result.ok && "error" in result ? result.error : null;
  const idPrefix = `${pluginId}-${scope}`;

  function run(action: () => Promise<SettingsActionResult>) {
    startTransition(async () => setResult(await action()));
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={e => {
        e.preventDefault();
        run(() => saveSettings(pluginId, scope, fromDraft(fields, draft)));
      }}
    >
      <h3 className="text-sm font-semibold">{title}</h3>

      {fields.map(field => {
        const id = `${idPrefix}-${field.key}`;
        const error = fieldErrors[field.key];
        const set = (v: string | boolean) => setDraft(d => ({ ...d, [field.key]: v }));

        return (
          <div key={field.key} className="flex flex-col gap-1.5">
            {field.type === "boolean" ? (
              <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                  id={id}
                  checked={draft[field.key] === true}
                  onCheckedChange={v => set(v === true)}
                />
                {field.label}
              </label>
            ) : (
              <>
                <Label htmlFor={id}>{field.label}</Label>
                {field.type === "enum" ? (
                  <select
                    id={id}
                    className="border-input bg-background h-9 rounded-md border px-3 text-sm"
                    value={String(draft[field.key])}
                    onChange={e => set(e.target.value)}
                  >
                    {field.options.map(o => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={id}
                    type={field.type === "string" ? "text" : "number"}
                    step={field.type === "integer" ? 1 : field.type === "number" ? "any" : undefined}
                    min={field.type === "string" ? undefined : field.minimum}
                    max={field.type === "string" ? undefined : field.maximum}
                    maxLength={field.type === "string" ? field.maxLength : undefined}
                    value={String(draft[field.key])}
                    onChange={e => set(e.target.value)}
                    aria-invalid={error ? true : undefined}
                  />
                )}
              </>
            )}
            {field.description && (
              <p className="text-muted-foreground text-xs">{field.description}</p>
            )}
            {error && <p className="text-destructive text-xs">{error}</p>}
          </div>
        );
      })}

      {formError && <p className="text-destructive text-sm">{formError}</p>}
      {result?.ok && <p className="text-muted-foreground text-sm">Saved.</p>}

      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {hasStored && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => resetSettings(pluginId, scope))}
          >
            {resetLabel}
          </Button>
        )}
      </div>
    </form>
  );
}
