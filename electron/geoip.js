'use strict';

const http = require('http');
const https = require('https');

const CACHE_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 2500;
const CHINESE_REGION_CODES = new Set(['CN', 'HK', 'MO', 'TW']);

let cachedResult = undetectedResult();
let inFlightPromise = null;

function undetectedResult() {
  return {
    ip: '',
    countryCode: '',
    country: '',
    language: '',
    provider: '',
    detected: false,
    checkedAt: 0
  };
}

/**
 * Maps ISO 3166-1 alpha-2 country code to UI language ("zh" or "en").
 */
function mapCountryCodeToLanguage(countryCode) {
  if (!countryCode || typeof countryCode !== 'string') {
    return '';
  }
  const code = countryCode.trim().toUpperCase();
  if (!code) {
    return '';
  }
  return CHINESE_REGION_CODES.has(code) ? 'zh' : 'en';
}

/**
 * Parses raw JSON from a supported geolocation provider.
 */
function parseProviderResponse(provider, jsonStr) {
  if (!jsonStr || typeof jsonStr !== 'string' || !jsonStr.trim()) {
    return null;
  }
  try {
    const m = JSON.parse(jsonStr);
    let ip = '';
    let countryCode = '';
    let country = '';

    if (provider === 'ip-api') {
      if (m.status !== 'success') return null;
      ip = typeof m.query === 'string' ? m.query : '';
      countryCode = typeof m.countryCode === 'string' ? m.countryCode : '';
      country = typeof m.country === 'string' ? m.country : '';
    } else if (provider === 'ipwho') {
      if (m.success !== true) return null;
      ip = typeof m.ip === 'string' ? m.ip : '';
      countryCode = typeof m.country_code === 'string' ? m.country_code : '';
      country = typeof m.country === 'string' ? m.country : '';
    } else if (provider === 'country.is') {
      ip = typeof m.ip === 'string' ? m.ip : '';
      countryCode = typeof m.country === 'string' ? m.country : '';
      country = countryCode;
    } else {
      return null;
    }

    countryCode = countryCode.trim().toUpperCase();
    if (!countryCode) {
      return null;
    }
    return {
      ip: ip.trim(),
      countryCode: countryCode,
      country: country.trim(),
      language: mapCountryCodeToLanguage(countryCode),
      provider: provider,
      detected: true,
      checkedAt: Date.now()
    };
  } catch (_) {
    return null;
  }
}

function fetchText(urlStr) {
  return new Promise((resolve) => {
    const client = urlStr.startsWith('https://') ? https : http;
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const req = client.get(urlStr, {
        headers: {
          'User-Agent': 'LANDrop/1.0',
          'Accept': 'application/json'
        },
        timeout: REQUEST_TIMEOUT_MS
      }, (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          done(null);
          return;
        }
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total <= 64 * 1024) {
            chunks.push(chunk);
          }
        });
        res.on('end', () => {
          done(Buffer.concat(chunks).toString('utf8'));
        });
        res.on('error', () => done(null));
      });

      req.on('timeout', () => {
        req.destroy();
        done(null);
      });
      req.on('error', () => done(null));
    } catch (_) {
      done(null);
    }
  });
}

async function probeAllProviders() {
  const providers = [
    ['ip-api', 'http://ip-api.com/json/?fields=status,countryCode,country,query'],
    ['ipwho', 'http://ipwho.is/'],
    ['country.is', 'https://api.country.is/']
  ];
  for (const [name, url] of providers) {
    const body = await fetchText(url);
    const parsed = parseProviderResponse(name, body);
    if (parsed && parsed.detected) {
      return parsed;
    }
  }
  return null;
}

function startProbe(forceRefresh, onResolved) {
  const now = Date.now();
  if (!forceRefresh && cachedResult.detected && (now - cachedResult.checkedAt) < CACHE_TTL_MS) {
    if (typeof onResolved === 'function') {
      onResolved(cachedResult);
    }
    return Promise.resolve(cachedResult);
  }
  if (inFlightPromise && !forceRefresh) {
    return inFlightPromise;
  }

  const p = (async () => {
    let resolved = null;
    try {
      resolved = await probeAllProviders();
      if (resolved && resolved.detected) {
        cachedResult = resolved;
      } else if (!cachedResult.detected) {
        cachedResult = { ...undetectedResult(), checkedAt: Date.now() };
      }
    } finally {
      if (inFlightPromise === p) {
        inFlightPromise = null;
      }
      if (typeof onResolved === 'function' && resolved && resolved.detected) {
        try {
          onResolved(resolved);
        } catch (_) {
        }
      }
    }
    return cachedResult;
  })();

  inFlightPromise = p;
  return p;
}

function warmUpAsync(onResolved) {
  startProbe(false, onResolved);
}

async function getGeo(forceRefresh, maxWaitMs) {
  const now = Date.now();
  if (!forceRefresh && cachedResult.detected && (now - cachedResult.checkedAt) < CACHE_TTL_MS) {
    return cachedResult;
  }
  const probePromise = startProbe(Boolean(forceRefresh), null);
  const wait = Number(maxWaitMs) || 0;
  if (wait > 0) {
    await Promise.race([
      probePromise,
      new Promise((resolve) => setTimeout(resolve, wait))
    ]);
  }
  return cachedResult;
}

module.exports = {
  mapCountryCodeToLanguage,
  parseProviderResponse,
  warmUpAsync,
  getGeo
};
