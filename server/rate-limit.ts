/**
 * Public forms (stall applications, contact messages, password reset) allow a few sends
 * per connection per hour. Kept in memory, so it resets when the server restarts.
 * `allowed` is false once the limit is reached; call `record` after a send counts.
 */
export function hourlyLimit(max: number) {
  const times = new Map<string, number[]>();
  return {
    allowed(ip: string) {
      const hourAgo = Date.now() - 60 * 60 * 1000;
      const recent = (times.get(ip) ?? []).filter((t) => t > hourAgo);
      times.set(ip, recent);
      return recent.length < max;
    },
    record(ip: string) {
      times.set(ip, [...(times.get(ip) ?? []), Date.now()]);
    },
  };
}
