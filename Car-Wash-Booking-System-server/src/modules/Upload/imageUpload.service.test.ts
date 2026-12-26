import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import type { Request } from 'express';
import {
  getPublicApiOrigin,
  IMAGE_UPLOAD_DIRECTORY,
} from '../../app/utils/imageStorage';
import { ImageUploadService } from './imageUpload.service';
import { parseImageUpload } from './imageUpload.route';

const createImageStorageRequest = (
  host: string,
): Pick<Request, 'get' | 'protocol'> => ({
  get: ((name: string) => (name === 'host' ? host : undefined)) as Request['get'],
  protocol: 'http',
});

test('uses the request host for development image URLs', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercel = process.env.VERCEL;
  const previousNgrokOrigin = process.env.NGROK_PUBLIC_ORIGIN;
  process.env.NODE_ENV = 'development';
  delete process.env.VERCEL;
  delete process.env.NGROK_PUBLIC_ORIGIN;

  try {
    const request = createImageStorageRequest('192.168.1.18:3000');
    assert.equal(
      getPublicApiOrigin(request),
      'http://192.168.1.18:3000',
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousNgrokOrigin === undefined) {
      delete process.env.NGROK_PUBLIC_ORIGIN;
    } else {
      process.env.NGROK_PUBLIC_ORIGIN = previousNgrokOrigin;
    }
  }
});

test('uses the configured ngrok origin for remote image URLs', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercel = process.env.VERCEL;
  const previousNgrokOrigin = process.env.NGROK_PUBLIC_ORIGIN;
  process.env.NODE_ENV = 'development';
  delete process.env.VERCEL;
  process.env.NGROK_PUBLIC_ORIGIN =
    'https://craftsman-transpose-simple.ngrok-free.dev';

  try {
    const request = createImageStorageRequest('localhost:3000');
    assert.equal(
      getPublicApiOrigin(request),
      'https://craftsman-transpose-simple.ngrok-free.dev',
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousNgrokOrigin === undefined) {
      delete process.env.NGROK_PUBLIC_ORIGIN;
    } else {
      process.env.NGROK_PUBLIC_ORIGIN = previousNgrokOrigin;
    }
  }
});

test('stores uploaded images locally and returns a public file URL', async () => {
  const image = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const result = await ImageUploadService.uploadImage(
    image.toString('base64'),
    'image/png',
    'http://localhost:3000',
  );
  const filename = path.basename(new URL(result.url).pathname);
  const imagePath = path.join(IMAGE_UPLOAD_DIRECTORY, filename);

  try {
    assert.equal(
      result.url,
      `http://localhost:3000/uploads/images/${filename}`,
    );
    assert.equal(result.path, `/uploads/images/${filename}`);
    assert.deepEqual(await readFile(imagePath), image);
  } finally {
    await rm(imagePath, { force: true });
  }
});

test('accepts multipart images and serves the stored local image', async () => {
  const image = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const app = express();
  app.post('/images', parseImageUpload, async (request, response, next) => {
    try {
      if (!request.file) {
        response.status(400).json({ message: 'Image file is required.' });
        return;
      }
      const origin = `${request.protocol}://${request.get('host')}`;
      const result = await ImageUploadService.uploadImageBuffer(
        request.file.buffer,
        request.file.mimetype,
        origin,
      );
      response.json(result);
    } catch (error) {
      next(error);
    }
  });
  app.use('/uploads/images', express.static(IMAGE_UPLOAD_DIRECTORY));
  app.use('/api/v1/uploads/images', express.static(IMAGE_UPLOAD_DIRECTORY));
  app.use(
    (
      error: Error & { statusCode?: number },
      _request: express.Request,
      response: express.Response,
      _next: express.NextFunction,
    ) => {
      void _next;
      response
        .status(error.statusCode || 500)
        .json({ message: error.message });
    },
  );
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  let uploadedPath = '';

  try {
    const body = new FormData();
    body.append('image', new Blob([image], { type: 'image/png' }), 'car.png');
    const uploadResponse = await fetch(
      `http://127.0.0.1:${address.port}/images`,
      { method: 'POST', body },
    );
    assert.equal(uploadResponse.status, 200);
    const result = (await uploadResponse.json()) as {
      url: string;
      path: string;
    };
    uploadedPath = result.path;
    assert.match(result.path, /^\/uploads\/images\/[0-9a-f-]+\.png$/);

    const imageResponse = await fetch(result.url);
    assert.equal(imageResponse.status, 200);
    assert.equal(imageResponse.headers.get('content-type'), 'image/png');
    assert.deepEqual(
      Buffer.from(await imageResponse.arrayBuffer()),
      image,
    );
    const apiImageResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/v1${result.path}`,
    );
    assert.equal(apiImageResponse.status, 200);
    assert.deepEqual(
      Buffer.from(await apiImageResponse.arrayBuffer()),
      image,
    );

    const unsupportedBody = new FormData();
    unsupportedBody.append(
      'image',
      new Blob(['not an image'], { type: 'text/plain' }),
      'notes.txt',
    );
    const unsupportedResponse = await fetch(
      `http://127.0.0.1:${address.port}/images`,
      { method: 'POST', body: unsupportedBody },
    );
    assert.equal(unsupportedResponse.status, 400);

    const mismatchedBody = new FormData();
    mismatchedBody.append(
      'image',
      new Blob(['not a png'], { type: 'image/png' }),
      'invalid.png',
    );
    const mismatchedResponse = await fetch(
      `http://127.0.0.1:${address.port}/images`,
      { method: 'POST', body: mismatchedBody },
    );
    assert.equal(mismatchedResponse.status, 400);
  } finally {
    if (uploadedPath) {
      await rm(
        path.join(IMAGE_UPLOAD_DIRECTORY, path.basename(uploadedPath)),
        { force: true },
      );
    }
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close(error => (error ? reject(error) : resolve()));
    });
  }
});

test('stores image data URLs locally for attendance and cleaning photos', async () => {
  const image = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const result = await ImageUploadService.uploadDataUrl(
    `data:image/png;base64,${image.toString('base64')}`,
    'http://localhost:3000',
  );
  const filename = path.basename(new URL(result.url).pathname);
  const imagePath = path.join(IMAGE_UPLOAD_DIRECTORY, filename);

  try {
    assert.deepEqual(await readFile(imagePath), image);
  } finally {
    await rm(imagePath, { force: true });
  }
});
