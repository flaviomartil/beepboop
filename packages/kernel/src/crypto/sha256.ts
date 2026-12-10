import { digestHex } from '@/kernel/crypto/digest.ts';

export function sha256Hex(data: string | BufferSource): Promise<string> {
	return digestHex('SHA-256', data);
}
