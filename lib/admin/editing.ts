import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { adminPeople, bookingEditors } from "@/lib/db/schema";
import { PeopleError } from "./people";

/**
 * Who edits a family's photos (owner, Dec 18): someone he added, or nobody (null: he does it). Answers who has it now
 * and whether that changed (only a change emails them).
 */
export async function setEditor(bookingId: string, personId: string | null): Promise<{ person: { id: string; name: string; email: string } | null; changed: boolean }> {
  const db = getDb();
  const [current] = await db.select({ personId: bookingEditors.personId }).from(bookingEditors).where(eq(bookingEditors.bookingId, bookingId));
  if (!personId) {
    if (current) await db.delete(bookingEditors).where(eq(bookingEditors.bookingId, bookingId));
    return { person: null, changed: Boolean(current) };
  }
  const [person] = await db.select({ id: adminPeople.id, name: adminPeople.name, email: adminPeople.email }).from(adminPeople).where(eq(adminPeople.id, personId));
  if (!person) throw new PeopleError("They're not on the list any more.");
  if (current?.personId === personId) return { person, changed: false };
  await db
    .insert(bookingEditors)
    .values({ bookingId, personId })
    .onConflictDoUpdate({ target: bookingEditors.bookingId, set: { personId, assignedAt: new Date() } });
  return { person, changed: true };
}
