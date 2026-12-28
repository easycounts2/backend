/**
 * El banco de verdad, visto desde la app. Todo pasa por la función `banco` del servidor: aquí no hay claves, ni el
 * nombre del proveedor. Mientras esté apagada (o sin desplegar), `useLiveBank` da falso y la app se queda como está.
 */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { bankStore } from './store';
import type { BankGrant, BankProvider, BankTransaction } from './types';

export interface Institution {
  id: string;
  nombre: string;
}
const CODES = [
  'cancelado',
  'caducado',
  'sin_permiso',
  'sin_pase',
  'demasiadas',
  'semana',
  'apagado',
  'proveedor',
] as const;
export type BankErrorCode = (typeof CODES)[number];

export class BankError extends Error {
  constructor(public code: BankErrorCode) {
    super(code);
  }
}
/** Cualquier fallo, con uno de los textos que hay en `t.movements.live.errors`. */
export function bankErrorCode(e: unknown): BankErrorCode {
  const code = typeof e === 'string' ? e : e instanceof BankError ? e.code : null;
  return CODES.find((c) => c === code) ?? 'proveedor';
}

async function call<T>(accion: string, datos: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new BankError('apagado');
  const { data, error } = await supabase.functions.invoke('banco', { body: { accion, ...datos } });
  if (!error) return data as T;
  const respuesta = (error as { context?: { json?: () => Promise<{ fallo?: string }> } }).context;
  const cuerpo = await respuesta?.json?.().catch(() => null);
  throw new BankError(bankErrorCode(cuerpo?.fallo));
}

async function isLive(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.rpc('banco_disponible');
  return data === true;
}

/** ¿Se ofrece el banco real? Ante la duda, no. */
export function useLiveBank(): boolean {
  const { session, isGuest } = useAuth();
  const userId = isGuest ? undefined : session?.user.id;
  const [on, setOn] = useState(false);
  useFocusLoad(
    useCallback(async () => {
      setOn(Boolean(userId) && (await isLive()));
    }, [userId]),
  );
  return on;
}

/** ¿Sale «Movimientos»? Con el banco encendido, o si queda uno conectado: apagado también hay que poder desconectar. */
export function useBankTab(): boolean {
  const { session } = useAuth();
  const userId = session?.user.id;
  const live = useLiveBank();
  const [connected, setConnected] = useState(false);
  useFocusLoad(
    useCallback(async () => {
      setConnected(Boolean(userId) && (await bankStore.getConnection(userId!))?.mode === 'live');
    }, [userId]),
  );
  return live || connected;
}

export const listInstitutions = async () => (await call<{ bancos: Institution[] }>('bancos')).bancos;

/** Lleva a la web del banco. En el móvil devuelve la dirección de vuelta; en la web, la página cambia. */
export async function goToBank(institutionId: string): Promise<string | null> {
  const web = Platform.OS === 'web';
  const { url } = await call<{ url: string }>('empezar', { banco: institutionId, destino: web ? 'web' : 'app' });
  if (web) {
    window.location.assign(url);
    return null;
  }
  const r = await WebBrowser.openAuthSessionAsync(url, Linking.createURL('movimientos/vuelta'));
  if (r.type !== 'success') throw new BankError('cancelado');
  return r.url;
}

// En Android la vuelta llega dos veces, por el navegador y por el enlace. El permiso es de un solo uso: se pide una.
let finishing: { estado: string; grant: Promise<BankGrant> } | null = null;

interface Conexion {
  permiso: string;
  banco: string;
  caduca: string;
  cuentas: { id: string; nombre: string; ultimos4: string; divisa: string }[];
}
const toGrant = (c: Conexion): BankGrant => ({
  mode: 'live',
  permit: c.permiso,
  institutionName: c.banco,
  expiresAt: c.caduca,
  accounts: c.cuentas.map((x) => ({ id: x.id, name: x.nombre, last4: x.ultimos4, currency: x.divisa })),
});

export function finishConnection(estado: string, codigo: string): Promise<BankGrant> {
  if (finishing?.estado === estado) return finishing.grant;
  const grant = call<{ conexion: Conexion }>('terminar', { estado, codigo }).then((r) => toGrant(r.conexion));
  finishing = { estado, grant };
  return grant;
}

/** Un permiso ya dado y en vigor: desde otro móvil, o si se cerró la app antes de elegir cuentas. */
export async function currentGrant(): Promise<BankGrant | null> {
  const { conexion } = await call<{ conexion: Conexion | null }>('estado');
  return conexion ? toGrant(conexion) : null;
}

// Cada consulta al banco cuesta dinero y hay pocas por semana, y cada pantalla de Movimientos carga por su cuenta. Lo leído
// vale medio día mientras la app siga abierta; «Sincronizar» vuelve a preguntar.
const FRESH_MS = 12 * 60 * 60 * 1000;
let last: { key: string; at: number; txs: Promise<BankTransaction[]> } | null = null;

export function liveProvider(userId: string, permit?: string): BankProvider {
  return {
    mode: 'live',
    async fetchTransactions(accountIds, since, fresh) {
      const key = [userId, permit, since, ...accountIds].join('|');
      if (!fresh && last?.key === key && Date.now() - last.at < FRESH_MS) return last.txs;
      const txs = call<{
        movimientos: {
          id: string;
          cuenta: string;
          fecha: string;
          concepto: string;
          centimos: number;
          divisa: string;
        }[];
      }>('movimientos', { permiso: permit, cuentas: accountIds, desde: since }).then((r) =>
        r.movimientos.map((m) => ({
          id: m.id,
          accountId: m.cuenta,
          date: m.fecha,
          rawConcept: m.concepto,
          amountCents: m.centimos,
          currency: m.divisa,
          suggestedCategory: null,
        })),
      );
      const before = last;
      const mine = { key, at: Date.now(), txs };
      last = mine;
      // Un fallo no se recuerda ni borra lo último que se leyó bien.
      txs.catch(() => {
        if (last === mine) last = before;
      });
      return txs;
    },
    revoke: () => revokeLive(permit),
  };
}

/** Sin `permit`, el que haya. */
export async function revokeLive(permit?: string): Promise<boolean> {
  const { confirmado } = await call<{ confirmado: boolean }>('desconectar', permit ? { permiso: permit } : {});
  last = null;
  return confirmado;
}

/** Al borrar la cuenta: retira el permiso si lo hay. Con el banco apagado y sin conexión en este móvil, no llama a nadie. */
export async function revokeBeforeLeaving(userId: string): Promise<void> {
  const mine = (await bankStore.getConnection(userId))?.mode === 'live';
  if (!mine && !(await isLive())) return;
  // Como mucho 5 segundos: un banco que no contesta no puede retener a nadie.
  await Promise.race([revokeLive(), new Promise((done) => setTimeout(done, 5000))]).catch(() => undefined);
}
