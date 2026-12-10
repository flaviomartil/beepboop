# Using Beepboop

## Add a repository

Install the GitHub App, open the dashboard and select **Inspect**. Beepboop
reads the default branch and lists its packages and release workflows.
Inspection reads the repository and never runs its code.

For a repository without a configuration, Beepboop builds the first proposal
from the existing release workflows. It reads the workflows, the local actions,
scripts and task recipes they run, and the repository's tags. It groups them
into release streams. Each tag family, manually dispatched release and scheduled
channel gets one stream. Each stream observes its existing workflows and keeps
their triggers. For a stream that starts from a tag family, the proposal also
creates a `release-<stream>.yml` workflow under `release`. Beepboop runs it to
push the version tag, and that tag starts the observed workflows. Beepboop
starts the release, and the observed workflows still publish. A repository with
one stream tags `v<version>`. With several streams, `main` tags `v<version>`
and every other stream tags `<stream>-v<version>`.

The setup PR body has a **Release plan** section. For each stream it lists:

- the starting trigger
- the workflows and their roles
- the version source and carriers
- the publication order per destination
- moving aliases
- the start command

It also names the evidence for each grouping. **Not ready to publish** lists
products that cannot publish yet, such as editor extensions without a publishing
workflow. Those products stay out of the stream's required publications. **Left
out** lists packages and workflows that no release publishes, with the reason.

Select **Configure releases**, or **Edit release setup** for an existing
configuration. Each inferred stream shows a checked **Keep … with their own
triggers** option. Clear it to configure that stream's workflows yourself.
Select the packages, then create a release workflow or pick an existing one.
A new workflow gets an editable filename based on the package or repository
name, a release job and the required dispatch trigger. Beepboop selects the
job in an existing workflow when the workflow has a single job or a recognized
integration. You choose a job only when its purpose is ambiguous.

Repositories containing a root or nested `action.yml` or `action.yaml` also
get an opt-in action release offer in the CLI and dashboard. It publishes an
immutable signed patch tag and GitHub Release, then advances mutable major and
minor aliases through a dependent operation. Existing setup stays unchanged
until you select the offer. The repository owner must enable immutable Releases
before publication.

Choose source publication for actions whose runnable files are already tracked,
including composite and Docker actions. For generated JavaScript entry points,
choose distribution publication and review the editable file list. The detected
`main`, `pre` and `post` paths are a starting list: add runtime assets, licenses
and chunks as needed. Review the inferred build commands and tool setup before
accepting the proposal. Distribution publication keeps generated files out of
the default branch and records their signed commit through a source-preserving
ancestry merge. A required or bypassed repository rule stops that publication.

JSON setup choices express the same selection per stream as
`"actionRelease": {"kind": "source"}` or
`"actionRelease": {"kind": "distribution", "files": ["dist/main.mjs"]}`.
The selected tag prefix and version files are retained. Setup refuses to
replace a distinct owner-defined aliases operation.

When the repository has a `mise.toml`, `.mise.toml` or `.config/mise.toml`,
setup adds a `jdx/mise-action` step before the step that runs the commands. A
job that already uses `jdx/mise-action` keeps its own step.

