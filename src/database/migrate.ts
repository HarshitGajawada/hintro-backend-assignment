// Database Migration Runner

import { runMigrations, closePool } from './connection';

async function main(): Promise<void> {
    try {
        await runMigrations();
        console.log('Migration completed successfully.');
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    } finally {
        await closePool();
    }
}

main();
