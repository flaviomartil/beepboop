# Releasing Beepboop with Beepboop

The `cli` stream in `.github/beepboop.json` releases **@kjanat/beepboop** to
npm and JSR. The private Astro/Worker package stays private. The public package
contains only the Bun CLI bundle, its typed `run()` entrypoint, metadata and
README; DreamCLI is its only runtime dependency. Its license is `GPL-3.0-only`.

## One-time registry setup

Neither package existed when this integration was implemented. Before the first
release:

- Create/reserve `@kjanat/beepboop` on npm and configure its trusted publisher:
  GitHub owner `kjanat`, repository `beepboop`, workflow `publish-cli.yml`, no
  environment. Until npm trusts the workflow, the `cli` stream's granted
  `npm-token` credential authenticates the publication.
- Store a JSR access token as `jsr-token`. Beepboop creates `@kjanat/beepboop`
  on JSR and links it to `kjanat/beepboop` when a release starts. GitHub OIDC
  supplies publishing credentials.
- Deploy this revision through the existing Cloudflare Builds path, then refresh
  the enrolled repository's inspection so it reads the `cli` stream and JSR
  adapter. The existing setup PR is unnecessary once this configuration is on
  the default branch.

These are registry/account operations; adding workflow files alone does not
perform them. Publication is never triggered just by pushing this change.

## Release flow

From the Beepboop checkout, run `bun link` once to make the CLI available on
`PATH`, then start the first release:

```sh
bun link
beepboop release 0.1.0
```

Use `patch` for a later bump. Without linking, run
`bun run beepboop release 0.1.0` directly from the checkout instead. Neither
method needs a published CLI package. The CLI infers `kjanat/beepboop` and the
sole `cli` stream, shows the
server's source commit and npm/JSR version changes, and starts preparation after
confirmation. It carries the reviewed plan ID and source SHA automatically.
This releases the server's default-branch state rather than uncommitted local
files. The dashboard flow below remains available.

1. Open **Prepare a release**, select `kjanat/beepboop` and stream `cli`, and
   preview an explicit first version such as `0.1.0`. `0.0.0` is an unpublished
   baseline and the release workflow rejects it.
2. Prepare the reviewed plan. Beepboop dispatches `prepare-cli.yml`, which applies
   both manifest edits, installs dependencies, runs checks and package smoke
   tests, and submits the resulting files through `actions/prepare` for a PR.
3. Review and merge the PR. Beepboop detects the prepared package versions on
   the default-branch push and creates the release. Inspect it with
   `beepboop executions list` (or `bun run beepboop executions list` without linking), then
   publish that release in Beepboop. Publishing checks the exact merged
   commit's signature and CI results.
4. Beepboop dispatches `publish-cli.yml`. `actions/begin` authenticates the
   execution, then the workflow checks out its reviewed source SHA and checks
   that both package versions match the execution. When master moved on without
   changing the manifests or the release workflows, the run starts on the newer
   master and builds the reviewed source SHA, and npm provenance names the newer
   master commit. It rebuilds and tests the installable package before publishing.
5. npm publishes with provenance and its trusted-publisher transport. Stable
   versions use `latest`; prereleases use `next`. JSR publishes via OIDC. Both
   results are reported even if one publisher fails. Beepboop independently
   checks npm's exact version, integrity and dist tag, and JSR's exact unyanked version
   and immutable file metadata. Both are required for release completion.

The workflow uses Bun for the CLI, build and tests. Only npm's supported
OIDC/provenance publisher uses the npm CLI; `bun publish` does not support
provenance. When npm already has the version with this build's integrity, the
step skips publication and reports that integrity. Any other integrity fails the
npm step with both digests. When JSR already has the version, the JSR step
compares the checksum of every published file with this build. Matching files
skip publication; any difference fails the step and names the changed files.

JSR uses `pkg:jsr/%40kjanat/beepboop`, distinct from `pkg:npm/%40kjanat/beepboop`.
This is a provisional extension following [PURL proposal #457](https://github.com/package-url/purl-spec/issues/457),
not a registered upstream definition. Its JSON definition lives in `packages/domain/src/purl/extensions`;
the same generator produces its TypeScript identity and runtime validation. All JSR packages
require an `@scope`, lowercase registry names, and an optional SemVer version.
Upstream refreshes leave local extensions intact. Historical
`pkg:generic/%40kjanat/beepboop?repository_url=https:%2F%2Fjsr.io` references in
stored records, configurations and frozen releases resolve to the new JSR identity.
The general PURL parser still preserves explicit generic identities unchanged.

## Local verification

```sh
bun run build:cli
bun run check:cli
bun run check:jsr
```

`build:cli` writes the `package.json` version into `jsr.json`. `check:cli`
fails when `cli.js` still imports a `@/`, `@beepboop/` or `@beepboopbot/`
workspace module. It packs and installs the real tarball into a temporary
directory outside this repository, then runs its installed executable,
version, help, completions, release flag and module export. `check:jsr` performs JSR's publication dry run.
These checks also run in CI and the preparation/publication workflows.
