# Beepboop agent instructions

## Deployment

Cloudflare Workers Builds deploys `beepboop.kjanat.dev` on every push to
`master`. The build runs in Cloudflare and has no GitHub Actions run. A merged
pull request is live once that build finishes.

## MO

This repo requires PR's.
Please get your shit tested properly with other subagents, and only then create pr.
Do not ask to create a PR.

coderabbit reviews the pr whenever it wants, for free. codex also is supposed to review the pr.
after pr has been merged, check in 15 minutes after to check if coderabbit posted a "Big if true" comment.

It usually contains worthwhile shit to address. Do that.

## Tests

Test crap wherever it is a useful behavioral thingy crappy thing.
No waste my time and CI on shit.

Please if you see that tests can be faster, proactively clean them up so they run way, way faster thx.

## Vocabulary

Name things with the terms in `docs/ubiquitous-language.md`.

## Compatibility

The CLI and the server ship together. Change contract shapes without fallbacks
for older CLI builds. Keep decoders for stored data, and keep warned deprecated
aliases only for configuration keys, CLI flags and commands, action inputs and
outputs, and routes that users or workflows call.

## Libraries

Use effect. You think, sleep, breathe effect. If it isn't effect, you faint.

**Learning more about Effect**\
This repository uses the Effect Typescript library.

Before writing any Effect code, first read `node_modules/effect/AGENTS.md`
**completely**, and follow the links in the file when required.

If you need to learn more about particular Effect api's and concepts that the
guide doesn't cover, search through the source code in `node_modules/effect/src`.

## Some commands

Format the code with `bunx @kjanat/fmt` from the project root.
