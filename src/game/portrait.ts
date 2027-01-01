// The coat colours every drawing of a horse is tinted from.
export const COATS = {
  bay: { body: '#8A5A36', shade: '#6B4329', mane: '#2B2118' },
  chestnut: { body: '#B0602F', shade: '#8C4A22', mane: '#7A3A1A' },
  grey: { body: '#BDB7AD', shade: '#9C968C', mane: '#6E6A64' },
  black: { body: '#3A3431', shade: '#25211F', mane: '#141110' },
  palomino: { body: '#D9A85B', shade: '#B98A45', mane: '#F4E9D0' },
  // Rare coats
  dapple: { body: '#8E9AA6', shade: '#6C7884', mane: '#E9EDF0' },
  roan: { body: '#A8676B', shade: '#864C50', mane: '#4A2B2D' },
} as const;
