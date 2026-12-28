"use client";

import { Smartphone } from "lucide-react";
import { PrimaryButton } from "@/components/shared/ActionButtons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { setLanguage, useLanguage, type Language } from "@/lib/i18n/useLanguage";
import { useInstallApp } from "@/lib/offline/install-app";

const LANGUAGES: Array<{ key: Language; label: string }> = [
  { key: "en", label: "English" },
  { key: "rw", label: "Ikinyarwanda" },
];

/** Settings only students have: the language of the menu and the app on their phone. */
export function StudentAppSettings() {
  const { language, t } = useLanguage();
  const { canInstall, install } = useInstallApp();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Language and phone app")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div>
            <p className="text-sm font-bold text-[#14265B]">Language / Ururimi</p>
            <p className="text-xs text-[#64748B]">
              {t("Changes the student pages. Lessons stay in the language of the teacher.")}
            </p>
          </div>
          <div className="inline-flex rounded-[8px] border border-[#E5E7EB] bg-[#F5F6FA] p-0.5">
            {LANGUAGES.map(({ key, label }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={language === key ? "primaryDark" : "ghost"}
                aria-pressed={language === key}
                onClick={() => setLanguage(key)}
                className="text-xs"
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-sm font-bold text-[#14265B]">{t("Songa on your phone")}</p>
            <p className="text-xs text-[#64748B]">
              {canInstall
                ? t("Opens like an app. You can read lessons you opened before without internet.")
                : t("On an iPhone: press Share, then Add to Home Screen. On Android: open the browser menu, then Install app.")}
            </p>
          </div>
          {canInstall && (
            <PrimaryButton type="button" size="sm" onClick={() => void install()}>
              <Smartphone className="h-4 w-4" />
              {t("Install")}
            </PrimaryButton>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
