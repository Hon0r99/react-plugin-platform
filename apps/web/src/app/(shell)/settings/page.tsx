import { redirect } from "next/navigation";
import { describeSettings, resolveSettings } from "@repo/plugin-contract";
import { loadSettingLayers } from "@repo/core-plugins";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { getSession } from "@/core/auth/getSession";
import { canEditScope, settingsPluginsFor } from "./settingsAccess";
import { SettingsForm } from "./SettingsForm";

/**
 * Host-rendered settings for every enabled plugin that declares a
 * `settings` schema (ROADMAP E4, ADR-004). The form is built from the
 * schema; plugins ship no settings UI of their own.
 */
export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const canEditGlobal = canEditScope(session, "global");
  const sections = await Promise.all(
    (await settingsPluginsFor(session)).map(async plugin => {
      const layers = await loadSettingLayers(plugin.id, session.userId);
      return {
        plugin,
        fields: describeSettings(plugin.settings),
        mine: resolveSettings(plugin.settings, [layers.user, layers.global]),
        everyone: resolveSettings(plugin.settings, [layers.global]),
        hasMine: layers.user !== undefined,
        hasEveryone: layers.global !== undefined,
      };
    })
  );

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Preferences for your plugins. Anything you don&apos;t change follows the defaults.
        </p>
      </div>

      {sections.length === 0 && (
        <p className="text-muted-foreground text-sm">No plugin you use has settings yet.</p>
      )}

      {sections.map(s => (
        <Card key={s.plugin.id}>
          <CardHeader>
            <CardTitle>{s.plugin.name}</CardTitle>
            <CardDescription>
              {canEditGlobal
                ? "Your own values, and the defaults everyone else starts from."
                : "Your own values."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-8 md:grid-cols-2">
            <SettingsForm
              pluginId={s.plugin.id}
              scope="user"
              title="For me"
              fields={s.fields}
              values={s.mine}
              hasStored={s.hasMine}
              resetLabel="Use defaults"
            />
            {canEditGlobal && (
              <SettingsForm
                pluginId={s.plugin.id}
                scope="global"
                title="Defaults for everyone"
                fields={s.fields}
                values={s.everyone}
                hasStored={s.hasEveryone}
                resetLabel="Reset to built-in defaults"
              />
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
