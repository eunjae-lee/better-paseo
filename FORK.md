# Maintained fork

This is [eunjae-lee's thin maintained fork](https://github.com/eunjae-lee/better-paseo) of [RoundRedDot/better-paseo](https://github.com/RoundRedDot/better-paseo).

## Upstream baseline and local patch

The tracked upstream baseline is `1b468bef45246f173adfcef49dc22b334ae0b646` on upstream `main`.
The local patch comes from `f0beef5448a07a39bcd86b5d957ad62bfe3cd161` and `5fde820c324b7a5d4ad7ec77e2dba80c8bf58e37`.
[Upstream PR #59](https://github.com/RoundRedDot/better-paseo/pull/59) proposes the Agent steps button option.

The patch adds a persisted `showTimelineLevelPill` preference, defaulting to `true`, independently of `timelineLevel`.
The switch sits with the Agent steps selector in General settings in English and Simplified Chinese.
Disabling chat hides the selector but leaves the switch reachable.
Hiding the composer button does not change the level or disable `/bp-timeline`.
The plugin keeps its original runtime ID, `better-paseo`, and its upstream package name, version, and manifest.

The fork also backports upstream's iOS native Markdown warm-up and fallback fix (`1183c70d7dac58ff6eaad24dc28410a53df89cad`). The backport uses `EnrichedMarkdown` for all iOS prose so it does not depend on the unregistered `EnrichedMarkdownText` view. Drop this backport when syncing to a baseline that includes the fix.

## Maintenance policy

Fork `main` contains only reviewed, tested updates.
Upstream updates are integrated deliberately, with this baseline updated after review and validation.
There is no automatic upstream synchronization or live deployment.
Remove the local patch when upstream provides the same behavior.

## Repository validation

Read [the development guide](docs/development.md) before running commands.
Install the locked development dependencies and run the focused deterministic checks:

```bash
npm ci --include=dev --no-audit --no-fund
npm test -- test/unit/details-settings.test.ts test/unit/settings-preview-typography.test.tsx test/unit/settings-strings.test.ts test/unit/timeline-level-control.test.ts test/unit/preferences.test.ts test/unit/startup-preferences.test.ts
npm run typecheck
git diff HEAD --check
```

Before promoting an update to fork `main`, also run `npm test` and review the diff.
Run the development guide's Hermes and install-build checks when preparing a runtime installation.
Verify the actual compact and desktop UI separately. Unit tests and typechecking do not establish live UI behavior.
These checks do not require model or provider calls.

## Update sources and rollback

The plugin's automatic check reads the upstream marketplace metadata. It checks for updates, not installs them.
`server/update-check.ts` only accepts the original upstream Git remote and marketplace identity.
A Git install from this fork reports an unsupported update-check source. A directory install reports a local source.
The checker rejects cached upstream results when the installation remote changes.

For supported upstream installs, the Version page offers `paseo plugin update better-paseo`.
Its terminal action queues that command for the user to run. It does not execute the update.
The command names the runtime ID, not a hard-coded upstream replacement source.
Informational release notes and links remain upstream-owned.

Installation, source replacement, and rollback require explicit operator approval.
Record the source identity and full installed commit before changing an installation.
Use a reviewed full fork commit for an approved installation or rollback, then verify the installed source, revision, runtime ID, and running status.
An initial Git ref selects content once. An ordinary update can propose the source repository's default HEAD rather than preserve that ref.
Do not treat an installation ref as a permanent update pin or approve a proposed revision without review.
If a fork install still records the upstream source or registry identity, correct that installation before accepting updates.
Exact replacement and rollback commands depend on the installed Paseo version and belong in the operator's verified installation procedure.
