import { Global, Module } from '@nestjs/common';
import { CryptoService } from './services/crypto.service';
import { CloudinaryService } from './services/cloudinary.service';

@Global()
@Module({
  providers: [CryptoService, CloudinaryService],
  exports: [CryptoService, CloudinaryService],
})
export class CommonModule {}
