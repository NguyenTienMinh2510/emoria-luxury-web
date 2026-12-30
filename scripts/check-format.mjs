// Older files were never formatted and some tests match their exact source, so only files
// that are not on main yet have to follow Prettier.
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
const files = [
  ...git('diff', '--name-only', '--diff-filter=A', 'origin/main...HEAD'),
  ...git('diff', '--name-only', '--diff-filter=A', 'HEAD'),
  ...git('ls-files', '--others', '--exclude-standard'),
].filter((file) => /\.(jsx?|mjs|css|ya?ml)$/.test(file));

if (files.length) {
  const mode = process.argv.includes('--write') ? '--write' : '--check';
  try {
    execFileSync(process.execPath, ['node_modules/prettier/bin/prettier.cjs', mode, ...new Set(files)], {
      stdio: 'inherit',
    });
  } catch {
    console.error('Chạy `npm run format` để tự sửa.');
    process.exit(1);
  }
} else console.log('Không có file mới cần kiểm tra format.');
