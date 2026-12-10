# Beepboop CLI

The `beepboop` CLI calls the same API as the dashboard and follows the same
repository policy. Run it from this checkout with `bun run beepboop`, or run
`bun link` once to put a `beepboop` executable on your `PATH`. The CLI needs
Bun.

```sh
bun run beepboop auth login
bun run beepboop auth status
bun run beepboop repositories list
bun run beepboop repositories show kjanat/actionlint
bun run beepboop repositories discover kjanat/actionlint
bun run beepboop repositories adopt kjanat/actionlint
bun run beepboop executions list
bun run beepboop secrets list
```

`auth login` asks for the server URL and whether to open your browser. It prints
a URL and a confirmation code. Open the URL, sign in through OpenAuth, check that
the code matches, and approve the terminal. The command waits up to five
minutes. The session lasts until `auth logout`, which revokes it on the server
and deletes the local credential. After a revocation you log in again.

The CLI keeps one credential per server. It writes the file atomically with mode
`0600` in a `0700` directory under `$XDG_STATE_HOME/beepboop`, which defaults to
`~/.local/state/beepboop`. The server stores only a hash of the session token.

Every command accepts `--server https://beepboop.kjanat.dev` and reads
`BEEPBOOP_SERVER`. Plain HTTP works only for localhost. The CLI refuses
redirects on requests that carry credentials.

Repository and execution lists print tables. Add `--json` to get the full API records.
Plans and other structured responses print as JSON. Every command has `--help`.
When stdin is a terminal the CLI prompts for a missing repository, stream,
version, plan or confirmation. Arguments you pass skip their prompts, and scripts
must pass every required input. `auth login --server URL --no-browser` prints
the login link and leaves the browser closed.

Flags use kebab-case, such as `--release-version`, `--source-sha` and
`--plan-id`. The camelCase spellings `--releaseVersion`, `--sourceSha`,
`--planId` and `--secretName` are deprecated. They still work and warn with the
new name.
The root `--version` flag prints the CLI version.

The package is `@kjanat/beepboop` on npm and JSR. Install it with
`bun add --global @kjanat/beepboop`. [How Beepboop releases its CLI](cli-release.md)
walks through the preparation and publication of that package.

## Release preparation and execution

From a repository checkout, start a version bump with:

```sh
beepboop release patch
beepboop release minor
beepboop release 0.1.0
```

`beepboop release` reads the GitHub repository from the checkout's `origin`
fetch remote. Without an `origin`, it uses the only GitHub remote. It accepts
HTTPS, SCP-style SSH and `ssh://` remotes. Pass `--repository owner/repository`
to override the remote or to run outside a checkout. The repository must be
enrolled already. The release preview skips discovery and leaves setup PRs
alone.

The server returns the configured release streams. When one stream can publish,
the CLI picks it. With several streams the CLI shows which packages each one
ships. Pass `--stream NAME` to choose. Without a version argument the CLI asks
for a patch, minor or major bump or an explicit version.

The preview shows the package versions, the file changes and the exact source
commit on the server. Beepboop releases the default branch as the server sees
it. Local commits and uncommitted files stay out. After you confirm, the CLI
passes the plan ID and source SHA to preparation. The server refuses a plan that
changed since the preview. Before it starts, the preview says how the prepared
version publishes: for example, "This prepares 0.2.0. After the version PR
merges, `publishWhen: approved-in-beepboop`: You publish it". The output then
names the preparation and lists the steps that follow.

