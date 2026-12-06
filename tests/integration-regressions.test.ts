import assert from 'node:assert/strict';
import test from 'node:test';
import { createCoordinator, type Coordination } from '../src/application';
import { command, snapshot } from './helpers';

test('pending runs remain reachable when idle run capacity is exceeded', async () => {
  let release!: (value: Coordination) => void;
  let entered!: () => void;
  const waiting = new Promise<void>((resolve) => { entered = resolve; });
  const host = createCoordinator(async () => { entered(); return new Promise((resolve) => { release = resolve; }); });
  let city = host.create(42, 'busy-run');
  city = snapshot(await host.execute(command(city, { type: 'start' })));
  const pending = host.execute(command(city, { type: 'coordinate' }));
  await waiting;
  for (let i = 0; i < 70; i++) host.create(42, `idle-${i}`);
  assert.ok(host.get('busy-run'));
  release({ reports: [], proposals: [], activities: [] });
  await pending;
  assert.ok(host.get('busy-run'));
});

test('agent activity ends with committed outcomes instead of obsolete proposal status', async () => {
  const host = createCoordinator();
  let city = host.create(42, 'activity-run');
  city = snapshot(await host.execute(command(city, { type: 'start' })));
  city = snapshot(await host.execute(command(city, { type: 'flood', districtId: 'northbank', severity: 2 })));
  for (const report of city.agentReports) {
    const latest = city.agentActivity.filter((entry) => entry.agentId === report.agentId).at(-1);
    assert.equal(latest?.status, 'applied');
  }
});

test('automatic policies allow repaired infrastructure to finish recovery', async () => {
  const host = createCoordinator();
  let city = host.create(42, 'recovery-run');
  city = snapshot(await host.execute(command(city, { type: 'start' })));
  city = snapshot(await host.execute(command(city, { type: 'flood', districtId: 'northbank', severity: 1 })));
  city = snapshot(await host.execute(command(city, { type: 'recover' })));
  for (let i = 0; i < 20; i++) city = snapshot(await host.execute(command(city, { type: 'step' })));
  assert.ok(city.facilities.every((facility) => facility.status === 'operational'));
  assert.ok(city.districts.every((district) => district.floodLevel === 0));
});
