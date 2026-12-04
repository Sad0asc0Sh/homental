import type { PrismaService } from '@infra/prisma/prisma.service';
import type { RedisService } from '@infra/redis/redis.service';
import { NotificationsService } from './notifications.service';

it('passes the private text only to the SMS provider', async () => {
  const sendSms = jest.fn().mockResolvedValue(undefined);
  const publish = jest.fn().mockResolvedValue(undefined);
  const create = jest.fn().mockImplementation(async ({ data }) => ({ ...data, id: 'fixture', createdAt: new Date() }));
  const prisma = {
    notification: { create }, user: { findUnique: jest.fn().mockResolvedValue({ phone: 'fixture-phone' }) },
  } as unknown as PrismaService;
  const service = new NotificationsService({ sendSms }, prisma, { publish } as unknown as RedisService);

  await service.send({
    userId: 'fixture-user',
    channel: 'SMS',
    type: 'HANDOVER_OTP',
    titleFa: 'کد تحویل',
    bodyFa: 'کد از طریق پیامک ارسال شد.',
    smsBodyFa: 'fixture-private-body',
  });

  expect(sendSms).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('fixture-private-body') }));
  expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ bodyFa: 'کد از طریق پیامک ارسال شد.' }) });
  expect(publish).toHaveBeenCalledWith('notifications:user:fixture-user', expect.objectContaining({ bodyFa: 'کد از طریق پیامک ارسال شد.' }));
  expect(JSON.stringify([create.mock.calls, publish.mock.calls])).not.toContain('fixture-private-body');
});
