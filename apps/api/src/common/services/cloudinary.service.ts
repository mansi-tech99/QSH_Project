import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

@Injectable()
export class CloudinaryService {
  private readonly configured: boolean;

  constructor(private readonly config: ConfigService) {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    this.configured = Boolean(cloudName && apiKey && apiSecret);

    if (this.configured) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
    }
  }

  isConfigured(): boolean {
    return this.configured;
  }

  validateFile(file: Express.Multer.File): void {
    if (!file) throw new BadRequestException('Image file is required');
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Image size must not exceed 5 MB');
    }
  }

  async uploadImage(
    file: Express.Multer.File,
    folder = 'qsh-store/products',
  ): Promise<{ url: string; publicId: string; mode: 'live' | 'sandbox' }> {
    this.validateFile(file);

    if (this.configured) {
      const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder, resource_type: 'image' },
          (err, res) => {
            if (err || !res) return reject(err ?? new Error('Cloudinary upload failed'));
            resolve({ secure_url: res.secure_url, public_id: res.public_id });
          },
        );
        stream.end(file.buffer);
      });
      return { url: result.secure_url, publicId: result.public_id, mode: 'live' };
    }

    // Local sandbox upload storage when Cloudinary credentials are not yet configured
    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetDir = path.join(process.cwd(), 'uploads', safeFolder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, filename), file.buffer);

    const apiUrl = this.config.get<string>('API_URL') || 'http://localhost:4000';
    return {
      url: `${apiUrl}/uploads/${safeFolder}/${filename}`,
      publicId: `local:${safeFolder}/${filename}`,
      mode: 'sandbox',
    };
  }
}
