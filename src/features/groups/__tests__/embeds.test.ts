import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * group_agreements tiene clave (group_id, member_id, kind): para PostgREST es una tabla puente entre
 * groups y group_members, así que embeber una en la otra sin decir la clave foránea da PGRST201 (HTTP 300)
 * y la lista de grupos falla. Toda inclusión entre esas dos tablas debe nombrar group_members_group_id_fkey.
 */
const files = ['src/features/groups/api.ts', 'src/features/account/myData.ts'];

describe('inclusiones entre groups y group_members', () => {
  it.each(files)('%s nombra la clave foránea', (file) => {
    const src = readFileSync(join(__dirname, '../../../..', file), 'utf8');
    const embeds = src.match(/:(groups|group_members)(![a-z_]+)?\(/g) ?? [];
    expect(embeds.length).toBeGreaterThan(0);
    for (const e of embeds) expect(e).toContain('!group_members_group_id_fkey');
  });
});
