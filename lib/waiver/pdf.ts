import sharp from "sharp";
import { PdfWriter, type Color } from "@/lib/pdf";
import { ASKED_ALSO, choiceShort, coversFamily, otherChoices, placeAnswerOf, portfolioQuestions, type AskedAlso, type PlaceAnswer, type WaiverUses } from "./text";
import type { SignedWaiver } from "./types";

/** The signed waiver as a PDF for the owner's OneDrive (owner, Dec 29): what he can post first, then the release exactly as they signed it. */

const [GREEN, AMBER, RED]: Color[] = [[0.12, 0.45, 0.25], [0.72, 0.4, 0.02], [0.65, 0.16, 0.16]];
const TONE = { yes: GREEN, faceless: AMBER, private: RED } as const;

/**
 * What the owner can post, in a few words: the PDF's big line and the end of its file name ("Baby Leo - YES - website
 * and Instagram.pdf"), so he sees it without opening it. "NO FACE" is there whenever one of the places asks for it.
 */
export function postingLine(w: { status: string; uses: Partial<WaiverUses> }): { tone: keyof typeof TONE; text: string } {
  if (w.status !== "signed") return { tone: "private", text: "PRIVATE - they changed their mind" };
  const [web, ig] = [placeAnswerOf(w.uses, "website"), placeAnswerOf(w.uses, "instagram")];
  if (web === "no" && ig === "no") return { tone: "private", text: "PRIVATE" };
  const where = web === "no" ? "Instagram only" : ig === "no" ? "website only" : "website and Instagram";
  if (web !== "yes" && ig !== "yes") return { tone: "faceless", text: `YES but NO FACE - ${where}` };
  if (web === "faceless") return { tone: "faceless", text: "YES - Instagram, and website with NO FACE" };
  if (ig === "faceless") return { tone: "faceless", text: "YES - website, and Instagram with NO FACE" };
  return { tone: "yes", text: `YES - ${where}` };
}

const ALSO: Record<AskedAlso, string> = { btsPhotos: "Behind-the-scenes photos", bts: "Behind-the-scenes videos", ads: "Ads" };
const stamp = (iso: string) => `${new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" }).format(new Date(iso))} (Miami time)`;
const day = (key: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${key}T00:00:00Z`));

/** `name`: the baby, as on their client folder ("Baby Leo"); `folder`: that folder's name, when they have one. */
export async function waiverPdf(w: SignedWaiver, name: string, folder: string | null): Promise<Buffer> {
  const s = w.snapshot;
  const [yes, no] = s.language === "es" ? ["Sí", "No"] : ["Yes", "No"];
  const answer = (on: boolean) => ({ text: on ? yes : no, fill: on ? GREEN : RED });
  const post = postingLine(w);
  const doc = new PdfWriter(`${name} - signed waiver`, `${name} · ${w.reference} · Tiny Humans`);

  doc.text("Tiny Humans · Signed waiver", { size: 10, color: [0.4, 0.4, 0.4] });
  doc.text(name, { size: 22, bold: true, gap: 2 });
  doc.space(8);
  doc.banner(post.text, TONE[post.tone]);
  doc.space(5);
  // before v4 (Dec 13) the release didn't ask about faces, only about each place
  const asks = Boolean(s.portfolio || s.places);
  if (w.status === "signed") {
    const face = coversFamily(w.kind) ? "only photos where no one's face can be seen" : "only photos where baby's face can't be seen";
    const said: Record<PlaceAnswer, string> = { yes: asks ? "Yes, faces are OK" : "Yes (this older waiver didn't ask about faces)", faceless: `Yes, ${face}`, no: "No" };
    doc.row("Website", said[placeAnswerOf(w.uses, "website")]);
    doc.row("Instagram and Facebook", said[placeAnswerOf(w.uses, "instagram")]);
    for (const k of ASKED_ALSO) doc.row(ALSO[k], s.uses.some((u) => u.key === k) ? choiceShort(w.uses, k) : "Not asked");
    doc.row("First name in captions", s.firstName ? (w.firstNameOk ? "Yes" : "No") : "Not asked");
  } else {
    doc.text(`Permission taken back${w.revokedAt ? ` on ${stamp(w.revokedAt)}` : ""}. Don't use their photos in anything new. Below is the waiver they had signed before.`, { bold: true, color: RED, gap: 4 });
    doc.space(6);
  }
  doc.row("Family", w.familyName);
  if (w.sessionDate) doc.row("Session", day(w.sessionDate));
  doc.row("Signed", stamp(w.signedAt));
  if (folder) doc.row("Their photos", `OneDrive > Tiny Humans > Clients > ${folder}`);

  // the release itself, in the order they read it (WaiverPaper.tsx)
  const promises = () => {
    doc.heading(s.promisesHeading);
    for (const p of s.promises) doc.text(p, { indent: 14, mark: "•", gap: 2 });
  };
  doc.heading(s.title, 17);
  doc.text(s.intro);
  doc.text(s.facts, { bold: true, gap: 6 });
  if (asks) promises();
  doc.heading(s.whereHeading);
  if (asks) {
    if (s.whereNote) doc.text(s.whereNote);
    for (const q of portfolioQuestions(s, w.uses)) {
      if (q.heading) doc.heading(q.heading, 11);
      for (const o of q.options) doc.choice(o.label, o.chosen ? { text: s.labels.chosen ?? yes, fill: o.no ? RED : GREEN } : null, { detail: o.detail, bold: o.chosen });
    }
    if (s.moreHeading) doc.heading(s.moreHeading);
  }
  for (const c of otherChoices(s, w.uses)) doc.choice(c.label, { ...answer(c.on), ...(c.answer && { text: c.answer }) });
  if (s.firstName) {
    doc.heading(s.firstName.heading);
    doc.choice(s.firstName.label, answer(w.firstNameOk));
  }
  if (!asks) promises();
  doc.heading(s.fineHeading);
  doc.text(s.fine, { size: 9 });

  // who signed stays on one page with the signature
  doc.need(210);
  doc.heading(s.youHeading);
  doc.text(`${s.labels.fullName}: ${w.signerName}`);
  doc.text(`${s.labels.relationship}: ${w.relationship === "guardian" ? s.labels.guardian : s.labels.parent}`);
  doc.choice(s.labels.agree, answer(true));
  const { data, info } = await sharp(Buffer.from(w.signature.replace(/^data:image\/png;base64,/, ""), "base64")).flatten({ background: "#ffffff" }).toColorspace("srgb").jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
  doc.image({ jpeg: data, width: info.width, height: info.height }, { width: 260, height: 90 });
  doc.rule();
  const small = { size: 8.5, color: [0.4, 0.4, 0.4] as Color, gap: 3 };
  doc.text(`${s.labels.date}: ${stamp(w.signedAt)} · ${w.version} · ${w.language === "es" ? "Signed in Spanish" : "Signed in English"}`, small);
  doc.text(`Record ${w.id.slice(0, 8)} · text fingerprint ${w.sha256.slice(0, 16)}`, small);
  return doc.bytes();
}
