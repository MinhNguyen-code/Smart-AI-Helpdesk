import config from '../config/index.js';
import { db } from '../db/index.js';
import { createSmtpTransport } from '../integrations/smtpTransport.js';
import { processEmailOutbox } from '../services/emailOutboxService.js';

export { processEmailOutbox, createSmtpTransport };

if (process.argv[1]?.endsWith('emailWorker.js')) {
  const transport = createSmtpTransport();
  let stopped = false;
  let timer;
  let activeTick = Promise.resolve();
  const shutdown = async () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    await activeTick;
    transport.close();
    await db.destroy();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  async function tick() {
    try {
      const result = await processEmailOutbox(db, message =>
        transport.sendMail({
          from: { address: config.smtp.from },
          to: [{ address: message.to }],
          subject: message.subject,
          text: message.text,
        })
      );
      if (result.processed) console.log(JSON.stringify({ event: 'email_outbox', ...result }));
      if (!stopped) timer = setTimeout(launch, result.processed ? 1000 : 15000);
    } catch (error) {
      console.error(
        JSON.stringify({ event: 'email_outbox_failed', code: error.code || 'WORKER_FAILURE' })
      );
      if (!stopped) timer = setTimeout(launch, 30000);
    }
  }
  function launch() {
    activeTick = tick();
  }
  launch();
}
