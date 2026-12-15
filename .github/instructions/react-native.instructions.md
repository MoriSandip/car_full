---
applyTo: "**/*.{tsx,ts,jsx,js},**/android/**/*,**/ios/**/*"
---

# React Native instructions

- Preserve existing Android and iOS behavior; check platform-specific branches before editing shared code.
- Trace screen → component → state/store → API → backend flow before changing behavior.
- Preserve dynamic form metadata, field names/IDs, validation, payload construction, and backend-driven configuration.
- Reuse existing components, hooks, utilities, theme tokens, and installed packages.
- Do not add npm packages, native modules, permissions, pods, Gradle plugins, or config changes without approval.
- Avoid changing navigation routes, deep links, persisted keys, Redux state shape, or API payloads unless explicitly requested.
- Handle component cleanup: listeners, timers, subscriptions, camera sessions, file handles, and temporary files.
- Consider Android/iOS permissions and version differences.
- Keep images/files memory-efficient; avoid unnecessary base64 duplication and large synchronous work on the JS thread.
- Test the affected platform and state clearly if the other platform was not tested.
