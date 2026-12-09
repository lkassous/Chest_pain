import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

type DnsRecord = { address: string; family: number };
export type DnsResolver = (hostname: string) => Promise<DnsRecord[]>;

const BLOCKED_HOSTNAMES = new Set(['localhost', 'localhost.localdomain', 'ip6-localhost']);
const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.home', '.lan'];

export class UnsafeUrlError extends Error {}

const isBlockedIpv4 = (address: string): boolean => {
  const octets = address.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;
  const [a, b] = octets;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
};

const isBlockedIpv6 = (address: string): boolean => {
  const normalized = address.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb') ||
    normalized.startsWith('ff') ||
    normalized.startsWith('::ffff:')
  ) return true;

  const mappedIpv4 = normalized.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mappedIpv4 ? isBlockedIpv4(mappedIpv4[1]) : false;
};

export const isBlockedIpAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return isBlockedIpv4(address);
  if (family === 6) return isBlockedIpv6(address);
  return true;
};

export const assertSafeRemoteUrl = async (
  url: URL,
  resolver: DnsResolver = (hostname) => lookup(hostname, { all: true, verbatim: true }),
): Promise<void> => {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new UnsafeUrlError('Only HTTP(S) URLs are allowed');
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new UnsafeUrlError('Hostname is not allowed');
  }

  if (isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) throw new UnsafeUrlError('IP address is not allowed');
    return;
  }

  let addresses: DnsRecord[];
  try {
    addresses = await resolver(hostname);
  } catch {
    throw new UnsafeUrlError('Hostname could not be resolved');
  }

  if (addresses.length === 0 || addresses.some(({ address }) => isBlockedIpAddress(address))) {
    throw new UnsafeUrlError('Hostname resolves to a blocked IP address');
  }
};
