import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from './server.ts';

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const prevPointKey = process.env.WINDY_POINT_API_KEY;
  const sentinelSecret = 'test-secret-do-not-leak-9f8e7d6c';
  process.env.WINDY_POINT_API_KEY = sentinelSecret;

  const app = await createApp({ disableVite: true });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    if (prevPointKey === undefined) delete process.env.WINDY_POINT_API_KEY;
    else process.env.WINDY_POINT_API_KEY = prevPointKey;
  }
}

test('GET /api/health returns ok and baseline security headers', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const body = (await res.json()) as { status: string };
    assert.deepEqual(body, { status: 'ok' });
  });
});

test('GET /api/config reports flags without exposing WINDY_POINT_API_KEY', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/config`);
    assert.equal(res.status, 200);
    const rawText = await res.text();
    assert.ok(!rawText.includes('test-secret-do-not-leak-9f8e7d6c'), 'private key must never appear in /api/config');
    const body = JSON.parse(rawText) as {
      windyPointConfigured: boolean;
      supportedModels: Array<{ id: string }>;
    };
    assert.equal(body.windyPointConfigured, true);
    assert.deepEqual(
      body.supportedModels.map((m) => m.id),
      ['ecmwf', 'gfs', 'icon']
    );
  });
});

test('GET /api/forecast rejects invalid coordinates and unsupported models', async () => {
  await withServer(async (baseUrl) => {
    const badCoords = await fetch(`${baseUrl}/api/forecast?lat=999&lon=0&model=gfs`);
    assert.equal(badCoords.status, 400);
    const badCoordsJson = (await badCoords.json()) as { error: string };
    assert.equal(badCoordsJson.error, 'INVALID_COORDINATES');

    const badModel = await fetch(`${baseUrl}/api/forecast?lat=37.77&lon=-122.42&model=invalid`);
    assert.equal(badModel.status, 400);
    const badModelJson = (await badModel.json()) as { error: string };
    assert.equal(badModelJson.error, 'UNSUPPORTED_MODEL');
  });
});

test('GET /api/geocode and /api/reverse-geocode validate inputs cleanly', async () => {
  await withServer(async (baseUrl) => {
    const shortQuery = await fetch(`${baseUrl}/api/geocode?q=a`);
    assert.equal(shortQuery.status, 400);
    assert.equal(((await shortQuery.json()) as { error: string }).error, 'INVALID_QUERY');

    const badRev = await fetch(`${baseUrl}/api/reverse-geocode?lat=abc&lon=10`);
    assert.equal(badRev.status, 400);
    assert.equal(((await badRev.json()) as { error: string }).error, 'INVALID_COORDINATES');
  });
});
