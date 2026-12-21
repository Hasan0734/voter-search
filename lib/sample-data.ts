/**
 * Fictional sample dataset so first-time visitors can try search
 * without uploading a PDF. All names/numbers below are invented
 * ("নমুনা" = sample) — never put real voter data in this file.
 */

import type { Dataset, VoterRecord } from "./types";

const AREA = "নমুনাপুর, ওয়ার্ড ১, নমুনা ইউনিয়ন, নমুনা উপজেলা";

function rec(
  serial: string,
  serialNumber: number,
  partial: Partial<VoterRecord>,
): VoterRecord {
  return {
    id: `sample:${serial}`,
    datasetId: "sample",
    serial,
    serialNumber,
    status: "active",
    name: "",
    voterNo: "",
    fatherName: "",
    motherName: "",
    profession: "",
    dob: "",
    address: "নমুনাপুর, নমুনা উপজেলা, নমুনা জেলা",
    areaLabel: AREA,
    ...partial,
  };
}

export function sampleDataset(): Dataset {
  return {
    id: "sample",
    fileName: "নমুনা ডেটা (কাল্পনিক)",
    uploadedAt: Date.now(),
    parser: "sample",
    meta: {
      district: "নমুনা জেলা",
      upazila: "নমুনা উপজেলা",
      union: "নমুনা ইউনিয়ন",
      ward: "১",
      areaName: "নমুনাপুর",
      areaCode: "০০০১",
      listType: "পুরুষ",
    },
    records: [
      rec("০০০১", 1, {
        name: "মোঃ নমুনা হোসেন",
        voterNo: "১০০০০০০০০০০১",
        fatherName: "মোঃ উদাহরণ আলী",
        motherName: "মোছাঃ নমুনা খাতুন",
        profession: "শিক্ষক",
        dob: "১১/০১/১৯৮০",
      }),
      rec("০০০২", 2, {
        name: "মোঃ কাল্পনিক ইসলাম",
        voterNo: "১০০০০০০০০০০২",
        fatherName: "আঃ নমুনা মণ্ডল",
        motherName: "মোছাঃ উদাহরণ বেগম",
        profession: "কৃষক",
        dob: "০৫/০৮/১৯৯০",
      }),
      rec("০০০৩", 3, {
        name: "মোঃ পরীক্ষা রহমান",
        voterNo: "১০০০০০০০০০০৩",
        fatherName: "মোঃ নমুনা হোসেন",
        motherName: "মোছাঃ কাল্পনিক খাতুন",
        profession: "ব্যবসা",
        dob: "২১/০৯/১৯৮৫",
      }),
      rec("০০০৪", 4, {
        name: "মোঃ আবুল নমুনা",
        voterNo: "১০০০০০০০০০০৪",
        fatherName: "মোঃ উদাহরণ মণ্ডল",
        motherName: "মোছাঃ পরীক্ষা বেগম",
        profession: "শ্রমিক",
        dob: "১২/০৮/১৯৭৫",
      }),
      rec("০০০৫", 5, { status: "migrated" }),
      rec("০০৪২", 42, {
        name: "মোঃ ক্রমিক নমুনা",
        voterNo: "১০০০০০০০০০৪২",
        fatherName: "মোঃ সিরিয়াল আলী",
        motherName: "মোছাঃ ক্রমিক খাতুন",
        profession: "ছাত্র",
        dob: "০১/০১/২০০০",
      }),
      rec("০০০৬", 6, { status: "deleted" }),
    ],
  };
}