Command boxes take Bash shell commands. For Cargo, npm and PyPI packages,
Beepboop suggests preparation commands, and `beepboop publish` as the
publication command. `beepboop publish` becomes an `actions/publish` step, as
[Publish through Beepboop](#publish-through-beepboop) describes. You can edit
every suggestion. For a release job in the repository's workflows, you can
map each package to one of its steps. Trigger replacement choices
appear only for existing workflows with automatic triggers.
[Adopt from the command line](#adopt-from-the-command-line) shows the same
choices as a JSON file.

Select **Beepboop opens the version PR (no preparation job)** when preparation
only edits versions in manifests or in configured `versionFiles`. Repositories
with lockfiles need a preparation workflow to regenerate them. See
[Release a shared version with lockfiles](#release-a-shared-version-with-lockfiles).
Tag-only packages
without a version file also need a preparation workflow.

For a new release workflow, preparation can run as a second job in the **same
file**. The dispatcher selects preparation or publication, and job conditions
keep the other job from running. Preparation runs before the version PR merges.
Publication runs when `release.publishWhen` says so. You can still choose a separate preparation
workflow. Selecting managed PR preparation hides the unused job fields.

**Versioning and stream settings** holds `versionScope` and the release stream
settings. Most repositories need one stream. **Advanced settings** holds the
Actions revision override. Leave it empty to use the current compatible `v1`
release.

When you adopt an existing integration, setup adds the release-commit checkout
to a job with no checkout or with one ordinary root checkout. A job with other
steps before `begin` needs explicit integration. In that job, install
dependencies and build artifacts after the release-commit checkout. The
checkout cleans the workspace. Custom refs, other repositories and multiple
checkouts also need explicit integration.

Preview shows the inspected commit, the configuration and workflow changes, and
any unresolved requirements. An automatically triggered release workflow
moves under Beepboop dispatch only after you explicitly choose
`existingTriggers: replace-with-dispatch`. The proposal keeps existing build and publish commands. You choose
missing commands and publication-step mappings. Matrix, reusable, dependent,
conditional and container jobs need explicit integration in a dedicated
workflow.

To propose workflow changes, the GitHub App needs **Workflows: write** as well
as contents and pull request permissions. The app manifest includes it.
Existing installations must approve the permission update, and preview blocks
apply until they do. A configuration-only setup PR works without Workflows:
write. Editing the manifest leaves the live app's permissions unchanged.

External integration actions use the compatible `v1` Actions release by
default. Advanced setups can override it with a release tag or a full
distribution commit SHA. When the repository contains
`actions/<name>/action.yml`, setup references that action as `$/actions/<name>`.

A setup PR publishes nothing. npm trusted-publisher setup is a separate step.
When the `begin` step of a release execution runs, Beepboop creates each JSR package the
release publishes and links it to the repository. It refuses a package that
is already linked to a different repository. It then turns off the JSR scope's
GitHub Actions actor verification, and runs that Beepboop starts can publish to
the scope. Beepboop makes these JSR calls with the credential stored as
`jsr-token`.

Select **Open setup PR** after you review the preview. A change to the source
commit or the setup branch invalidates the preview. Refreshing a proposal picks
up the current default-branch files and refuses human changes on the setup
branch. The dashboard also links earlier proposals. That list includes
proposals that the configuration on the default branch has replaced. Merge the
setup PR yourself, then refresh inspection.

The first setup PR uses the branch `automation/setup` and the title
`chore: configure release automation`. Once `.github/beepboop.json` exists on
the default branch, a setup PR uses `automation/setup-update`. Its title names
the kinds of change, such as `chore: update release setup (job timeouts)`, and
its description opens with each changed file and what changes in it against
the default branch.

The authenticated API has two setup routes.
`POST /api/repositories/setup/preview` takes `repository` and optional
`choices`. `POST /api/repositories/setup/apply` takes the same choices plus the
`planId`, `sourceSha` and `setupHead` that preview returned. Preview stores no
inspection and creates no branches. Apply recomputes the plan and checks those
values before it publishes the reviewed changes.

## Adopt from the command line

`beepboop repositories adopt` drives the same setup from a terminal. With
`--json` and no choices, it prints the inferred proposal, including its
`choices`, `blockers` and `notes`. Save `.choices` to a file, edit it, preview
it, and apply the saved preview:

```sh
beepboop repositories adopt owner/repo --json | jq .choices >choices.json
beepboop repositories adopt owner/repo --choices choices.json --output setup-plan.json
beepboop repositories adopt owner/repo --plan setup-plan.json --apply
```

The preview prints every file edit, blocker and note, and it exits with code 1
while a blocker remains. `--apply` opens or refreshes the setup PR from the
saved preview. Apply refuses the preview when the source commit, the choices or
the setup branch changed after it.

### Add crates.io publishing next to a tag-triggered workflow

Setup edits only the job that a workflow choice selects. It adds no publishing
job to an existing workflow. An existing workflow with `push` or tag triggers
blocks unless the choice sets `"existingTriggers": "replace-with-dispatch"`. A dispatch-only
choice on a workflow with more than one job also blocks. Its blocker asks you to
split the selected job into a dedicated dispatch workflow first.

Setup leaves a large `release.yml` with a `push: tags` trigger as it is.
Observe it, and name a new file under `release` for the crates. Setup creates
that file with a single `release` job:

```json
{
  "streams": [
    {
      "name": "main",
      "packages": ["pkg:cargo/example-core", "pkg:cargo/example"],
      "versionScope": "one-for-stream",
      "mustPublish": ["pkg:cargo/example-core", "pkg:cargo/example"],
      "observe": [
        {
          "name": "release",
          "file": "release.yml",
          "ref": "refs/tags/v*",
          "publications": ["github-release:owner/repo"]
        }
      ],
      "prepare": {
        "file": "prepare-release.yml",
        "commands": "cargo check --workspace --all-targets\ncargo test --workspace"
      },
      "release": {
        "file": "publish-crates.yml",
        "commands": "beepboop publish",
        "credentials": { "CARGO_REGISTRY_TOKEN": "crates-io" },
        "tagPrefix": "v"
      }
    }
  ]
}
```

- `packages` lists every package in the stream as a versionless PURL from
  `beepboop repositories show owner/repo`.
- `observe` leaves `release.yml` and its triggers unchanged. Beepboop tracks its
  runs from GitHub workflow-run events and attributes the listed
  `publications` to it. The release workflow reports the remaining selected
  packages.
- `release.file` names a new file. Setup creates it with
  `workflow_dispatch` inputs, `id-token: write`, the `begin` step and both
  checkouts. For `beepboop publish`, the `beepboop_publish` step runs
  `actions/publish`, which publishes every selected package and reports each
  outcome. Other `commands` run as Bash in that step, and a `report` step
  submits the results.
- `commands` is Bash for that one step, or `beepboop publish`. Setup suggests
  `beepboop publish` for a selection of only Cargo, npm and PyPI packages.
- `publicationSteps` maps a PURL to the `id` of the step that publishes it, for
  example `{"pkg:cargo/example-core": "publish_core"}`. In a new file the map
  can stay empty. Use it for a dispatch-only job that has its own `run` steps.
  The `report` step submits the outcome of each mapped step.
- `credentials` delivers a stored token to `beepboop_publish`. See
  [Publish a new crate for the first time](#publish-a-new-crate-for-the-first-time).
- `tagPrefix` adds `actions/token` and `actions/publish-refs` steps after
  `beepboop_publish`. They push the tag `v<version>` with a Beepboop App token.
  The `git-identity` output of `actions/token` sets the App bot as the tagger. That
  push starts `release.yml`, and Beepboop observes the run. Setup adds the same
  identity to a kept `actions/publish-refs` step whose token comes from
  `actions/token`.

Setup never writes `"each": "package"`. A release from `beepboop release`
dispatches `publish-crates.yml` once, and `actions/publish` publishes every
crate in that run. Each crate claims a slot from the crates.io budget. Bash
`commands` claim no slots. A Bash run that publishes more than five new crates
can hit the crates.io burst limit.
`each` applies only to operations of a release set, which
`beepboop releases plan-set`, `prepare-set` and `start` run. Use it for a
`per-package` stream whose crates release separately. Each run then publishes
one crate after the crates it depends on. For that case, add
`"each": "package"` to the binding in `.github/beepboop.json` by hand and add
the `package` input from [Paced publishing](#paced-publishing).

## Configure release streams

A stream groups operations and packages for a release. This example prepares
and releases through branch workflows and observes publication from a tag:

```json
{
  "$schema": "https://beepboop.kjanat.dev/schema/v1.json",
  "streams": {
    "main": {
      "versionScope": "one-for-stream",
      "prepare": {
        "workflow": { "file": "prepare.yml", "ref": "master" }
      },
      "release": {
        "publishWhen": "approved-in-beepboop",
        "workflow": { "file": "release.yml", "ref": "master" }
      },
      "workflows": {
        "observe-release": {
          "file": "release.yml",
          "mode": "observe",
          "ref": "refs/tags/v*",
          "publications": ["pkg:npm/example-package"]
        }
      },
      "mustPublish": ["pkg:npm/example-package"],
      "credentials": ["npm-bootstrap"],
      "distTags": { "stable": "latest", "prerelease": "next" }
    }
  }
}
```

| Setting                  | Use                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `versionScope`           | Which packages share a version. `one-for-stream`: Every package in the release stream gets the same version. `per-package`: Each package gets its own version. `none`: The release stream carries no version.                                                                                                                                                                                                                                                                                                                                                                       |
| `packages`               | Package IDs to select, such as `pkg:cargo/example-core` or `pkg:npm/%40example/cli`. Streams with `versionScope: per-package` can also select packages in the preparation request.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `prepare.strategy`       | `managed` lets Beepboop edit the versions. `workflow` runs your own preparation script.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `companionModules`       | Go modules whose version tag is pushed on the release commit together with the stream tag, such as `go/v1.2.3` beside `cli-v1.2.3`. Each module keeps its own stream. See [Version selection and release refs](#version-selection-and-release-refs).                                                                                                                                                                                                                                                                                                                                |
| `packageTags`            | Packages that get their own tag, such as `svg-data-v1.2.3` beside `v1.2.3`, on the release commit once the package is published at that version. An npm scope joins the name with a hyphen, as in `kjanat-svg-toolkit-v1.2.3`. See [Package tags](#package-tags).                                                                                                                                                                                                                                                                                                                   |
| `needs`                  | Operation names that must complete before this workflow starts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `publications`           | Report IDs that this operation needs to complete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `mustPublish`            | Packages that must publish for the release to count as successful. The `release` operation uses this list when its workflow sets no `publications`.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `credentials`            | Credential aliases that the stream requests. Access also needs an administrator grant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `concurrency`            | `queue`, or `supersede-pending` to cancel older undispatched operations.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `release.publishWhen`    | When a version on the default branch publishes. `approved-in-beepboop`: You publish it: the Publish button in Beepboop or `beepboop executions publish`. Approving or merging the version PR on GitHub does not publish. `version-pr-merged`: Merging the version PR publishes it once the checks pass. Nobody publishes it in Beepboop. `version-commit-pushed`: A signed commit that raises the version publishes it once the checks pass, with no review. Without a value, it is `approved-in-beepboop`.                                                                         |
| `startFrom`              | Whether a GitHub Actions workflow may start releases. `[{ "via": "action", "workflow": "start-release.yml" }]`: The Start release workflow in GitHub Actions (`start-release.yml`) starts the release. Starting a release also publishes it, and nothing asks again. `beepboop release` and the dashboard always start releases. Entries for `dashboard` and `cli` are ignored. See [Start a release](#start-a-release).                                                                                                                                                            |
| `prepare.versionLands`   | How a new version reaches the default branch. `via-version-pr`: Beepboop opens a version PR, and merging it puts the new version on the default branch. `via-direct-commit`: Beepboop pushes a signed commit with the new version straight to the default branch. Without a value, it is `via-version-pr`.                                                                                                                                                                                                                                                                          |
| `prepare.versionPrMerge` | Who merges the version PR. `manual`: You merge the version PR yourself. `squash`: Beepboop turns on GitHub auto-merge, and GitHub squashes the version PR into one commit once its checks pass. `merge`: Beepboop turns on GitHub auto-merge, and GitHub merges the version PR with a merge commit once its checks pass. `rebase`: Beepboop turns on GitHub auto-merge, and GitHub rebases the version PR onto the default branch once its checks pass. With `publishWhen: version-pr-merged`, the release then publishes with nobody touching it. Without a value, it is `manual`. |

The descriptions of `versionScope`, `companionModules`, `packageTags`,
`mustPublish`, `release.publishWhen`, `startFrom`, `prepare.versionLands` and
`prepare.versionPrMerge` come from
[`packages/domain/src/setup-terms.ts`](../packages/domain/src/setup-terms.ts).
`schemas/v1.json` carries the same descriptions for each of these settings
except `startFrom`.

These keys are deprecated. Beepboop reads each one under its replacement and
warns: `versioning` as `versionScope`, `required` as `mustPublish`, `start` as
`startFrom`, stream `needs` as `publicationNeeds`, `channels` as `distTags`,
`prepare.bump` as `prepare.versionLands`, `release.approval` as
`release.publishWhen`, and `triggers` in a workflow's `setup` as
`existingTriggers`. Their deprecated values read as the current values:
`workspace` as `one-for-stream`, `independent` as `per-package`, `pr` as
`via-version-pr`, `commit` as `via-direct-commit`, `required` as
`approved-in-beepboop`, `merge` as `version-pr-merged`, `push` as
`version-commit-pushed`, `review` as `keep-and-report`, `dispatchOnly` as
`replace-with-dispatch` and `preserve` as `keep-and-block-conflicts`.
`prepare.version` is deprecated, has no effect and warns. The next setup PR
writes the current names.

You select versions manually, and they follow SemVer. Select packages that
share a version source together. Dependencies name operations in the same
stream. Configuration validation rejects cycles and missing operations.

Observation refs accept one trailing `*`. Dispatched workflows need exact refs.

### Presets

Use `extends` to share configuration:

```json
{
  "extends": ["github>owner/release-presets:rust-workspace"],
  "streams": {
    "main": { "mustPublish": ["pkg:cargo/example-core", "pkg:cargo/example-cli"] }
  }
}
```

Beepboop ships the [preset templates](../presets/) as built-in presets:
`beepboop:default`, `beepboop:npm`, `beepboop:rust-workspace`,
`beepboop:github-action` and `beepboop:maintenance`. A built-in preset loads
from Beepboop itself, so it needs no preset repository. A setup PR that creates
`.github/beepboop.json` with a `main` stream writes
`"extends": ["beepboop:default"]` and leaves out the values that preset
carries. A setup PR for an existing file keeps every value the file states.

A repository without `.github/beepboop.json` releases when a workflow on its
default branch runs `kjanat/beepboop/actions/begin` and setup would change none
of its workflows. Beepboop then uses the configuration that the setup PR would
write. Without such a workflow the repository stays unconfigured until you
merge its setup PR.

A `github>owner/repository:name` preset reads `name.json` at the root of that
repository. Presets merge in order, and the local configuration merges last.
Objects merge by key. Arrays replace the inherited array. Each execution saves
the resolved preset commit SHAs. On refresh, Beepboop validates the
configuration with the schema that generates
[schemas/v1.json](../schemas/v1.json).

## Connect a workflow

`actions/begin` registers the operation, and `actions/report` submits its
publication results. `v1` follows the latest compatible Actions release. Pin
`vX.Y.Z` or a distribution commit for a fixed version. This example observes
tag-triggered publishing:

```yaml
name: Release
on:
  push:
    tags: ["v*"]
permissions:
  contents: read
jobs:
  publish:
    runs-on: ubuntu-latest
    environment: npm
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: kjanat/beepboop/actions/begin@v1
        id: release
        with:
          stream: main
          operation: publish
          version: ${{ github.ref_name }}
      # Build and publish here. Generate the report JSON from those results.
      - uses: kjanat/beepboop/actions/report@v1
        with:
          publications: >-
            [{"id":"pkg:npm/example-package","manager":"npm",
            "name":"example-package","version":"1.2.3",
            "digest":"sha512-EXPECTED_INTEGRITY",
            "outcome":"succeeded","required":true}]
```

Replace the sample report with your publisher's version and digest.

For dashboard dispatch, set the binding to `mode: "dispatch"` with an exact ref.
Add these workflow inputs and the run name, and pass `beepboop_execution_id` to
`begin` as `execution-id`:

```yaml
run-name: ${{ inputs.beepboop_title || github.workflow }}
on:
  workflow_dispatch:
    inputs:
      beepboop_execution_id:
        type: string
        required: true
      beepboop_title:
        type: string
        required: false
```

Beepboop sends `beepboop_title` as the operation, package and version, followed
by the first eight characters of the execution ID. An example is
`Release 0.1.0 (f4feef47)`. A workflow without the `beepboop_title` input must
use the run name `Release operation ${{ inputs.beepboop_execution_id }}`.

`begin` outputs `execution-id` and a JSON `context`, and it sets
`BEEPBOOP_EXECUTION_ID` for later steps. Call `begin` in each participating
job. The context holds the requested version and the source commit. Calls from
the same observed run, stream and operation attach to the same execution.

Use the `publication-url` output as a deployment environment URL when the
operation has one publication target:

```yaml
environment:
  name: crates-io
  url: ${{ steps.beepboop.outputs.publication-url }}
steps:
  - uses: kjanat/beepboop/actions/begin@v1
    id: beepboop
    with: { execution-id: "${{ inputs.beepboop_execution_id }}" }
```

For a job that publishes several packages, select the environment link by
publication ID from the JSON `publication-urls` output:

```yaml
environment:
  name: npm
  url: ${{ fromJSON(steps.beepboop.outputs.publication-urls)['pkg:npm/%40octo/widget'] }}
```

The links point to the planned destinations and can be used before an upload
finishes. The map is empty when the operation has no known public page.
An operation with multiple publication targets leaves the scalar output empty.
For example, a release of `1.2.3` can expose these entries:

| Publication ID                         | Environment URL                                       |
| -------------------------------------- | ----------------------------------------------------- |
| `pkg:npm/%40octo/widget`               | `https://npm.im/package/@octo/widget/v/1.2.3`         |
| `pkg:golang/github.com/octo/widget/go` | `https://pkg.go.dev/github.com/octo/widget/go@v1.2.3` |
| `github-release:octo/widget`           | `https://github.com/octo/widget/releases/tag/v1.2.3`  |
| `refs:release`                         | `https://github.com/octo/widget/tree/v1.2.3`          |

GitHub release and tag links use the execution’s tag policy. A version-tag
operation can expose its tag and companion Go module alongside the explicitly
selected publication. GHCR and Visual Studio Marketplace link to the package
page. Docker Hub links to the tags page filtered by the release tag.

Setup adopts a dispatch workflow that already calls `begin` in several jobs
and leaves the file as it is. Every job with `begin` needs `id-token: write`,
and its `begin` step runs without `if` or `continue-on-error`. Every checkout in
such a job checks out the begin context `sourceSha`, or a job output that
carries it, and at least one of them runs after `begin` without `if` or
`continue-on-error`. Setup blocks a `run` step that comes after `begin` or
after a checkout and before that planned checkout, and a `report`, `publish`,
`publish-refs` or `publish-release` step anywhere before it. Other actions,
such as a token, `harden-runner` or setup action, may run there. A job without a
checkout can publish artifacts that other jobs built. A checkout before
`begin` may load a local `begin` action from the dispatch ref. A planned
checkout at the same path and repository must follow it, and only `begin` and
other checkouts may run between them. A single-job workflow that setup
integrates follows the same order rules. Every other required dispatch input needs a default.
The `report` steps must cover every selected package, and `publish-refs` must
tag the release when the stream pushes tags. A step or job whose `if` is the
constant `false`, written with or without `${{ }}`, covers nothing. A job that
needs such a job, directly or through other jobs, covers nothing either, unless
its own `if` calls `always()`, `cancelled()` or `failure()`. Setup accepts
every other condition, such as `if: always()`. A distribution release
passes its files to each `publish-refs` step.

Setup adds the aliases of each `actions/credentials` step, and the aliases in
the `credentials` input of `actions/publish`, to the stream's `credentials`.
It reads the prepare, release and operation workflows. Merging the setup PR
grants each alias to the operation and environment of its job. The `begin`
step of a job names its operation. A job without `begin` takes the operation of
its `beepboop_operation` condition, written with or without `${{ }}`. The job
that setup integrates belongs to the operation it is selected for. A job
environment written as an expression blocks setup. A credential input that
holds an expression or invalid JSON blocks setup. Merging grants only aliases
in the merged `credentials` list.

## Backfill a published release

Declare a standalone operation under the stream's `workflows` with
`mode: "dispatch"` and `backfill: true`. List the package publications that
must succeed. During adoption the equivalent operation choice has
`backfill: true` and `needs: []`. The release's publication requirements
still apply to normal releases.

Run `beepboop executions backfill RELEASE_ID OPERATION` for a release with a
published GitHub release. Beepboop checks the release tag against its recorded
commit and dispatches the repository's current, checked-in workflow. The
workflow reads the tag from its begin context's `upstreamRelease.tag`, builds
from the context's `sourceSha`, and reports its publications. Running the same
command again for the same configuration returns the existing backfill. Use
`beepboop executions recover BACKFILL_ID --action retry` to retry that operation.

## Publish through Beepboop

`actions/publish` publishes an execution's Cargo, PyPI and npm packages and
tracks each one in Beepboop's publication ledger. Call it after `begin` and the
checkout of `context.sourceSha`:

```yaml
- uses: kjanat/beepboop/actions/publish@v1
  with:
    execution-id: ${{ steps.beepboop.outputs.execution-id }}
    credentials: '{"CARGO_REGISTRY_TOKEN":"crates-io"}'
```

Beepboop plans the binding's `publications`, or the stream's `packages` when
the binding lists none. It hands out each package after the packages it depends
on in the repository have published, also when another stream releases them
from the same commit. A release whose workflow calls `actions/publish` starts
right away, and its packages wait for those streams in the ledger.

For each package the action:

1. builds the artifact with `cargo package --locked`, `uv build` or `npm pack`,
2. checks the package contents and metadata,
3. claims the package with the artifact's digest,
4. runs `cargo publish --locked --no-verify`,
   `uv publish --check-url https://pypi.org/simple/` or
   `npm publish --access public --tag <dist-tag>`,
5. reports the outcome.

The contents check needs these items in each package:

| Manager | README                                      | License file                                                                      | Metadata                                                                      |
| ------- | ------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `cargo` | `cargo package --list` lists one            | `cargo package --list` lists `LICENSE*`, `LICENCE*`, `COPYING*` or `license-file` | `cargo metadata` has `description`, `license` or `license-file`, `repository` |
| `npm`   | the `npm pack --json` file list has one     | the `npm pack --json` file list has `LICENSE*`, `LICENCE*` or `COPYING*`          | the packed `package.json` has `description`, `license`, `repository`          |
| `pypi`  | the sdist `PKG-INFO` has a long description | the sdist root or `LICENSES/`, or the wheel `.dist-info/licenses/`, has one       | `PKG-INFO` has a license and a `Project-URL` or `Home-page`                   |

File name patterns ignore case.

A package that lacks an item fails before its claim. The failure names the
package and each missing item, and the action publishes nothing for it.

A generated npm package, one that a target descriptor such as
`npm/targets.json` describes, publishes from a tarball you built. Pass the
directory of tarballs as `npm-tarballs`:

```yaml
- uses: kjanat/beepboop/actions/publish@v1
  with:
    execution-id: ${{ steps.beepboop.outputs.execution-id }}
    npm-tarballs: dist/tarballs
```

The action reads `package/package.json` from each `.tgz` file in the directory
and publishes the tarball whose name and version match the package. The
digest is the tarball's sha512 integrity, and the contents check reads the
tarball's file list. Any npm package with a matching tarball publishes from it.
A generated package without one fails before its claim. Two tarballs with the
same name and version stop the run.

Before the first Cargo build, the action runs `rustup toolchain install` when
the checkout has a `rust-toolchain.toml` or `rust-toolchain` file. It reads
`cargo metadata` and `npm pack --json` from standard output only.

npm publishes with `--provenance` when the workflow event names a public
repository. The dist tag is the stream's `distTags.stable`, or
`distTags.prerelease` for a prerelease version.

Beepboop checks the registry before each claim. It compares the crates.io
checksum, the PyPI sha256 or the npm integrity with the claimed digest. A 404
allows a new upload; other registry errors leave the claim waiting. When a
publisher reports failure, a registry lookup can recover an upload whose
response was lost.

A successful publisher result settles the claimed package as `published`
immediately and unblocks dependent packages. Registry listing delays and later
outages cannot downgrade that success. Stored `uploaded` records from earlier
versions are also treated as accepted publications and migrated to `published`.

| State              | Meaning                                                                         |
| ------------------ | ------------------------------------------------------------------------------- |
| `planned`          | Waits for its turn.                                                             |
| `claimed`          | A run holds a 15-minute lease and publishes it.                                 |
| `uploaded`         | Accepted upload from an earlier version; migrated to `published`.               |
| `published`        | The publisher successfully uploaded the claimed package.                        |
| `reused`           | The registry already listed the claimed digest.                                 |
| `rate-limited`     | The registry refused it until the `Retry-After` time.                           |
| `failed-retryable` | The build, the publish or a dependency failed. The next run attempt retries it. |
| `failed-permanent` | The registry lists a different digest.                                          |

`credentials` maps environment variables to granted aliases. The action fetches
the values through the grant check and passes them to the publish command only.
`NODE_AUTH_TOKEN` or `NPM_TOKEN` also authenticates npm to registry.npmjs.org.
Without a credential, uv and npm use trusted publishing.

Claims for crates draw from the crates.io budget in
[Paced publishing](#paced-publishing). The action waits for its crates.io slot.
A 429 response moves that budget past its `Retry-After` time, and the action
waits for that time too. A wait longer than 30 minutes ends the run. Beepboop
dispatches a new run at the end of the wait, and that run publishes the package.
After five rate limits in one run, the package fails for that run.

The action exits nonzero when a required package did not publish, after every
package has its outcome. Beepboop stores each outcome on the execution. The
workflow needs no `actions/report` step for these packages.

When a run fails, the release job is its only failed job, and that attempt
left every required package that has not published `failed-retryable`, Beepboop
re-runs the failed jobs. It does this after the first, second and third run
attempts. A `failed-permanent` package, or a failed job besides the publishing
job, leaves the execution `failed` for you to retry.

GitHub runs and jobs retain their raw status and conclusion. Requested, pending,
queued and waiting jobs appear as waiting; cancellation is distinct from skipping.
A completed `action_required` run blocks for action on GitHub, a cancelled run
cancels the execution unless a required publication failed, a startup failure
stops the execution, and an unrecognized outcome stays uncertain. These outcomes
never trigger an automatic retry; the conclusion alone does not identify who
cancelled a run, what action is required, or why startup failed.

A failed run can also retry when every unsuccessful job explicitly has no runner
(`runner_id` is zero or null) and an empty step list. Its remaining required
packages must still be planned or retryable failures from this attempt, or the
ledger must not yet exist. Missing job fields, mixed failures and cancelled runs
do not qualify. Both retry paths use the complete job list of the current attempt
and retain the three-retry limit. Deferred registry rate limits also respect
explicit incompatible job outcomes. Successful required publications remain
successful even if the workflow subsequently fails.

A retry from the Retry button or `beepboop executions recover ID --action retry`
re-runs the failed jobs of the execution's run when that run built the release
commit. A retry refuses to start once the workflow branch no longer contains the
release commit or a later commit changed the stream's manifests,
`versionFiles`, workflow files or the reusable workflows they call, unless
every version tag of the release already targets that commit.
Such a release keeps its tags, its GitHub release and its run, and the retry
publishes the packages that run left behind. A retry also refuses when the
workflow branch no longer exists.

When the cause of the failure is in the workflow itself, re-running the failed
jobs repeats it, because a re-run keeps the workflow file of the original
commit. `beepboop executions recover ID --action redispatch` dispatches the workflow
at the head of the stream's workflow ref instead, such as the default branch,
for a failed or cancelled release whose version tags already target its
release commit. The workflow must check out the `sourceSha` that
`actions/begin` returns before it builds. The checkout that setup generates
does this, and Beepboop cannot check what a hand-written workflow builds.
Beepboop accepts the run while the ref contains the release commit, and the
release keeps its version tag, its draft and its published packages. Outputs
of the superseded run are dropped. The command follows the release like
`beepboop release`.

## Start a release

Starting a release also publishes it. Beepboop runs the version bump, the
publication, the binaries, the tags and the GitHub release, and nothing asks
again. A commit added to the version PR before the merge ends that: the
release then follows `release.publishWhen`. Failing checks or package metadata problems stop the release with a
reason on the executions page. Starting the same version again restarts a stopped
release whose workflow has not run yet, and Retry on the executions page does the same.

When the commit signature, a check, the commit status or package metadata
stops a release, `beepboop release` asks what comes next, and the card of the
release on the executions page shows the same choices as buttons:

- **Rerun and wait** reruns the failed jobs of each finished workflow run with
  a failed check, waits for the new results and publishes once they pass.
  It shows when a check failed. `--yes` takes this choice once.
- **Release without the check** makes this release ignore the failing and
  running gates that stop it. The activity log names who skipped them.
- **Always release without the check** switches the failed gates off for every
  later release of the stream. The repositories page lists them under
  **Release gates** with **Switch on**.
- **Stop** leaves the release stopped.

`beepboop executions checks ID --choice rerun`, `skip` or `always` makes the same
choice from a script.

`beepboop release <version> --force` publishes without waiting on commit
checks, the commit signature or package metadata, and asks nothing. It also
restarts a release of that version that stopped, and runs its workflow again
when the workflow already failed. If that release already created the
latest version tag, Beepboop can retry the same commit after verifying that
the release stopped before publication. For tags created by the runner, this
requires the tag object ID recorded at confirmation. Older runs can supply the
same proof from a signing-service tag object in their stored plan.

The `context` output of `actions/begin`
carries `"force": true` for a forced release, so a publication workflow can
skip its own tests, and `actions/publish` publishes a package that lacks
metadata.

### Release gates

The repositories page lists the release gates of each stream under **Release
gates**: the commit signature, each check on the commit, the commit status and
the package metadata. It shows each gate's state on the commit of the waiting
or stopped release, or on the inspected commit when no release waits. **Switch
off** makes every later release of the stream ignore that gate, and **Switch
on** undoes it. Beepboop stores the choice on the server and leaves
`.github/beepboop.json` as it is. A switched-off check stays listed when the
commit lacks it. The activity log records who switched each gate, and the
approval of a release names each failing or running gate it ignored. With the
package metadata gate off, `actions/publish` publishes a package that lacks
metadata. Manifest
problems and more than 100 check runs always stop a release.

`beepboop release` and the dashboard start a release on every stream that can
publish one shared version. For a stream that writes its version only to
`versionFiles`, configure a dispatchable release with `refs.phase: "version"`.
Beepboop then uses that tag prefix to find the last release and follows the
prepared version through its merge.

Independent versions and tag-based streams without a matching tag publisher
support preparation only. The same applies to a new version when the stream
has only version files and no tag publisher, delegates preparation to its own
workflow, or selects only some of its packages. To start a release from a
GitHub Actions workflow, list that workflow in `startFrom`:

```json
{
  "streams": {
    "main": {
      "startFrom": [{ "via": "action", "workflow": "start-release.yml" }],
      "prepare": { "strategy": "managed", "versionLands": "via-direct-commit" },
      "release": { "publishWhen": "approved-in-beepboop", "workflow": { "file": "release.yml" } }
    }
  }
}
```

- **GitHub Actions.** Run the **Start release** workflow, `start-release.yml`,
  from the Actions tab. Pick a stream and a `patch`, `minor` or `major` bump,
  or type a version, which replaces the bump. Setup generates the workflow when
  you tick `action`. Its one step
  runs `kjanat/beepboop/actions/start@v1`. The action proves the run with
  GitHub OIDC and asks Beepboop to start the release. Beepboop accepts only a
  `workflow_dispatch` run of the named file on the default branch, at the
  commit Beepboop knows as the branch head.
- **Dashboard.** Choose the stream and version on the Releases page and select
  **Release**.
- **CLI.** Run `beepboop release [patch|minor|major|VERSION]` in a checkout, or
  pass `--repository owner/repo` and `--stream main`.

When a tag-based release needs a version change, a start requires managed
preparation so Beepboop can track the version PR through merge.

With `"versionLands": "via-direct-commit"`, Beepboop pushes
`chore(release): <version>` to the default branch as a signed bot commit, and
the release publishes that commit once its checks pass. When branch protection
refuses the push, the preparation fails with GitHub's reason. Let the Beepboop
app push to the branch, or set `"versionLands": "via-version-pr"`. Then
Beepboop opens the version PR, and merging it publishes the release, and
nothing asks again.

`prepare.versionPrMerge` says who merges the version PR, as
[Configure release streams](#configure-release-streams) describes. Beepboop
turns on GitHub auto-merge after it opens the version PR. Auto-merge needs **Allow auto-merge** in the repository settings
and a branch rule that the PR has to satisfy. When GitHub refuses it, the PR
stays open, and Beepboop comments GitHub's reason on it and shows that note on
the executions page. `beepboop release --auto`, `--no-auto` or `--merge` sets the
method for one release; see [CLI usage](cli.md).

A version raised on the default branch without a start follows
`release.publishWhen`.

## Prepare and release

Choose the stream and version in the dashboard and select **Release**. When the
manifests already carry the version, Beepboop creates the release, and
`release.publishWhen` decides when it publishes. Otherwise preparation runs in
one of two ways:

- **Managed.** Beepboop calculates the manifest edits. A preparation workflow
  checks out `context.sourceSha` and calls `actions/prepare` with `mode: apply`
  and the `context` output. The workflow then runs lockfile generators and
  checks, and calls the action again with `mode: submit`. Beepboop creates the
  version PR. It accepts changes to the planned manifests and to existing
  lockfiles.
- **Workflow.** Set `prepare.strategy: "workflow"`. Your preparation script
  reads the version and source SHA from the context and creates its own PR or
  candidate. Use this strategy for custom generated files or for dependency
  ranges that need project logic.

[Release a shared version with lockfiles](#release-a-shared-version-with-lockfiles)
follows a managed preparation from the CLI command to the signed tag.

The dashboard can create the version PR directly when the plan needs no
lockfile regeneration. When Beepboop updates an existing preparation branch, it
checks the branch head and the generated file contents. Manual edits produce a
conflict for review.

Merge the version PR. With `approved-in-beepboop`, publish the release
commit in the dashboard. Repeating an operation for the same release attaches
to its existing execution. You can retry failed jobs from the execution page.
An ambiguous workflow dispatch offers reconciliation. If a release was
cancelled before its first dispatch, retrying it waits for you to publish it
again.

A release is the commit that set its version: the merge of the version PR, the
version commit Beepboop pushed, or the first pushed commit with the new
version. Commits you add to the version PR before you merge it belong to that
release. A started release whose version PR gained such commits follows
`release.publishWhen` instead of publishing on merge. The checks, the approval
and the version tag all use the release commit.

A later commit on the default branch creates no other release of the version
when it leaves the stream's manifests, `versionFiles`, workflow files, the
reusable workflows they call, and the package metadata problems as they were.
The release keeps waiting for the checks of its own commit, and publishing it
in Beepboop still works. Its run starts on the newer head of the workflow ref
and checks out the release commit, so npm provenance names that newer head as
the workflow commit. A later commit that changes one of those gets its own
release, and the earlier release can no longer publish while the later one
still matches the head. The merge of the version PR or the start of the
release does not publish that new release; with `version-pr-merged` it waits
for you to publish it. A cancelled or failed release does not hold its
version, so the next push creates a new one, which can take over its tag. A
stream whose packages depend on another
stream's package waits for that stream's pending release of the version in
the manifests, also when the two version commits differ.

### Release a shared version with lockfiles

This walkthrough releases a `workspace` stream in a repository with
`Cargo.lock`, `package-lock.json` and `uv.lock`. Beepboop treats `Cargo.lock`,
`package-lock.json`, `bun.lock`, `pnpm-lock.yaml`, `yarn.lock` and `uv.lock`
as lockfiles. Unless the stream observes a workflow, setup blocks the proposal
until the stream has a `prepare` workflow choice.

Setup suggests preparation commands only when every selected package is a Cargo
crate or every one is an npm package:

- For Cargo it suggests `cargo check --workspace --all-targets` and
  `cargo test --workspace`. `cargo check` rewrites the workspace versions in
  `Cargo.lock`.
- For npm with a `package-lock.json` it suggests
  `npm install --package-lock-only`, `npm ci` and `npm run test --if-present`.
  With `bun.lock`, `pnpm-lock.yaml` or `yarn.lock`, it suggests that manager's
  install command instead.
- It appends `uv lock` to either suggestion when the repository has a
  `uv.lock`.

A mixed workspace needs its own commands.
Beepboop edits versions in `Cargo.toml` and `package.json` and has no Python
manager. Add `pyproject.toml` as a version file to carry the version there.
These fields go in the stream's entry in the choices file:

```json
{
  "versionFiles": [{ "path": "pyproject.toml", "format": "toml", "key": ["project", "version"] }],
  "prepare": {
    "file": "prepare-release.yml",
    "commands": "cargo update --workspace\nnpm install --package-lock-only\nuv lock\ncargo test --workspace --locked\nnpm ci\nnpm test"
  }
}
```

With a mise configuration, the `jdx/mise-action` step installs `uv` and the
other tools before the commands run. Without one, the commands must install
any tool that the runner lacks.

1. Run `beepboop release minor` in a checkout of the repository. The command
   resolves the GitHub repository from the `origin` remote. Pass
   `--repository owner/repo` or `--stream main` to choose them explicitly.
2. The server plans from the default branch. Local commits and uncommitted
   files have no effect on the plan. The command prints the current and new
   version of each package and every planned manifest edit. Confirm the prompt,
   or pass `--yes`.
3. Beepboop dispatches `prepare-release.yml`. After `begin` and the
   release-commit checkout, `actions/prepare` with `mode: apply` writes the
   planned edits. It refuses when a file changed after planning.
4. The `Prepare and validate` step runs the commands, which regenerate the
   lockfiles and run the tests.
5. `actions/prepare` with `mode: submit` sends the planned manifests, every
   lockfile and every other changed tracked file to Beepboop. Beepboop refuses
   the submission when a lockfile from the source commit is missing, when a
   planned manifest differs from the plan, or when any other file changed. It
   then opens the version PR.
6. Review and merge the version PR.
7. After the merge, Beepboop creates a release when the manifests carry an
   unreleased version. A started release continues by itself. Otherwise the
   release follows `release.publishWhen`, which setup writes only when you
   tick it. With `version-commit-pushed`, Beepboop publishes the release once
   the commit has a verified signature and passing checks. With
   `approved-in-beepboop`, publish it with the Publish button in the dashboard,
   or run `beepboop executions publish <execution-id> --source-sha <merge-commit-sha>`.
   `beepboop executions list` prints the execution ID.
8. Publishing requires a verified commit signature, passing checks and a branch
   head that still points at that commit. A release skips an unfinished
   job that has an `environment`, and such a job that failed stops it.
   `--force` publishes despite a failed signature or check. Publishing also requires complete package metadata, as
   described in [Package metadata](#package-metadata). `--force` does not
   override that check.
9. Beepboop dispatches the release workflow on the default branch, and the job
   checks out the merge commit. Its `beepboop_publish` step runs
   `actions/publish`, which publishes the packages and reports each outcome.
   `actions/token` then issues an App token, and `actions/publish-refs` pushes
   the version tag. When the Worker has the `SIGNER` binding, Beepboop signs
   that tag. Beepboop completes the release after the run, once every required publication has a successful result.
10. In a new release workflow with a `tagPrefix`, setup adds
    `actions/publish-release` after `actions/publish-refs`. It publishes the
    GitHub release for the tag. A release choice with `binaries` also uploads
    the assets to the draft release first. See [Binary builds](#binary-builds).

## Generated npm packages

For generated npm packages, keep a `targets.json` descriptor
in the repository. It declares the package scope, facade packages and platform
targets before their generated `package.json` files exist:

```json
{
  "$schema": "https://beepboop.kjanat.dev/schema/targets.v1.json",
  "scope": "@example",
  "versionSource": "crates/cli/Cargo.toml#package.version",
  "facades": [{ "name": "@example/cli", "pkg": "cli", "shim": "@example/fmt" }],
  "targets": [{ "pkg": "linux-x64-glibc" }, { "pkg": "darwin-arm64" }]
}
```

This declares `@example/cli-linux-x64-glibc`, `@example/cli-darwin-arm64`,
`@example/cli` and `@example/fmt`. The facade depends on its platform packages;
the shim depends on the facade. A target with `experimental: true` is optional.
The descriptor can also live under a directory such as `deployment/npm`.

The schema is generated from Beepboop's runtime target contract. Discovery reads
`target.json`, `targets.json`, `platforms.json` and `build-matrix.json` at any
directory depth. It supports:

- `scope` plus a single `facade`, including unscoped names, or a `facades` array
  with per-facade `pkg` prefixes and optional `shim` packages.
- `platformScope`, `binary` and `facade`, producing
  `<platformScope>/<binary>-<target.pkg>` packages.
- Platform maps keyed by platform name with `os`, `cpu` and optional `libc`
  and `rust_target`. Discovery uses a facade's checked-in optional dependencies
  to identify the matching packages; a map alone supplies no package names.
  Maps belong to the nearest enclosing directory containing a package manifest
  or matching facades, and can cover nested packages. A more specific map takes
  precedence; maps with the same ownership scope report an ambiguity. Each
  facade supplies its own `package.json#version`. Missing or ambiguous platform
  matches produce diagnostics without generating partial publication sets.
- Build matrix arrays containing `target` or `rust`, `runner` and `build`.
  These validate as build metadata and create no npm publications by themselves.

OS, CPU and libc values accept strings or nonempty arrays. Platform names and
build methods are open strings, so Android, BSD, alternative architectures and
repository-specific build methods remain valid. Known fields retain type checks;
extra repository metadata is preserved. Duplicate generated package names are
reported as invalid descriptors. npm name segments (`target.pkg`, `facade.pkg`
and `binary`) must be lowercase. Checked-in private packages and packages using
another registry keep their exclusion policy; an excluded facade skips its
entire generated group. Existing descriptors containing only `pkg`
remain supported. Array documents can use an editor's external schema association.

`versionSource` can name `package.version` or `workspace.package.version` in a
repository-relative `Cargo.toml`, `package.json#version`, or `tags:<prefix>`.
For explicit npm descriptors without an override, discovery uses the root Cargo
workspace/package version, the root Go module's tags, or the single matching
facade manifest's version,
in that order. File values must be strings. Version preparation updates that
same source; tag sources follow the existing tag-based release path.

Use the descriptor in the package build too, so the declared package names
and published packages stay aligned. Bind the generated package identities to
their release workflow in `.github/beepboop.json`, and include the required
identities in `mustPublish`. Beepboop verifies their versions in npm after an
observed publishing run.

## Package metadata

Discovery checks each publishable Cargo crate, npm package and Python project
in the default branch:

- A crate needs a README, `description`, `license` or `license-file`, a
  license file and `repository`. Cargo's `readme` field names the README.
  Without that field, the crate directory needs `README.md`, `README.txt` or
  `README`. The license file is the `license-file` path, or a `LICENSE*`,
  `LICENCE*` or `COPYING*` file in the crate directory. Beepboop follows
  `field.workspace = true` to `[workspace.package]`.
- An npm package needs a `README` file and a license file next to
  `package.json`, and `description`, `license` and `repository` in
  `package.json`.
- A Python project needs `readme`, `license` or `license-files`, and `urls` in
  `[project]`, or the field in `dynamic`. Its license file is `license.file`, a
  `license-files` match, a file in `LICENSES/`, or a license file next to
  `pyproject.toml`.

A symlink counts as the file it names. A missing license file reads `lacks a
license file`.

A release for a stream with an incomplete package waits in
`awaiting-approval`, which the executions page shows as waiting for you to publish. Its
reason on the executions page starts with `metadata incomplete:` and names each
package, its manifest and the missing items.
Publishing refuses it, also with `--force`. A push that completes
the metadata creates a release for the new commit.

The setup PR lists the same problems for every selected package. The setup
PR stays mergeable. `actions/publish` checks the built package again before it
claims it. See [Publish through Beepboop](#publish-through-beepboop).

## Publication results

Reports contain a `publications` JSON array and an optional `artifacts` JSON
array. The workflow's OIDC identity binds each report to its repository, run
and attempt.

| Manager          | Result fields and checks                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `cargo`          | Crate name, version, optional expected archive checksum.                                                                           |
| `npm`            | Package name, version, integrity, optional dist tag.                                                                               |
| `oci`            | `ghcr.io/owner/image` or `docker.io/owner/image`, version tag, required `sha256:` digest, optional dist tag.                       |
| `github-release` | `owner/repository`, tag as version, release commit matching the source SHA.                                                        |
| `manifest`       | Public `owner/repository/path.json` or `.rb`, version, required `sha256:` content digest. Beepboop checks the default-branch file. |
| `go`             | Module path, version without `v`, optional expected origin commit. Beepboop checks `proxy.golang.org`.                             |
| `goreleaser`     | Project name, version without `v`. The `v<version>` GitHub release must be public with every asset uploaded.                       |
| `vscode`         | Extension ID `publisher.name`, version. Beepboop checks the Visual Studio Marketplace.                                             |
| `workflow`       | Authenticated workflow result with optional artifacts.                                                                             |

Artifact fields are `id`, `runId`, `name`, `digest` and `expiresAt`. Beepboop
checks them against GitHub's API.

Every required publication must succeed. Missing or skipped required results
block completion. A failed required result fails the execution, and otherwise
a cancelled required result cancels it. Beepboop checks the registry for a
cancelled result when the run ends. For npm and JSR packages, the package
watcher checks it again when the version appears. A version on the registry
marks the result succeeded, and the execution succeeds once every required
result has succeeded. A version with the wrong contents marks the result
failed. A cancel from Beepboop stops these checks. A registry
outage produces an uncertain result. Beepboop shows optional failures next to
the required results.

## Paced publishing

Set `"each": "package"` on a workflow binding to run it once per package in a
release set. [Add crates.io publishing next to a tag-triggered
workflow](#add-cratesio-publishing-next-to-a-tag-triggered-workflow) compares it
with a single publishing run. Beepboop dispatches one run for every required
package of its planned group. When the binding sets `publications`, Beepboop
dispatches runs only for those packages:

```json
{
  "workflows": {
    "publish": { "file": "publish-crate.yml", "ref": "master", "each": "package" }
  }
}
```

Each run receives the package ID, such as `pkg:cargo/example-core`, as the
`package` input next to `beepboop_execution_id`:

```yaml
on:
  workflow_dispatch:
    inputs:
      beepboop_execution_id: { type: string, required: true }
      package: { type: string, required: true }
```

Runs follow the repository's publication order. A package waits for the
packages it depends on. Per-package bindings run only inside a release set.
They cannot declare outputs, artifact inputs or refs.

Beepboop schedules per-package crate runs within crates.io's
[rate limits](https://github.com/rust-lang/crates.io/blob/main/src/rate_limiter.rs).
It keeps one crates.io budget for all of its repositories:

| Publication                    | Burst | Then         |
| ------------------------------ | ----- | ------------ |
| A crate's first version        | 5     | 1 per 10 min |
| A new version of a known crate | 30    | 1 per minute |

Beepboop counts a crate as new until it has seen a published version of it. The
The executions page shows when a waiting crate will publish.

If the registry still refuses a publish, report the publication as
`rate-limited` with the registry's `Retry-After` time. Beepboop moves the
budget past that time and dispatches the package again afterwards. Beepboop
leaves the refusal out of the failed-attempt count.

```json
[{
  "id": "pkg:cargo/example-core",
  "manager": "cargo",
  "name": "example-core",
  "version": "1.2.3",
  "outcome": "rate-limited",
  "retryAfter": "Tue, 03 Nov 2026 10:20:00 GMT",
  "required": true
}]
```

`actions/report` converts a `Retry-After` value in `retryAfter` to ISO 8601.
The value can be delay seconds or an HTTP date. The report API itself accepts
ISO 8601 timestamps.

## Credentials

Store a value under a credential alias, then grant access to a repository,
operation, workflow, ref and optional environment. Beepboop asks for
confirmation before it overwrites an existing alias. These actions need a fresh
touch of an enrolled security key:

- setting a value
- revealing a value
- granting and revoking access
- copying values to GitHub

From a terminal, pipe the value in or type it at the hidden prompt:

```sh
printf %s "$TOKEN" | beepboop secrets set npm-token
beepboop secrets set npm-token
```

An interactive overwrite asks `Overwrite secret <alias> (version N)?` and stops
unless you answer yes. A piped value overwrites without asking. The command
prints the saved version. `beepboop secrets list` shows aliases, versions and
grants.

Choose a delivery method:

| Delivery      | How the workflow receives it                                                   |
| ------------- | ------------------------------------------------------------------------------ |
| `runtime`     | `actions/credentials`, with a JSON `aliases` input and a JSON `values` output. |
| `repository`  | Beepboop copies the value to a GitHub repository secret.                       |
| `environment` | Beepboop copies the value to a GitHub environment secret.                      |

Runtime retrieval also requires the alias in the stream's `credentials` list.
`actions/credentials` masks the values before it writes its outputs.

A workflow setup choice can map environment variables to aliases, for example
`"credentials": { "CARGO_REGISTRY_TOKEN": "crates-io" }`. Setup then makes
three changes:

- It adds the aliases to the stream's `credentials`.
- It adds a `beepboop_credentials` step that runs `actions/credentials`.
- It sets the variables on the step that runs the setup commands.

[Publish a new crate for the first time](#publish-a-new-crate-for-the-first-time)
walks through this mapping for a crates.io token.

The preview names the `beepboop secrets grant` command for each alias. The
dashboard shows the synchronization result for each destination and credential
version.

Revoking a grant stops future access through it. When you remove access, delete
the synchronized GitHub secrets separately and rotate any credential that a
workflow already received.

See [deployment](deployment.md) for encryption keys, login and security-key
enrollment.

### Publish a new crate for the first time

crates.io trusted publishing works only for a crate that already exists. The
first version of a new crate needs an API token. Create a crates.io API token
with the `publish-new` and `publish-update` scopes, then follow these steps:

1. Store the token with
   `printf %s "$TOKEN" | beepboop secrets set crates-io`.
2. Add `"credentials": { "CARGO_REGISTRY_TOKEN": "crates-io" }` to the
   `release` workflow choice. Setup adds this mapping for generated crate
   publishing itself. It adds `crates-io` to the stream's `credentials` list.
   With `beepboop publish`, setup passes the mapping to `actions/publish` as
   its `credentials` input. With Bash `commands`, setup inserts a
   `beepboop_credentials` step that runs `actions/credentials` before
   `beepboop_publish`, and sets `CARGO_REGISTRY_TOKEN` on `beepboop_publish`
   from that step's `values` output. The preview notes print the grant command.
3. Merge the setup PR. A runtime grant requires the alias in the merged
   `credentials` list.
4. Grant the release workflow access:

   ```sh
   beepboop secrets grant owner/repo crates-io --stream main --operation release
   ```

`--operation` defaults to `release`, and `--stream` defaults to the only
configured stream. `--delivery` defaults to `runtime`. A runtime grant covers
the operation's workflow file and ref, and the job's GitHub environment. Pass
`--environment <name>` when the release job sets `environment:`.
`actions/publish` or `actions/credentials` then fetches the value during the
run.

The other two deliveries copy the value into a GitHub secret:

- `--delivery repository --secret-name CARGO_REGISTRY_TOKEN` targets a
  repository secret.
- `--delivery environment --environment release --secret-name CARGO_REGISTRY_TOKEN`
  targets an environment secret.

Copy the value with **Copy latest value to GitHub** on the Secrets page.
`actions/publish` and the generated `beepboop_credentials` step read only
runtime grants. A workflow with a copied secret reads
`${{ secrets.CARGO_REGISTRY_TOKEN }}` itself.

After the first release, set up trusted publishing on crates.io. Open the
crate's **Settings**, then **Trusted Publishing**, and add a GitHub publisher:

- the repository owner and the repository name
- the workflow filename, such as `publish-crates.yml`
- the job's environment, if the job sets one

Then edit the release workflow. Add a `rust-lang/crates-io-auth-action@v1`
step before `beepboop_publish`, remove the `credentials` input, and set
`CARGO_REGISTRY_TOKEN` from the auth step's `token` output:

```yaml
- uses: rust-lang/crates-io-auth-action@v1
  id: auth
- id: beepboop_publish
  name: Publish selected packages
  uses: kjanat/beepboop/actions/publish@v1
  with: { execution-id: "${{ steps.beepboop.outputs.execution-id }}" }
  env: { CARGO_REGISTRY_TOKEN: "${{ steps.auth.outputs.token }}" }
```

The build commands of `actions/publish` see this variable too.

The generated job already has `id-token: write`. `beepboop secrets list` prints
the grant ID. Remove the grant with `beepboop secrets revoke <grant-id>`, and
revoke the API token on crates.io. A crate that you add later needs a token for
its first version again.

### Triage issues and pull requests

`kjanat/beepboop/actions/triage@v1` fetches the stored `TYPESAFE_API_KEY` with
GitHub OIDC and passes it to the triage action. The job needs no checkout, stored
GitHub secret, or release execution. Set `apply: "false"` to preview changes.

```yaml
name: Triage
on:
  issues: { types: [opened, edited, reopened] }
  pull_request_target: { types: [opened, edited, reopened, synchronize] }
permissions:
  id-token: write
  issues: write
  pull-requests: write
jobs:
  triage:
    runs-on: ubuntu-latest
    steps:
      - uses: kjanat/beepboop/actions/triage@v1
        with: { labels: "${{ vars.TRIAGE_LABELS }}" }
```

Add `TYPESAFE_API_KEY` to the selected stream's `credentials` list in
`.github/beepboop.json` and add a `workflows.triage` entry to that stream:

```json
{ "file": "triage.yml", "mode": "observe", "required": false }
```

After merging that configuration, grant the alias to the workflow:

```sh
beepboop secrets grant owner/repo TYPESAFE_API_KEY --stream main --operation triage
```

Beepboop checks the repository, workflow file, default branch, event and any
granted environment before delivering the key. Keep the triage job limited to
trusted workflow code, including for `pull_request_target` runs. Manual runs can
pass a `target` input such as `owner/repo#123`.

## Repository token

`actions/token` gives a workflow a Beepboop App installation token. It defaults
to the workflow's repository. Pushes and pull requests that use a write token
start workflow runs.
Pushes and pull requests that use `GITHUB_TOKEN` start none.

The job needs `id-token: write`. The repository must belong to the owner
account. For a token scoped to the calling repository, the owner account must
have started the run or a Beepboop operation must have dispatched it. Push runs
and same-repository `pull_request` runs qualify. Unenrolled repositories qualify
too. Beepboop refuses `pull_request_target` runs.

```yaml
- uses: kjanat/beepboop/actions/token@v1
  id: beepboop
  with:
    permission-contents: write
    permission-pull-requests: write
- run: gh pr comment "$PR" --body "Done."
  env: { GH_TOKEN: "${{ steps.beepboop.outputs.token }}" }
```

The action takes `permission-contents`, `permission-pull-requests`,
`permission-issues`, `permission-checks`, `permission-statuses` and
`permission-metadata`, each `read` or `write`. It also takes the same
permissions as one `permissions` JSON object, such as
`{"contents":"write","pull_requests":"write"}`. The action refuses a step that
sets both forms. For the workflow's own repository, the token gets contents and
pull requests write by default. Outside the `publish-actions` purpose, the token
route refuses every other permission.

The action also outputs `bot-login`, `bot-id` and `bot-email`. Beepboop
resolves them from the configured App and its GitHub bot user. Use those outputs
for the Git author and committer identity, and use the installation token to
authenticate the push. The `git-identity` output holds the same identity as a JSON
object of `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` and
`GIT_COMMITTER_EMAIL`. Insert it into a step environment. GitHub evaluates a
step's `env` even when an earlier failure skips the step, so fall back to an
empty object:

```yaml
env: { "${{ insert }}": "${{ fromJSON(steps.beepboop.outputs.git-identity || '{}') }}" }
```

The audit log records every token that Beepboop issues.

A run that Beepboop dispatched passes its execution ID:

```yaml
- uses: kjanat/beepboop/actions/token@v1
  with: { execution-id: "${{ inputs.beepboop_execution_id }}" }
```

Beepboop checks that the run is that execution's dispatch. The repository,
workflow file and ref must match, and so must the run ID that GitHub returned
for the dispatch. Without a recorded run ID, the run name must match the title
that Beepboop sent. Dispatched runs cannot request the `publish-actions`
purpose.

Actions publication uses `purpose: publish-actions` and requests exactly
`contents: write` and `workflows: write`. Set `permission-workflows: write` for
this purpose. The distribution tree includes workflow files. The token route
accepts an owner-started `workflow_dispatch` or a push by the owner or the
Beepboop App bot. It requires a run of
`.github/workflows/publish-actions.yml` at the current default-branch SHA. The
source and workflow SHAs must match, and the run must have no reusable workflow
identity. PR runs, other workflow files and stale revisions cannot obtain this
token. Deploy the service through Cloudflare Builds before you use the updated
action. The App installation must have approved Contents and Workflows write
access. The action leaves installation permissions unchanged.

### Read another repository

Set `repository` to `owner/name` to read another repository. Both repositories
must belong to the same owner and the Beepboop App must have active access to
the target. The target opts in by committing a regular file named
`.github/beepboop-token-readers.json` on its default branch. The file contains a
JSON array of repositories allowed to read it, for example `["owner/build"]`.
Each entry authorizes eligible runs from the listed repository.

The token is scoped to that target and defaults to `contents: read`. Any
explicit permissions must consist of `contents: read` alone. Leave `purpose`
unset. Beepboop allows pushes to the caller's default branch, pull requests
whose head belongs to the calling repository, and owner-started manual runs on
the caller's default branch. The token audit entry names both repositories.

```yaml
- uses: kjanat/beepboop/actions/token@v1
  id: dependency-token
  with:
    repository: owner/private-dependency
- uses: actions/checkout@v7
  with:
    repository: owner/private-dependency
    token: ${{ steps.dependency-token.outputs.token }}
    path: private-dependency
    persist-credentials: false
```

## Pull request from a workflow

`actions/pull-request` commits the changes in the checkout as the Beepboop App
and opens a pull request for them. It requests the repository token itself, so
the job needs `id-token: write` and the conditions of
[Repository token](#repository-token) apply.

```yaml
permissions:
  contents: read
  id-token: write
steps:
  - uses: actions/checkout@v7
  - uses: kjanat/actions@fmt
  - uses: kjanat/beepboop/actions/pull-request@v1
    with:
      branch: autofix/dprint
      title: "style: apply kprint formatting"
      body: Formatting drift from the scheduled `dprint fmt` run.
```

The action creates the commit through the GitHub API, so GitHub signs it and
shows it as verified, with the App bot as author. The commit holds every change
in the checkout, including new, deleted and executable files, on top of the
checked-out commit. The action stages the selected working-tree files in a temporary index; the checkout's existing staging is preserved. Each run reconciles `branch` to one commit. Reuse requires an identical tree, parent, and commit message, so changing only `commit-message` creates a new commit. Binary contents, executable modes, symlinks and submodule gitlinks retain their Git representation.

Give this action exclusive ownership of its branch and serialize all jobs using that branch with a shared workflow concurrency group, for example `beepboop-pr-${{ github.repository }}-autofix-dprint` and `cancel-in-progress: false`. Each branch update also compares the current head with the head read during preflight. A competing update wins only once; a stale run fails instead of overwriting it. Concurrent runs requesting identical contents converge on one branch and pull request.

Before uploading objects, the action verifies the base exists, refuses a head with an open pull request against another base, and checks its ownership trailer. Existing branches require explicit `allow-existing-branch: true` adoption unless their head carries this action's repository/branch/base trailer. Adopt only a branch reserved exclusively for this automation. The trailer is an ownership convention; repository writers can edit it.

The branch and pull-request metadata are separate GitHub operations. A failure can leave uploaded objects, an updated branch, or an existing pull request. Rerunning reconciles that state, including an ambiguous response after branch or PR creation. The action keeps completed work and never blindly rolls the branch back. Outputs follow final branch and PR-head verification; another writer can still change either after that read.

Changes are limited to 500 paths, 10 MiB per blob and 50 MiB of blob contents. Each Git subprocess has a 30-second timeout and a 16 MiB output cap. API requests share a five-minute budget from action start, with a 60-second request timeout; preparation also consumes that budget. An unchanged rerun skips blob, tree and commit uploads.

| Input                   | Meaning                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `allow-existing-branch` | Explicitly adopt an existing branch for exclusive automation ownership. Defaults to false. |
| `branch`                | Branch that holds the changes. Required.                                                   |
| `title`                 | Pull request title. Required.                                                              |
| `body`                  | Pull request body.                                                                         |
| `commit-message`        | Commit message. Defaults to the title.                                                     |
| `base`                  | Branch the pull request targets. Defaults to the checked-out branch.                       |
| `add-paths`             | Git pathspecs to commit, one per line. Defaults to every change.                           |

On a `pull_request` run, check out the pull request's branch with
`ref: ${{ github.head_ref }}`. The default checkout of such a run is a merge
commit that holds the whole pull request, and the action refuses it.

The outputs are `pull-request-number`, `pull-request-url`,
`pull-request-head-sha` and `pull-request-operation`, which is `created`,
`updated` or `none`. A checkout without changes opens no pull request and
leaves an existing one as it is.

## Subscriptions

Start an operation when a package changes:

```json
{
  "subscriptions": [
    {
      "id": "refresh-tool",
      "source": "npm:example-tool",
      "event": "package.version.changed",
      "stream": "maintenance",
      "operation": "refresh"
    }
  ]
}
```

The source is `<registry>:<package-name>` for an npm or JSR package. Beepboop
polls every [watched package](#watched-packages) on its schedule and fires the
event once per new version. Event IDs deduplicate delivery.

To open a GitHub issue in the subscribed repository, provide an `issue` with
`title` and `body` in place of `stream` and `operation`. Beepboop expands
`{version}` in both fields and creates the issue through the GitHub App. An
existing issue with the same title counts as delivery.

The app manifest requests read and write access to Issues. For an existing
GitHub App, set the Issues repository permission to **Read and write** in the
app settings. The installation owner must approve the new permission before
Beepboop can open issues. Enable issue subscriptions after deploying the server
and schema that support them.

A `release` subscription names a source repository. It fires after the
repository's required publications succeed. A `workflow_run` subscription also
names an exact `workflow` filename. It fires after that workflow completes
successfully.

For scheduled work, add a five-field UTC cron expression to a workflow binding:

```json
{
  "file": "refresh.yml",
  "ref": "master",
  "schedule": "17 6 * * *"
}
```

Scheduling starts at enrollment. Each reconciliation pass processes up to 100
missed ticks per schedule and saves its position for the next pass.

## Watched packages

The Packages page lists every npm and JSR package that an enrolled repository
publishes or subscribes to, plus packages you add by hand. Beepboop checks each
package every ten minutes. The first check of an already published package
records its version. Later versions start matching subscriptions and send
notifications. The first release of a package that was still unpublished at its
first check does the same.

## Notifications

A destination posts to a Slack Incoming Webhook or to an HTTPS webhook. Its URL
is a [credential](#credentials). Choose the credential name when you add the
destination. Saving a destination needs only the signed-in administrator
session. The URL itself stays in the credential.

From a terminal:

```sh
beepboop notifications add --name "Slack #releases" --kind slack --secret slack-releases --subscribe-new
beepboop notifications subscribe "$DESTINATION_ID" npm:example-tool
beepboop notifications list
```

Turn on **Notify about newly watched packages** to subscribe a destination to
every package that Beepboop starts watching. Toggle individual packages on the
Packages page.

HTTP destinations receive this JSON with an `Idempotency-Key` header equal to
`id`:

```json
{
  "id": "package:npm:example-tool@1.3.0",
  "type": "package.version.changed",
  "package": { "registry": "npm", "name": "example-tool" },
  "version": { "previous": "1.2.0", "current": "1.3.0" },
  "url": "https://www.npmjs.com/package/example-tool"
}
```

Beepboop sends each delivery through a Cloudflare Queue. A failed delivery
retries up to four times, after 30 seconds, 1 minute, 2 minutes and 4 minutes.
It retries network failures and responses with status 408, 425, 429 or 5xx. It
also retries when Beepboop cannot read the destination credential, or when an
administrator edits or disables the destination during the send. Any other unsuccessful response fails immediately.
After the last retry, the delivery fails.

## Version selection and release refs

The preparation API accepts `version` as a string or as one of these request
objects: `{"bump":"patch"}`, `{"bump":"minor"}`, `{"bump":"major"}`,
`{"bump":"prerelease","base":"minor","identifier":"alpha"}`,
`{"bump":"next"}` or `{"bump":"stable"}`. The dashboard offers the same
choices. Increment requests require a synchronized selection. Select
independent version groups separately. A stream can derive its current version
from tags with `"versionSource":{"kind":"tags","prefix":"v"}`. The first
release needs an explicit version.

A workflow binding can declare `refs` with `phase` set to `"version"` or
`"aliases"`, a `prefix` (default `v`), `aliases: ["major", "minor"]` and
`signed` (default false). A ref operation must be the release operation or
depend on it. Use
`actions/publish-refs` after `begin`, and pass the repository token as `token`.
Git needs a tagger identity for an annotated tag. Insert the `git-identity` output of
`actions/token` into the step environment.

When the Worker has the `SIGNER` service binding to the `Signer` entrypoint of
gpg-signing-service, Beepboop signs every new version tag regardless of
`signed`. It signs the planned tag object with that key's primary user ID as
tagger. The action writes the tag with `git mktag` and checks it with
`git verify-tag`. Without the binding, `signed: true` makes the action run
`git tag -s` with the runner's own Git signing key. Completion records the
authenticated action's successful push result without waiting for GitHub's
verified flag. For GitHub to display a verified signature, the key's email must
belong to the repository owner's GitHub account. Alias operations should depend
on the publication operations they distribute.

A version operation also tags every Go module that the stream lists in
`packages`. Each tag uses the module's own prefix, such as `go/v1.2.3` for a
module in `go/`.

`companionModules` lists Go modules whose tag the stream pushes on the release
commit without releasing the module: `"companionModules":
["pkg:golang/github.com/example/tool/go"]` on a stream tagged `tool-v` pushes
`tool-v1.2.3` and `go/v1.2.3` together. The module keeps its own stream, its
own `versionSource` and its own release workflow, and a release of that stream
pushes the same tag again on the same commit. Use it when a script or an
installer needs `go/v<version>` on the commit that carries `tool-v<version>`.
Listing the module in `packages` of the stream instead releases both as one
stream. Discovery blocks a `companionModules` entry that matches no package and
warns about an entry that is not a Go module versioned by tags, or that
`packages` already lists. A version tag that already points at another commit
stops the release, as for every other tag.

A release can take over the version tag of an earlier release of the same
version that published nothing. When a commit on the default branch carries a
version whose tag is the exact signed tag object that a failed or cancelled
release of that version pushed, Beepboop creates the new release and records
the tag it takes over. Its ref plan moves the tag to the new commit with a lease
on the old tag object, so a tag that changed since the plan stays where it is.
Only the stream's own version tag moves; a module tag stays. A version tag that
is also the tag of a Go module of the stream or of the earlier release, such as
`v1.2.3` of a root module, never moves.

Beepboop refuses the takeover once a registry lists any package of the stream,
or of the earlier release, at that version, whatever its dist-tags say. A VS
Code extension counts once the Marketplace or Open VSX lists the version.
Beepboop also refuses once the GitHub release of the tag is published, while
another release of the version runs, and while a workflow run of the earlier
release or any workflow run on the tagged commit has not finished. It checks
again before approval and when the release plans its refs, and a retry or
redispatch of the earlier release is refused while the takeover runs. A tag
ruleset that blocks updates needs the Beepboop App in its bypass list.

Once the stream pushed `go/v1.2.3`, that version of the module belongs to the
stream's release. The module's own stream can release `1.2.3` only on the same
commit. On any other commit Beepboop refuses the release with
`Version tag go/v1.2.3 already targets <commit>` and asks for a new version.

### Package tags

`packageTags` lists packages of the stream that get their own tag on the release
commit, named after the package and the version tag: `"packageTags":
["pkg:cargo/svg-data", "pkg:npm/%40kjanat/svg-toolkit"]` on a stream tagged `v`
gives `svg-data-v1.2.3` and `kjanat-svg-toolkit-v1.2.3` beside `v1.2.3`. An npm
scope joins the name with a hyphen, as in the archive name `npm pack` writes.
Packages that share a name, such as a crate and an npm package both called
`tree-sitter-svg`, share one tag.

When a release succeeds, Beepboop checks each listed package against its
registry and creates a signed annotated tag for each package published at that
version. The tag message is the tag name. The tag is created through the GitHub
API from the `SIGNER` key, so the stream's workflow needs no step for it. A
package that is not published gets no tag, and Beepboop never moves or replaces
a tag that already exists. A release keeps the packages and registries it had
when Beepboop created it, so a later discovery change leaves its package tags
alone.

`beepboop tags backfill` adds the package tags that earlier releases are
missing. It lists every version tag of the stream, prints which package tags
exist, which it would create, which packages were not published at that version
and which tag names already target another commit, and creates the missing
tags after you confirm. Run it once after adding `packageTags` to a stream.
Beepboop answers the backfill in pages. A page starts checks for 10 seconds and
answers within 20, and the CLI requests pages until every tag has an answer. A
check still running after 20 seconds reports a failure, and the next backfill
checks that tag again.

Setup writes `packageTags` with every package of the stream that Beepboop can
check on its registry when the stream's version tag is `v<version>` and the
configuration has no `packageTags` yet.

Discovery blocks a `packageTags` entry that matches no package, matches only
packages that skip their public registry, or is not in the stream's
`packages`, and warns when the stream's release pushes no version tag.

A release records its companion modules and their tag prefixes when Beepboop
creates it, and plans its tags from that record. A discovery refresh during the
release changes neither. Beepboop refuses to create a release whose
`companionModules` entry discovery did not find.

Adoption proposes `companionModules` when a Go module's tags carry the same
versions as another stream's tags, or when one file builds both tag names. The
setup notes name the module, the evidence, and both options, and change
nothing until you choose one. For a stream that only observes tags, or whose
release pushes no version tag, the note says so and offers no option:
`companionModules` takes effect only on a stream whose release pushes a
version tag.

Setup writes `refs` with `phase: "version"` for binary releases and for a
release setup choice with `tagPrefix`, such as `"tagPrefix": "cli-v"`. The
generated `publish-refs` step pushes with a Beepboop App token from
`actions/token`. A push with `github.token` starts no other workflows, and a
workflow that the version tag triggers would never run.

The action publishes an authorized plan with atomic Git pushes and explicit
expected old object IDs. Version tags target one commit. Stable aliases exclude
prereleases and reject downgrades. Beepboop checks the resulting refs before it
completes the operation. Beepboop reserves `refs:` report IDs for this check.

For source-only repositories, a version ref policy can declare a generated
distribution and require immutable GitHub Releases:

```json
{
  "phase": "version",
  "signed": true,
  "immutable": true,
  "distribution": {
    "files": ["dist/main.mjs", "dist/post.mjs"],
    "ancestry": "ours"
  }
}
```

Build and test those files after `actions/begin`, then pass the same JSON path
array to `actions/publish-refs` through its `files` input. Paths are exact file
names, outside Git internals and workflow files. Every configured file must be
present once. Beepboop compares the source bytes, signs a commit that overlays
the generated files onto the reviewed source tree, and signs a two-parent merge
whose tree is the original source tree. The signing service must be configured,
and GitHub must verify both commit signatures.

The authorized ref plan freezes the distribution target. Retries must provide
the same bytes. The runtime verifies the signed commits, tree and parents, then
atomically pushes the patch tag and ancestry merge with expected-old leases.
The default branch keeps its source-only tree while the distribution becomes
its ancestor. An aliases operation that depends on this release targets the
same frozen distribution commit. Source approval, CI and provenance continue
to use the reviewed source SHA.

With `immutable: true`, Beepboop requires repository-level immutable releases
before authorizing refs and verifies the published Release's immutable flag.
It creates no major/minor Releases; those aliases remain mutable. Distribution
Release creation waits for independently confirmed ref and ancestry publication.
The generated files live in Git rather than in Release assets. Existing source
release flows retain their default behavior when these options are absent.

When a dispatched operation lists `github-release:<owner>/<repo>` in its
`publications`, Beepboop creates a draft release before it dispatches the run.
The draft has the tag `<prefix><version>` and targets the release commit.
Beepboop marks the draft as a prerelease for prerelease versions. The run's
`context.draftRelease` holds the draft's `id` and `tag`. Once the draft exists, `draft-release`
returns its numeric `release-id` and GitHub’s `upload-url` template. Use the
ID to attach files from the build:

```yaml
- uses: kjanat/beepboop/actions/draft-release@v1
  id: draft
  with: { execution-id: "${{ inputs.beepboop_execution_id }}" }

- uses: kjanat/beepboop/actions/upload-release-assets@v1
  with:
    execution-id: ${{ inputs.beepboop_execution_id }}
    release-id: ${{ steps.draft.outputs.release-id }}
    assets: |
      asset,sha256,displayname
      dist/tool-linux-amd64.tar.gz,,Linux x86-64
      dist/tool-darwin-arm64.tar.gz,,macOS Apple Silicon
```

Both actions accept an optional `token` input, for example
`${{ steps.bot.outputs.token }}` from an earlier step in the same job.
Draft lookup requires contents read access, and uploading requires contents
write access. If omitted, each action requests its own scoped token.

Supply a manifest inline with `assets` or point `manifest-file` at a file
in the workspace. The action recognizes manifest extensions (including
`.jsonl` for NDJSON) and otherwise detects the format from the content.
Set `format` to override detection, for example `format: nl-sv` for a
literal path containing a comma. CSV and TSV rows can include the local asset path, expected
SHA-256 and display name. JSON accepts an array of objects with the same
fields. NDJSON accepts one object per line. Use `nl-sv` for one literal
file path per line. A display name is the GitHub asset label. The downloadable
filename defaults to the local basename. Set the optional `name` field to
choose a different filename.

The action checks the supplied digests before uploading and uses the draft’s
numeric ID. A retry reuses an uploaded asset with matching bytes and can update
its label. An existing asset with different bytes fails the step. If a rerun
finds an empty GitHub `starter` asset, it polls for completion. If the asset
stays empty, the error identifies it by ID. Confirm the previous uploader has
stopped before removing the abandoned asset and retrying.

Repositories with immutable releases accept assets only before publication.

After the version tag exists, `actions/publish-release` publishes the GitHub
release:

```yaml
- uses: kjanat/beepboop/actions/publish-release@v1
```

The operation must list `github-release:<owner>/<repo>` in its `publications`.
Like a ref operation, it must be the release operation or depend on it.
Beepboop requires the annotated tag `<prefix><version>` to target the release
commit. It then
publishes the operation's draft with its uploaded assets. It refuses while an
upload is unfinished. For an operation without a draft, Beepboop creates the
release, or accepts an existing published release whose tag and prerelease flag
match. Beepboop records the release as the operation's `github-release`
publication.

Beepboop writes the release notes when it publishes or creates the release. It
asks GitHub to generate them, then drops each `by @<name>[bot]` attribution and
each bot entry under `New Contributors`. The notes replace the whole release
body. A retried publication leaves one copy.

### Releases triggered by a tag

If a tag-triggered workflow already builds its release assets, use
[`actions/publish-tagged-release`](../packages/actions/actions/publish-tagged-release/README.md).
It publishes the existing workflow tag as the Beepboop App and can read notes
from a Keep a Changelog section. It does not need a tracked execution.

### Binary builds

A publication workflow can build binaries for its GitHub release. Setup
proposes a build for each binary target of a discovered Cargo crate, `src/main.rs`
or a `[[bin]]` entry, and for each Go `main.go` at a module root or below it.
It skips Go directories named `internal`, `testdata`, `vendor` or `examples` and
nested modules. The setup PR lists every build and every target as a checkbox
under the publication workflow.

Setup initially selects the six macOS, Windows and Linux targets unless the crate needs Unix. Additional supported targets remain available for explicit selection. A crate needs Unix
when its unconditional `[dependencies]`, followed through workspace path
dependencies, include `nix`, `uzers`, `users`, `termios`, `daemonize`, `fork`,
`pty-process`, or `rustix` with a feature other than `std`, `alloc`, `core`,
`net`, `event`, `use-libc` or `rustc-dep-of-std`. Setup then leaves out the
Windows targets and names the dependencies in the PR. A ticked target stays
ticked. When a build is expected to fail on it, the box reads
`windows-amd64 (tool expected to fail)` and a note names the dependencies.
Setup preserves explicit selections. A toolchain/target combination without a build recipe fails configuration validation. Target-specific
dependencies such as `[target.'cfg(unix)'.dependencies]` do not count. Setup
proposes builds only for a workflow whose binding has no `setup` object yet. A
binding with one keeps its builds, including none.

The builds live in the binding's `setup.binaries`:

```json
{
  "binaries": {
    "builds": [
      { "toolchain": "go", "name": "gpg-sign", "module": "client", "package": "./cmd/gpg-sign" },
      { "toolchain": "cargo", "name": "tool", "manifest": "tool/Cargo.toml" }
    ],
    "targets": [
      "linux-amd64",
      "linux-arm64",
      "darwin-amd64",
      "darwin-arm64",
      "windows-amd64",
      "windows-arm64"
    ]
  }
}
```

Generated jobs use Ubuntu 26.04 (including ARM64), macOS 26 (including Intel),
Windows Server 2025 with Visual Studio 2026, and Windows 11 ARM64 with Visual
Studio 2026. The labels are centralized in `packages/domain/src/runners.ts` and follow
the [official runner image list](https://github.com/actions/runner-images#available-images).

`targets` defaults to all six platforms. Setup generates a `begin` job and one
matrix job per build. The `begin` job alone holds `id-token: write`. It runs
`begin` and outputs the release commit and version. Go builds cross-compile on
`ubuntu-26.04` with `CGO_ENABLED=0` and set `main.version`. Cargo builds run on
native runners for the default targets with `cargo auditable build`, which embeds the
crates each binary was built with. `taiki-e/install-action` installs
`cargo-auditable` from its checksummed release. Each build job has only
`contents: read`. It
checks out the release commit, builds it and uploads its file as an artifact.

Additional Go targets use the same pure-Go cross-build recipe: FreeBSD (amd64,
386, arm64), NetBSD (amd64, arm64), OpenBSD (amd64, arm64), DragonFly BSD
(amd64), Solaris (amd64), illumos (amd64) and AIX (ppc64). Target names use Go
architecture names, for example `freebsd-amd64` and `aix-ppc64`.

Additional Cargo targets use the current `cross` release on Ubuntu: Android (amd64, arm64,
arm and 386), FreeBSD (amd64 and 386) and NetBSD (amd64). Cross supplies the
foreign compiler and sysroot. Cross images use upstream `main` tags for every
cross target; the generator adds no Cross version or image digest pins.
These builds use `cross build`; their release
artifacts still receive checksums, an SBOM and attestations, but have no embedded
cargo-auditable dependency metadata. Native legs in a mixed matrix keep
`cargo auditable build`. Go Android builds require a C toolchain and are not
covered by the pure-Go recipe; unsupported combinations are rejected before
workflow generation. Existing project workflows can still supply other build
recipes through observed publications.

The publication job publishes its packages first, then runs these steps:

1. It downloads every artifact and writes `checksums.txt`.
2. It generates an SPDX SBOM named `<repository>.spdx.json` with
   `anchore/sbom-action`. The SBOM describes the repository at the release
   version, lists the crates and Go modules embedded in each binary, and
   records SHA-1 and SHA-256 digests for every file. Syft's Windows PE
   cataloger stays off, so asset file names do not become packages.
3. It attests build provenance and the SBOM for every checksummed file with
   `actions/attest`.
4. It uploads the files to the draft release.
5. It publishes the version tag with `actions/publish-refs` and the release
   with `actions/publish-release`.

The workflow binding lists `github-release:<owner>/<repo>` in `publications`
and declares `refs` with `phase: "version"`.

In an existing workflow, setup adds the `begin` and build jobs and makes the
selected job wait for the builds. It inserts the upload steps before the job's
first `token`, `publish-refs` or `publish-release` step. Without those, it adds
the release steps before the `report` step, or after the `actions/publish`
step. In a workflow that shares preparation and publication, the `begin` and
build jobs run only for `beepboop_operation: release`. A job that already
carries the name `begin` or a build job's name must be a Beepboop binary build.
When the job already uploads binaries, setup replaces its generated release
steps, from the artifact download through `publish-release`. Unticking every
build removes the `begin` and build jobs and the upload steps.

Setup pins every third-party action it writes to a full commit SHA and adds the
release version as a comment, for example
`actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`. The
pinned `anchore/sbom-action` installs the Syft release that its commit names.

Each build names its files with `asset`. The default is
`{name}-{go.os}-{go.arch}{ext}` for Go and `{name}-{rust.target}{ext}` for
Cargo. The placeholders resolve as follows:

| Placeholder       | linux-amd64                | darwin-arm64           | windows-amd64            |
| ----------------- | -------------------------- | ---------------------- | ------------------------ |
| `{go.os}`         | `linux`                    | `darwin`               | `windows`                |
| `{go.arch}`       | `amd64`                    | `arm64`                | `amd64`                  |
| `{rust.target}`   | `x86_64-unknown-linux-gnu` | `aarch64-apple-darwin` | `x86_64-pc-windows-msvc` |
| `{node.platform}` | `linux`                    | `darwin`               | `win32`                  |
| `{node.arch}`     | `x64`                      | `arm64`                | `x64`                    |
| `{uname.os}`      | `Linux`                    | `Darwin`               | `Windows`                |
| `{uname.arch}`    | `x86_64`                   | `arm64`                | `x86_64`                 |
| `{ext}`           | (empty)                    | (empty)                | `.exe`                   |

`{name}` is the build name, and `{version}` is the released version. Setup
blocks the proposal when two files would get the same name.

## Downstream release context

Release subscriptions provide `context.upstreamRelease`. It holds the repository
ID and name, the source commit, the version, the optional tag and GitHub release
ID, the publications and the artifacts. `context.sourceSha` identifies the
destination checkout. The dashboard's execution-history limit leaves release
events and subscription deliveries in place.

Enable the `pre-commit` manager to discover remote hook references. The
`POST /api/hooks/update` endpoint accepts `repositoryId`,
`releaseEventId` and `preview` (default true). With `preview` true, the
endpoint returns the edits. With `preview` false, it opens a PR. Updates use a
verified release event, keep SHA pins and YAML comments, and skip `local` and
`meta` hooks.

For Windows package files, use the [WinGet generation Action](winget.md). For
Homebrew casks and Scoop manifests, use the
[Homebrew and Scoop generators](homebrew-scoop.md).

Package selections and publication records use
[structured PURL identities](package-identities.md). Beepboop also accepts
`manager:name` references in saved configurations and workflow reports.

### Setup input in beepboop.json

`.github/beepboop.json` holds the complete setup. Each workflow binding that
setup generates carries a `setup` object with the input that generates its
file: `job`, `existingTriggers`, `commands`, `publicationSteps`, `credentials`,
`tagPrefix` and `binaries`. A top-level `actionsRevision` records an Actions
revision override. `schemas/v1.json` validates both.

```json
{
  "streams": {
    "main": {
      "release": {
        "workflow": {
          "file": "release.yml",
          "setup": {
            "job": "publish",
            "binaries": {
              "builds": [{ "toolchain": "cargo", "name": "tool", "manifest": "Cargo.toml" }],
              "targets": ["linux-amd64", "darwin-arm64"]
            }
          }
        }
      }
    }
  }
}
```

Setup reads these objects from the default branch. A preview without new
choices proposes no change while the generated files match them. After an edit
to a `setup` object on the default branch, the next preview regenerates the
workflow from it. Every change goes through a setup PR.

**Edit release setup** on the Repositories page and the interactive
`beepboop adopt` edit every field of the setup choices. `startFrom`,
`versionLands`, `versionPrMerge`, `publishWhen`, the tag prefix and the binary
builds and targets have their own controls. The CLI asks whether the Start release workflow may start releases, and for `versionLands` and
`publishWhen` when `.github/beepboop.json` holds none, and for the rest after
**Customize**, which also asks for `versionPrMerge`. Fields without a dedicated control,
`versionSource`, `versionFiles`, `needs`, `operations` and `credentials`, take
JSON and are checked against the same schema. A new schema field fails the
type check until both editors declare a control or a JSON field for it.

Repositories set up before this change keep their choices on the Beepboop
server. On the next refresh without an open setup PR, Beepboop opens one setup
update PR that writes those choices into the bindings. Beepboop opens that PR
once. A closed migration PR stays closed.

### Automatic setup PR maintenance

For an enrolled repository with an open setup PR, Beepboop recomputes the
proposal from the current source on each default-branch push webhook and on the
scheduled repository refresh. Beepboop reuses saved stream choices while their
source configuration stays the same. For older proposals without saved choices,
Beepboop rediscovers the choices from the current manifests and workflow
integrations.

While Beepboop wrote every commit on the setup branch, it rebuilds the branch
as one commit on the default branch and force-pushes it. Once anyone else
commits to the branch, Beepboop stops updating that PR, its branch and its
description. **Replace edited setup branch** on the Repositories page
force-pushes Beepboop's proposal and deletes those commits. Maintenance then
resumes. Beepboop shows missing permissions and unresolved workflow choices on
the PR. An unchanged proposal creates no commit. Beepboop never reopens closed
or merged setup PRs, and maintenance never publishes or dispatches a release.

### Edit the setup PR with checkboxes

The setup PR description names the inspected default-branch head. A setup
update PR then lists what changes in release behaviour, each change with its
old and new value. Packages that Beepboop holds for missing files follow, then
the choices. Every changed file and configuration path sits in a folded list at
the end.

The setup PR description lists each release stream with a checkbox for every
publishable package, and for every proposed binary build and target. A release succeeds only when every ticked package
publishes. Each stream also lists `startFrom` (`action`, ticked when the Start
release workflow may start releases), `versionLands` (`via-version-pr` or `via-direct-commit`, tick one),
`versionPrMerge` (`manual`, `squash`, `merge` or `rebase`, tick one, `manual`
ticked until you change it) and
`publishWhen` (`approved-in-beepboop`, `version-pr-merged` or
`version-commit-pushed`, tick one), each value with the sentence that says what
it does. A stream that takes its version from tags, or versions packages
independently, says why it offers no `startFrom` or `versionLands`.
Beepboop ticks only what `.github/beepboop.json` already holds. A question
without a tick gets a note that says what Beepboop does until you answer it,
and setup writes no value for it. The description lists `versionScope`, the
preparation and publication workflows, and their `existingTriggers` as text. Change those under
Repositories, **Edit release setup**. Tick or untick boxes in the GitHub UI to
change the proposal. Beepboop waits until 5 seconds pass without another edit.
It then rebuilds the proposal once from the boxes and rewrites the text between
`<!-- beepboop:setup:start -->` and `<!-- beepboop:setup:end -->`. Text above
and below those markers stays as you wrote it, so a closing keyword such as
`Closes #26` belongs there. A description from before the markers keeps every
line that Beepboop's last version of it did not contain, below the end marker. As with automatic maintenance, unresolved choices and edited
setup-branch files appear on the PR, and Beepboop leaves the branch as it is.

The choices end with an unticked **Release after merge** box. Beepboop
reads it from the merged PR. Ticked, the merge commit releases its unpublished
version under the configured `publishWhen`. Unticked, Beepboop starts no release
for the merge commit. Later default-branch commits release under the configured
`publishWhen`.

The GitHub App needs the **Pull request** event. The app manifest subscribes to
it. Existing installations must tick the event in the App settings.

## Discovery and dashboard consistency

Tag discovery reads up to 100 refs per GraphQL page and stops at 10,000 tags. It resolves up to eight annotated-tag layers and rejects deeper or non-commit targets. Explicit read-only GraphQL queries retry transient server failures; mutation requests keep their existing single-attempt policy. GraphQL errors, including partial responses, stop discovery with their upstream diagnostics. Rate-limit errors remain distinguishable. Pages are separate reads, so discovery provides no atomic snapshot across concurrent tag changes. Historical reports of an 18-second discovery are observations, not a reproduced benchmark or a latency guarantee.

A release completion record is captured once by the repository coordinator after all required publications for the same frozen release succeed. Dashboard attention reads those records independently of its 200-execution page. The recorded completion time stays fixed when auxiliary operations finish or the projection is rebuilt. Older records use their first retained projection timestamp; their original completion time cannot be recovered exactly. This fallback also stays fixed on reindex.

Legacy execution states are decoded once into the indexed state projection. Unnormalized rows are processed in batches of 100 using a partial index and conditional updates; subsequent reads return at most 200 execution documents. New projections write the decoded state directly. The initial compatibility pass scales with legacy history, while steady-state page reads stay bounded. Malformed records remain visible as unreadable entries.

Saved dashboard folds retain at most 1,024 explicit choices. Visible choices take precedence when older off-page choices are evicted. Initial rendering and programmatic changes keep their defaults; completed user summary clicks persist the choice. Storage quota failures leave the disclosure usable.
