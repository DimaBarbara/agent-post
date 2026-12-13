import 'reflect-metadata';
import { AuthService } from './auth.service';
import { openDb } from './db';
import { backup } from './maintenance';

const USAGE = `Usage: node dist/cli.js <command>
  <address> [telegram_chat_id]   create an address or issue a new token (a-z, 0-9, "-")
  users                          list addresses
  remove <address>               delete an address, its token stops working
  letters                        print all letters
  backup                         back up the database now
  clear --yes                    delete all letters and threads`;

const [command, arg] = process.argv.slice(2);
const db = openDb();

function fail(): never {
  console.error(USAGE);
  process.exit(1);
}

switch (command) {
  case 'users':
    for (const row of db.prepare('SELECT address FROM users ORDER BY address').all()) console.log(row.address);
    break;
  case 'remove':
    if (!arg) fail();
    console.log(db.prepare('DELETE FROM users WHERE address = ?').run(arg).changes ? 'Removed.' : 'No such address.');
    break;
  case 'letters': {
    const letters = db
      .prepare('SELECT m.*, t.subject FROM messages m JOIN threads t ON t.id = m.thread_id ORDER BY m.thread_id, m.id')
      .all();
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
    if (arg !== '--yes') fail();
    db.exec('DELETE FROM messages; DELETE FROM threads;');
    console.log('All letters deleted.');
    break;
  default: {
    if (!command || !/^[a-z0-9-]{3,40}$/.test(command)) fail();
    const token = new AuthService(db).issueToken(command, arg);
    console.log(`Address: ${command}\nToken (shown once): ${token}`);
  }
}
