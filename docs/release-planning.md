# Independent releases and platform planning

The dashboard's Releases tab offers release-set preview, preparation, and start
controls. Paste a plan containing `groups` and `operations`, review the returned
edits, and prepare that reviewed plan. Changing the request requires another
preview. Once the version PR is merged, enter its merge revision to start.

`POST /api/releases/plan-set` previews multiple version groups against one repository
revision. It uses the administrator authentication required by the release API.
Select a stream configured with `versionScope: "per-package"`.

```json
{
  "repositoryId": 123,
  "stream": "tools",
  "plan": {
    "groups": [
      { "id": "cli", "packages": ["npm:cli"], "version": { "bump": "patch" } },
      { "id": "core", "packages": ["npm:core"], "version": { "bump": "minor" } }
    ],
    "operations": [
      {
        "id": "windows-x64",
        "group": "cli",
        "platform": { "os": "windows", "arch": "x64" },
        "outputs": [{ "id": "archive", "kind": "archive" }]
      },
      {
        "id": "winget",
        "group": "cli",
        "inputs": [{ "operation": "windows-x64", "output": "archive" }],
        "outputs": [{ "id": "manifests", "kind": "manifest" }]
      }
    ]
  }
}
```

The response includes the source SHA, resolved group versions, combined manifest
edits, publication order, and operations in dependency order. Inputs identify a
producer and one of its declared outputs; these automatically become dependencies.
Explicit `needs` adds ordering without an artifact input. Platform descriptors
accept `os`, `arch`, and optional `abi`; they do not select or provision runners.

All versions resolve from the same input revision. Changes to shared files are
combined, including internal dependency updates. Shared workspace version sources
must stay in the same group. Duplicate selections, unknown packages or outputs,
cycles, and packages outside the configured stream are rejected. Lockfiles still
require a preparation workflow.

To prepare the combined changes, send the same request to
`POST /api/releases/prepare-set`, adding `sourceSha` and `planId` from the preview
response alongside `repositoryId`, `stream`, and `plan`. A revision or plan
mismatch is rejected. The fingerprint covers the resolved versions, edits,
operation graph, configuration, and preset revisions. Single-release preparation
also requires its preview's `sourceSha` and `planId`; the dashboard supplies them.
`POST /api/releases/prepare` takes `"start"`. With `"start": false` it
prepares the release, and `release.publishWhen` decides when it publishes.
`"force": true` overrides `"start": false`.
`"start": true` or `"force": true` starts the release, and is refused when the
preview answered `"starts": false`. Without `start` or `force` the release
starts when the preview answered `"starts": true`. A start for a version
that was prepared without one starts that preparation, and a start for a
version whose preparation failed or was cancelled restarts it.
The response is a preparation execution. Its immutable plan includes all groups
and the operation graph. With `prepare.workflow`, the repository workflow applies
the plan and regenerates lockfiles. Otherwise, Beepboop prepares the PR directly.
`preparationResult` carries the `url` of the PR or commit, its `head` commit,
and a `kind` of `via-version-pr` or `via-direct-commit`.

Managed preparation journals the proposed commit before publishing its branch.
After interruption it resumes that exact commit. A changed branch or closed PR
requires review. It never replaces a changed branch or opens another PR after
the original was closed. Lockfile regeneration requires a preparation workflow.

For workflow preparation, check out `context.sourceSha`, run the prepare action
in `apply` mode, regenerate lockfiles and run the repository's checks, then run
the action in `submit` mode. This works with both single-version and release-set
plans. The submission includes every lockfile, even when regeneration leaves its
contents unchanged. Only planned edits and existing lockfiles are accepted.

Workflow submissions use the same commit checkpoint and interruption recovery as
direct preparation. A changed submission is rejected after it has been journaled.
Preparation is successful only after the PR result is recorded and the workflow
completes successfully. Starting a release set verifies all submitted generated
files against the merged revision as well as the planned version edits.

Preparation opens the combined version-change PR. After it is merged, start the
operation graph with `POST /api/releases/start-set`:

```json
{
  "preparationId": "<execution ID returned by prepare-set>",
  "sourceSha": "<40-character merge commit SHA>"
}
```

