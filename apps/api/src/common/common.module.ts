import { Global, Module } from '@nestjs/common';
import { CryptoService } from './services/crypto.service';
import { RedisService } from './services/redis.service';
import { CloudinaryService } from './services/cloudinary.service';

@Global()
@Module({
  providers: [CryptoService, RedisService, CloudinaryService],
  exports: [CryptoService, RedisService, CloudinaryService],
})
export class CommonModule {}
