"use client";

import { EmailPreferenceForm } from "./email-preference-form";

export function DigestPreferences() {
  return (
    <EmailPreferenceForm
      endpoint="/api/digest-preferences"
      namespace="DigestPreferences"
    />
  );
}
