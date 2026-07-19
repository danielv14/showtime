import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { env } from "cloudflare:workers";
import { cached, TTL } from "../cache.js";

// Under test, `cloudflare:workers` resolves to a stub whose `env` is mutable
// (see the alias in vite.config.ts). Point `env.CACHE` at a fake KV namespace so
// we can drive cache hits, misses, and KV operations that throw.
const setCache = (value: unknown): void => {
  (env as unknown as { CACHE?: unknown }).CACHE = value;
};

describe("cached", () => {
  const kv = { get: vi.fn(), put: vi.fn() };

  beforeEach(() => {
    kv.get.mockReset();
    kv.put.mockReset();
    setCache(kv);
    // Silence (and let us assert) the structured logs the cache emits. The
    // spies survive across tests in this file, so clear their call history to
    // keep per-test call assertions isolated.
    vi.spyOn(console, "warn")
      .mockImplementation(() => {})
      .mockClear();
    vi.spyOn(console, "info")
      .mockImplementation(() => {})
      .mockClear();
  });

  it("returns the cached value on a hit without calling fetchFn", async () => {
    kv.get.mockResolvedValue({ cached: true });
    const fetchFn = vi.fn(async () => ({ cached: false }));

    const result = await cached("k", TTL.hour, fetchFn);

    expect(result).toEqual({ cached: true });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("fetches and caches a fresh value on a miss", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockResolvedValue(undefined);

    const result = await cached("k", TTL.hour, async () => "fresh");

    expect(result).toBe("fresh");
    expect(kv.put).toHaveBeenCalledTimes(1);
  });

  it("falls through to fetchFn when the KV read throws", async () => {
    kv.get.mockRejectedValue(new Error("KV read limit exceeded"));
    kv.put.mockResolvedValue(undefined);
    const fetchFn = vi.fn(async () => "fresh");

    const result = await cached("k", TTL.hour, fetchFn);

    expect(result).toBe("fresh");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalled();
  });

  it("still returns the fetched value when the KV write throws", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockRejectedValue(new Error("KV write limit exceeded"));

    const result = await cached("k", TTL.hour, async () => "fresh");

    expect(result).toBe("fresh");
    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalled();
  });

  it("calls fetchFn directly when the KV binding is absent", async () => {
    setCache(undefined);

    const result = await cached("k", TTL.hour, async () => "fresh");

    expect(result).toBe("fresh");
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it("caches a degraded value under the short degraded TTL and logs it", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockResolvedValue(undefined);

    const result = await cached("k", TTL.day, async () => "partial", {
      isDegraded: () => true,
    });

    expect(result).toBe("partial");
    expect(kv.put).toHaveBeenCalledWith(expect.any(String), JSON.stringify("partial"), {
      expirationTtl: TTL.hour,
    });
    expect(console.info).toHaveBeenCalledTimes(1);
  });

  it("respects a custom degradedTtlSeconds for a degraded value", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockResolvedValue(undefined);

    await cached("k", TTL.day, async () => "partial", {
      isDegraded: () => true,
      degradedTtlSeconds: 120,
    });

    expect(kv.put).toHaveBeenCalledWith(expect.any(String), expect.any(String), {
      expirationTtl: 120,
    });
  });

  it("uses the normal TTL when isDegraded returns false", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockResolvedValue(undefined);

    await cached("k", TTL.day, async () => "complete", {
      isDegraded: () => false,
    });

    expect(kv.put).toHaveBeenCalledWith(expect.any(String), expect.any(String), {
      expirationTtl: TTL.day,
    });
    expect(console.info).not.toHaveBeenCalled();
  });

  it("coalesces concurrent misses of the same key onto one fetch", async () => {
    kv.get.mockResolvedValue(null);
    kv.put.mockResolvedValue(undefined);

    let releaseFetch!: (value: string) => void;
    const inFlightFetch = new Promise<string>((resolve) => {
      releaseFetch = resolve;
    });
    const fetchFn = vi.fn(() => inFlightFetch);

    // Two callers race on the same cold key. The first becomes the leader and
    // runs `fetchFn`; the second should join the in-flight fetch rather than
    // start a second one.
    const first = cached("k", TTL.hour, fetchFn);
    const second = cached("k", TTL.hour, fetchFn);

    releaseFetch("fresh");
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toBe("fresh");
    expect(secondResult).toBe("fresh");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    // Only the leader writes, so the coalesced fetch costs one KV write, not one
    // per caller.
    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(console.info).toHaveBeenCalledWith(
      "cache coalesced",
      expect.objectContaining({ key: expect.stringContaining("k") }),
    );
  });
});
