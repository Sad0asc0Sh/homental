import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { PropertyAssetKind } from '@prisma/client';

export const MEDIA_STORAGE_PROVIDER = 'MEDIA_STORAGE_PROVIDER';

export interface PresignedUploadRequest {
  storageKey: string;
  mimeType: string;
  sizeBytes: bigint;
  kind: PropertyAssetKind;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  expiresInSeconds: number;
}

export interface MediaStorageProvider {
  createPresignedUpload(input: PresignedUploadRequest): Promise<PresignedUploadResult>;
  /** Verify the stored object before a pending asset becomes usable. */
  completeUpload(input: PresignedUploadRequest): Promise<string | null>;
}

@Injectable()
export class UnavailableMediaStorageProvider implements MediaStorageProvider {
  async createPresignedUpload(): Promise<never> {
    throw new ServiceUnavailableException('سرویس بارگذاری مستندات در دسترس نیست.');
  }

  async completeUpload(): Promise<never> {
    throw new ServiceUnavailableException('سرویس تأیید فایل در دسترس نیست.');
  }
}

/**
 * MVP local/mock-presigned storage provider (S3/MinIO-ready interface).
 * Stores zero binary blobs in PostgreSQL; returns signed mock presigned URLs
 * for local development and tests.
 */
@Injectable()
export class LocalDevMediaStorageProvider implements MediaStorageProvider {
  private static readonly PRESIGN_TTL_SECONDS = 900;

  async createPresignedUpload(input: PresignedUploadRequest): Promise<PresignedUploadResult> {
    const encodedKey = input.storageKey
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return {
      uploadUrl: `https://storage.homental.local/upload/${encodedKey}?mime=${encodeURIComponent(input.mimeType)}&size=${input.sizeBytes.toString()}&expires=${LocalDevMediaStorageProvider.PRESIGN_TTL_SECONDS}`,
      expiresInSeconds: LocalDevMediaStorageProvider.PRESIGN_TTL_SECONDS,
    };
  }

  async completeUpload(input: PresignedUploadRequest): Promise<string> {
    const encodedKey = input.storageKey
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return `https://storage.homental.local/assets/${encodedKey}`;
  }
}
