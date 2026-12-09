import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('Renderer/Map/Altitude.js', () => ({ default: { getCellHeight: () => 0 } }));

const { default: EntityWalkInit } = await import('Renderer/Entity/EntityWalk.js');

// a falcon and its owner with only what EntityWalk uses
function makeEntity(position) {
	const entity = { position: [...position], ACTION: { IDLE: 0, WALK: 1 }, setAction() {} };
	EntityWalkInit.call(entity);
	return entity;
}

afterEach(() => {
	vi.useRealTimers();
});

describe("the falcon's dive (CMsgEffect MET_BIRD, AM_REQ_ATTACK)", () => {
	it('moves a tenth of the way a tick, holds its height from tick 11 to 24, then flies back to its owner', () => {
		vi.useFakeTimers();
		vi.setSystemTime(0);
		const owner = makeEntity([10, 10, 0]);
		const falcon = makeEntity([10, 12, 5]);
		owner.falcon = falcon;

		falcon.birdAttack([10, 8, 0]);
		expect(falcon.isAttacking).toBe(true);

		// ticks 0 to 10: eleven steps of (target - start) / 10
		vi.setSystemTime(Math.ceil(11 * (1000 / 60)));
		owner.entitiesWalkProcess();
		expect(falcon.position[1]).toBeCloseTo(12 - 11 * 0.4);
		expect(falcon.position[2]).toBeCloseTo(5 - 11 * 0.5);

		// ticks 11 to 24: the height stays
		vi.setSystemTime(Math.ceil(25 * (1000 / 60)));
		owner.entitiesWalkProcess();
		expect(falcon.position[1]).toBeCloseTo(12 - 25 * 0.4);
		expect(falcon.position[2]).toBeCloseTo(5 - 11 * 0.5);

		// after tick 35 it heads back to its owner and gives way to the following within 5 cells
		vi.setSystemTime(10000);
		owner.entitiesWalkProcess();
		expect(falcon._birdAttack).toBeNull();
		expect(falcon.isAttacking).toBe(false);
		expect(Math.hypot(falcon.position[0] - 10, falcon.position[1] - 10)).toBeLessThanOrEqual(5);
		expect(falcon.position[2]).toBe(5);
	});
});
