import { createApp } from './server.mjs';
const port = Number(process.env.PORT || 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const app = createApp();
app.on('error', error => { console.error(error.message); process.exitCode = 1; });
app.listen(port, '0.0.0.0', () => console.log('China Observer listening on port ' + port));
