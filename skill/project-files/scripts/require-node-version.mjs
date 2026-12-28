// Imported first by every script. The scripts run their main function only when
// `import.meta.main` is true. An older Node doesn't have it, so they would do
// nothing and report success.
if (import.meta.main === undefined) {
  console.error(`Node ${process.versions.node} is too old for the scripts in scripts/. Use Node 24.2 or later, or 22.18 or later on the 22 line.`);
  process.exit(1);
}
