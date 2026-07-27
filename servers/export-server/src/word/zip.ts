// SPDX-License-Identifier: MIT

export interface ZipEntryInput {
	readonly path: string;
	readonly data: Uint8Array | string;
}

interface CentralDirectoryEntry {
	readonly path: string;
	readonly crc: number;
	readonly size: number;
	readonly offset: number;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	CRC_TABLE[n] = c >>> 0;
}

export function createStoredZip(entries: readonly ZipEntryInput[]): Uint8Array {
	const chunks: Buffer[] = [];
	const central: CentralDirectoryEntry[] = [];
	let offset = 0;
	for (const entry of entries) {
		const name = Buffer.from(entry.path, 'utf8');
		const data = typeof entry.data === 'string' ? Buffer.from(entry.data, 'utf8') : Buffer.from(entry.data);
		const crc = crc32(data);
		const header = Buffer.alloc(30 + name.length);
		header.writeUInt32LE(0x04034b50, 0);
		header.writeUInt16LE(20, 4);
		header.writeUInt16LE(0x0800, 6);
		header.writeUInt16LE(0, 8);
		header.writeUInt16LE(0, 10);
		header.writeUInt16LE(0, 12);
		header.writeUInt32LE(crc, 14);
		header.writeUInt32LE(data.length, 18);
		header.writeUInt32LE(data.length, 22);
		header.writeUInt16LE(name.length, 26);
		header.writeUInt16LE(0, 28);
		name.copy(header, 30);
		chunks.push(header, data);
		central.push({ path: entry.path, crc, size: data.length, offset });
		offset += header.length + data.length;
	}

	const centralOffset = offset;
	for (const entry of central) {
		const name = Buffer.from(entry.path, 'utf8');
		const header = Buffer.alloc(46 + name.length);
		header.writeUInt32LE(0x02014b50, 0);
		header.writeUInt16LE(20, 4);
		header.writeUInt16LE(20, 6);
		header.writeUInt16LE(0x0800, 8);
		header.writeUInt16LE(0, 10);
		header.writeUInt16LE(0, 12);
		header.writeUInt16LE(0, 14);
		header.writeUInt32LE(entry.crc, 16);
		header.writeUInt32LE(entry.size, 20);
		header.writeUInt32LE(entry.size, 24);
		header.writeUInt16LE(name.length, 28);
		header.writeUInt16LE(0, 30);
		header.writeUInt16LE(0, 32);
		header.writeUInt16LE(0, 34);
		header.writeUInt16LE(0, 36);
		header.writeUInt32LE(0, 38);
		header.writeUInt32LE(entry.offset, 42);
		name.copy(header, 46);
		chunks.push(header);
		offset += header.length;
	}

	const centralSize = offset - centralOffset;
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(0, 4);
	end.writeUInt16LE(0, 6);
	end.writeUInt16LE(central.length, 8);
	end.writeUInt16LE(central.length, 10);
	end.writeUInt32LE(centralSize, 12);
	end.writeUInt32LE(centralOffset, 16);
	end.writeUInt16LE(0, 20);
	chunks.push(end);

	return Buffer.concat(chunks);
}

function crc32(data: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}
