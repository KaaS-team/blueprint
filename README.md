# blueprint

blueprint is a catalogue of engineering skills, agents and rules for coding agents, packaged as four Claude Code plugins and a small installer.
Engineers use it to copy a skill into the skills folder of their coding agent, and the factory reads its catalogue to pick packs for a task.

## Install

You need Node 22 or newer, git, make and npm. Clone this repository, open the folder, and run the gate:

```sh
make check
```

`make check` runs every check script under `scripts/` and then the node tests. It ends with a line such as `# fail 0`.

On a fresh clone `make check` first runs `npm ci`, which fetches the two dependencies in `package.json` from the npm registry into `node_modules`. Later runs skip that step.

## Claude Code plugins

From the cloned folder, add this repository as a plugin marketplace and install the plugins you want:

```sh
claude plugin marketplace add ./
claude plugin install blueprint-core@blueprint
claude plugin install blueprint-review@blueprint
claude plugin install blueprint-ship@blueprint
claude plugin install blueprint-design@blueprint
```

`claude plugin list` then shows each one as enabled.

## First command

Get skill recommendations for a repo. Each line shows the evidence behind it. UI skills only appear when the repo has UI evidence:

```sh
node bin/kaas-blueprint.mjs recommend path/to/repo
```

List the skills the installer knows:

```sh
node bin/kaas-blueprint.mjs list
```

Output:

```
debug-e2e	core
domain-modeling	core
grilling	core
intent	core
systematic-debugging	core
verification-before-completion	core
build-on-design-system	design
design-system-map	design
read-design	design
visual-check	design
visual-diff	design
add-dependency	review
code-review-and-quality	review
codebase-design	review
doc-drift	review
first-run	review
improve-codebase-architecture	review
plan-critic	review
repo-audit	review
structural-test	review
impact-map	ship
release	ship
rollout-check	ship
ship	ship
```

Install one into the current folder's `.claude/skills`:

```sh
node bin/kaas-blueprint.mjs add plan-critic
```

It prints `added plan-critic to <folder>/.claude/skills/plan-critic`.

## MCP server

`kaas-blueprint mcp` serves the catalogue over MCP on stdio, so any coding agent can use it without a copy of this repo. It offers four tools: `search_skills`, `get_skill`, `recommend_for_repo` and `install_skill`. Add it to an agent as a stdio server with the command `npx kaas-blueprint mcp`.

## Team setup

`kaas-blueprint init --team` writes the shared setup into a repo: an `AGENTS.md`, one pointer file per agent, settings, hooks and rules. Run it in the repo root. `--agents claude,cursor,codex,gemini` picks the agents, `--dir <repo>` picks another folder, and `--dry-run` lists what would change without writing. A second run prints `nothing to change`. The `rollout-check` skill uses the dry run to find gaps.

## Installer options

- `--agent <name>` picks the agent: `claude` (`.claude/skills`, the default), `codex` (`.codex/skills`), `cursor` (`.cursor/skills`), `pi` (`.pi/skills`) or `agents` (`.agents/skills`).
- Skills go into the current folder by default. `--global` uses your home folder instead, and `--dir <path>` uses exactly that folder. The two cannot be combined.
- `--force` replaces a skill folder that already exists. Without it an existing folder is refused and nothing is written.
- `list --json` prints the list as JSON.
- A group name installs every skill in that group. Groups are the plugin folder names without the `blueprint-` prefix: `core`, `design`, `review` and `ship`.
- An unknown name exits with code 2 and suggests the nearest skill or group.

`node bin/kaas-blueprint.mjs --help` prints usage. `npm pack` makes a tarball, and `npx ./kaas-blueprint-*.tgz --help` runs the installer from it.

## Layout

