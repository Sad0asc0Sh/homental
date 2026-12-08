import { Module, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigService } from '@config/app-config.service';
import { DevConsoleSmsProvider } from './dev-console-sms.provider';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { SMS_PROVIDER, type SmsProvider } from './sms-provider.interface';

function smsUnavailable(): never {
  throw new ServiceUnavailableException('سرویس ارسال پیامک در دسترس نیست.');
}

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    {
      provide: SMS_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): SmsProvider => config.allowLocalProviders
        ? new DevConsoleSmsProvider()
        : { assertAvailable: smsUnavailable, async sendSms() { smsUnavailable(); } },
    },
  ],
  exports: [NotificationsService, SMS_PROVIDER],
})
export class NotificationsModule {}
