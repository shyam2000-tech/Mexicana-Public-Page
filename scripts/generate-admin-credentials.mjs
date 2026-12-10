import crypto from 'node:crypto';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';

function promptVisible(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    const wasRaw = Boolean(stdin.isRaw);
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.setEncoding('utf8');

    let input = '';
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.removeListener('data', onData);
        if (stdin.isTTY) stdin.setRawMode(wasRaw);
        stdin.pause();
        process.stdout.write('\n');
        resolve(input);
        return;
      }
      if (ch === '\u0003') {
        process.stdout.write('\n');
        process.exit(1);
      }
      if (ch === '\u007f' || ch === '\b') {
        if (input.length > 0) {
          input = input.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }
      input += ch;
      process.stdout.write('*');
    };

    stdin.on('data', onData);
  });
}

async function main() {
  console.log('\nMEXICANA — Local Admin Credentials Generator');
  console.log('Passwords are never echoed or saved to shell history.\n');

  const email = (await promptVisible('Admin Email: ')).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('Error: Enter a valid email address.');
    process.exit(1);
  }

  const password = await promptHidden('Admin Password: ');
  if (!password || password.length < 8) {
    console.error('Error: Password must be at least 8 characters.');
    process.exit(1);
  }

  const confirm = await promptHidden('Confirm Password: ');
  if (password !== confirm) {
    console.error('Error: Passwords do not match.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const escapedHashForNextEnv = passwordHash.replace(/\$/g, '\\$');
  const jwtSecret = crypto.randomBytes(64).toString('hex');

  console.log('\nAdd these lines to your .env file ("\\$" escaping preserves "$" in Next.js):\n');
  console.log(`ADMIN_EMAIL="${email}"`);
  console.log(`ADMIN_PASSWORD_HASH="${escapedHashForNextEnv}"`);
  console.log(`JWT_SECRET="${jwtSecret}"`);
  console.log('JWT_EXPIRES_IN="7d"\n');
}

main().catch((err) => {
  console.error('Failed to generate credentials:', err instanceof Error ? err.message : err);
  process.exit(1);
});
