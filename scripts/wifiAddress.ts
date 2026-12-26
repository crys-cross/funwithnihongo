import type { NetworkInterfaceInfo } from 'node:os';

/** Adapters made by software: VPNs, containers and virtual machines. A phone on the Wi-Fi can't reach them. */
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vbox|vethernet|hyper-v|tun|tap|utun|wg|ppp|tailscale|zt|nordlynx|proton)/i;

/** The address a phone on the same Wi-Fi should use: a real adapter's if there is one, and a home network's first. */
export function wifiAddress(adapters: NodeJS.Dict<NetworkInterfaceInfo[]>): string | null {
  const score = (name: string, address: string) => (VIRTUAL.test(name) ? 0 : 2) + (address.startsWith('192.168.') ? 1 : 0);
  return Object.entries(adapters)
    .flatMap(([name, list]) => (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map(({ address }) => ({ address, score: score(name, address) })))
    .toSorted((a, b) => b.score - a.score)[0]?.address ?? null;
}
