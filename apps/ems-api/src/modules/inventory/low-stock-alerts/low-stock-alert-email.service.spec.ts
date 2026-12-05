import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LowStockAlertEmailService } from './low-stock-alert-email.service';
import { LowStockAlertConfig } from './low-stock-alert.config';

// claude_prompt.txt ("v235", "§9 Testing Requirements", "Email
// delivery"): a hand-written fake transporter, not real nodemailer/SMTP
// -- this is the one legitimate boundary where a fake stands in for a
// genuine external service, per this task's own "never connect tests to
// the Live DB" extended to "never hit a live service" for the one
// dependency that is inherently external (SMTP), same reasoning the
// advisor flagged before this file was written.
function makeFakeConfig(): LowStockAlertConfig {
  return { smtpFrom: 'alerts@cirrusmarine.test' } as unknown as LowStockAlertConfig;
}

test('sendReportEmail(): success returns { success: true } and calls sendMail with the right recipient/attachments', async () => {
  const calls: unknown[] = [];
  const transporter = { sendMail: async (opts: unknown) => { calls.push(opts); return { messageId: 'x' }; } };
  const service = new LowStockAlertEmailService(transporter as never, makeFakeConfig());

  const attachments = [{ filename: 'Low-Stock-Report.pdf', content: Buffer.from('x'), contentType: 'application/pdf' }];
  const result = await service.sendReportEmail('a@example.com', 'Subject', '<p>Body</p>', attachments);

  assert.deepEqual(result, { recipientEmail: 'a@example.com', success: true });
  assert.equal(calls.length, 1);
  assert.equal((calls[0] as { to: string }).to, 'a@example.com');
  assert.equal((calls[0] as { attachments: unknown[] }).attachments.length, 1);
});

test('sendReportEmail(): a thrown transport error is caught and reported as success:false with the real error message, never thrown to the caller', async () => {
  const transporter = { sendMail: async () => { throw new Error('Connection refused'); } };
  const service = new LowStockAlertEmailService(transporter as never, makeFakeConfig());

  const result = await service.sendReportEmail('b@example.com', 'Subject', '<p>Body</p>', []);
  assert.deepEqual(result, { recipientEmail: 'b@example.com', success: false, errorMessage: 'Connection refused' });
});

test('sendReportEmail(): each recipient is an independent sendMail() call -- one failing does not affect another call\'s own result', async () => {
  const transporter = {
    sendMail: async (opts: { to: string }) => {
      if (opts.to === 'fails@example.com') throw new Error('Rejected by server');
      return { messageId: 'ok' };
    },
  };
  const service = new LowStockAlertEmailService(transporter as never, makeFakeConfig());

  const okResult = await service.sendReportEmail('ok@example.com', 'S', 'B', []);
  const failResult = await service.sendReportEmail('fails@example.com', 'S', 'B', []);

  assert.equal(okResult.success, true);
  assert.equal(failResult.success, false);
});
