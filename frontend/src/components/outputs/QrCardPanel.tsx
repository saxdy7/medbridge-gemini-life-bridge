"use client";

import React from "react";
import { Download, Printer } from "lucide-react";
import { formatFieldValue } from "@/lib/outputs";
import type { Translate } from "@/lib/verification";
import type { ConfirmResponse, ExtractedMedicalData } from "@/lib/types";
import { CARD_TITLE, FIELD_LABEL, PRIMARY_PILL, SECONDARY_PILL } from "../ui/styles";

const SVG_FILE_NAME = "medbridge-emergency-qr-card.svg";

/** Save the server-generated SVG QR card without a network round trip. */
function downloadDataUri(dataUri: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = dataUri;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

interface QrCardPanelProps {
  confirmed: ConfirmResponse;
  extracted: ExtractedMedicalData | null;
  t: Translate;
}

/** Wallet-style emergency card with an offline QR code of the essentials. */
export function QrCardPanel({ confirmed, extracted, t }: QrCardPanelProps) {
  const qr = confirmed.qr_health_card;
  const fields = qr?.card_fields ?? {};
  const none = t("noneExtracted");
  const rows = [
    {
      label: t("fieldPatientName"),
      value: [fields.patient_name, fields.age_sex].filter(Boolean).join(" · ") || t("notProvided"),
    },
    { label: t("qrAllergies"), value: formatFieldValue(fields.allergies, none) },
    { label: t("qrMedications"), value: formatFieldValue(fields.medications, none) },
    { label: t("qrCriticalAlerts"), value: formatFieldValue(fields.critical_alerts, none) },
    { label: t("qrEmergencyContact"), value: formatFieldValue(fields.emergency_contact, t("notProvided")) },
    { label: t("verifiedAtLabel"), value: formatFieldValue(fields.verified_at_utc, confirmed.confirmed_at_utc) },
  ];
  const bloodGroup = formatFieldValue(fields.blood_group, extracted?.blood_group || t("unknownValue"));

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className={CARD_TITLE}>{t("tabQrCard")}</h3>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!qr?.qr_svg_data_uri}
            onClick={() => qr?.qr_svg_data_uri && downloadDataUri(qr.qr_svg_data_uri, SVG_FILE_NAME)}
            className={`${SECONDARY_PILL} disabled:cursor-not-allowed disabled:opacity-45`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("downloadSvgBtn")}
          </button>
          <button type="button" onClick={() => window.print()} className={PRIMARY_PILL}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {t("printCardBtn")}
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-black/15 bg-white shadow-md dark:border-white/15 dark:bg-neutral-950">
        <div className="flex items-center justify-between gap-3 bg-neutral-900 px-5 py-4 text-white">
          <div>
            <div className="font-heading text-sm font-bold tracking-wider">{t("qrCardHeader")}</div>
            <div className="text-[11px] opacity-80">{t("qrCardVerified")}</div>
          </div>
          <span className="whitespace-nowrap rounded-full bg-red-700 px-3 py-1 text-xs font-bold text-white">
            {t("qrBloodGroup")}: {bloodGroup}
          </span>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 p-5 sm:grid-cols-[185px_1fr]">
          <div className="mx-auto w-full max-w-[190px] rounded-xl border border-black/10 bg-white p-2.5 text-center">
            {qr?.qr_svg_data_uri && (
              // Inline SVG data URI generated server-side; next/image adds nothing for it.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr.qr_svg_data_uri} alt={t("qrImageAlt")} className="block h-auto w-full" />
            )}
            <p className="mt-1.5 text-[11px] text-neutral-600">{t("qrCardScanHint")}</p>
          </div>

          <dl className="flex flex-col divide-y divide-black/10 dark:divide-white/10">
            {rows.map((row) => (
              <div key={row.label} className="py-2 first:pt-0 last:pb-0">
                <dt className={FIELD_LABEL}>{row.label}</dt>
                <dd className="text-sm font-semibold">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </>
  );
}
