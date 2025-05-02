declare module 'uuid' {
  export function v4(options?: V4Options): string;
  export function v4(options: V4Options | null | undefined, buffer: Buffer, offset?: number): Buffer;
  export function v4(options: V4Options | null | undefined, buffer: Uint8Array, offset?: number): Uint8Array;

  interface V4Options {
    random?: number[];
    rng?: () => number[];
  }
}
