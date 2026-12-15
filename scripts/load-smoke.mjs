const base = process.env.LOAD_API_URL ?? 'http://127.0.0.1:3000';
const concurrency = Math.max(1, Math.min(20, Number(process.env.LOAD_CONCURRENCY ?? 5)));
const seconds = Math.max(1, Math.min(60, Number(process.env.LOAD_SECONDS ?? 10)));
const paths = ['/api/search/courses', '/api/categories', '/api/courses'];
const end = performance.now() + seconds * 1000;
let success = 0,
  failures = 0;
const durations = [];
await Promise.all(
  Array.from({ length: concurrency }, async (_, worker) => {
    let index = worker;
    while (performance.now() < end) {
      const start = performance.now();
      try {
        const response = await fetch(`${base}${paths[index++ % paths.length]}`, {
          signal: AbortSignal.timeout(5000),
        });
        await response.arrayBuffer();
        if (response.ok) success++;
        else failures++;
      } catch {
        failures++;
      }
      if (durations.length < 100000) durations.push(performance.now() - start);
    }
  }),
);
durations.sort((a, b) => a - b);
const result = {
  concurrency,
  seconds,
  success,
  failures,
  sampled: durations.length,
  p95Ms: Math.round(durations[Math.floor(durations.length * 0.95)] ?? 0),
};
console.log(JSON.stringify(result));
if (failures || result.p95Ms > 1000) process.exitCode = 1;