The confirmation starts the release, and starting it also publishes it. Beepboop then bumps the version,
publishes and tags, and nothing asks again. The command follows the release: a spinner
shows the version bump, the wait for checks and the dispatch. Progress bars
count the finished binary build legs, the publications and the uploaded release
assets, and tables list each package's and each binary's outcome with links to
the run and the GitHub release. Human output shortens commit SHAs and execution
IDs to 12 characters; `--json` and link targets keep the full values. With a version PR, the command links the PR and
stops, and merging it publishes the release. A failing check or a refused bump
ends the command with exit code 1 and the reason. The command polls every 5 seconds for at most 60 minutes. After that it stops
following with exit code 1, and the release goes on in Beepboop. `--json` prints the started
release and returns at once. Spinners and progress bars stay off when the
output is not a terminal, and `NO_COLOR` turns off the colors and links. See [Start a release](automation.md#start-a-release).

For a managed stream that stores its version only in `versionFiles`, the CLI
can start publication when the release workflow publishes a matching version
tag. Independent versions and tag-based streams without a matching tag
publisher support preparation only. A new version also stops after preparation
when `prepare.strategy: "workflow"` delegates the bump. If no publishable
package manifest carries the version, starting publication requires a workflow
that publishes the version tag. In those cases, `release.publishWhen`
determines when publication starts.

The confirmation defaults to no. `--yes` skips only the confirmation; the
preview still prints. When stdin is not a terminal the CLI prints the preview
and starts without asking, as with `--yes`. Piped output alone still asks.
`--dry-run` plans on the server, prints the
preview, or JSON with `--json`, and starts nothing. `--json` on its own also
previews and stops. Pass the version, and `--stream` when the repository has
several streams. Add `--yes` to start with `--json`:

```sh
beepboop release patch --repository owner/repository --stream main --dry-run
beepboop release patch --repository owner/repository --stream main --yes --json
```

`--auto`, `--no-auto` and `--merge` decide for this release who merges its
version PR, in place of `prepare.versionPrMerge`. `--merge squash`, `merge` or
`rebase` turns on GitHub auto-merge with that method. `--auto` uses the
stream's method, or `squash` when the stream merges by hand. `--no-auto` leaves
the version PR for you. A release that commits its version, prepares in its own
workflow or already carries its version opens no version PR and refuses these
flags. A release already in preparation keeps its first choice and refuses a
different one.

```sh
beepboop release minor --merge rebase
```

When the default branch already carries the version, `beepboop release`
publishes it after the same single confirmation, including a release that
waits for you to publish it. It handles only shared-version streams. Independent package versions use `plan-set` and
`prepare-set` below.

For a stream whose `versionSource` reads tags, an explicit start uses the
latest matching tag to choose the next version. The release workflow must
publish a version tag with the same prefix. If preparation is needed, merging
the version PR starts publication for that reviewed commit.

The lower-level commands split preview, preparation and publishing into
separate steps. Take stream names from `repositories show`. The CLI looks up the
repository by its enrolled name.

```sh
beepboop releases plan kjanat/actionlint --stream main --release-version 2.1.0
beepboop releases prepare kjanat/actionlint --stream main --release-version 2.1.0 \
  --source-sha REVIEWED_SOURCE_SHA --plan-id REVIEWED_PLAN_ID
beepboop executions list
beepboop executions list --all --state failed --state blocked
beepboop executions publish EXECUTION_ID --source-sha REVIEWED_SOURCE_SHA
beepboop executions publish EXECUTION_ID --source-sha REVIEWED_SOURCE_SHA --force
beepboop executions cancel EXECUTION_ID
beepboop executions recover EXECUTION_ID
beepboop executions recover EXECUTION_ID --action retry
beepboop executions recover EXECUTION_ID --action redispatch
beepboop executions checks EXECUTION_ID --choice rerun
beepboop tags backfill --dry-run
beepboop tags backfill
```

`executions list` shows the executions of the current checkout's repository, read from the
`origin` remote as `release` does. Outside a checkout it shows every
repository. `--repository NAME` or `BEEPBOOP_REPOSITORY` picks one, and `--all`
shows every repository whatever the checkout says. `--stream`, `--operation`,
`--release-version` and `--limit` (1 to 200) narrow the list, and `--state` can repeat. `--json`
prints a summary per execution (id, repository, stream, operation, state, version,
source commit, update time and each publication's id and outcome); add `--full`
for the whole record.

Pass the exact `sourceSha` and `planId` from the preview. The server rejects a
preparation whose plan changed. `executions publish` names one reviewed commit. `--force` publishes when the signature or
checks fail, and the audit log records each failure it overrode. `--force`
cannot publish a version whose tag already targets another commit, unless the
release takes over the tag of an earlier release of that version that published
nothing. See [Version selection and release refs](automation.md#version-selection-and-release-refs). `executions cancel` cancels the operation and its running
workflow. `executions recover` reconciles by default. Pass
`--action retry` to retry. The server applies its usual publishing and
dispatch rules. `--action redispatch` runs the current workflow of the default
branch for a failed release whose version tag already targets its release
commit, and follows that release to its end or for at most 60 minutes. Use it when the fix for the
failure is in the workflow; a retry would run the old workflow again. See
[Publish through Beepboop](automation.md#publish-through-beepboop).
`executions checks` resolves a release that its checks stop: `--choice rerun` reruns
the failed checks and waits, `skip` releases it without them, and `always`
switches them off for the stream.

`tags backfill` creates the package tags of released versions for a stream
with `packageTags`, such as `svg-data-v1.2.3` beside `v1.2.3`. It reads the
current checkout's repository like `release`, prints the missing tags and asks
before it creates them. `--dry-run` only prints, `--yes` skips the question, and
`--json` prints the rows. Only packages the registry lists at that version get
a tag, and existing tags never move. See
[Package tags](automation.md#package-tags).

Independent monorepo releases take a JSON plan, described in
[release planning](release-planning.md):

```sh
beepboop releases plan-set OWNER/REPO --stream main --plan release-plan.json
beepboop releases prepare-set OWNER/REPO --stream main --plan release-plan.json \
  --source-sha REVIEWED_SOURCE_SHA --plan-id REVIEWED_PLAN_ID
beepboop releases start-set PREPARATION_ID --source-sha MERGED_COMMIT_SHA
```

`releases start-set` accepts only preparations from `prepare-set`. Run it after
preparation finishes and the PR is reviewed and merged, with the merged commit.
Shared-version preparations follow the stream's publication policy instead.

## Secrets

```sh
beepboop secrets list
printf '%s' "$TOKEN" | beepboop secrets set crates-io
beepboop secrets grant owner/repository crates-io --operation release
beepboop secrets revoke GRANT_ID
```

`secrets list` prints secret names, versions, grants and deliveries. Values stay
on the server. `secrets set` reads the value from stdin, or from a hidden prompt in a
terminal, and asks before it overwrites a stored version.

`set`, `grant` and `revoke` each need a touch of a registered security key. The
CLI talks to the key directly over HID on Linux and macOS and through Windows
WebAuthn on Windows. It asks for the key's PIN when the key has one. Revealing a
secret works only in the dashboard.

When the repository owner merges a Beepboop setup PR, Beepboop grants each
secret that the PR's workflows request, for runtime delivery to that operation's
workflow. It grants nothing when someone else merges the PR, when a generated
file changed before the merge, or when no value is stored under the name.

`secrets grant` lets one stream operation of a repository use a secret. The
alias must appear in that stream's `credentials` list in `.github/beepboop.json`.
`--stream` defaults to the only stream, and `--operation` defaults to `release`.
`--delivery runtime`, the default, makes the credentials action fetch the value
during the run, for the granted workflow file, ref and environment. With
`--delivery repository` or `--delivery environment`, Beepboop copies the value
into the GitHub secret named by `--secret-name` when you press **Copy latest
value to GitHub** in the dashboard. Environment delivery also needs
`--environment`.

## Notifications

```sh
beepboop notifications list
beepboop notifications add --name releases --kind slack --secret slack-webhook
beepboop notifications subscribe DESTINATION_ID npm:svgo
```

A destination posts to the webhook URL stored in a secret. `--kind` is `slack`
or `http`. `--subscribe-new` subscribes the destination to every package that
Beepboop starts watching later. `subscribe` takes a package as `npm:name` or
`jsr:@scope/name`.

## Shell completions

DreamCLI generates completions from the command definitions. `beepboop adopt`
completes `--package`, `--must-publish` and `--binary` with the packages and
binaries of the repository, read from the server's setup plan:

```sh
beepboop completions zsh
beepboop completions bash
beepboop completions fish
beepboop completions powershell
```

To load completions into the current zsh session:

```zsh
autoload -Uz compinit
compinit
source <(beepboop completions zsh)
```

To keep them, save the output as `_beepboop` in a directory on your `fpath`.
Your shell configuration must run `compinit` after that directory joins
`fpath`.

## Configure repository releases

Run `beepboop adopt` in a checkout to set up its releases. The CLI reads the
GitHub repository from the `origin` remote, enrolls it, prints the proposal and
opens or refreshes the setup PR. When stdin is a terminal it asks once before it
opens the PR, and the default answer is yes. Otherwise it opens the PR right
away. A proposal with unresolved requirements opens nothing and exits with
status 1. Install the Beepboop GitHub App on the repository first.

`beepboop adopt owner/repository` names the repository instead.
`beepboop repositories adopt owner/repository`, `beepboop repo adopt` and
`repositories setup` do the same. They also accept a bare repository name, a
GitHub URL or an SSH URL.

The proposal describes each stream: which workflow publishes which packages
where, which tags start it, and what runs in the version PR. A tag-triggered
workflow keeps its triggers. When crates in the repository have no publishing
workflow, the proposal adds one that publishes them and then pushes the version
tag and each Go module tag. That tag starts the existing workflow. The setup PR
body explains each stream, its publication order and anything setup left out.
A closed setup PR does not block a new one.

Answer no to choose the setup yourself in the guided flow below. A proposal
with unresolved requirements starts the guided flow directly.

The guided flow asks for packages and release workflows. Beepboop names new
workflows after the selected package or the repository and writes their jobs
and dispatch triggers. A Cargo release that updates a lockfile can use one
workflow with a preparation job and a release job. Managed version PRs need
no preparation job. For an existing workflow the CLI asks for a job only when
it cannot tell which one publishes. You map publishing steps to packages
explicitly.

Command prompts take Bash commands, and Beepboop writes them into one workflow
step. Cargo and plain npm packages get editable suggested commands, and a repository with
`uv.lock` gets `uv lock` at the end of its preparation commands. Generated npm
targets, VS Code extensions and other package types need your own commands.
Optional steps let you change filenames and versioning, add release streams and
pick the Actions revision. The default is the current compatible Actions
release.

In the guided flow the CLI prints the inspected commit and the current and
proposed files. It asks before it creates or refreshes the setup PR. Unresolved requirements block the
apply. Merge the setup PR yourself, then run `repositories discover` to inspect
the default branch again.

Every setup choice field also has a flag. With setup flags, `adopt` applies the
flags to the proposal, prints the plan and opens the setup PR without asking
anything. A field without a flag keeps its proposed value, and a release option
nobody chose stays unanswered in the setup PR:

```sh
beepboop adopt owner/repository --release-file release.yml \
  --start-from action --version-lands via-direct-commit \
  --publish-when version-pr-merged \
  --binary tool --target linux-amd64 --target darwin-arm64
```

- `--operations` accepts JSON operation choices. A backfill has
  `"backfill": true` and `"needs": []`. It runs with
  `beepboop executions backfill RELEASE_ID OPERATION` for a published release.
- `--stream` names the release stream the other flags change. It is needed
  when the proposal has several groups, and a new name adds a group.
- `--package` and `--must-publish` take a package name or PURL and repeat.
  `--must-publish` defaults to the `--package` list.
- `--companion-module` takes a Go module name or PURL and repeats. The release
  also pushes that module's version tag on the release commit.
- `--version-scope`, `--start-from` (`action` only), `--version-lands`,
  `--version-pr-merge` and `--publish-when` take the values of `versionScope`,
  `startFrom`, `versionLands`, `prepare.versionPrMerge` and `publishWhen` in
  `.github/beepboop.json`, shown in completion and help.
- `--prepare-*` and `--release-*` set the workflow fields: `file`, `job`,
  `existing-triggers`, `commands`, `tag-prefix`, `publication-steps`,
  `credentials` and,
  for preparation, `binaries`. A new workflow gets the `prepare` or `publish`
  job and the suggested commands unless you give them.
- `--binary` (repeats) picks a discovered binary for the GitHub release.
  `--target` (repeats) picks its targets. Without `--target`, the saved targets
  stay. A release without saved targets gets the targets every chosen binary
  can build.
- `--version-source`, `--version-files`, `--observe`, `--publication-needs`,
  `--operations` and `--actions-revision` take the JSON or text the choices file uses.

With `--choices`, a flag replaces that one field of the file. `--plan` refuses
setup flags. These flags are deprecated: `--required` (use `--must-publish`),
`--versioning` (`--version-scope`), `--start` (`--start-from`), `--bump`
(`--version-lands`), `--approval` (`--publish-when`), `--needs`
(`--publication-needs`), `--prepare-triggers` (`--prepare-existing-triggers`)
and `--release-triggers` (`--release-existing-triggers`). They still work with
their earlier values and print the current flag name. The earlier `--promote-*`
flags also warn and set the corresponding `--release-*` fields. Both
`--promote-triggers` and `--promote-existing-triggers` point to
`--release-existing-triggers`.

For automation, pass a JSON choices file with `--choices choices.json` and save
the preview with `--output setup-plan.json`. That command only previews. After
you review the saved plan, apply it:

```sh
beepboop adopt owner/repository --choices choices.json --output setup-plan.json --json
beepboop adopt owner/repository --plan setup-plan.json --apply
```

`--json` prints the full preview without prompts. Without `--choices` it prints
the server's current proposal, unresolved requirements included. A preview
enrolls the repository and writes no repository files. `--apply` needs a saved
plan and refuses `--choices`. The server rejects the apply when the source,
choices, generated files, preset revisions or setup branch changed after the
preview. The dashboard goes through the same API and validation.

A choices file holds `streams` and an optional `actionsRevision`, which is a
release tag or a full commit of the published Actions. The choices file is the
setup API and uses the names and values of `.github/beepboop.json`. The names
`versioning`, `required`, `start`, `bump`, `approval`, `needs` and a
workflow's `triggers` are deprecated. They still load with their earlier values, and
`beepboop adopt` warns for each one in a `--choices` or `--plan` file. Each
stream has these fields:

- `name`, `packages` (PURLs), `versionScope` (`one-for-stream`, `per-package`
  or `none`), `mustPublish` (PURLs) and `publicationNeeds`.
- `publishWhen`, `versionLands` and `startFrom` (`action` only), with the
  values of `.github/beepboop.json`.
- `versionPrMerge`: `manual`, `squash`, `merge` or `rebase`, written to
  `prepare.versionPrMerge`.
- `versionSource`, such as `{ "kind": "tags", "prefix": "v" }`, to read the
  stream's version from its tags.
- `versionFiles`, extra files that carry the version, in `json`, `yaml`,
  `toml`, `text` or `keep-a-changelog` format.
- `companionModules` (PURLs), Go modules whose version tag the release also
  pushes on the release commit. Setup proposes it in its notes when a module's
  tags follow another stream's tags, and never sets it unasked.
- `prepare` and `release`, each a workflow choice.
- `observe`, a list of workflows that Beepboop watches. Each entry has `name`,
  `file`, an optional `ref` pattern and the `publications` that workflow
  produces. An observed stream needs no `prepare` or `release`.

A workflow choice has these fields:

- `file` and an optional `job`.
- `existingTriggers`: what happens to the existing triggers of a workflow
  Beepboop runs. `keep-and-report`: The workflow keeps its existing triggers.
  Beepboop reports a trigger that conflicts with its dispatch.
  `replace-with-dispatch`: Beepboop replaces the workflow's existing triggers
  with its own dispatch. `keep-and-block-conflicts`: The workflow keeps its
  existing triggers. Beepboop blocks the setup when a trigger cannot work with
  its dispatch. These sentences come from
  [`packages/domain/src/setup-terms.ts`](../packages/domain/src/setup-terms.ts).
  An existing workflow with push or tag triggers needs `replace-with-dispatch`,
  and when it has several jobs you first move the release job into its own
  workflow.
- `commands`, the Bash commands for the generated step.
- `publicationSteps`, which maps PURLs to the IDs of the steps that publish
  them. A workflow that already reports through Beepboop needs no new mappings.
- `credentials`, which maps environment variable names to secret aliases for
  the commands step.
- `tagPrefix`, the prefix of the version tag the workflow pushes, such as `v`.
- `binaries`, Go or Cargo builds for the release assets.

A preview with unresolved trigger conflicts stays blocked until you choose
`existingTriggers` for that workflow.