- `plugins/blueprint-core`, `plugins/blueprint-design`, `plugins/blueprint-review` and `plugins/blueprint-ship` each hold `skills/`, `agents/`, `rules/` and `evals/` folders.
- `catalogue/catalogue.json` lists every pack. `routing/` holds the routing data the checks read.
- `plugins/blueprint-ship/rollout/` holds a team rollout pack: a managed-settings template, a secrets guard hook and a stop hook that runs the repo gate. Its `README.md` says how to install it. Its three rules files are in `plugins/blueprint-ship/rules/`.
- `upstreams.json` pins the upstream commits that some vendored skills come from. `NOTICE` credits them.
- `scripts/` holds the checks and tools. `tests/` holds their tests.
- `.factory/`, `.claude/` and `.github/` configure the factory and CI for this repo itself.

## Go factory

The factory reads `catalogue/catalogue.json`, picks packs by tag and fetches each one by its pinned `source`, checking the bytes against `sha256`. That contract is the same for the old Bun and TypeScript factory and for the Go factory. The catalogue format did not change in 1.1.0. This repo's gate does not run the Go factory, so a run against it is checked on the factory side.

## How to add a skill

1. Create `plugins/<group>/skills/<name>/SKILL.md`, where `<name>` is the folder name.
2. Set the frontmatter `name` to the same `<name>`.
3. Write a `description` of at most 1024 characters that contains "Use when".
4. Run `make check` and fix anything it reports.

## Upgrade pins

`node scripts/upgrade-pins.mjs` looks up the HEAD of each upstream in `upstreams.json` with `git ls-remote`, so it needs network access. It fetches the pinned files at that commit. When any file differs, it writes the new commit and sha256 values, updates the NOTICE line, updates the catalogue entry, and runs `check-vendor`, `check-evals` and `check-routing`. If one of them fails, it restores the old pin and prints why the pin was held.

It has no help flag, so any run changes files. Run `node scripts/upgrade-pins.mjs --dry-run` to print the plan and write nothing. It exits 1 when any pin was held. Set `UPGRADE_PINS_BASE` to a folder of bare repos to use a local upstream.

## Catalogue

`catalogue/catalogue.json` lists every pack: `id`, `kind` (skill, agent, workflow or check), `source`, `licence`, `sha256`, `tags`, `eval` and `score`. `score` is null until a scored eval result exists.

- `source` is `repo@sha#path`. For an upstream pack the sha is the pin in `upstreams.json`. For a pack that lives in this repo it is `blueprint@<ref>#path`, where the ref is a release tag, or a full commit sha while no tag exists (no tag exists yet, so the entries use a commit sha, and the release moves them to `v1.1.0` once the tag exists). `@HEAD` fails the check.
- `sha256` is the hash of the pack's `SKILL.md`, or of the agent file. `eval` is the eval prompt that scores the pack, or null.
- The factory reads the file, picks packs by tag, and fetches each one by its `source`, checking the bytes against `sha256`.
- `scripts/check-catalogue.mjs` fails when the catalogue and `upstreams.json` disagree in either direction, when a skill or agent here is missing, or when a licence is not MIT or Apache-2.0.
- `scripts/check-evals.mjs` fails when a case's `skill.sha256` file differs from the sha256 of its skill's `SKILL.md`, and when a `prompt.md` front matter key is one that `claude plugin eval` rejects. The pin is a file beside `prompt.md` because the eval refuses to load a case with an unknown key.
- `node scripts/build-plugin.mjs` restores the vendored plugin copies from the pinned commits. Copies that already match their pin are left alone.
- `upgrade-pins` updates the catalogue entry, and writes `skill.sha256` into the eval cases of a skill whose `SKILL.md` changed.

## Checks

`make check` is the gate. It runs each `scripts/check-*.mjs` except `check-mutations`, then `node --test tests/*.test.mjs`.

- `check-links` fails when a relative link in a markdown file points to a missing file.
- `check-docs` fails when a `sh` or `bash` block in this README names a Make target or script that does not exist.
- `check-prose` fails on an em dash. The other checks cover structure, agents, catalogue, evals, routing and vendored files.

`make test FILES="tests/a.test.mjs"` runs only the named test files.
`make check-mutations` breaks each check on purpose and confirms that its test fails.

Book a call at kaas.team
