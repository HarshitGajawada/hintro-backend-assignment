// Per-pool mutex locks for concurrent ride modifications

import { Mutex, MutexInterface } from 'async-mutex';

export class PoolLockManager {
    private locks = new Map<string, Mutex>();
    private lockUsage = new Map<string, number>();

    /** Acquire an exclusive lock for a ride pool. Returns a release function. */
    async acquire(poolId: string): Promise<MutexInterface.Releaser> {
        if (!this.locks.has(poolId)) {
            this.locks.set(poolId, new Mutex());
            this.lockUsage.set(poolId, 0);
        }

        this.lockUsage.set(poolId, (this.lockUsage.get(poolId) || 0) + 1);
        const mutex = this.locks.get(poolId)!;
        const release = await mutex.acquire();

        return () => {
            release();
            const count = (this.lockUsage.get(poolId) || 1) - 1;
            this.lockUsage.set(poolId, count);

            // Cleanup unused locks to prevent memory leaks
            if (count <= 0 && !mutex.isLocked()) {
                this.locks.delete(poolId);
                this.lockUsage.delete(poolId);
            }
        };
    }

    /** Check if a pool is currently locked */
    isLocked(poolId: string): boolean {
        const mutex = this.locks.get(poolId);
        return mutex ? mutex.isLocked() : false;
    }

    /** Number of active locks (for metrics) */
    get activeLockCount(): number {
        return this.locks.size;
    }
}

// Singleton instance
export const poolLockManager = new PoolLockManager();
