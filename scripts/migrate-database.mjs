import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@libsql/client';

const rawUrl = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!rawUrl || !authToken) throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required.');
const client = createClient({
    url: rawUrl.startsWith('libsql://') ? rawUrl.replace(/^libsql:\/\//, 'https://') : rawUrl,
    authToken,
});
const journal = JSON.parse(await readFile('drizzle/meta/_journal.json', 'utf8'));

function statementsFromChunk(chunk) {
    const statements = [];
    let buffer = '';
    let quote = null;
    let isTrigger = false;
    for (let i = 0; i < chunk.length; i++) {
        const char = chunk[i];
        if (quote) {
            buffer += char;
            if (char === quote) {
                if (chunk[i + 1] === quote) buffer += chunk[++i];
                else quote = null;
            } else if (char === '\\' && chunk[i + 1] === quote) {
                buffer += chunk[++i];
            }
            continue;
        }
        if (char === "'" || char === '"' || char === '`') {
            quote = char;
            buffer += char;
            continue;
        }
        buffer += char;
        if (!isTrigger && /^\s*CREATE\s+(?:TEMP(?:ORARY)?\s+)?TRIGGER\b/i.test(buffer)) isTrigger = true;
        if (char === ';' && (!isTrigger || /\bEND\s*;\s*$/i.test(buffer))) {
            const statement = buffer.trim();
            if (statement) statements.push(statement);
            buffer = '';
            isTrigger = false;
        }
    }
    if (buffer.trim()) statements.push(buffer.trim());
    return statements;
}

function splitSql(source) {
    return source
        .split('--> statement-breakpoint')
        .map(chunk => chunk.replace(/^\s*--.*$/gm, ''))
        .flatMap(statementsFromChunk)
        .map(statement => statement.replace(/;\s*$/, '').trim())
        .filter(statement => statement && !/^BEGIN\s+IMMEDIATE$/i.test(statement) && !/^COMMIT$/i.test(statement));
}

try {
    const entries = journal.entries;
    if (!Array.isArray(entries) || !entries.length) throw new Error('Migration journal has no entries.');
    const prepared = [];
    for (let index = 0; index < entries.length; index++) {
        const entry = entries[index];
        if (entry.idx !== index) throw new Error(`Migration journal index ${entry.idx} is out of order.`);
        const file = path.join('drizzle', `${entry.tag}.sql`);
        const source = await readFile(file, 'utf8');
        prepared.push({
            tag: entry.tag,
            when: Number(entry.when),
            hash: createHash('sha256').update(source).digest('hex'),
            statements: splitSql(source),
        });
        if (!prepared[index].statements.length) throw new Error(`Migration ${entry.tag} contains no SQL statements.`);
    }
    for (let index = 1; index < prepared.length; index++) {
        if (prepared[index].when <= prepared[index - 1].when) throw new Error('Migration timestamps must increase in journal order.');
    }

    const table = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'");
    if (!table.rows.length) {
        const existingTables = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
        if (existingTables.rows.length) {
            throw new Error('Database already contains application tables but has no migration ledger. Run scripts/baseline-existing-database.mjs after its read-only schema check.');
        }
        await client.execute('CREATE TABLE __drizzle_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, hash TEXT NOT NULL, created_at NUMERIC)');
    }

    let [last] = (await client.execute('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at DESC, id DESC LIMIT 1')).rows;
    let applied = 0;
    for (const migration of prepared) {
        if (last && Number(last.created_at) >= migration.when) continue;
        const tx = await client.transaction('write');
        try {
            for (const statement of migration.statements) {
                const addColumn = statement.match(/^ALTER\s+TABLE\s+([A-Za-z0-9_]+)\s+ADD\s+COLUMN\s+([A-Za-z0-9_]+)/i);
                if (addColumn) {
                    const [, tableName, columnName] = addColumn;
                    const columns = await tx.execute(`PRAGMA table_info('${tableName}')`);
                    if (columns.rows.some(row => String(row.name) === columnName)) continue;
                }
                await tx.execute(statement);
            }
            await tx.execute({
                sql: 'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
                args: [migration.hash, migration.when],
            });
            await tx.commit();
            last = { hash: migration.hash, created_at: migration.when };
            applied++;
            console.log(`Applied ${migration.tag}`);
        } catch (error) {
            await tx.rollback();
            throw new Error(`Migration ${migration.tag} failed; transaction rolled back. ${String(error)}`);
        }
    }
    console.log(JSON.stringify({ migrationCount: prepared.length, newlyApplied: applied, latest: prepared.at(-1)?.tag }));
} finally {
    await client.close();
}
