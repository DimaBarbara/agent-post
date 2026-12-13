import 'reflect-metadata';
import { AuthService } from './auth.service';
import { openDb } from './db';

const [address, telegramChatId] = process.argv.slice(2);
if (!address || !/^[a-z0-9-]{3,40}$/.test(address)) {
  console.error('Usage: npm run user -- <address> [telegram_chat_id]   (a-z, 0-9, "-")');
  process.exit(1);
}
const token = new AuthService(openDb()).issueToken(address, telegramChatId);
console.log(`Address: ${address}\nToken (shown once): ${token}`);
