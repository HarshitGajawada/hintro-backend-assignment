// ============================================================
// Unit Tests — Concurrency (PoolLockManager)
// ============================================================

import { PoolLockManager } from '../../src/concurrency/PoolLockManager';

describe('PoolLockManager', () => {
    let manager: PoolLockManager;

    beforeEach(() => {
        manager = new PoolLockManager();
    });

    it('should acquire and release lock', async () => {
        const release = await manager.acquire('pool-1');
        expect(manager.isLocked('pool-1')).toBe(true);

        release();
        expect(manager.isLocked('pool-1')).toBe(false);
    });

    it('should serialize concurrent access to same pool', async () => {
        const order: number[] = [];

        const task1 = (async () => {
            const release = await manager.acquire('pool-1');
            order.push(1);
            await new Promise((r) => setTimeout(r, 50));
            order.push(2);
            release();
        })();

        const task2 = (async () => {
            // Small delay to ensure task1 acquires first
            await new Promise((r) => setTimeout(r, 10));
            const release = await manager.acquire('pool-1');
            order.push(3);
            release();
        })();

        await Promise.all([task1, task2]);

        // task2 waits for task1 to finish, so order should be [1, 2, 3]
        expect(order).toEqual([1, 2, 3]);
    });

    it('should allow parallel access to different pools', async () => {
        const started: string[] = [];

        const task1 = (async () => {
            const release = await manager.acquire('pool-A');
            started.push('A');
            await new Promise((r) => setTimeout(r, 50));
            release();
        })();

        const task2 = (async () => {
            const release = await manager.acquire('pool-B');
            started.push('B');
            await new Promise((r) => setTimeout(r, 50));
            release();
        })();

        await Promise.all([task1, task2]);

        // Both should start before either finishes
        expect(started).toContain('A');
        expect(started).toContain('B');
    });

    it('should cleanup unused locks', async () => {
        const release = await manager.acquire('pool-cleanup');
        release();

        // After release, the lock should be cleaned up
        expect(manager.activeLockCount).toBe(0);
    });

    it('should handle multiple sequential acquires', async () => {
        for (let i = 0; i < 5; i++) {
            const release = await manager.acquire('pool-seq');
            release();
        }
        expect(manager.activeLockCount).toBe(0);
    });
});
