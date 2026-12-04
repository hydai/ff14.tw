import { execFileSync } from 'node:child_process';

const conventionalSubject = /^[a-z][a-z0-9-]*(?:\([^()\s]+\))?!?: \S.*$/u;
const revision = /^[0-9a-f]{40}$/;
const [base, head] = process.argv.slice(2);

if (process.argv.length !== 4 || !revision.test(base) || !revision.test(head)) {
    console.error('Usage: node scripts/check-commit-subjects.mjs <base SHA> <head SHA>');
    process.exit(2);
}

const range = /^0+$/.test(base) ? head : `${base}..${head}`;
const entries = execFileSync('git', ['log', '-z', '--format=%h%x00%s', range], { encoding: 'utf8' }).split('\0');
const subjects = [];
for (let i = 0; i < entries.length - 1; i += 2) subjects.push([`commit ${entries[i]}`, entries[i + 1]]);
if (process.env.PR_TITLE !== undefined) subjects.push(['pull request title', process.env.PR_TITLE]);

for (const [source, subject] of subjects) {
    if (conventionalSubject.test(subject) && !/[\r\n]/.test(subject)) continue;
    console.error(`${source} must follow Conventional Commits (example: fix(weather): restore forecast): ${JSON.stringify(subject)}`);
    process.exitCode = 1;
}
