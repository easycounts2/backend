import { qrPath } from '@/components/QrCode';

import { buildAppInviteUrl, buildInviteUrl, extractInviteToken, pendingInvite, whatsappUrl } from '../invites';

const TOKEN = 'Ab3_-xYz0123456789ABCDEFghijklmn';

describe('enlaces de invitación', () => {
  it('construye el enlace web y el de la app', () => {
    expect(buildInviteUrl(TOKEN, 'https://easycounts-web.vercel.app/')).toBe(
      `https://easycounts-web.vercel.app/unirse/${TOKEN}`,
    );
    expect(buildAppInviteUrl(TOKEN)).toBe(`easycounts://unirse/${TOKEN}`);
  });

  it('extrae el token de cualquier forma de enlace', () => {
    expect(extractInviteToken(`https://easycounts-web.vercel.app/unirse/${TOKEN}`)).toBe(TOKEN);
    expect(extractInviteToken(`easycounts://unirse/${TOKEN}?utm=wa`)).toBe(TOKEN);
    expect(extractInviteToken(`exp://192.168.1.10:8081/--/unirse/${TOKEN}`)).toBe(TOKEN);
    expect(extractInviteToken(`  ${TOKEN}  `)).toBe(TOKEN);
    expect(extractInviteToken(`Únete aquí: https://easycounts-web.vercel.app/unirse/${TOKEN} ¡vente!`)).toBe(TOKEN);
  });

  it('rechaza lo que no es un token', () => {
    expect(extractInviteToken('')).toBeNull();
    expect(extractInviteToken(null)).toBeNull();
    expect(extractInviteToken('corto')).toBeNull();
    expect(extractInviteToken('https://easycounts-web.vercel.app/unirse/<script>alert(1)</script>')).toBeNull();
  });

  it('el mensaje de WhatsApp va codificado', () => {
    expect(whatsappUrl('Únete a «Piso» & más')).toBe(
      'https://wa.me/?text=%C3%9Anete%20a%20%C2%ABPiso%C2%BB%20%26%20m%C3%A1s',
    );
  });

  it('guarda el enlace pendiente y lo entrega una sola vez', async () => {
    await pendingInvite.save(TOKEN);
    expect(await pendingInvite.take()).toBe(TOKEN);
    expect(await pendingInvite.take()).toBeNull();
  });

  it('el QR de un enlace real se genera y es estable', () => {
    const a = qrPath(buildInviteUrl(TOKEN));
    expect(a.size).toBeGreaterThanOrEqual(21);
    expect(a.d.length).toBeGreaterThan(100);
    expect(qrPath(buildInviteUrl(TOKEN))).toEqual(a);
  });
});
