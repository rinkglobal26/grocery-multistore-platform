import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  CreateBucketCommand,
  PutBucketPolicyCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { MediaPresignDto, MediaPresignInput } from '@groceryos/types';

const PRESIGN_TTL_SEC = 60 * 5; // 5 minutes — enough to upload, short enough to be safe

@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBase: string;

  constructor(private readonly tenant: TenantContextService) {
    const endpoint = process.env.S3_ENDPOINT ?? 'http://localhost:9000';
    this.bucket = process.env.S3_BUCKET ?? 'groceryos-media';
    this.publicBase = process.env.MEDIA_PUBLIC_BASE_URL ?? `${endpoint}/${this.bucket}`;
    this.client = new S3Client({
      endpoint,
      region: process.env.S3_REGION ?? 'us-east-1',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin',
        secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
      },
      forcePathStyle: true, // required for MinIO; also works on R2 + S3
    });
  }

  /**
   * On boot, make sure the bucket exists and its contents are publicly
   * readable. In production we'd own the bucket via Terraform and skip this;
   * for local MinIO this is by far the most convenient setup path.
   */
  async onModuleInit() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Created bucket "${this.bucket}"`);
      } catch (e) {
        this.logger.warn(`Could not create bucket "${this.bucket}": ${(e as Error).message}`);
        return;
      }
    }
    try {
      await this.client.send(
        new PutBucketPolicyCommand({
          Bucket: this.bucket,
          Policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Sid: 'PublicRead',
                Effect: 'Allow',
                Principal: { AWS: ['*'] },
                Action: ['s3:GetObject'],
                Resource: [`arn:aws:s3:::${this.bucket}/*`],
              },
            ],
          }),
        }),
      );
    } catch (e) {
      this.logger.warn(`Could not set bucket policy: ${(e as Error).message}`);
    }
  }

  async presign(input: MediaPresignInput): Promise<MediaPresignDto> {
    const tc = this.tenant.current();
    const tenantPrefix = tc?.storeSlug ?? 'shared';
    const kind = input.kind ?? 'products';
    const ext = this.guessExtension(input.filename, input.contentType);
    const key = `tenants/${tenantPrefix}/${kind}/${randomUUID()}${ext}`;

    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: input.contentType,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, { expiresIn: PRESIGN_TTL_SEC });

    return {
      uploadUrl,
      key,
      publicUrl: `${this.publicBase}/${key}`,
      expiresIn: PRESIGN_TTL_SEC,
    };
  }

  /**
   * Anonymous presign for the public catalog-import intake. We can't scope by
   * tenant (the submitter doesn't have one yet), so we put them under a
   * special prefix and require the caller to supply a submission id.
   */
  async presignForImport(input: {
    submissionId: string;
    filename: string;
    contentType: string;
  }): Promise<MediaPresignDto> {
    const ext = this.guessExtension(input.filename, input.contentType);
    const key = `imports/${input.submissionId}/${randomUUID()}${ext}`;
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: input.contentType,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, { expiresIn: PRESIGN_TTL_SEC });
    return {
      uploadUrl,
      key,
      publicUrl: `${this.publicBase}/${key}`,
      expiresIn: PRESIGN_TTL_SEC,
    };
  }

  /** Read an uploaded object back as a Buffer (used by the import parser). */
  async getObject(key: string): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!res.Body) throw new Error(`Object ${key} has no body`);
    // @ts-expect-error - SDK v3 returns a Readable on Node
    const chunks: Buffer[] = [];
    // @ts-expect-error - .Body is AsyncIterable<Uint8Array> on Node
    for await (const chunk of res.Body) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  }

  private guessExtension(filename: string, contentType: string): string {
    const fromName = filename.match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
    if (fromName) return fromName;
    const map: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/avif': '.avif',
      'image/gif': '.gif',
    };
    return map[contentType] ?? '';
  }
}
