"use client";

import { useRef } from "react";

interface Props {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: () => void;
  hasData: boolean;
  onUploadClick: () => void;
  onSampleClick: () => void;
}

const CHIPS = ["নাম", "ভোটার নং", "ক্রমিক নং", "পিতার নাম", "জন্ম সাল"];

export default function HeroSearch({
  query,
  onQueryChange,
  onSubmit,
  hasData,
  onUploadClick,
  onSampleClick,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="hero" id="search">
      <div className="container">
        <span className="hero-badge">নির্বাচন কমিশনের ফরম-১ ভোটার তালিকার জন্য</span>
        <h1>
          ভোটার তালিকা খুঁজুন <span className="accent">সেকেন্ডেই</span>
        </h1>
        <p className="lead">
          PDF একবার আপলোড করুন, তারপর নাম, ভোটার নং, ক্রমিক নং, পিতার নাম বা
          জন্ম সাল দিয়ে খুঁজুন। সব ডেটা আপনার নিজের ব্রাউজারেই থাকে — সার্ভারে যায় না।
        </p>

        <form
          className="search-pill"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="নাম, ভোটার নং, ক্রমিক নং, পিতার নাম বা জন্ম সাল লিখুন…"
            aria-label="ভোটার খুঁজুন"
          />
          <button type="submit" className="btn">
            খুঁজুন
          </button>
        </form>

        <div className="search-chips" aria-label="দ্রুত খোঁজার ধরন">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="chip"
              onClick={() => inputRef.current?.focus()}
            >
              {chip} দিয়ে খুঁজুন
            </button>
          ))}
        </div>

        {!hasData && (
          <div className="hero-actions">
            <button type="button" className="btn" onClick={onUploadClick}>
              ভোটার তালিকার PDF আপলোড করুন
            </button>
            <button type="button" className="btn secondary" onClick={onSampleClick}>
              নমুনা ডেটা দিয়ে দেখুন
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
