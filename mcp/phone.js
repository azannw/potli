// Talks to PC Manager on the phone, over the Wi-Fi only (src/pc.ts and
// PcServer.kt are the other side). Signing in with the code gives a cookie;
// every later call carries it. The phone signs out the last computer when a new
// one signs in, and Claude is then asked for the code again.

const ADDRESS = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{2,5})$/;

/** "http://192.168.1.5:8890/" or "192.168.1.5:8890" -> "192.168.1.5:8890", or null. */
export function cleanAddress(typed) {
  const s = String(typed ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const m = ADDRESS.exec(s);
  if (!m) return null;
  const [a, b] = [+m[1], +m[2]];
  if ([m[1], m[2], m[3], m[4]].some((x) => +x > 255)) return null;
  // PC Manager only ever runs on a home or office network.
  const local = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a === 127;
  return local ? s : null;
}

export class Phone {
  constructor(address) {
    this.address = cleanAddress(address);
    this.cookie = null;
  }

  get connected() {
    return !!this.cookie;
  }

  async connect(address, code) {
    const addr = cleanAddress(address ?? this.address);
    if (!addr) throw new Error('Give the address PC Manager shows on the phone, like 192.168.1.5:8890. It must be on your Wi-Fi.');
    if (!/^[A-Za-z]{5}$/.test(String(code ?? ''))) throw new Error('The code is the 5 letters PC Manager shows on the phone. Capital and small letters count.');
    const res = await this.fetch(addr, 'POST', '/api/login', { code });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `The phone said no (${res.status})`);
    const set = (res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie') ?? '']).join(';');
    const m = /potli=([a-f0-9]+)/.exec(set);
    if (!m) throw new Error('The phone did not sign this computer in. Try the code again.');
    this.address = addr;
    this.cookie = `potli=${m[1]}`;
  }

  async call(method, path, body) {
    if (!this.cookie || !this.address) throw new Error('Not connected yet. Ask for the address and the 5-letter code PC Manager shows on the phone, then use connect.');
    const res = await this.fetch(this.address, method, path, body);
    const out = await res.json().catch(() => ({}));
    if (res.status === 401) {
      this.cookie = null;
      throw new Error('The phone signed this computer out (a browser or another computer signed in, or PC Manager was turned off). Ask for the code on the phone again, then connect.');
    }
    if (!res.ok) throw new Error(out.error || `The phone said no (${res.status})`);
    return out;
  }

  async fetch(address, method, path, body) {
    try {
      return await fetch(`http://${address}${path}`, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(this.cookie && path !== '/api/login' ? { cookie: this.cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new Error(`Cannot reach the phone at ${address}. Check that this computer and the phone are on the same Wi-Fi, Potli is open, and PC Manager is on.`);
    }
  }
}
