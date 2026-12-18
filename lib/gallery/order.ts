/**
 * The finished photos in the owner's order (owner, Dec 17: he drags them on the family's card): the ones he placed,
 * in his order, then any photo he hasn't placed yet (one he exported later) as OneDrive lists them, A to Z.
 */
export function inOrder<T extends { id: string }>(photos: T[], order: readonly string[] | null | undefined): T[] {
  if (!order?.length) return photos;
  const at = new Map(order.map((id, i) => [id, i]));
  const placed = photos.filter((p) => at.has(p.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
  return [...placed, ...photos.filter((p) => !at.has(p.id))];
}

/** A new order from the card: only photos that are in Finished pictures, each once. */
export function cleanOrder(ids: readonly string[], photos: readonly { id: string }[]): string[] {
  const there = new Set(photos.map((p) => p.id));
  return [...new Set(ids)].filter((id) => there.has(id));
}
