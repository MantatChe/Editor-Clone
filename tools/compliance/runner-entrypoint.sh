#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
set -euo pipefail

cd /runner
RUNNER_VERSION="${RUNNER_VERSION:-2.321.0}"
EPHEMERAL="${RUNNER_EPHEMERAL:-false}"

case "$(uname -m)" in
	aarch64 | arm64) RUNNER_ARCH="arm64" ;;
	*) RUNNER_ARCH="x64" ;;
esac

install_runner() {
	if [[ -f ./config.sh ]]; then
		return
	fi
	curl -sL -o /tmp/runner.tgz \
		"https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-${RUNNER_ARCH}-${RUNNER_VERSION}.tar.gz"
	tar xzf /tmp/runner.tgz -C /runner
}

register_runner() {
	./config.sh \
		--url "https://github.com/MantatChe/Editor-Clone" \
		--token "${GITHUB_RUNNER_TOKEN:?Set GITHUB_RUNNER_TOKEN (gh api …/registration-token)}" \
		--labels self-hosted,compliance-machine \
		--unattended \
		$( [[ "$EPHEMERAL" == "true" ]] && echo --ephemeral )
}

reset_runner_state() {
	rm -f ./.runner ./.credentials ./.credentials_rsaparams 2>/dev/null || true
	rm -rf ./_diag ./externals 2>/dev/null || true
}

install_runner

if [[ ! -f ./.runner ]]; then
	register_runner
fi

echo "Compliance runner online (arch=${RUNNER_ARCH}, ephemeral=${EPHEMERAL}, corpus=${ReferenceEditor_CORPUS_PATH})"

while true; do
	if ./run.sh; then
		:
	else
		echo "run.sh exited with error; retrying in 5s" >&2
		sleep 5
	fi

	if [[ "$EPHEMERAL" == "true" ]]; then
		reset_runner_state
		install_runner
		register_runner
	fi
done
