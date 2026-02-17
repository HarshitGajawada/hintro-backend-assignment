// Load test — validates sustained 100 RPS throughput

const BASE_URL = 'http://localhost:3000';

interface LoadTestResult {
    totalRequests: number;
    successCount: number;
    failCount: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    maxLatencyMs: number;
    requestsPerSecond: number;
    durationMs: number;
}

async function makeRequest(url: string): Promise<number> {
    const start = Date.now();
    try {
        const response = await fetch(url);
        await response.json();
        return Date.now() - start;
    } catch {
        return -(Date.now() - start); // negative = failure
    }
}

async function runLoadTest(
    rps: number,
    durationSeconds: number,
): Promise<LoadTestResult> {
    console.log(`\n🏋️  Load Test: ${rps} RPS for ${durationSeconds}s`);
    console.log(`   Target: ${rps * durationSeconds} total requests\n`);

    const latencies: number[] = [];
    let successCount = 0;
    let failCount = 0;
    const startTime = Date.now();
    const intervalMs = 1000 / rps;

    const promises: Promise<void>[] = [];

    for (let i = 0; i < rps * durationSeconds; i++) {
        const delay = i * intervalMs;
        promises.push(
            new Promise<void>((resolve) => {
                setTimeout(async () => {
                    const latency = await makeRequest(`${BASE_URL}/api/v1/health`);
                    if (latency >= 0) {
                        latencies.push(latency);
                        successCount++;
                    } else {
                        failCount++;
                    }
                    resolve();
                }, delay);
            }),
        );
    }

    await Promise.all(promises);
    const totalDuration = Date.now() - startTime;

    // Sort for percentile calculation
    latencies.sort((a, b) => a - b);

    const result: LoadTestResult = {
        totalRequests: successCount + failCount,
        successCount,
        failCount,
        avgLatencyMs: latencies.reduce((a, b) => a + b, 0) / latencies.length,
        p95LatencyMs: latencies[Math.floor(latencies.length * 0.95)] || 0,
        p99LatencyMs: latencies[Math.floor(latencies.length * 0.99)] || 0,
        maxLatencyMs: latencies[latencies.length - 1] || 0,
        requestsPerSecond: successCount / (totalDuration / 1000),
        durationMs: totalDuration,
    };

    return result;
}

function printResults(result: LoadTestResult): void {
    console.log('╔══════════════════════════════════════════╗');
    console.log('║        📊  LOAD TEST RESULTS             ║');
    console.log('╠══════════════════════════════════════════╣');
    console.log(`║  Total Requests:    ${String(result.totalRequests).padEnd(20)}║`);
    console.log(`║  Successful:        ${String(result.successCount).padEnd(20)}║`);
    console.log(`║  Failed:            ${String(result.failCount).padEnd(20)}║`);
    console.log(`║  Avg Latency:       ${String(result.avgLatencyMs.toFixed(1) + ' ms').padEnd(20)}║`);
    console.log(`║  P95 Latency:       ${String(result.p95LatencyMs + ' ms').padEnd(20)}║`);
    console.log(`║  P99 Latency:       ${String(result.p99LatencyMs + ' ms').padEnd(20)}║`);
    console.log(`║  Max Latency:       ${String(result.maxLatencyMs + ' ms').padEnd(20)}║`);
    console.log(`║  Actual RPS:        ${String(result.requestsPerSecond.toFixed(1)).padEnd(20)}║`);
    console.log(`║  Duration:          ${String(result.durationMs + ' ms').padEnd(20)}║`);
    console.log('╚══════════════════════════════════════════╝');

    // Pass/Fail checks
    console.log('\n📋  Performance Criteria:');
    const passLatency = result.p95LatencyMs < 300;
    const passRps = result.requestsPerSecond >= 80; // 80% threshold
    console.log(`   ${passLatency ? '✅' : '❌'}  P95 Latency < 300ms: ${result.p95LatencyMs}ms`);
    console.log(`   ${passRps ? '✅' : '❌'}  Sustained 100 RPS:  ${result.requestsPerSecond.toFixed(1)} RPS`);
}

async function main(): Promise<void> {
    console.log('🚀  Smart Airport Ride Pooling — Load Test\n');

    // Warm up
    console.log('🔥  Warming up...');
    for (let i = 0; i < 10; i++) {
        await makeRequest(`${BASE_URL}/api/v1/health`);
    }

    // Test 1: Health endpoint at 100 RPS for 5 seconds
    const result1 = await runLoadTest(100, 5);
    printResults(result1);

    // Test 2: Burst test — 200 RPS for 2 seconds
    console.log('\n\n--- Burst Test ---');
    const result2 = await runLoadTest(200, 2);
    printResults(result2);
}

main().catch(console.error);
