"use client";

import { EmailPreferenceForm } from "./email-preference-form";

export function DiscussionPreferences() {
  return (
    <EmailPreferenceForm
      endpoint="/api/discussion-preferences"
      namespace="Settings.discussion"
    />
  );
}
