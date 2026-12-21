/**
 * Parser + search unit tests. Run: npm test
 *
 * CID sequences below are taken from a real EC Form-1 PDF's content
 * stream (labels/common words only — no personal data).
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { cidsToText, recordsFromPages, type TextLine } from "../lib/ec-parser";
import { parseSerialQuery, searchRecords } from "../lib/search";
import { EMPTY_FILTERS, type VoterRecord } from "../lib/types";

const cases: Array<[string, number[]]> = [
  ["ভোটার", [0x00cf, 0x0041, 0x004b, 0x0034, 0x004b, 0x0044]],
  ["পেশা", [0x00cf, 0x003e, 0x0046, 0x004b]],
  ["পিতা", [0x004c, 0x003e, 0x0039, 0x004b]],
  ["ঠিকানা", [0x004c, 0x0035, 0x002a, 0x004b, 0x003d, 0x004b]],
  ["জন্ম তারিখ", [0x0031, 0x0125, 0x0003, 0x0039, 0x004b, 0x004c, 0x0044, 0x002b]],
  ["মোঃ", [0x00cf, 0x0042, 0x004b, 0x001d]],
  ["হোসেন", [0x00cf, 0x0049, 0x004b, 0x0052, 0x0048, 0x003d]],
  ["মণ্ডল", [0x0042, 0x008c, 0x0036, 0x0045]],
  ["শিক্ষক", [0x004c, 0x0046, 0x00d9, 0x002a]],
  ["ব্যবসা", [0x0040, 0x00cb, 0x0040, 0x0048, 0x004b]],
  [
    "মাইগ্রেট হয়েছে",
    [0x0042, 0x004b, 0x0020, 0x0052, 0x00e5, 0x0034, 0x0003, 0x0049, 0x0052, 0x005b, 0x0052, 0x0030],
  ],
  [
    "কর্তন করা হয়েছে",
    [0x002a, 0x0039, 0x00ce, 0x003d, 0x0003, 0x002a, 0x0044, 0x004b, 0x0003, 0x0049, 0x0052, 0x005b, 0x0052, 0x0030],
  ],
  ["চাঁদপুর", [0x002f, 0x001b, 0x004b, 0x003b, 0x003e, 0x004e, 0x0044]],
  ["নম্বর", [0x003d, 0x0144, 0x0044]],
];

for (const [expected, codes] of cases) {
  test(`CID decode: ${expected}`, () => {
    // Compare nukta-insensitively: য় may be U+09DF or য+় depending on source.
    const canon = (s: string) =>
      s.replace(/\u09df/g, "য\u09bc").replace(/\u09dc/g, "ড\u09bc");
    assert.equal(canon(cidsToText(codes)), canon(expected));
  });
}

test("serial query normalization", () => {
  assert.equal(parseSerialQuery("42"), 42);
  assert.equal(parseSerialQuery("0042"), 42);
  assert.equal(parseSerialQuery("৪২"), 42);
  assert.equal(parseSerialQuery("০০৪২"), 42);
  assert.equal(parseSerialQuery("হোসেন"), null);
});

function fakeRecord(serialNumber: number, name: string): VoterRecord {
  const bn = String(serialNumber).padStart(4, "0")
    .replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[parseInt(d, 10)]);
  return {
    id: `t:${serialNumber}`,
    datasetId: "t",
    serial: bn,
    serialNumber,
    status: "active",
    name,
    voterNo: "১০০০০০০০০০০১",
    fatherName: "মোঃ নমুনা আলী",
    motherName: "মোছাঃ নমুনা খাতুন",
    profession: "কৃষক",
    dob: "০১/০১/১৯৮০",
    address: "নমুনাপুর",
    areaLabel: "নমুনাপুর",
  };
}

test("universal search: exact serial ranks first, digits interchangeable", () => {
  const records = [fakeRecord(420, "মোঃ অন্য হোসেন"), fakeRecord(42, "মোঃ আসল হোসেন")];
  for (const q of ["42", "0042", "৪২", "০০৪২"]) {
    const { results, exactSerial } = searchRecords(records, {
      ...EMPTY_FILTERS,
      query: q,
    });
    assert.equal(exactSerial, 42);
    assert.equal(results[0].serialNumber, 42);
  }
});

test("universal search: father name + birth year tokens", () => {
  const records = [fakeRecord(1, "মোঃ নমুনা হোসেন")];
  const { results } = searchRecords(records, {
    ...EMPTY_FILTERS,
    query: "নমুনা 1980",
  });
  assert.equal(results.length, 1);
});

test("recordsFromPages: 3-column layout, migrated box, no merging", () => {
  const line = (x: number, y: number, text: string): TextLine => ({ x, y, text });
  const page: TextLine[] = [
    line(70, 578, "জেলা: নমুনা জেলা"),
    // left column, active
    line(70, 555, "০০০১. নাম: মোঃ নমুনা হোসেন"),
    line(70, 545, "ভোটার নং: ১০০০০০০০০০০১"),
    line(70, 534, "পিতা: মোঃ উদাহরণ আলী"),
    line(70, 524, "মাতা: মোছাঃ নমুনা খাতুন"),
    line(70, 514, "পেশা: শিক্ষক,জন্ম তারিখ:১১/০১/১৯৮০"),
    line(70, 504, "ঠিকানা: নমুনাপুর"),
    // middle column, migrated (centered status text)
    line(416, 528, "০০০২."),
    line(394, 518, "মাইগ্রেট হয়েছে"),
    // right column, active
    line(544, 555, "০০০৩. নাম: মোঃ কাল্পনিক ইসলাম"),
    line(544, 545, "ভোটার নং: ১০০০০০০০০০০৩"),
    line(544, 534, "পিতা: আঃ নমুনা মণ্ডল"),
    line(544, 524, "মাতা: মোছাঃ উদাহরণ বেগম"),
    line(544, 514, "পেশা: কৃষক,জন্ম তারিখ:০৫/০৮/১৯৯০"),
    line(544, 504, "ঠিকানা: নমুনাপুর"),
    line(419, 63, "২"), // page number, must be ignored
  ];
  const records = recordsFromPages([page]);
  assert.equal(records.length, 3);
  const bySerial = new Map(records.map((r) => [r.serialNumber, r]));
  assert.equal(bySerial.get(1)?.name, "মোঃ নমুনা হোসেন");
  assert.equal(bySerial.get(1)?.dob, "১১/০১/১৯৮০");
  assert.equal(bySerial.get(2)?.status, "migrated");
  assert.equal(bySerial.get(3)?.fatherName, "আঃ নমুনা মণ্ডল");
});
