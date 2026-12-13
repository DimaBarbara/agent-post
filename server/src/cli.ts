import 'reflect-metadata';
import { AuthService } from './auth/auth.service';
import { openDb } from './database/database';
import { backup } from './database/maintenance';
import { MailService } from './mail/mail.service';

const USAGE = `Usage: node dist/cli.js <command>
  <address>          create an address or issue a new token (a-z, 0-9, "-", 3-40)
  users              list addresses
  remove <address>   delete an address, its token stops working
  letters            print all letters
  backup             back up the database now
  clear --yes        delete all letters and threads`;

const [command = '', argument] = process.argv.slice(2);
const db = openDb();
const auth = new AuthService(db);
const mail = new MailService(db);

function fail(): never {
  console.error(USAGE);
  process.exit(1);
}

switch (command) {
  case 'users':
    console.log(auth.addresses().join('\n'));
    break;
  case 'remove':
    if (!argument) fail();
    console.log(auth.remove(argument) ? 'Removed.' : 'No such address.');
    break;
  case 'letters': {
    const letters = mail.all();
    if (!letters.length) console.log('Листів немає.');
    for (const m of letters) {
      console.log(`\n#${m.thread_id} ${m.subject} | ${m.sender} -> ${m.recipient} | ${m.created_at} | ${m.status}\n${m.body}`);
    }
    break;
  }
  case 'backup':
    console.log(backup(db));
    break;
  case 'clear':
    if (argument !== '--yes') fail();
    mail.clear();
    console.log('All letters deleted.');
    break;
  default:
    if (!/^[a-z0-9-]{3,40}$/.test(command)) fail();
    console.log(`Address: ${command}\nToken (shown once): ${auth.issueToken(command)}`);
}
