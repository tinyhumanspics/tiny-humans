import type { WaiverSnapshot } from "@/lib/waiver/text";

/**
 * A release exactly as stored when it was signed on v3 (Nov 29 to Dec 13, 2026), with a made-up family: a Yes or No on
 * each place, no portfolio question. Signed copies always show the words they were signed with, so this never changes.
 */
export const V3_SNAPSHOT = {
  "version": "Photo and video release v3 (draft, Nov 2026)",
  "language": "en",
  "title": "Photo and video release",
  "intro": "Thank you for having us in your home! We'd love to share some of today's photos and videos so other families can see our work. This form asks your permission. Please read it, choose what you're OK with, and sign at the bottom.",
  "facts": "Your little one: Sofia · The Morales family · Mon, Nov 16",
  "whereHeading": "Where we may share them",
  "uses": [
    {
      "key": "website",
      "label": "Our website and online portfolio (tinyhumans.photography)"
    },
    {
      "key": "social",
      "label": "Tiny Humans Instagram and Facebook: posts, Stories and Reels"
    },
    {
      "key": "ads",
      "label": "Ads for Tiny Humans on Instagram and Facebook"
    },
    {
      "key": "bts",
      "label": "Behind-the-scenes videos from today (these can show you and your home)"
    },
    {
      "key": "btsPhotos",
      "label": "Behind-the-scenes photos (we don't show your faces, only the setup we create)"
    },
    {
      "key": "personal",
      "label": "Adri and Alo's personal Instagram, when we share our work"
    }
  ],
  "noneHint": "Answer No to all of them to keep your photos private.",
  "firstName": {
    "heading": "Your baby's name",
    "label": "OK to use Sofia's first name in captions"
  },
  "promisesHeading": "What we promise",
  "promises": [
    "We never share your last name, your address or where you live, and we never tag your location.",
    "We never sell your photos or give them to anyone else to use.",
    "You can change your mind at any time. Text (786) 222-7194 or email hello@tinyhumans.photography and we'll stop using them in anything new, and take them off our website and any running ads within 7 days.",
    "Nobody is paid for this, and it doesn't change your gallery or your right to use your own photos."
  ],
  "fineHeading": "The fine print",
  "fine": "I am the parent or legal guardian of the child or children named above, and I am 18 or older. I give Tiny Humans permission to use photos and videos taken at this session, of my child or children and of me and my family, only in the places I answered Yes to above, without payment, until I take this permission back. I can take it back at any time for future use, as described above. I agree to sign electronically, and my electronic signature counts the same as a handwritten one. Florida law applies.",
  "youHeading": "About you",
  "labels": {
    "fullName": "Your full name",
    "relationship": "You are the baby's",
    "parent": "Parent",
    "guardian": "Legal guardian",
    "agree": "I've read this and I agree.",
    "sign": "Sign here with your finger",
    "date": "Date"
  }
} as WaiverSnapshot;
