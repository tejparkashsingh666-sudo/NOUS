# NOUS 0.3 — Manual QA checklist

- [ ] Load the app over localhost; verify no console errors.
- [ ] Submit an empty prompt; verify validation message.
- [ ] Submit a normal prompt; verify all five panels render and synthesis appears.
- [ ] Submit the same prompt twice; verify deterministic node text.
- [ ] Verify the interface labels all outputs as simulated.
- [ ] Edit identity and principles; reload; verify persistence.
- [ ] Export archive; clear memory; import archive; verify records return.
- [ ] Delete one memory; verify only that record disappears.
- [ ] Clear all memory after exporting a backup.
- [ ] Test narrow mobile viewport and desktop viewport.
- [ ] Serve over localhost; install PWA where supported; test offline after first successful cache.
- [ ] Inspect localStorage; verify no API keys or remote identifiers are present.
