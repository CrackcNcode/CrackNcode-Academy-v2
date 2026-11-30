import type { ApplicationStatus, ApplicationType } from "@open-lms/types";
import type { MailMessage } from "./mailer";
import { button, escapeHtml, layout } from "./templates";

const TYPE_LABELS: Record<ApplicationType, string> = {
  TUTOR: "Tutor",
  INSTRUCTOR: "Instructor",
  AFFILIATE: "Affiliate Partner",
  CAMPUS_AMBASSADOR: "Campus Ambassador",
};

const STATUS_HEADINGS: Record<ApplicationStatus, { subject: string; title: string; lead: string }> = {
  DRAFT: {
    subject: "Application draft saved",
    title: "Draft saved",
    lead: "Your application draft has been saved. You can complete and submit it anytime.",
  },
  SUBMITTED: {
    subject: "Application received",
    title: "We received your application",
    lead: "Thank you for applying to join CrackNCode Academy. Our team will review your details shortly.",
  },
  UNDER_REVIEW: {
    subject: "Your application is under review",
    title: "Application under review",
    lead: "Our recruitment team is currently reviewing your application.",
  },
  SHORTLISTED: {
    subject: "You have been shortlisted",
    title: "Application shortlisted",
    lead: "Great news! Your application has been shortlisted for the next stage.",
  },
  INTERVIEW_SCHEDULED: {
    subject: "Interview scheduled",
    title: "Your interview is scheduled",
    lead: "Our team has scheduled an interview/demo session with you.",
  },
  INFO_REQUIRED: {
    subject: "Additional information required",
    title: "Additional information requested",
    lead: "Please review the message below and update your application with the requested details.",
  },
  APPROVED: {
    subject: "Congratulations! Your application is approved",
    title: "Welcome to CrackNCode Academy",
    lead: "Your application has been approved and your onboarding profile is now active.",
  },
  REJECTED: {
    subject: "Update on your CrackNCode Academy application",
    title: "Application update",
    lead: "Thank you for your interest in CrackNCode Academy. After careful review, we are unable to move forward at this time.",
  },
  WITHDRAWN: {
    subject: "Application withdrawn",
    title: "Application withdrawn",
    lead: "Your application has been withdrawn as requested.",
  },
};

export function applicationStatusEmail(opts: {
  academyName: string;
  to: string;
  name: string;
  applicationCode: string;
  type: ApplicationType;
  status: ApplicationStatus;
  trackUrl: string;
  applicantMessage?: string | null;
  interviewAt?: string | null;
  interviewLink?: string | null;
}): MailMessage {
  const roleLabel = TYPE_LABELS[opts.type];
  const meta = STATUS_HEADINGS[opts.status];
  const subject = `${meta.subject} — ${roleLabel} (${opts.applicationCode}) | ${opts.academyName}`;

  const extraLines: string[] = [];
  const extraHtml: string[] = [];

  if (opts.interviewAt) {
    const when = new Date(opts.interviewAt).toUTCString();
    extraLines.push(`Interview Date & Time: ${when}`);
    extraHtml.push(`<p style="margin:12px 0"><strong>Interview Date &amp; Time:</strong> ${escapeHtml(when)}</p>`);
  }
  if (opts.interviewLink) {
    extraLines.push(`Meeting Link: ${opts.interviewLink}`);
    extraHtml.push(`<p style="margin:8px 0"><strong>Meeting Link:</strong> <a href="${escapeHtml(opts.interviewLink)}">${escapeHtml(opts.interviewLink)}</a></p>`);
  }
  if (opts.applicantMessage) {
    extraLines.push(`Message from our team:\n${opts.applicantMessage}`);
    extraHtml.push(
      `<div style="margin:16px 0;padding:12px 16px;border-left:3px solid #F20D18;background:#F4F5F8;border-radius:6px"><p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#111318">Message from CrackNCode Academy</p><p style="margin:0;white-space:pre-line">${escapeHtml(opts.applicantMessage)}</p></div>`,
    );
  }

  const text = [
    `Hi ${opts.name},`,
    "",
    `${meta.lead}`,
    "",
    `Application ID: ${opts.applicationCode}`,
    `Role: ${roleLabel}`,
    `Status: ${opts.status.replace(/_/g, " ")}`,
    ...extraLines,
    "",
    `View your application: ${opts.trackUrl}`,
  ].join("\n");

  const html = layout(
    opts.academyName,
    meta.title,
    `<p>Hi ${escapeHtml(opts.name)},</p>
     <p>${escapeHtml(meta.lead)}</p>
     <p style="margin:14px 0;font-size:13.5px;color:#475569">
       <strong>Application ID:</strong> ${escapeHtml(opts.applicationCode)}<br/>
       <strong>Role:</strong> ${escapeHtml(roleLabel)}
     </p>
     ${extraHtml.join("")}
     ${button(opts.trackUrl, "View Application Status")}`,
  );

  return { to: opts.to, subject, text, html };
}
