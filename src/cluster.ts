// Cluster entry point — forks one worker per CPU core for multi-core scaling

import cluster from 'cluster';
import os from 'os';

const numCPUs = os.cpus().length;

if (cluster.isPrimary) {
    console.log(`
╔══════════════════════════════════════════════════════╗
║   🚕  Airport Ride Pooling — Cluster Mode            ║
║   Master PID: ${String(process.pid).padEnd(39)}║
║   CPU Cores:  ${String(numCPUs).padEnd(39)}║
║   Spawning ${String(numCPUs).padEnd(3)} workers...                              ║
╚══════════════════════════════════════════════════════╝
    `);

    // Fork workers
    for (let i = 0; i < numCPUs; i++) {
        cluster.fork();
    }

    cluster.on('online', (worker) => {
        console.log(`   ✅  Worker ${worker.process.pid} is online`);
    });

    cluster.on('exit', (worker, code, signal) => {
        console.warn(
            `   ⚠️  Worker ${worker.process.pid} died (${signal || code}). Restarting...`,
        );
        // Auto-restart crashed workers
        cluster.fork();
    });

    // Graceful shutdown — terminate all workers
    const shutdown = () => {
        console.log('\n🛑  Shutting down cluster...');
        for (const id in cluster.workers) {
            cluster.workers[id]?.process.kill('SIGTERM');
        }
        setTimeout(() => process.exit(0), 5000);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
} else {
    // Worker — start the actual Express server
    require('./index');
}
