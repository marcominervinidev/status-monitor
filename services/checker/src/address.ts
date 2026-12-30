import { BlockList, isIP } from 'node:net';

/**
 * Networks a check must not reach: the IANA special-purpose address registries
 * for IPv4 and IPv6, plus multicast and deprecated ranges. The few public
 * anycast services inside 192.0.0.0/24 and 2001::/23 are refused as well.
 */
const IPV4 = [
  ['0.0.0.0', 8], // this network
  ['10.0.0.0', 8], // private use
  ['100.64.0.0', 10], // shared address space of providers
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, also cloud metadata
  ['172.16.0.0', 12], // private use
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relays, deprecated
  ['192.168.0.0', 16], // private use
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 3], // multicast, reserved and broadcast
] as const;

const IPV6 = [
  ['::', 96], // unspecified, loopback and IPv4-compatible, deprecated
  ['::ffff:0:0:0', 96], // IPv4-translated, deprecated
  ['64:ff9b:1::', 48], // NAT64 for local use
  ['100::', 64], // discard-only
  ['100:0:0:1::', 64], // dummy prefix
  ['2001::', 23], // IETF protocol assignments, among them Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4, deprecated
  ['3fff::', 20], // documentation
  ['5f00::', 16], // segment routing
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local, deprecated
  ['ff00::', 8], // multicast
] as const;

const refused = new BlockList();
for (const [network, prefix] of IPV4) {
  // Also covers IPv4-mapped addresses, ::ffff:a.b.c.d.
  refused.addSubnet(network, prefix, 'ipv4');
  // A NAT64 gateway connects to the IPv4 address in the last 32 bits.
  refused.addSubnet(`64:ff9b::${network}`, 96 + prefix, 'ipv6');
}
for (const [network, prefix] of IPV6) refused.addSubnet(network, prefix, 'ipv6');

/** Whether an address is private or otherwise not public. What is no address counts as private. */
export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  return version === 0 || refused.check(address, version === 6 ? 'ipv6' : 'ipv4');
}
