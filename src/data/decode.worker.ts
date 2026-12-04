/// <reference lib="webworker" />
import { decodeYear } from './decode';

export type DecodeRequest = { id: number; year: number; bin: ArrayBuffer; expected: number };
export type DecodeResponse =
  | { id: number; ok: true; buffers: ReturnType<typeof decodeYear> }
  | { id: number; ok: false; name: string; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<DecodeRequest>) => {
  const { id, year, bin, expected } = e.data;
  try {
    const buffers = decodeYear(year, bin, expected);
    const reply: DecodeResponse = { id, ok: true, buffers };
    scope.postMessage(reply, [
      buffers.positions.buffer,
      buffers.filterValues.buffer,
      buffers.categories.buffer,
      buffers.flags.buffer,
    ]);
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    const reply: DecodeResponse = { id, ok: false, name: e.name, message: e.message };
    scope.postMessage(reply);
  }
};
