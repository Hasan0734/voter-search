"use client";

import { useRef, useState } from "react";

export interface UploadState {
  id: string;
  name: string;
  status: "waiting" | "parsing" | "done" | "error";
  page: number;
  totalPages: number;
  message?: string;
}

interface Props {
  uploads: UploadState[];
  onFiles: (files: File[]) => void;
  /** Lets the header / mobile bar trigger the same file picker. */
  pickerRef: React.RefObject<HTMLInputElement | null>;
}

export default function UploadDropzone({ uploads, onFiles, pickerRef }: Props) {
  const [dragging, setDragging] = useState(false);
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = pickerRef ?? localRef;

  const openPicker = () => inputRef.current?.click();

  return (
    <div>
      <div
        className={`dropzone${dragging ? " dragging" : ""}`}
        role="button"
        tabIndex={0}
        aria-label="ভোটার তালিকার PDF আপলোড করুন"
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") openPicker();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFiles([...e.dataTransfer.files]);
        }}
      >
        <div className="big">ভোটার তালিকার PDF এখানে ছাড়ুন</div>
        <div className="small">
          অথবা ট্যাপ করে ফাইল বেছে নিন — একসাথে অনেকগুলো PDF দেওয়া যাবে।
          ফাইল আপনার ব্রাউজারেই পড়া হয়, কোথাও আপলোড হয় না।
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.txt,application/pdf,text/plain"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onFiles([...e.target.files]);
          e.target.value = "";
        }}
      />

      {uploads.map((upload) => (
        <div className="upload-item" key={upload.id}>
          <div className="grow">
            <div>{upload.name}</div>
            {upload.status === "parsing" && (
              <>
                <div className="progress" aria-hidden="true">
                  <div
                    style={{
                      width: `${
                        upload.totalPages
                          ? Math.round((upload.page / upload.totalPages) * 100)
                          : 5
                      }%`,
                    }}
                  />
                </div>
                <div className="small" style={{ color: "var(--muted)" }}>
                  পড়া হচ্ছে… পৃষ্ঠা {upload.page}/{upload.totalPages || "…"}
                </div>
              </>
            )}
            {upload.message && (
              <div
                className={upload.status === "error" ? "error-text" : undefined}
                style={upload.status === "done" ? { color: "var(--green-dark)" } : undefined}
              >
                {upload.message}
              </div>
            )}
          </div>
          <span aria-hidden="true">
            {upload.status === "done" ? "✓" : upload.status === "error" ? "✕" : "…"}
          </span>
        </div>
      ))}
    </div>
  );
}
