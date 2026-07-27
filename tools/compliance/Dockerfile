# SPDX-License-Identifier: MIT
# Isolated GitHub Actions runner for Gate 2 (linux container on Docker Desktop).
FROM node:22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
		git \
		curl \
		ca-certificates \
		jq \
		libicu72 \
		liblttng-ust1 \
		libkrb5-3 \
		zlib1g \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /runner
COPY runner-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV RUNNER_ALLOW_RUNASROOT=1
ENV ReferenceEditor_CORPUS_PATH=/corpus

ENTRYPOINT ["/bin/bash", "/entrypoint.sh"]