Each planned operation ID must match a configured operation in the stream.
Operations receive their group's version and the merged source SHA. Configured
workflow dependencies are combined with the plan's dependencies; the plan cannot
remove a release gate. Include every configured dependency in the plan, including
`release` where required. Release stays blocked until `publishWhen` publishes it.

Beepboop verifies the version PR's merged status, head, target branch, and
merge commit. The target must contain every planned file edit and package version.
It then journals the complete operation graph atomically before dispatch. Repeating
`start-set` returns the same execution IDs; a different target is rejected.

Required publication IDs must belong to exactly one group, either through that
group's packages or its operations' `publications` declarations. Release events
are emitted per group after those publications succeed. Report IDs use
`<manager>:<name>`, and npm/Cargo publication versions must match their execution's
version.

Consumers can filter subscriptions by `sourceStream`, `sourceGroup`, and
`publication`. These refer to the upstream release; `stream` still selects the
destination stream. For example, `sourceGroup: "cli"` and `publication: "npm:cli"`
prevent a CLI wrapper from reacting to a different package group's release.
The publication filter requires a successful result in the release event.

## Workflow output contracts

Configured workflow operations can already exchange verified artifacts. For
example, this stream builds a Windows archive before generating WinGet manifests:

```json
{
  "streams": {
    "main": {
      "workflows": {
        "windows-arm64": {
          "file": "build.yml",
          "platform": { "os": "windows", "arch": "arm64" },
          "outputs": [{ "id": "windows-arm64-zip", "kind": "archive" }]
        },
        "winget": {
          "file": "winget.yml",
          "artifactInputs": [
            { "operation": "windows-arm64", "output": "windows-arm64-zip" }
          ],
          "outputs": [{ "id": "winget-manifests", "kind": "manifest" }]
        }
      }
    }
  }
}
```

Upload each output as a GitHub Actions artifact whose name equals its declared
output ID. Report its `id`, `runId`, `name`, `digest` (the `sha256:` digest), and
`expiresAt` through the report action. Beepboop binds the report to the authenticated producer run and validates its
identity, digest format, expiry, and output declarations. The successful upload
receipt supplies the artifact identity. A successful workflow with a missing output
stays blocked. Reporting a changed identity or two artifacts for one output fails.

`artifactInputs` adds producer operations to `needs` automatically. Before dispatch
and registration, Beepboop requires the producer to have succeeded against the same
repository, stream, event, configuration revision, and source revision. The begin
action returns a compact `context` with release metadata and a `contextFile`
path. Read that runner-local JSON file for `resolvedInputs`, which contains the
exact producer execution, version, platform, and reported artifact identity. Download that artifact by its ID and run;
do not search for the newest artifact with a matching name. Expired artifacts block
consumption.

The `platform` field describes an output's target. The repository workflow still
selects its runner and build commands. Output `kind` declares the expected format;
The producer reports the artifact container identity and digest returned by its
upload. Beepboop records that receipt without another GitHub request.

## Additional version files

Declare additional version carriers under a stream's `versionFiles`:

```json
{
  "streams": {
    "main": {
      "versionFiles": [
        { "path": "extension.json", "format": "json", "key": ["version"] },
        { "path": "extension.yaml", "format": "yaml", "key": ["release", "version"] },
        { "path": "extension.toml", "format": "toml", "key": ["extension", "version"] },
        { "path": "version.txt", "format": "text", "prefix": "VERSION=\"", "suffix": "\"" }
      ]
    }
  }
}
```

For release sets with multiple groups, add `group` to each rule. For text and
structured version edits, `template` defaults to `{version}`. For example,
`v{version}` adds a tag prefix. Single-version
plans use the implicit group `release`. Streams that take their version from tags
can use these files without a Cargo or npm package.

JSON and YAML rules select existing string values; array indices are numbers in
`key`. TOML supports bare and dotted keys in ordinary tables, with single-line
string values. Unsupported TOML layouts fail explicitly. YAML anchors, explicit
tags, and block scalars are rejected to avoid changing other fields indirectly.
Text rules replace every occurrence between the literal `prefix` and its
following `suffix`. At least one occurrence must exist, and each prefix must
have a following suffix.

