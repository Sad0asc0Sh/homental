export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export interface SmsMessage {
  phone: string;
  message: string;
}

/** The transport can reject a known outage before callers create OTP state. */
export interface SmsProvider {
  assertAvailable?(): void;
  sendSms(message: SmsMessage): Promise<void>;
}
