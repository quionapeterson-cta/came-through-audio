/** A private staff file is fetched by its record, never by a reusable storage URL. */
export type StaffFileInput =
  | { kind: "saved-pdf"; id: string }
  | { kind: "inbox-attachment"; id: string; storagePath: string }
  | { kind: "badge-art"; id: string; variant: "web" | "master" };

export type StaffFileResult = {
  blob: Blob;
  /** Only inert image and PDF types may open in a tab; everything else is downloaded. */
  inline: boolean;
};
