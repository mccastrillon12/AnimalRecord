import * as nodemailer from 'nodemailer';
import type { EnvironmentConfigService } from '../../../src/context/shared/infrastructure/config/environment/environment.service';
import { NodemailerEmailSender } from '../../../src/context/user/infrastructure/email/nodemailer-email-sender';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('Support email contents', () => {
  const inbox = 'support@example.test';
  const name = 'Ana';
  const message = 'Mensaje de prueba';
  const sendMail = jest.fn().mockResolvedValue({ accepted: [inbox] });
  let sender: NodemailerEmailSender;

  beforeEach(() => {
    sendMail.mockClear();
    jest.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);
    sender = new NodemailerEmailSender({} as EnvironmentConfigService);
  });

  it('shows the reply address in the body and keeps it in Reply-To', async () => {
    const replyTo = 'ana@example.test';
    await sender.sendSupportMessage({ inbox, name, replyTo, message });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: inbox,
        replyTo,
        text: `Usuario: ${name}\nCorreo: ${replyTo}\n\n${message}`,
      }),
    );
  });

  it('keeps the registered phone visible for phone accounts', async () => {
    const phone = '+573001112233';
    await sender.sendSupportMessage({ inbox, name, phone, message });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: inbox,
        replyTo: undefined,
        text: `Usuario: ${name}\nCelular de contacto: ${phone}\n\n${message}`,
      }),
    );
  });
});
