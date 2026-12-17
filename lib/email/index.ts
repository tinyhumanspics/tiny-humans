/**
 * Transactional emails (React Email templates in /emails, rendered to HTML + plain text, sent with Resend).
 * Add new templates (reminders, after-session emails, ...) in /emails, composing emails/components.
 */
export { bookingConfirmationEmail } from "@/emails/BookingConfirmation";
export { waiverCopyEmail } from "@/emails/WaiverCopy";
export { bookingCancellationEmail } from "@/emails/BookingCancellation";
export { bookingRescheduledEmail } from "@/emails/BookingRescheduled";
export { internalNewBookingEmail, internalCancellationEmail, internalRescheduleEmail, internalNewReviewEmail, internalBackdropEmail, internalEmailProblemEmail, internalDepositUnpaidEmail, internalDueReservedEmail, internalPhotoExtrasEmail, internalPicksInEmail, internalPortfolioYesEmail } from "@/emails/Internal";
export type { RenderedEmail, EmailAttachment, ImageMode } from "./types";
export type { EmailLocale } from "./messages";
export { sessionReminderEmail, type ReminderKind } from "@/emails/SessionReminder";
export { sneakPeekEmail } from "@/emails/AfterSession";
export { photoExtrasPaidEmail } from "@/emails/PhotoExtrasPaid";
export { galleryDeliveredEmail } from "@/emails/GalleryDelivered";
export { galleryCodeEmail } from "@/emails/GalleryCode";
export { extrasReadyEmail } from "@/emails/ExtrasReady";
export { galleryClosingEmail } from "@/emails/GalleryClosing";
export { paymentLinkEmail } from "@/emails/PaymentLink";
export { reviewReminderEmail } from "@/emails/ReviewReminder";
export { depositAbandonedEmail } from "@/emails/DepositAbandoned";
export { depositLinkEmail } from "@/emails/DepositLink";
export { ownerBookedEmail, ownerBookedSms } from "@/emails/OwnerBooked";
export { dayClosedEmail } from "@/emails/DayClosed";
export { dueReservedEmail } from "@/emails/DueDateReserved";
export { dueDepositReminderEmail } from "@/emails/DueDepositReminder";
