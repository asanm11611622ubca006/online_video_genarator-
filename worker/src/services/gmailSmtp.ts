import { connect } from 'cloudflare:sockets';

async function readSmtpResponse(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder
): Promise<{ code: number; text: string }> {
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/).filter((l) => l.length > 0);
    const last = lines[lines.length - 1];
    if (last && /^\d{3}\s/.test(last)) {
      return { code: Number(last.slice(0, 3)), text: buffer };
    }
  }
  throw new Error('SMTP connection closed unexpectedly.');
}

async function sendSmtpCommand(
  writer: WritableStreamDefaultWriter<Uint8Array>,
  reader: ReadableStreamDefaultReader<Uint8Array>,
  encoder: TextEncoder,
  decoder: TextDecoder,
  cmd: string,
  expectedCodes: number[]
): Promise<void> {
  await writer.write(encoder.encode(`${cmd}\r\n`));
  const res = await readSmtpResponse(reader, decoder);
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP error (${res.code}): ${res.text.trim()}`);
  }
}

export async function sendGmailOtp(
  gmailUser: string,
  appPassword: string,
  toEmail: string,
  userName: string,
  otpCode: string
): Promise<void> {
  const socket = connect(
    { hostname: 'smtp.gmail.com', port: 465 },
    { secureTransport: 'on', allowHalfOpen: false }
  );
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  try {
    const greeting = await readSmtpResponse(reader, decoder);
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting (${greeting.code})`);
    }

    await sendSmtpCommand(writer, reader, encoder, decoder, 'EHLO chandru-video-studio.pages.dev', [250]);
    await sendSmtpCommand(writer, reader, encoder, decoder, 'AUTH LOGIN', [334]);
    await sendSmtpCommand(writer, reader, encoder, decoder, btoa(gmailUser), [334]);
    await sendSmtpCommand(
      writer,
      reader,
      encoder,
      decoder,
      btoa(appPassword.replace(/\s+/g, '')),
      [235]
    );
    await sendSmtpCommand(writer, reader, encoder, decoder, `MAIL FROM:<${gmailUser}>`, [250]);
    await sendSmtpCommand(writer, reader, encoder, decoder, `RCPT TO:<${toEmail}>`, [250, 251]);
    await sendSmtpCommand(writer, reader, encoder, decoder, 'DATA', [354]);

    const body = [
      `From: "Chandru Video Studio" <${gmailUser}>`,
      `To: <${toEmail}>`,
      `Subject: Your Chandru Video Studio verification code: ${otpCode}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      '',
      `Hi ${userName},`,
      '',
      `Your verification code for Chandru Video Studio is: ${otpCode}`,
      '',
      'This code expires in 10 minutes.',
      '',
      '— Chandru Video Studio',
      '.',
    ].join('\r\n');

    await sendSmtpCommand(writer, reader, encoder, decoder, body, [250]);
    await writer.write(encoder.encode('QUIT\r\n'));
  } finally {
    try {
      await writer.close();
    } catch {
      // ignore close errors
    }
    try {
      await socket.close();
    } catch {
      // ignore close errors
    }
  }
}
