import dns from 'node:dns/promises';
import { isPrivateOrReservedIp } from '../shared/webhooks.js';

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string }>>;

const defaultDnsLookup: DnsLookupFn = async (hostname) =>
  dns.lookup(hostname, { all: true, verbatim: true });

export interface PublicEndpointCheckOptions {
  label?: string;
  allowedHostSuffix?: string;
  lookupFn?: DnsLookupFn;
}

export async function assertPublicHttpsEndpoint(
  rawUrl: string,
  options?: PublicEndpointCheckOptions,
): Promise<URL> {
  const label = options?.label ?? 'URL externa';
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\r\n\0\s]/.test(trimmed)) {
    throw new Error(`${label} inválida ou com caracteres de controle.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} inválida.`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`${label} deve usar protocolo HTTPS.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label} não pode conter credenciais embutidas.`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.')) {
    throw new Error(`${label} deve apontar para um domínio público válido.`);
  }

  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal' ||
    isPrivateOrReservedIp(host)
  ) {
    throw new Error(`${label} bloqueada: endereço privado ou local não permitido.`);
  }

  if (options?.allowedHostSuffix) {
    const suffix = options.allowedHostSuffix.toLowerCase();
    if (!host.endsWith(suffix) || host === suffix.replace(/^\./, '')) {
      throw new Error(`${label} deve pertencer ao domínio autorizado (${suffix}).`);
    }
  }

  const lookup = options?.lookupFn ?? defaultDnsLookup;
  let records: Array<{ address: string }>;
  try {
    records = await lookup(host);
  } catch {
    throw new Error(`Não foi possível resolver o DNS de ${label}.`);
  }

  if (!records || records.length === 0) {
    throw new Error(`DNS sem endereços públicos para ${label}.`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(`${label} bloqueada: o DNS resolveu para um endereço interno ou reservado.`);
    }
  }

  return parsed;
}
