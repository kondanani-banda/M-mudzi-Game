// A whole saved village as text, to move it between devices without an account.
const PREFIX = 'MMUDZISAVE1-';
const pipe = async (bytes, stream) => new Uint8Array(
  await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer(),
);

export async function toSaveCode(save) {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(save)), new CompressionStream('gzip'));
  return PREFIX + btoa(Array.from(packed, (b) => String.fromCharCode(b)).join(''));
}

export async function fromSaveCode(code, version) {
  const text = String(code ?? '').replace(/\s+/g, '');
  if (!text.startsWith(PREFIX) || text.length > 500000) return null;
  try {
    const bytes = Uint8Array.from(atob(text.slice(PREFIX.length)), (c) => c.charCodeAt(0));
    const save = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip'))));
    return isSave(save, version) ? save : null;
  } catch {
    return null;
  }
}

export const isSave = (save, version) => Boolean(
  save && save.version === version && Array.isArray(save.buildings) && Array.isArray(save.log)
  && save.stock && Number.isFinite(save.money) && Number.isFinite(save.pop),
);
