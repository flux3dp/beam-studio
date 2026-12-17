/** Only localized, user-facing errors can be displayed by the batch dialog. */
export class QueueMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QueueMessageError';
  }
}