Add `{ "path": "CHANGELOG.md", "format": "keep-a-changelog" }` to rotate a
Keep a Changelog file. The file needs a top-level `## [Unreleased]` section with
notes, a previous dated release heading, and an `[Unreleased]` reference linking
from the previous version tag to `HEAD` on GitHub. The rule moves the notes into
a new release section dated on the UTC planning day, leaves an empty Unreleased
section, and adds a comparison for the new version. It derives the repository
URL and tag prefix from the existing comparison.

For formatting-tolerant matches or versions mentioned throughout a text file,
use `pattern` instead of `prefix` and `suffix`. The regular expression must
capture the text to replace in a named `version` group. Every match is updated;
the rest of each match stays unchanged. For example:

```json
{ "path": "README.md", "format": "text", "pattern": "\\bfujo\\s*=\\s*\"(?<version>[^\"\\r\\n]+)\"" }
```

This selects `fujo = "0.2.0"` with any amount of whitespace around `=`. A plain
text file can select version mentions with
`"pattern": "\\bversion\\s+(?<version>[0-9]+\\.[0-9]+\\.[0-9]+)"`.
Patterns use [RE2 syntax](https://github.com/google/re2/wiki/Syntax) with multiline
and Unicode matching, and scan every occurrence. Matching uses RE2JS to avoid
backtracking CPU exhaustion. Patterns are limited to 4096 characters; backreferences
and lookaround are rejected. Named captures use `(?<version>...)`. Captures must be nonempty and must not overlap;
patterns that find no matches fail preparation. Choose enough context to select
only the versions belonging to this release.

Edits preserve surrounding content and comments. Paths must identify existing
regular files inside the repository; symbolic links are rejected during snapshot
loading. Duplicate rules and conflicts with ecosystem version edits fail instead
of silently overwriting a different version. For text rules, conflict checks
cover every selected occurrence, including changes to the number of matches.
Rules become part of the immutable preparation plan. Beepboop can open a version
PR directly for a single pnpm package when the rules edit only its root manifest
version and Markdown and the repository has no `.npmrc`. Plans that change
dependencies or require lockfile regeneration use a preparation workflow.

## Durable release coordination

Starting a new release set creates one Cloudflare Workflow instance, identified
by `release-<preparation ID>`. Its named operation steps follow the reviewed
release graph. GitHub Actions continues to own builds, matrices, packaging, and
publishing; Cloudflare Workflows waits for operation progress and publishing.
Independent operations in the same release set may run together. Dependencies
still require successful producer operations, and another release cannot take
over a stream with an active run.
The Executions page groups all operations, versions, and results under the
monorepo release, with links to individual operations and GitHub runs.

The existing Durable Object journal owns dispatch intent, repository concurrency,
publish checks, and publication verification. The Cloudflare Workflow calls it
through RPC. An interrupted or retried step reconciles the stored intent before
contacting GitHub again. An ambiguous dispatch is never automatically dispatched
a second time. Operations managed by this Workflow are excluded from the legacy
alarm dispatcher; existing releases continue on their original path.

Signed GitHub webhooks, publish actions, and reports persist wake-up notifications in
the journal before delivery to the Workflow. Event payloads cannot publish or
complete an operation: each resumed step reads authoritative execution state.
An hourly reconciliation handles missed notifications and delayed publications.
Failed GitHub runs wait for the existing **Retry failed jobs** action. **Check
coordination** wakes a waiting release or restarts an interrupted Cloudflare
instance; completed operations remain in the journal and are not dispatched again.

D1 keeps the dashboard records after Cloudflare's completed-instance retention
expires. This is not an unlimited Workflow history: Cloudflare's plan-specific
step and retention limits still apply. Coordination failures are exposed in the
release overview. The `RELEASE_WORKFLOW` binding and `ReleaseWorkflow` entrypoint
are deployed with the Astro Worker through the existing Cloudflare Builds path.
No separate dashboard setup or manual production migration is required.

This integrates the existing workflow-dispatch contract. Repository workflows
currently still declare `beepboop_execution_id` and use the begin/report Actions
when their outputs require Beepboop verification; adopting Workflows does not by
itself translate arbitrary existing workflow inputs or preparation outputs.
