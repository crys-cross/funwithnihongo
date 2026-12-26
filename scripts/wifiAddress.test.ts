import type { NetworkInterfaceInfo } from 'node:os';
import { expect, it } from 'vitest';
import { wifiAddress } from './wifiAddress.ts';

const at = (address: string, internal = false) => [{ address, internal, family: 'IPv4' } as NetworkInterfaceInfo];

it('picks the Wi-Fi over a VPN or a container that comes first', () => {
  expect(wifiAddress({ lo: at('127.0.0.1', true), tun0: at('10.8.0.2'), docker0: at('172.17.0.1'), wlan0: at('192.168.1.20') })).toBe('192.168.1.20');
  expect(wifiAddress({ wg0: at('192.168.90.2'), eth3: at('10.0.0.7') })).toBe('10.0.0.7');
});
it('uses what there is, or says there is nothing', () => {
  expect(wifiAddress({ tailscale0: at('100.64.0.3') })).toBe('100.64.0.3');
  expect(wifiAddress({ lo: at('127.0.0.1', true) })).toBeNull();
});
