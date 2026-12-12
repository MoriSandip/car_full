import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import type { Request } from 'express';
import {
  getPublicApiOrigin,
  IMAGE_UPLOAD_DIRECTORY,
} from '../../app/utils/imageStorage';
import { ImageUploadService } from './imageUpload.service';

test('uses the request host for development image URLs', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercel = process.env.VERCEL;
  const previousNgrokOrigin = process.env.NGROK_PUBLIC_ORIGIN;
  process.env.NODE_ENV = 'development';
  delete process.env.VERCEL;
  delete process.env.NGROK_PUBLIC_ORIGIN;

  try {
    const request: Pick<Request, 'get' | 'protocol'> = {
      get: () => '192.168.1.18:3000',
      protocol: 'http',
    };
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
    const request: Pick<Request, 'get' | 'protocol'> = {
      get: () => 'localhost:3000',
      protocol: 'http',
    };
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
    assert.deepEqual(await readFile(imagePath), image);
  } finally {
    await rm(imagePath, { force: true });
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
