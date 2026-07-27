# Compliance-machine runner (Gate 2)

Route **A** runbook: provision infra **before** merging [PR #6](https://github.com/MantatChe/Editor-Clone/pull/6).

---

## Dev laptop + Docker Desktop (recommended when you only have one machine)

Docker isolates the runner process and corpus mount from your day-to-day checkout. You still work in `editor-clone-project` normally; **do not** open the corpus tree while writing features.

### One command

```bash
tools/compliance/start-docker.sh
```

This will:

1. Clone corpus to `~/compliance-data/reference-editor-corpus` (outside the repo, gitignored by policy)
2. Build a Linux runner image
3. Mount corpus **read-only** at `/corpus` inside the container
4. Register a `self-hosted,compliance-machine` runner against `MantatChe/Editor-Clone`

Leave the terminal open (or run detached: `docker compose -f tools/compliance/docker-compose.yml up -d --build` after exporting tokens via `start-docker.sh` once).

### GitHub settings (required)

**Settings → Secrets and variables → Actions**

| Kind     | Name                    | Value         |
| -------- | ----------------------- | ------------- |
| Variable | `HAS_COMPLIANCE_RUNNER` | `true`        |
| Secret   | `ReferenceEditor_CORPUS_PATH`      | **`/corpus`** |

Important: the secret is the path **inside the container**, not the macOS path (`~/compliance-data/...`).

### Unblock PR #6

1. Runner container running (`docker ps` shows `compliance-runner`)
2. Variables/secrets set as above
3. PR #6 → **Re-run all jobs** → Gate 2 + Compliance green → merge
4. Rulesets → add `Gate 2 — Similarity Scanner (two-tier, fail-closed)` to required checks
5. Close issue #5

### Stop / reset

```bash
docker compose -f tools/compliance/docker-compose.yml down      # stop
docker compose -f tools/compliance/docker-compose.yml down -v   # stop + forget runner registration
```

Re-run `start-docker.sh` after `down -v` (fetches a new registration token).

### Apple Silicon notes

`docker-compose.yml` sets `platform: linux/amd64` for maximum compatibility with the Actions runner bundle. Docker Desktop emulates x64; first build may be slow. To try native arm64, remove the `platform:` line (runner-entrypoint.sh auto-picks `arm64`).

---

## Corpus pin

`docs/legal/ALLOWED-DEPENDENCIES.yaml` → `similarity_corpus` (`reference-editor@v44.3.0`). `similarity-check.mjs` verifies `git rev-parse HEAD` before jscpd.

Manual clone:

```bash
tools/compliance/clone-corpus.sh ~/compliance-data/reference-editor-corpus
```

---

## Bare-metal / VPS (no Docker)

Use the same labels and secrets. On the host, set secret `ReferenceEditor_CORPUS_PATH` to the **host** absolute path (e.g. `/var/compliance/reference-editor-corpus`). Register with:

```bash
gh api -X POST repos/MantatChe/Editor-Clone/actions/runners/registration-token -q .token
# ./config.sh --url https://github.com/MantatChe/Editor-Clone --token … --labels self-hosted,compliance-machine
```

---

## Security

- Corpus is read-only in Docker (`:ro` mount).
- Container has no SSH keys or git push credentials.
- Prefer not browsing `~/compliance-data/reference-editor-corpus` during feature work.
- `RUNNER_EPHEMERAL=true` is optional (re-register each job); default `false` for simpler Docker dev loops.

---

## Troubleshooting

| Symptom                             | Fix                                                                 |
| ----------------------------------- | ------------------------------------------------------------------- |
| Gate 2 `skipped`                    | Merge PR #6 fail-closed workflow                                    |
| Gate 2 on `ubuntu-latest` fails     | Set `HAS_COMPLIANCE_RUNNER=true` so job uses `compliance-machine`   |
| Gate 2 queued forever               | Container not running or missing `compliance-machine` label         |
| `ReferenceEditor_CORPUS_PATH` not found in job | Secret must be `/corpus` for Docker setup                           |
| SHA mismatch                        | `rm -rf ~/compliance-data/reference-editor-corpus` and re-run `start-docker.sh` |
| Token expired on re-register        | `docker compose down -v` and `start-docker.sh` again                |
