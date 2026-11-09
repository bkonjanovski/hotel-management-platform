import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";
export function publicAddress(address: string) {
  try {
    const ip = ipaddr.process(address);
    return ip.range() === "unicast";
  } catch {
    return false;
  }
}
export function validateCalendarUrl(input: string) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    (url.port && url.port !== "443")
  )
    throw new Error(
      "Use an HTTPS calendar URL without credentials or a custom port",
    );
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".")
  )
    throw new Error("Calendar host is not public");
  if (ipaddr.isValid(host) && !publicAddress(host))
    throw new Error("Calendar host is not public");
  return url;
}
export async function fetchCalendar(input: string): Promise<string> {
  let url = validateCalendarUrl(input);
  const deadline = AbortSignal.timeout(20000);
  for (let redirect = 0; redirect <= 3; redirect++) {
    deadline.throwIfAborted();
    const addresses = await new Promise<{ address: string; family: number }[]>(
      (resolve, reject) => {
        const abort = () => reject(new Error("Calendar DNS lookup timed out"));
        deadline.addEventListener("abort", abort, { once: true });
        lookup(url.hostname, { all: true })
          .then(resolve, reject)
          .finally(() => deadline.removeEventListener("abort", abort));
      },
    );
    if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
      throw new Error("Calendar host is not public");
    // Pin the validated address into the TLS connection, preventing DNS rebinding.
    const selected = addresses[0];
    const agent = new Agent({
      connect: {
        timeout: 10000,
        lookup: (_host, _options, callback) =>
          callback(null, [
            { address: selected.address, family: selected.family },
          ]),
      },
    });
    try {
      const response = await fetch(url, {
        dispatcher: agent,
        redirect: "manual",
        signal: deadline,
        headers: { Accept: "text/calendar", "User-Agent": "Staydesk/0.1" },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location || redirect === 3)
          throw new Error("Invalid calendar redirect");
        url = validateCalendarUrl(new URL(location, url).href);
        continue;
      }
      if (!response.ok || response.status === 206) {
        await response.body?.cancel();
        throw new Error(`Calendar request failed (HTTP ${response.status})`);
      }
      if (Number(response.headers.get("content-length") || 0) > 2_000_000) {
        await response.body?.cancel();
        throw new Error("Calendar too large");
      }
      if (!response.body) throw new Error("Empty calendar response");
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > 2_000_000) throw new Error("Calendar too large");
        chunks.push(chunk);
      }
      return Buffer.concat(chunks).toString("utf8");
    } finally {
      await agent.close();
    }
  }
  throw new Error("Too many redirects");
}
