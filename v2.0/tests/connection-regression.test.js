import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

async function loadConnection() {
  let source = readFileSync(new URL('../src/services/connection.js', import.meta.url), 'utf8');
  const enabled = [true];
  source = source.split('\n').filter(line => {
    if (/\/\/ #ifdef H5/.test(line)) { enabled.push(false); return false; }
    if (/\/\/ #ifndef H5/.test(line)) { enabled.push(true); return false; }
    if (/\/\/ #endif/.test(line)) { enabled.pop(); return false; }
    return enabled.every(Boolean);
  }).join('\n');
  source = source.replace(/from "vue"/g, `from ${JSON.stringify(import.meta.resolve('vue'))}`)
    .replace(/import .* from "\.\/storage.js";/g, 'const enterOnline = globalThis.__enterOnline;')
    .replaceAll('import.meta.env', '({})');
  return import(`data:text/javascript;base64,${Buffer.from(source + `\n// ${Math.random()}`).toString('base64')}`);
}
const trip = () => ({ id:'trip-a', version:1, favorites:[], itinerary:[[]], bills:[], tasks:[], budget:120000, statuses:{} });
test('saving preserves edits made while server response is in flight', async () => {
  globalThis.uni = { getStorageSync:()=>'', setStorageSync(){}, removeStorageSync(){} };
  const c = await loadConnection();
  c.installTrip(trip());
  c.connection.trip.favorites.push({id:'first'});
  let finish;
  uni.request = request => { finish = () => request.success({data:{ok:true,data:{...trip(),version:2,favorites:[{id:'first'}]}}}); };
  const saving = c.syncChanges();
  c.connection.trip.favorites.push({id:'second'});
  finish();
  await saving;
  assert.deepEqual(c.connection.trip.favorites.map(x=>x.id), ['first','second']);
  assert.equal(c.connection.trip.version, 2);
  assert.equal(c.pendingChanges.value, true);
});
test('refresh refuses to overwrite edits made during the request', async () => {
  globalThis.uni = { getStorageSync:()=>'', setStorageSync(){}, removeStorageSync(){} };
  const c = await loadConnection();
  c.installTrip(trip());
  let finish;
  uni.request = request => { finish = () => request.success({data:{ok:true,data:{...trip(),version:2}}}); };
  const refresh = c.refreshOnline();
  c.connection.trip.tasks.push({id:'local',title:'保留'});
  finish();
  await assert.rejects(refresh, /修改/);
  assert.equal(c.connection.trip.tasks.length, 1);
});
