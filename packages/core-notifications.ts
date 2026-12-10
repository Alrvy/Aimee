/** An external delivery provider must be contracted and configured before use. */
export interface NotificationProvider {
  readonly channel: "sms" | "email";
  send(message: {
    recipient: string;
    subject: string;
    body: string;
    idempotencyKey: string;
  }): Promise<{ providerReference: string }>;
}
