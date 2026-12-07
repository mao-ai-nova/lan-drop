'use strict';

const os = require('os');

const VIRTUAL_KEYWORDS = [
  'wsl', 'hyper-v', 'vethernet', 'virtual', 'vmware', 'vbox', 'virtualbox',
  'docker', 'tun', 'tap', 'singbox', 'wintun', 'clash', 'v2ray',
  'wireguard', 'zerotier', 'tailscale', 'vpn', 'bluetooth', 'teredo',
  'isatap', 'km-test', 'loopback'
];

const WIFI_KEYWORDS = [
  'wi-fi', 'wifi', 'wlan', 'wireless', '802.11', '无线'
];

const ETHERNET_KEYWORDS = [
  'ethernet', '以太网', 'realtek', 'intel', 'gigabit'
];

function containsAny(haystack, needles) {
  for (let i = 0; i < needles.length; i++) {
    if (haystack.includes(needles[i])) {
      return true;
    }
  }
  return false;
}

function isRfc1918_172(ip) {
  if (!ip.startsWith('172.')) {
    return false;
  }
  const secondDot = ip.indexOf('.', 4);
  if (secondDot < 0) {
    return false;
  }
  const secondOctet = Number.parseInt(ip.slice(4, secondDot), 10);
  return Number.isFinite(secondOctet) && secondOctet >= 16 && secondOctet <= 31;
}

function scoreInterface(name, ip) {
  let score = 0;
  const combined = String(name || '').toLowerCase();
  const hasVirtual = containsAny(combined, VIRTUAL_KEYWORDS);
  if (hasVirtual) {
    score -= 100;
  }
  if (containsAny(combined, WIFI_KEYWORDS)) {
    score += 50;
  } else if (!hasVirtual && containsAny(combined, ETHERNET_KEYWORDS)) {
    score += 40;
  }
  if (ip.startsWith('192.168.')) {
    score += 30;
  } else if (ip.startsWith('10.')) {
    score += 20;
  } else if (isRfc1918_172(ip)) {
    score += 10;
  }
  return score;
}

/**
 * Lists active non-loopback IPv4 interfaces ranked by suitability for LAN phone access.
 */
function listLanInterfaces() {
  const ifaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal) continue;
      if (addr.family !== 'IPv4' && addr.family !== 4) continue;
      const ip = addr.address;
      if (!ip || ip.startsWith('127.') || ip.startsWith('169.254.')) continue;
      candidates.push({
        name: name,
        displayName: name,
        ip: ip,
        score: scoreInterface(name, ip),
        recommended: false
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.ip.localeCompare(b.ip);
  });

  if (candidates.length > 0) {
    candidates[0].recommended = true;
  }
  return candidates;
}

function normalizeIp(rawIp) {
  if (!rawIp) return '';
  let ip = String(rawIp).trim();
  const pct = ip.indexOf('%');
  if (pct > 0) {
    ip = ip.slice(0, pct);
  }
  if (ip.startsWith('[') && ip.endsWith(']') && ip.length > 2) {
    ip = ip.slice(1, -1);
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  return ip;
}

function getAllLocalIps() {
  const ips = new Set(['127.0.0.1', '::1', '0:0:0:0:0:0:0:1']);
  const ifaces = os.networkInterfaces();
  for (const addrs of Object.values(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr && addr.address) {
        ips.add(normalizeIp(addr.address));
      }
    }
  }
  return ips;
}

/**
 * Checks whether a remote client IP belongs to the local PC itself.
 */
function isLocalClient(remoteIp) {
  const ip = normalizeIp(remoteIp);
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '0:0:0:0:0:0:0:1') {
    return true;
  }
  return getAllLocalIps().has(ip);
}

function getHostname() {
  const host = os.hostname();
  if (host && host.trim()) {
    return host.trim();
  }
  return process.env.COMPUTERNAME || 'My-PC';
}

module.exports = {
  listLanInterfaces,
  isLocalClient,
  normalizeIp,
  getHostname
};
