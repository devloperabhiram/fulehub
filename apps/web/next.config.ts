import os from 'node:os';
import type { NextConfig } from 'next';

function getLocalNetworkHosts(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  const interfaces = os.networkInterfaces();
  for (const addrs of Object.values(interfaces)) {
    for (const addr of addrs ?? []) {
      if (addr.family === 'IPv4' && !addr.internal && addr.address) {
        hosts.add(addr.address);
      }
    }
  }
  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  allowedDevOrigins: getLocalNetworkHosts(),
};

export default nextConfig;
