export const handWrittenReleaseWorkflowBeginningPromote = `# Beepboop-approved dispatch pipeline.
#
#   beepboop ── register approved release
#     └─ verify ── cargo test
---
name: release
run-name: \${{ inputs.beepboop_title || github.workflow }}
on:
  workflow_dispatch:
    inputs:
      beepboop_execution_id: { required: true, type: string }
      beepboop_title: { required: false, type: string }
# Serialize approved releases without cancelling an active publish mid-flight.
concurrency: { group: release, cancel-in-progress: false }

jobs:
  beepboop:
    name: register approved release
    runs-on: ubuntu-26.04
    permissions: { contents: read, id-token: write }
    outputs:
      execution-id: \${{ steps.begin.outputs.execution-id }}
    steps:
      - uses: kjanat/beepboop/actions/begin@v1
        id: begin
        with:
          execution-id: \${{ inputs.beepboop_execution_id }}
          stream: main
          operation: promote # the stage that publishes

  verify:
    needs: [beepboop]
    runs-on: ubuntu-26.04
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with: { sparse-checkout: ".github/actions\\ndistribution/npm/targets.json", persist-credentials: false }
      - run: cross build --release --locked --target "\${target}"
          --bin tool
`;

export const handWrittenReleaseWorkflowBeginningRelease = handWrittenReleaseWorkflowBeginningPromote.replace(
	'operation: promote #',
	'operation: release #',
);
