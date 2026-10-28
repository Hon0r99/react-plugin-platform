export function PluginDisabled({ name }: { name: string }) {
  return (
    <div className="flex flex-col gap-2 p-6">
      <h1 className="text-xl font-semibold">{name} is turned off</h1>
      <p className="text-muted-foreground text-sm">
        An administrator has disabled this plugin, or limited it to other roles. Nothing
        you saved in it has been deleted.
      </p>
    </div>
  );
}
