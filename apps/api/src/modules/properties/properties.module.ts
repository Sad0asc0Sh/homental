import { Module } from '@nestjs/common';
import { AppConfigService } from '@config/app-config.service';
import {
  LocalDevMediaStorageProvider,
  MEDIA_STORAGE_PROVIDER,
  UnavailableMediaStorageProvider,
  type MediaStorageProvider,
} from './media-storage.provider';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';

/**
 * Core customer property & spatial media module (Invariant 11: vertical-agnostic,
 * reusable across security-services and future verticals).
 */
@Module({
  controllers: [PropertiesController],
  providers: [
    PropertiesService,
    {
      provide: MEDIA_STORAGE_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): MediaStorageProvider => config.allowLocalProviders
        ? new LocalDevMediaStorageProvider()
        : new UnavailableMediaStorageProvider(),
    },
  ],
  exports: [PropertiesService, MEDIA_STORAGE_PROVIDER],
})
export class PropertiesModule {}
