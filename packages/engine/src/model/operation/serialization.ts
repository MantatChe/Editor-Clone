// SPDX-License-Identifier: MIT

/**
 * Current wire-schema version emitted by {@link Operation.toJSON}.
 *
 * Version `1` is the first explicit operation serialization envelope. Legacy
 * payloads that omit `schemaVersion` are still accepted by
 * `OperationFactory.fromJSON()` so journals written before P13-S02 can be
 * replayed without migration.
 */
export const OPERATION_SERIALIZATION_VERSION = 1;
