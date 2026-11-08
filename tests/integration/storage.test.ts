/** Private photo storage: only members of a location can read/write its folder. */
import { describe, expect, it } from 'vitest';
import { must, newUser } from './helpers';

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

describe('photo storage isolation', () => {
  it('members can upload & read, outsiders cannot', async () => {
    const [owner, outsider] = await Promise.all([newUser('Foto Majiteľ'), newUser('Foto Cudzí')]);
    const loc = must(await owner.client.rpc('create_location', { p_name: 'Foto test' }));
    const other = must(await outsider.client.rpc('create_location', { p_name: 'Iná' }));
    const path = `${loc.id}/tasks/test.png`;

    const up = await owner.client.storage.from('photos').upload(path, png, { contentType: 'image/png' });
    expect(up.error).toBeNull();

    const signed = await owner.client.storage.from('photos').createSignedUrl(path, 60);
    expect(signed.error).toBeNull();

    const foreignRead = await outsider.client.storage.from('photos').createSignedUrl(path, 60);
    expect(foreignRead.error).not.toBeNull();

    const foreignWrite = await outsider.client.storage
      .from('photos')
      .upload(`${loc.id}/tasks/evil.png`, png, { contentType: 'image/png' });
    expect(foreignWrite.error).not.toBeNull();

    // a task cannot reference a photo from another location's folder
    const task = must(await owner.client.rpc('create_task', { p_location: loc.id, p_title: 'Foto úloha', p_requires_photo: true }));
    const bad = await owner.client.rpc('complete_task', { p_task: task.id, p_photo_path: `${other.id}/tasks/x.png` });
    expect(bad.error?.message).toBe('invalid_photo');
    const ok = await owner.client.rpc('complete_task', { p_task: task.id, p_photo_path: path });
    expect(ok.error).toBeNull();

    // public bucket access is disabled
    const pub = owner.client.storage.from('photos').getPublicUrl(path).data.publicUrl;
    const res = await fetch(pub);
    expect(res.ok).toBe(false);
  });
});
